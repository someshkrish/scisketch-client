import { useCallback, useEffect, useMemo, useState } from 'react';
import { getLintRules } from '@/services';
import { lintSlide } from './slideLint';
import { measureSlideOnStage } from './measureSlide';
import { applyFix as applyFixToGraph, revertFix as revertFixOnGraph, issueSignature } from './applyFix';

const IGNORE_KEY = 'scisketch.lint.ignoredRules';
const DEBOUNCE_MS = 600;
const RETRY_MS = 400;
const MAX_RETRIES = 3;

const readIgnored = () => {
  try {
    const v = JSON.parse(localStorage.getItem(IGNORE_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

let resolvedSeq = 0;

/**
 * Scans the active slide for layout and readability problems (the same rules as the MCP lint_slide tool: slideLint.js, thresholds from the
 * server's shared rules.json) whenever its committed scene graph changes. Debounced, so a burst of edits is one scan; drags only commit on drop.
 * The last result stays up while a new scan runs, so the button doesn't flicker; switching slides clears it.
 *
 * Fixes: applyFix(issue) applies the issue's suggested fix to the slide (one undoable edit through `onSceneGraphChange`) and remembers it under
 * `resolved` with the issue as it was shown, so it stays visible after the rescan no longer finds it; revertFix(id) puts back exactly what the fix
 * changed. Fixes are refused while a scan is pending (the positions they target may be out of date).
 *
 * @param enabled  false for posters (the rules are for illustration slides)
 * @param stageRef ref to the Konva stage showing the slide
 * @param slide    the active slide: { id, sceneGraph, width, height, colour }
 * @param onSceneGraphChange (slideId, sceneGraph, historyLabel) => void: commits an edit through the editor's reducer (undoable)
 * @param canEdit  false for view-only: fixes are not offered
 * @returns { status: 'loading'|'scanning'|'ready'|'unavailable'|'error', issues, resolved, objects, ignored, ignoreRule, restoreIgnored, rescan, applyFix, revertFix }
 *   issues: findings of rules that are not ignored, most severe first; each { rule, severity, nodeIds, key, params, adviceKey, ..., fix: 'ready'|'busy'|'none' }:
 *   render with t(key, params). resolved: [{ id, issue }] fixes applied on this slide that can be reverted.
 */
export function useSlideLint({ enabled, stageRef, slide, onSceneGraphChange, canEdit = true }) {
  const [rules, setRules] = useState(null);
  const [rulesFailed, setRulesFailed] = useState(false);
  const [result, setResult] = useState(null); // { slideId, report, rects, sceneGraph }
  const [resolvedBySlide, setResolvedBySlide] = useState({}); // slideId -> [{ id, issue, undo }]
  const [error, setError] = useState(false);
  const [ignored, setIgnored] = useState(readIgnored);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled || rules) return undefined;
    let alive = true;
    getLintRules().then((r) => { if (alive) setRules(r); }).catch(() => { if (alive) setRulesFailed(true); });
    return () => { alive = false; };
  }, [enabled, rules]);

  const slideId = slide?.id;
  const sceneGraph = slide?.sceneGraph;
  const width = slide?.width;
  const height = slide?.height;
  const colour = slide?.colour;

  useEffect(() => {
    if (!enabled || !rules || !sceneGraph) return undefined;
    let cancelled = false;
    let timer = null;
    let attempts = 0;

    const run = async () => {
      try { await document.fonts?.ready; } catch { /* no font API: measure anyway */ }
      if (cancelled) return;
      try {
        const defs = sceneGraph.nodes || {};
        const measured = measureSlideOnStage(stageRef.current, defs, { width, height });
        // Konva still shows the previous slide for a moment after a switch: nothing of this slide is on the stage yet, so wait and look again
        if (measured.nodes.length === 0 && Object.keys(defs).length > 1 && attempts < MAX_RETRIES) {
          attempts += 1;
          timer = setTimeout(run, RETRY_MS);
          return;
        }
        const report = lintSlide({ sceneGraph }, measured, {}, rules);
        const rects = Object.fromEntries(measured.nodes.map((m) => [m.id, m.rect]));
        if (!cancelled) { setResult({ slideId, report, rects, sceneGraph }); setError(false); }
      } catch (err) {
        console.warn('[lint] scan failed', err);
        if (!cancelled) setError(true);
      }
    };

    timer = setTimeout(run, DEBOUNCE_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [enabled, rules, slideId, sceneGraph, width, height, colour, stageRef, tick]);

  const fresh = result && result.slideId === slideId ? result : null;
  const report = fresh ? fresh.report : null;
  const scanPending = !fresh || fresh.sceneGraph !== sceneGraph; // the scene changed since this result: positions in it may be out of date
  const resolved = useMemo(() => resolvedBySlide[slideId] || [], [resolvedBySlide, slideId]);

  const issues = useMemo(() => {
    if (!report) return [];
    // while a rescan is pending, a finding we just fixed is shown under Resolved only (not twice)
    const justFixed = scanPending ? new Set(resolved.map((r) => issueSignature(r.issue))) : new Set();
    return report.issues
      .filter((i) => !ignored.includes(i.rule) && !justFixed.has(issueSignature(i)))
      .map((i) => {
        const plannable = canEdit && i.updates.length > 0 && applyFixToGraph(fresh.sceneGraph, i.updates, fresh.rects) !== null;
        return { ...i, fix: !plannable ? 'none' : scanPending ? 'busy' : 'ready' };
      });
  }, [report, ignored, scanPending, resolved, canEdit, fresh]);

  const applyFix = useCallback((issue) => {
    if (!canEdit || scanPending || !fresh || !onSceneGraphChange) return false;
    const applied = applyFixToGraph(sceneGraph, issue.updates, fresh.rects);
    if (!applied) return false;
    onSceneGraphChange(slideId, applied.sceneGraph, 'lint-fix');
    resolvedSeq += 1;
    const entry = { id: `fix-${resolvedSeq}`, issue: { rule: issue.rule, severity: issue.severity, nodeIds: issue.nodeIds, key: issue.key, params: issue.params }, undo: applied.undo };
    setResolvedBySlide((prev) => ({ ...prev, [slideId]: [...(prev[slideId] || []), entry] }));
    return true;
  }, [canEdit, scanPending, fresh, onSceneGraphChange, sceneGraph, slideId]);

  const revertFix = useCallback((id) => {
    const entry = (resolvedBySlide[slideId] || []).find((r) => r.id === id);
    if (!entry || !canEdit || !onSceneGraphChange || !sceneGraph) return;
    onSceneGraphChange(slideId, revertFixOnGraph(sceneGraph, entry.undo), 'lint-fix-revert');
    setResolvedBySlide((prev) => ({ ...prev, [slideId]: (prev[slideId] || []).filter((r) => r.id !== id) }));
  }, [resolvedBySlide, slideId, canEdit, onSceneGraphChange, sceneGraph]);

  const persist = (next) => {
    setIgnored(next);
    try { localStorage.setItem(IGNORE_KEY, JSON.stringify(next)); } catch { /* private mode: the choice lasts for this session */ }
  };
  const ignoreRule = useCallback((rule) => persist(ignored.includes(rule) ? ignored : [...ignored, rule]), [ignored]);
  const restoreIgnored = useCallback(() => persist([]), []);
  const rescan = useCallback(() => setTick((n) => n + 1), []);

  let status = 'ready';
  if (rulesFailed) status = 'unavailable';
  else if (!rules) status = 'loading';
  else if (error && !report) status = 'error';
  else if (!report) status = 'scanning';

  return { status, issues, resolved, objects: report?.objects ?? 0, ignored, ignoreRule, restoreIgnored, rescan, applyFix, revertFix };
}
