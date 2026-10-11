import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { IconTaxonomyFields, MessageBox } from '@/components/ui';
import { fetchIconTaxonomy } from '@/services';
import { listSymbolPartCandidates } from '@/utils';
import { useI18n } from '@/features/i18n';

// Phase 11f -- one row per candidate group node in the symbol master.
// Local `draft` state so the checkbox's disabled condition reacts to what
// the admin is currently typing, not just the last committed name; the
// rename itself only commits on blur/Enter (LayersPanel's own pattern)
// so typing doesn't spam a history entry per keystroke.
function PartRow({ candidate, onToggle, onRename }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(candidate.name);
  useEffect(() => { setDraft(candidate.name); }, [candidate.name]);

  const commitName = () => {
    const trimmed = draft.trim();
    if (trimmed !== candidate.name) onRename(trimmed);
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: `${candidate.depth * 16}px` }}>
      <input
        type="checkbox"
        checked={candidate.isPart}
        disabled={!draft.trim()}
        onChange={e => onToggle(e.target.checked)}
        style={{ flexShrink: 0, cursor: draft.trim() ? 'pointer' : 'not-allowed' }}
        title={draft.trim() ? undefined : t('publish.icon.namePartTooltip')}
      />
      <input
        type="text"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commitName}
        onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); }}
        placeholder={t('publish.icon.unnamedGroup')}
        style={{ ...inputStyle, padding: '6px 8px', fontSize: '12px', flex: 1 }}
      />
    </div>
  );
}

// Phase 3d -- collects the name/category the admin icon endpoint requires
// (Phase 3f) before publishing a symbol. Mirrors SideNavBar's existing
// create/rename-folder modal styling rather than inventing a new one.
// Phase 3g -- `republish` mode (editing an already-published icon) hides
// the name/category fields, since PUT only replaces bytes -- those stay
// exactly as they were until changed via the separate rename (PATCH) action
// on the icons list.
// Phase 11c -- the full field set (category, subcategory, variant,
// secondary tags, computed canonical name) via the same IconTaxonomyFields
// component AdminIconsPage uses, so both publish surfaces genuinely share
// one implementation rather than two hand-kept-in-sync copies.
// Phase 11f -- a Parts section (mark/name publishable named groups inside
// the symbol). Unlike the taxonomy fields, this renders in republish mode
// too: parts are bytes, not PATCH-owned metadata, so republishing is
// exactly when an admin would change which groups are parts.
export default function PublishIconModal({
  symbolName, symbol, publishing, error, onSubmit, onCancel, republish = false,
  onToggleNodePart, onRenameNode,
}) {
  const { t } = useI18n();
  const [name, setName] = useState(symbolName || '');
  const [categorySlug, setCategorySlug] = useState('');
  const [subcategorySlug, setSubcategorySlug] = useState('');
  const [variant, setVariant] = useState('');
  const [tags, setTags] = useState([]);

  const [taxonomy, setTaxonomy] = useState([]);
  useEffect(() => {
    if (republish) return;
    fetchIconTaxonomy().then(setTaxonomy).catch(err => console.error('Failed to load icon taxonomy', err));
  }, [republish]);

  const canSubmit = republish ? !publishing : (name.trim() && categorySlug && !publishing);
  const partCandidates = symbol ? listSymbolPartCandidates(symbol) : [];

  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(7, 20, 14, 0.55)',
      backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', zIndex: 10000,
    }} onClick={onCancel}>
      <div style={{
        background: '#FFFFFF', borderRadius: '16px', width: '380px',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
        padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px',
        maxHeight: '85vh', overflowY: 'auto',
      }} onClick={e => e.stopPropagation()}>
        <div>
          <h3 style={{ margin: 0, fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '16px', color: '#1E3D2F' }}>
            {republish ? t('publish.icon.republishTitle') : t('publish.icon.publishTitle')}
          </h3>
          <p style={{ margin: '4px 0 0', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#64748B' }}>
            {republish
              ? t('publish.icon.republishDescription', { name: symbolName })
              : t('publish.icon.publishDescription')}
          </p>
        </div>

        {!republish && (
          <>
            <input
              id="publish-icon-name-input"
              type="text"
              autoFocus
              placeholder={t('publish.icon.displayNamePlaceholder')}
              value={name}
              onChange={e => setName(e.target.value)}
              style={inputStyle}
            />
            <IconTaxonomyFields
              taxonomy={taxonomy}
              name={name}
              categorySlug={categorySlug}
              onCategoryChange={slug => { setCategorySlug(slug); setSubcategorySlug(''); }}
              subcategorySlug={subcategorySlug}
              onSubcategoryChange={setSubcategorySlug}
              variant={variant}
              onVariantChange={setVariant}
              tags={tags}
              onTagsChange={setTags}
            />
          </>
        )}

        {symbol && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>
              {t('publish.icon.partsOptional')}
            </span>
            {partCandidates.length === 0 ? (
              <span style={{ fontSize: '12px', color: '#94A3B8' }}>
                {t('publish.icon.noGroups')}
              </span>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '140px', overflowY: 'auto' }}>
                {partCandidates.map(candidate => (
                  <PartRow
                    key={candidate.id}
                    candidate={candidate}
                    onToggle={isPart => onToggleNodePart(candidate.id, isPart)}
                    onRename={newName => onRenameNode(candidate.id, newName)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {error && (
          <MessageBox mode="inline" type="error" title={t('publish.icon.failedTitle')} message={error} closable={false} />
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button onClick={onCancel} disabled={publishing} style={{ ...secondaryBtnStyle, opacity: publishing ? 0.6 : 1 }}>
            {t('common.cancel')}
          </button>
          <button
            id="publish-icon-confirm-btn"
            onClick={() => onSubmit(name.trim(), categorySlug, subcategorySlug, variant.trim(), tags)}
            disabled={!canSubmit}
            style={{ ...primaryBtnStyle, opacity: canSubmit ? 1 : 0.6, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            {publishing && <Loader2 size={14} className="animate-spin" />}
            {publishing ? t('publish.icon.publishing') : (republish ? t('publish.icon.republish') : t('publish.icon.publish'))}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

const inputStyle = {
  width: '100%', padding: '10px 12px', fontSize: '13px', fontFamily: 'Inter, sans-serif',
  color: '#1E293B', border: '1px solid #D1D5D0', borderRadius: '10px', outline: 'none',
  background: '#FFFFFF', boxSizing: 'border-box',
};

const primaryBtnStyle = {
  padding: '8px 16px', border: 'none', borderRadius: '8px', background: '#1E3D2F',
  color: '#FFFFFF', cursor: 'pointer', fontSize: '13px', fontFamily: 'Inter, sans-serif', fontWeight: 600,
};

const secondaryBtnStyle = {
  padding: '8px 16px', border: '1px solid #D1D5D0', borderRadius: '8px', background: '#FFFFFF',
  color: '#1E3D2F', cursor: 'pointer', fontSize: '13px', fontFamily: 'Inter, sans-serif', fontWeight: 500,
};
