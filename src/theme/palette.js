// SciSketch Palette v2 (27 Sep 2026): the single source of truth for editor colour swatches.
// Values are copied from 01-scisketch/SciSketch/03_Design_References/Style_Guide/SciSketch_Palette_v2.html.
// The palette only grows: never change an existing hex, only append families or steps.
// `key` and `step` double as i18n suffixes (palette.family.<key>, palette.step.<step>).
export const PALETTE_V2 = [
  { key: 'red', steps: [{ step: 'tint', hex: '#FEF0EE' }, { step: 'light', hex: '#FED4CF' }, { step: 'soft', hex: '#FFABA2' }, { step: 'base', hex: '#FC5852' }, { step: 'shade', hex: '#CC3333' }, { step: 'deep', hex: '#901117' }] },
  { key: 'orange', steps: [{ step: 'tint', hex: '#FFF0E8' }, { step: 'light', hex: '#FFD6BF' }, { step: 'soft', hex: '#FEAF7F' }, { step: 'base', hex: '#E87319' }, { step: 'shade', hex: '#B75300' }, { step: 'deep', hex: '#7D3501' }] },
  { key: 'yellow', steps: [{ step: 'tint', hex: '#FDF4D0' }, { step: 'light', hex: '#F3E097' }, { step: 'soft', hex: '#E1C244' }, { step: 'base', hex: '#BE9007' }, { step: 'shade', hex: '#9B6900' }, { step: 'deep', hex: '#6E4102' }] },
  { key: 'brown', steps: [{ step: 'tint', hex: '#FEF1E7' }, { step: 'light', hex: '#F4DAC7' }, { step: 'soft', hex: '#E2BC9E' }, { step: 'base', hex: '#BA8E6D' }, { step: 'shade', hex: '#936A4E' }, { step: 'deep', hex: '#65452F' }] },
  { key: 'green', steps: [{ step: 'tint', hex: '#DBFEE6' }, { step: 'light', hex: '#ACF3C6' }, { step: 'soft', hex: '#6AE09C' }, { step: 'base', hex: '#05B56C' }, { step: 'shade', hex: '#018B51' }, { step: 'deep', hex: '#005D34' }] },
  { key: 'teal', steps: [{ step: 'tint', hex: '#DBFBF9' }, { step: 'light', hex: '#ACEEEB' }, { step: 'soft', hex: '#6AD9D5' }, { step: 'base', hex: '#06AEAB' }, { step: 'shade', hex: '#018683' }, { step: 'deep', hex: '#005957' }] },
  { key: 'blue', steps: [{ step: 'tint', hex: '#ECF5FE' }, { step: 'light', hex: '#C9E3FE' }, { step: 'soft', hex: '#95C9FF' }, { step: 'base', hex: '#449DF0' }, { step: 'shade', hex: '#2077C4' }, { step: 'deep', hex: '#014F8A' }] },
  { key: 'purple', steps: [{ step: 'tint', hex: '#F5F1FE' }, { step: 'light', hex: '#E5D8FF' }, { step: 'soft', hex: '#CEB5FE' }, { step: 'base', hex: '#A97CF0' }, { step: 'shade', hex: '#8459C4' }, { step: 'deep', hex: '#5A368B' }] },
  { key: 'pink', steps: [{ step: 'tint', hex: '#FEEFF5' }, { step: 'light', hex: '#FFD1E5' }, { step: 'soft', hex: '#FFA3CF' }, { step: 'base', hex: '#DF6AA6' }, { step: 'shade', hex: '#B34881' }, { step: 'deep', hex: '#7D2857' }] },
  { key: 'neutral', steps: [{ step: 'tint', hex: '#F1F4F7' }, { step: 'light', hex: '#DBE0E6' }, { step: 'soft', hex: '#BEC5CE' }, { step: 'base', hex: '#9199A4' }, { step: 'shade', hex: '#6E757F' }, { step: 'deep', hex: '#484E55' }] },
  { key: 'skin', steps: [{ step: 'skin1', hex: '#F0D9C7' }, { step: 'skin2', hex: '#E0BCA2' }, { step: 'skin3', hex: '#CB9879' }, { step: 'skin4', hex: '#AE785A' }, { step: 'skin5', hex: '#84573F' }, { step: 'skin6', hex: '#5B3929' }] },
];
