import { useEffect, useRef } from 'react';
import { createPluginUI } from 'molstar/lib/mol-plugin-ui';
import { DefaultPluginUISpec } from 'molstar/lib/mol-plugin-ui/spec';
import { renderReact18 } from 'molstar/lib/mol-plugin-ui/react18';
import { PluginConfig } from 'molstar/lib/mol-plugin/config';
import { PluginCommands } from 'molstar/lib/mol-plugin/commands';
import { Color } from 'molstar/lib/mol-util/color';
import 'molstar/lib/mol-plugin-ui/skin/light.scss';
import { CustomCartoonRepresentationProvider } from '@/features/pdb/CustomCartoon';
import {
  applyStyle, applyColor, applyBorder, applyShading, extractStructureInfo, processTrajectory,
} from '@/features/pdb/molstarPipeline';

/**
 * Headless renderer for the PDB builder: drives the SAME Mol* pipeline as the in-app viewer (features/pdb/molstarPipeline.js) so a
 * protein looks identical, but takes everything it needs as one call instead of clicks. Not a user-facing page: the platform service
 * (scisketch-platform) opens it in headless Chromium, calls window.scisketchProtein.render(...) with the structure text and the style
 * choices, and gets a transparent PNG back. It never fetches anything itself, so the renderer needs no network access beyond this origin.
 *
 *   window.scisketchProtein.render({
 *     data, format ('pdb' | 'mmcif'), label,
 *     style: { structureStyle, colorStyle, overlayColor, borderStyle, shadingStyle, enableDepthShadow },
 *     camera: { rotateX, rotateY, rotateZ, zoom },      // degrees / multiplier, relative to the default view
 *     width, height, transparent
 *   }) -> { dataUrl, info: { atomCount, chainCount, chains } }
 */

const SIZE = 1200; // the on-page viewport; the screenshot is rendered at the requested size from it

const rodrigues = (v, axis, rad) => {
  // rotate vector v about the unit axis by rad
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dot = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
  const cross = [
    axis[1] * v[2] - axis[2] * v[1],
    axis[2] * v[0] - axis[0] * v[2],
    axis[0] * v[1] - axis[1] * v[0],
  ];
  return [0, 1, 2].map((i) => v[i] * c + cross[i] * s + axis[i] * dot * (1 - c));
};

const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Orbits the camera about the structure: yaw about the screen's vertical axis, pitch about its horizontal axis, roll about the view axis. */
async function applyCamera(plugin, camera = {}) {
  const { rotateX = 0, rotateY = 0, rotateZ = 0, zoom = 1 } = camera;
  const cam = plugin.canvas3d?.camera;
  if (!cam) return;
  const snap = cam.getSnapshot();
  const target = [snap.target[0], snap.target[1], snap.target[2]];
  let dir = [snap.position[0] - target[0], snap.position[1] - target[1], snap.position[2] - target[2]]; // target -> camera
  let up = norm([snap.up[0], snap.up[1], snap.up[2]]);
  const rad = (d) => (d * Math.PI) / 180;

  if (rotateY) dir = rodrigues(dir, up, rad(rotateY));                       // yaw
  if (rotateX) {                                                             // pitch
    const right = norm(cross3(up, norm(dir)));
    dir = rodrigues(dir, right, rad(rotateX));
    up = norm(rodrigues(up, right, rad(rotateX)));
  }
  if (rotateZ) up = norm(rodrigues(up, norm(dir), rad(rotateZ)));            // roll
  const k = 1 / Math.max(0.05, zoom);
  const position = [target[0] + dir[0] * k, target[1] + dir[1] * k, target[2] + dir[2] * k];

  await PluginCommands.Camera.SetSnapshot(plugin, {
    snapshot: { ...snap, position, up, target },
    durationMs: 0,
  });
}

async function renderProtein(el, req) {
  const spec = DefaultPluginUISpec();
  const disabled = ['highlight-loci', 'focus-loci', 'select-loci', 'loci-label-provider'];
  spec.behaviors = spec.behaviors.filter((b) => !disabled.some((p) => (b?.transformer?.definition?.name || '').includes(p)));
  spec.layout = { initial: { isExpanded: false, showControls: false, controlsDisplay: 'reactive' } };
  spec.config = [
    [PluginConfig.Viewport.ShowExpand, false],
    [PluginConfig.Viewport.ShowControls, false],
    [PluginConfig.Viewport.ShowSelectionMode, false],
    [PluginConfig.Viewport.ShowAnimation, false],
    [PluginConfig.Viewport.ShowOrientationWidget, false],
  ];
  const plugin = await createPluginUI({ target: el, spec, render: renderReact18 });
  plugin.representation.structure.registry.add(CustomCartoonRepresentationProvider);
  const renderer = plugin.canvas3d?.props?.renderer;
  if (renderer) {
    plugin.canvas3d.setProps({
      renderer: { ...renderer, backgroundColor: Color(0xffffff) },
      camera: { helper: { axes: { name: 'off' } } },
    });
  }

  const style = {
    structureStyle: 'ribbon', colorStyle: 'sequence', overlayColor: null, borderStyle: 'none', shadingStyle: 'flat', enableDepthShadow: false,
    ...(req.style || {}),
  };

  const data = await plugin.builders.data.rawData({ data: req.data, label: req.label || 'structure' }, { state: { isGhost: true } });
  const trajectory = await plugin.builders.structure.parseTrajectory(data, req.format === 'pdb' ? 'pdb' : 'mmcif');
  await processTrajectory(plugin, trajectory);
  await new Promise((r) => setTimeout(r, 500));
  const info = extractStructureInfo(plugin, req.label || 'structure');

  await applyStyle(plugin, style.structureStyle, info.atomCount);
  await applyColor(plugin, style.colorStyle, style.overlayColor);
  applyBorder(plugin, style.borderStyle);
  await applyShading(plugin, style.shadingStyle, { enableDepthShadow: style.enableDepthShadow, structureStyle: style.structureStyle });
  await applyCamera(plugin, req.camera);
  plugin.canvas3d?.commit(true);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const width = Math.max(64, Math.min(4096, req.width || SIZE));
  const height = Math.max(64, Math.min(4096, req.height || SIZE));
  const helper = plugin.helpers?.viewportScreenshot;
  let dataUrl = null;
  if (helper) {
    const orig = { ...helper.values };
    helper.behaviors.values.next({ ...orig, transparent: !!req.transparent, resolution: { name: 'custom', params: { width, height } } });
    dataUrl = await helper.getImageDataUri();
    helper.behaviors.values.next(orig);
  }
  if (!dataUrl) {
    const glCanvas = plugin.canvas3d?.webgl?.gl?.canvas;
    if (glCanvas?.toDataURL) dataUrl = glCanvas.toDataURL('image/png');
  }
  if (!dataUrl) throw new Error('Could not capture the structure image');
  plugin.dispose();
  return { dataUrl, info };
}

export function ProteinRendererPage() {
  const ref = useRef(null);
  useEffect(() => {
    window.scisketchProtein = {
      version: 1,
      render: (req) => renderProtein(ref.current, req),
    };
    return () => { delete window.scisketchProtein; };
  }, []);
  return <div ref={ref} style={{ position: 'fixed', left: 0, top: 0, width: SIZE, height: SIZE, background: '#fff' }} />;
}

export default ProteinRendererPage;
