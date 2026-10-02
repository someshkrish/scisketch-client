import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { useI18n } from '@/features/i18n';

/**
 * Read-only report table.
 */
export default function ReportTableView({ data: dataProp = [] }) {
  const { t } = useI18n();
  const [data, setData] = useState(dataProp);

  // Reset when a new report is passed in
  useEffect(() => {
    setData(dataProp);
  }, [dataProp]);

  // ── Derived columns ───────────────────────────────────────────────────────
  const columns = useMemo(() => {
    const keySet = new Set();
    data.forEach(row => Object.keys(row).forEach(k => keySet.add(k)));
    const keys = [...keySet];
    const paramIdx = keys.indexOf('param');
    if (paramIdx > 0) { keys.splice(paramIdx, 1); keys.unshift('param'); }
    return keys;
  }, [data]);

  const yColumns = columns.filter(c => c !== 'param');

  const isSectionHeader = (row) =>
    row.param && yColumns.every(c => !row[c] || row[c] === '');

  const isEmpty = (row) => !row.param || row.param === '';

  const visibleRows = data.filter(row => !isEmpty(row));

  const [dropOpen, setDropOpen] = useState(false);
  const dropRef = useRef(null);

  useEffect(() => {
    if (!dropOpen) return;
    const onOutside = (e) => { if (dropRef.current && !dropRef.current.contains(e.target)) setDropOpen(false); };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [dropOpen]);

  // ── Downloads ─────────────────────────────────────────────────────────────
  const downloadPDF = useCallback(async () => {
    // Loaded on demand -- jsPDF/xlsx are large and only needed when a download is clicked.
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(11);
    doc.setTextColor(20, 77, 53);
    doc.text(t('graph.report.pdfTitle'), 40, 36);

    const head = [['#', t('graph.report.parameter'), ...yColumns]];
    const body = visibleRows.map((row, i) => {
      if (isSectionHeader(row)) {
        return [{ content: `${i + 1}`, styles: { fillColor: [220, 245, 230], textColor: [20, 77, 53], fontStyle: 'bold' } },
                { content: row.param, colSpan: yColumns.length + 1, styles: { fillColor: [220, 245, 230], textColor: [20, 77, 53], fontStyle: 'bold' } }];
      }
      return [i + 1, row.param ?? '', ...yColumns.map(c => row[c] ?? '')];
    });

    autoTable(doc, {
      head,
      body,
      startY: 50,
      styles: { fontSize: 9, cellPadding: 4, font: 'helvetica' },
      headStyles: { fillColor: [26, 58, 46], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
      alternateRowStyles: { fillColor: [247, 253, 249] },
      columnStyles: { 0: { halign: 'center', cellWidth: 28 }, 1: { halign: 'left', cellWidth: 140 } },
      theme: 'grid',
    });

    doc.save('report.pdf');
  }, [visibleRows, yColumns]);

  const downloadExcel = useCallback(async () => {
    const XLSX = await import('xlsx');
    const wsData = [
      ['#', t('graph.report.parameter'), ...yColumns],
      ...visibleRows.map((row, i) => [i + 1, row.param ?? '', ...yColumns.map(c => row[c] ?? '')]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 5 }, { wch: 30 }, ...yColumns.map(() => ({ wch: 18 }))];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, 'report.xlsx');
  }, [visibleRows, yColumns]);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', fontFamily: 'Inter, system-ui, sans-serif', fontSize: 13, background: '#fff' }}>

      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 16px', borderBottom: '1px solid #d4eddd', background: '#fff', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#2F8F6A' }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: '#144d35', letterSpacing: '0.01em' }}>{t('graph.report.title')}</span>
          <span style={{ fontSize: 11, color: '#a3c4b5', marginLeft: 2 }}>{t('graph.report.rowsCount', { count: visibleRows.length })}</span>
        </div>

        {/* Dropdown */}
        <div ref={dropRef} style={{ position: 'relative' }}>
          <button
            onClick={() => setDropOpen(o => !o)}
            style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '6px 14px 6px 12px', borderRadius: 20,
              background: '#fff',
              color: '#144d35', border: '1.5px solid #c5e8d5',
              fontSize: 12, fontWeight: 600, cursor: 'pointer',
              boxShadow: dropOpen ? '0 0 0 3px rgba(47,143,106,0.12)' : '0 1px 3px rgba(0,0,0,0.06)',
              transition: 'box-shadow 0.15s, border-color 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#2F8F6A'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(47,143,106,0.12)'; }}
            onMouseLeave={e => { if (!dropOpen) { e.currentTarget.style.borderColor = '#c5e8d5'; e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)'; } }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#2F8F6A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            {t('graph.report.export')}
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#2F8F6A" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" style={{ transform: dropOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}><polyline points="6 9 12 15 18 9"/></svg>
          </button>

          {dropOpen && (
            <div style={{
              position: 'absolute', right: 0, top: 'calc(100% + 8px)',
              background: '#fff', borderRadius: 14,
              border: '1px solid #e6f4ee',
              boxShadow: '0 16px 40px rgba(26,58,46,0.14), 0 2px 8px rgba(0,0,0,0.06)',
              minWidth: 200, zIndex: 200,
              padding: '6px',
            }}>
              <div style={{ padding: '4px 10px 8px', fontSize: 10, fontWeight: 700, color: '#a3c4b5', letterSpacing: '0.1em', textTransform: 'uppercase' }}>{t('graph.report.saveAs')}</div>
              {[{
                label: t('graph.report.excelSpreadsheet'),
                ext: '.xlsx',
                onClick: () => { downloadExcel(); setDropOpen(false); },
                bg: '#e8f5e9',
                iconColor: '#2F8F6A',
                icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/></svg>,
              }, {
                label: t('graph.report.pdfDocument'),
                ext: '.pdf',
                onClick: () => { downloadPDF(); setDropOpen(false); },
                bg: '#e8f0ee',
                iconColor: '#1a3a2e',
                icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="15" y2="17"/></svg>,
              }].map(item => (
                <button
                  key={item.ext}
                  onClick={item.onClick}
                  style={{ display: 'flex', alignItems: 'center', gap: 11, width: '100%', padding: '9px 10px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', borderRadius: 9, transition: 'background 0.1s' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f4faf7'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: item.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: item.iconColor, flexShrink: 0 }}>
                    {item.icon}
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#0f2d22', flex: 1 }}>{item.label}</span>
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#c5e8d5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              ))}
              <div style={{ height: 6 }} />
            </div>
          )}
        </div>
      </div>

      <div style={{ overflowX: 'auto', overflowY: 'auto', flex: 1 }}>
        <table style={{ borderCollapse: 'collapse', minWidth: '100%', tableLayout: 'auto' }}>
          <thead>
            <tr style={{ background: '#1a3a2e', position: 'sticky', top: 0, zIndex: 10 }}>
              <th style={{ ...thBase, width: 36, minWidth: 36, maxWidth: 36, color: '#9ca3af', fontWeight: 400, fontSize: 11 }}>#</th>
              <th style={{ ...thBase, textAlign: 'left', minWidth: 180, color: '#ffffff' }}>{t('graph.report.parameter')}</th>
              {yColumns.map(col => (
                <th key={col} style={{ ...thBase, textAlign: 'center' }}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, i) => {
              const rowNum = i + 1;

              if (isSectionHeader(row)) {
                return (
                  <tr key={i} style={{ background: '#f0faf5' }}>
                    <td style={rowNumCell}>{rowNum}</td>
                    <td
                      colSpan={yColumns.length + 1}
                      style={{
                        padding: '7px 14px 7px 12px',
                        fontWeight: 700,
                        color: '#144d35',
                        fontSize: 11,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        borderTop: '1px solid #c5e8d5',
                        borderBottom: '1px solid #c5e8d5',
                        borderLeft: '3px solid #2F8F6A',
                      }}
                    >
                      {row.param}
                    </td>
                  </tr>
                );
              }

              const isEven = i % 2 === 0;
              return (
                <tr
                  key={i}
                  style={{ borderBottom: '1px solid #f1f5f9', background: isEven ? '#fff' : '#f7fdf9' }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#e8f5e9'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = isEven ? '#fff' : '#f7fdf9'; }}
                >
                  <td style={rowNumCell}>{rowNum}</td>
                  <td style={tdParamStyle}>{row.param}</td>
                  {yColumns.map(col => (
                    <td key={col} style={tdValueStyle}>{row[col] ?? ''}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const thBase = {
  padding: '9px 14px',
  fontWeight: 600,
  color: '#ffffff',
  fontSize: 11,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  borderBottom: '1px solid #0f2d22',
  borderRight: '1px solid #0f2d22',
  whiteSpace: 'nowrap',
  background: '#1a3a2e',
};

const rowNumCell = {
  width: 36, minWidth: 36, maxWidth: 36,
  textAlign: 'center',
  fontSize: 11,
  color: '#6b9e8a',
  fontWeight: 400,
  background: '#f4faf7',
  borderRight: '1px solid #d4eddd',
  padding: '6px 4px',
};

const tdParamStyle = {
  padding: '6px 14px',
  color: '#144d35',
  fontWeight: 600,
  textAlign: 'left',
  borderRight: '1px solid #d4eddd',
  whiteSpace: 'nowrap',
  minWidth: 180,
};

const tdValueStyle = {
  padding: '6px 14px',
  color: '#1a2e25',
  textAlign: 'center',
  fontFamily: '"JetBrains Mono", "Fira Code", "Menlo", monospace',
  fontSize: 12,
  fontVariantNumeric: 'tabular-nums',
  borderRight: '1px solid #ecf7f0',
  minWidth: 120,
};

const btnStyle = (bg) => ({
  display: 'flex', alignItems: 'center', gap: 5,
  padding: '4px 12px', borderRadius: 6,
  background: bg, color: '#fff',
  border: 'none', fontSize: 11, fontWeight: 600,
  cursor: 'pointer', transition: 'background 0.15s',
  letterSpacing: '0.02em',
});
