import { useState } from 'react';
import { createPortal } from 'react-dom';

// Phase 3d -- collects the name/category the admin icon endpoint requires
// (Phase 3f) before publishing a symbol. Mirrors SideNavBar's existing
// create/rename-folder modal styling rather than inventing a new one.
// Phase 3g -- `republish` mode (editing an already-published icon) hides
// the name/category fields, since PUT only replaces bytes -- those stay
// exactly as they were until changed via the separate rename (PATCH) action
// on the icons list.
export default function PublishIconModal({ symbolName, publishing, error, onSubmit, onCancel, republish = false }) {
  const [name, setName] = useState(symbolName || '');
  const [category, setCategory] = useState('');

  const canSubmit = republish ? !publishing : (name.trim() && category.trim() && !publishing);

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
      }} onClick={e => e.stopPropagation()}>
        <div>
          <h3 style={{ margin: 0, fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '16px', color: '#1E3D2F' }}>
            {republish ? 'Republish icon' : 'Publish icon'}
          </h3>
          <p style={{ margin: '4px 0 0', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#64748B' }}>
            {republish
              ? `This replaces the published bytes of "${symbolName}" — its name and category stay the same.`
              : 'Publishes this symbol as an icon "published by SciSketch," visible to every user.'}
          </p>
        </div>

        {!republish && (
          <>
            <input
              id="publish-icon-name-input"
              type="text"
              autoFocus
              placeholder="Display name"
              value={name}
              onChange={e => setName(e.target.value)}
              style={inputStyle}
            />
            <input
              id="publish-icon-category-input"
              type="text"
              placeholder="Category (e.g. Cell Structures)"
              value={category}
              onChange={e => setCategory(e.target.value)}
              style={inputStyle}
            />
          </>
        )}

        {error && (
          <span style={{ fontSize: '12px', color: '#BA1A1A' }}>{error}</span>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button onClick={onCancel} disabled={publishing} style={{ ...secondaryBtnStyle, opacity: publishing ? 0.6 : 1 }}>
            Cancel
          </button>
          <button
            id="publish-icon-confirm-btn"
            onClick={() => onSubmit(name.trim(), category.trim())}
            disabled={!canSubmit}
            style={{ ...primaryBtnStyle, opacity: canSubmit ? 1 : 0.6 }}
          >
            {publishing ? 'Publishing…' : (republish ? 'Republish' : 'Publish')}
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
