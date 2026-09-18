import React, { useRef, useEffect, useState } from 'react';
import { tw } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

/* ── Canvas background ──────────────────────────────────────────────────────
   Renders the Matplotlib PNG on a canvas-style background that looks like
   the SciSketch Konva editor — same dot-grid texture and neutral page tone.
   The image can be panned (drag) and zoomed (scroll).
────────────────────────────────────────────────────────────────────────── */
const GraphView = ({ currentGraph }) => {
  const { t } = useI18n();
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef(null);
  const containerRef = useRef(null);

  // Reset pan/zoom when graph changes
  useEffect(() => {
    setTransform({ x: 0, y: 0, scale: 1 });
  }, [currentGraph?.name, currentGraph?.image]);

  if (!currentGraph) return null;

  const hasImage = !!currentGraph.image;

  // ── Pan handlers ────────────────────────────────────────────────
  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    setIsPanning(true);
    panStart.current = { x: e.clientX - transform.x, y: e.clientY - transform.y };
  };
  const onMouseMove = (e) => {
    if (!isPanning || !panStart.current) return;
    const startX = panStart.current.x;
    const startY = panStart.current.y;
    setTransform(prev => ({ ...prev, x: e.clientX - startX, y: e.clientY - startY }));
  };
  const onMouseUp = () => { setIsPanning(false); panStart.current = null; };

  // ── Zoom handler ─────────────────────────────────────────────────
  const onWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setTransform(prev => ({
      ...prev,
      scale: Math.max(0.2, Math.min(5, prev.scale * delta)),
    }));
  };

  const resetView = () => setTransform({ x: 0, y: 0, scale: 1 });

  return (
    <div
      ref={containerRef}
      style={{
        flex: 1,
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        /* ── Canvas transparent background ── */
        background: 'transparent',
        cursor: isPanning ? 'grabbing' : 'grab',
        userSelect: 'none',
      }}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
      onWheel={onWheel}
    >
      {/* ── Controls overlay ───────────────────────────────────── */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 14,
          zIndex: 10,
          display: 'flex',
          gap: 6,
          alignItems: 'center',
        }}
      >
        {/* Zoom out */}
        <button
          title={t('graph.view.zoomOut')}
          onClick={() => setTransform(p => ({ ...p, scale: Math.max(0.2, p.scale * 0.8) }))}
          style={btnStyle}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
            <path fillRule="evenodd" d="M5 10a1 1 0 011-1h8a1 1 0 110 2H6a1 1 0 01-1-1z" clipRule="evenodd"/>
          </svg>
        </button>
        {/* Scale readout + reset */}
        <button
          title={t('graph.view.resetView')}
          onClick={resetView}
          style={{ ...btnStyle, minWidth: 46, fontSize: 11, fontWeight: 700, letterSpacing: '-0.01em', fontFamily: 'Inter, sans-serif' }}
        >
          {Math.round(transform.scale * 100)}%
        </button>
        {/* Zoom in */}
        <button
          title={t('graph.view.zoomIn')}
          onClick={() => setTransform(p => ({ ...p, scale: Math.min(5, p.scale * 1.25) }))}
          style={btnStyle}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
            <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd"/>
          </svg>
        </button>
      </div>

      {/* ── Graph name chip ────────────────────────────────────── */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 14,
          zIndex: 10,
          background: 'rgba(255,255,255,0.90)',
          backdropFilter: 'blur(6px)',
          borderRadius: 10,
          border: '1px solid #D1D5D0',
          padding: '5px 12px',
          fontSize: 12,
          fontWeight: 600,
          color: '#2D4A3E',
          fontFamily: 'Inter, sans-serif',
          boxShadow: '0 1px 6px rgba(0,0,0,0.08)',
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          pointerEvents: 'none',
        }}
      >
        <svg viewBox="0 0 16 16" fill="currentColor" width="13" height="13" style={{ color: '#2F8F6A' }}>
          <path d="M1 11h2.5v3H1v-3zm4-4h2.5v7H5V7zm4-3h2.5v10H9V4zm4-2h2.5v12H13V2z"/>
        </svg>
        {currentGraph.name}
        {currentGraph.type && (
          <span style={{ fontSize: 10, fontWeight: 400, color: '#8D988F', marginLeft: 2 }}>
            · {currentGraph.type.replace(/_/g, ' ')}
          </span>
        )}
      </div>

      {/* ── Draggable chart card ───────────────────────────────── */}
      {hasImage ? (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `translate(calc(-50% + ${transform.x}px), calc(-50% + ${transform.y}px)) scale(${transform.scale})`,
            transformOrigin: 'center center',
            transition: isPanning ? 'none' : 'transform 0.1s',
            willChange: 'transform',
          }}
        >
          <img
            src={currentGraph.image}
            alt={currentGraph.name || 'Graph'}
            style={{
              display: 'block',
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
              pointerEvents: 'none',
            }}
            draggable={false}
          />
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            color: '#8D988F',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          <svg viewBox="0 0 48 48" fill="none" width="48" height="48">
            <rect x="4" y="8" width="40" height="32" rx="4" stroke="#D1D5D0" strokeWidth="2"/>
            <path d="M8 32 L16 20 L24 26 L32 14 L40 22" stroke="#D1D5D0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <p style={{ fontSize: 13, color: '#8D988F' }}>{t('graph.view.noImage')}</p>
        </div>
      )}

      {/* ── Keyboard hint ──────────────────────────────────────── */}
      <div style={{
        position: 'absolute', bottom: 10, left: '50%', transform: 'translateX(-50%)',
        fontSize: 10.5, color: '#9aaf9a', fontFamily: 'Inter, sans-serif',
        background: 'rgba(255,255,255,0.7)', borderRadius: 6, padding: '3px 10px',
        pointerEvents: 'none',
      }}>
        {t('graph.view.panZoomHint')}
      </div>
    </div>
  );
};

const btnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(255,255,255,0.92)',
  border: '1px solid #D1D5D0',
  borderRadius: 8,
  width: 28,
  height: 28,
  cursor: 'pointer',
  color: '#2D4A3E',
  boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
  transition: 'background 0.15s',
  backdropFilter: 'blur(4px)',
  fontFamily: 'Inter, sans-serif',
};

export default GraphView;
