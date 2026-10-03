// Run with: npm run test:unit   (Node's built-in test runner; no extra dependency)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDataFilters,
  buildChartRequestForGraph,
  buildGraphPayload,
  canRebuildGraph,
  chartSlugFromEndpoint,
  mapGraphFromEditContext,
  sanitizeGraphData,
  styleFromOverrides,
} from './graphChartRequest.js';

const ctx = (over = {}) => ({
  graph: { id: 'g1', name: 'Dose response', type: 'bar', image_url: '/api/s3/download/f', dataset_id: 'd1', filters: [], ...over.graph },
  config: { x_axis: 'dose', y_axes: ['response'], grouping: '', category: '', value: '', data_layout: 'long', style_overrides: {}, ...over.config },
  sub_dataset: { id: 'sd1', name: 'SubData 1', file_path: 'f2', table_format: 'xy' },
});

const rows = [
  { dose: 'A', response: 1 },
  { dose: 'B', response: 2 },
  { dose: 'C', response: 3 },
];

test('mapGraphFromEditContext maps the server shape to the page shape', () => {
  const g = mapGraphFromEditContext(ctx({ config: { y_axes: ['r1', 'r2'], grouping: 'g' } }));
  assert.equal(g.config.xAxis, 'dose');
  assert.equal(g.config.yAxis, 'r1');           // singular yAxis is the first of yAxes
  assert.deepEqual(g.config.yAxes, ['r1', 'r2']);
  assert.equal(g.config.grouping, 'g');
  assert.equal(g.subdatasetId, 'sd1');
});

test('mapGraphFromEditContext parses style overrides delivered as a JSON string', () => {
  const g = mapGraphFromEditContext(ctx({ config: { style_overrides: '{"title":"T"}' } }));
  assert.equal(g.styleOverrides.title, 'T');
});

test('sanitizeGraphData drops rows with empty or placeholder values in the columns the config uses', () => {
  const data = [{ x: 'a', y: 1 }, { x: '', y: 2 }, { x: 'c', y: 'None' }, { x: 'd', y: 4 }];
  assert.deepEqual(sanitizeGraphData(data, { xAxis: 'x', yAxes: ['y'] }), [{ x: 'a', y: 1 }, { x: 'd', y: 4 }]);
});

test('applyDataFilters keeps rows whose value is among the selected values, ignores empty filters', () => {
  const data = [{ g: 'a' }, { g: 'b' }, { g: 'c' }];
  assert.deepEqual(applyDataFilters(data, [{ column: 'g', selectedValues: ['a', 'c'] }]), [{ g: 'a' }, { g: 'c' }]);
  assert.equal(applyDataFilters(data, [{ column: 'g', selectedValues: [] }]).length, 3);
  assert.equal(applyDataFilters(data, null).length, 3);
});

test('a bar graph becomes a /chart/bar request with label/value points', () => {
  const req = buildChartRequestForGraph(ctx(), rows);
  assert.equal(req.chartType, 'bar');
  assert.deepEqual(req.body.data, [{ label: 'A', value: 1 }, { label: 'B', value: 2 }, { label: 'C', value: 3 }]);
  assert.equal(req.body.title, 'Dose response');
  assert.equal(req.body.x_label, 'dose');
  assert.equal(req.body.y_label, 'response');
});

test('title and axis labels come from the style overrides when set', () => {
  const req = buildChartRequestForGraph(ctx({ config: { style_overrides: { title: 'My title', xLabel: 'Dose (mg)', yLabel: 'Resp' } } }), rows);
  assert.equal(req.body.title, 'My title');
  assert.equal(req.body.x_label, 'Dose (mg)');
  assert.equal(req.body.y_label, 'Resp');
});

test('saved filters are applied before building the request', () => {
  const req = buildChartRequestForGraph(ctx({ graph: { filters: [{ column: 'dose', operator: 'IN', selectedValues: ['A', 'C'] }] } }), rows);
  assert.deepEqual(req.body.data.map((d) => d.label), ['A', 'C']);
});

test('no rows left after filtering means no request', () => {
  assert.equal(buildChartRequestForGraph(ctx({ graph: { filters: [{ column: 'dose', selectedValues: ['Z'] }] } }), rows), null);
  assert.equal(buildChartRequestForGraph(ctx(), []), null);
  assert.equal(buildChartRequestForGraph(ctx(), null), null);
});

test('a line graph maps x as a number when numeric and keeps the chart slug', () => {
  const req = buildChartRequestForGraph(ctx({ graph: { type: 'line' } }), [{ dose: 1, response: 2 }, { dose: 2, response: 4 }]);
  assert.equal(req.chartType, 'line');
  assert.deepEqual(req.body.data.map((d) => d.x), [1, 2]);
});

test('multiple y columns become one series each', () => {
  const req = buildChartRequestForGraph(ctx({ config: { y_axes: ['r1', 'r2'] } }), [{ dose: 'A', r1: 1, r2: 2 }]);
  assert.equal(req.body.data.length, 2);
  assert.deepEqual(req.body.data.map((s) => s.name), ['r1', 'r2']);
});

test('a pie graph clears the axes and uses category and value', () => {
  const req = buildChartRequestForGraph(
    ctx({ graph: { type: 'pie' }, config: { x_axis: 'zzz', y_axes: ['zzz'], category: 'cat', value: 'v' } }),
    [{ cat: 'a', v: 1 }, { cat: 'b', v: 3 }]);
  assert.equal(req.chartType, 'pie');
  assert.deepEqual(req.body.data, [{ label: 'a', value: 1 }, { label: 'b', value: 3 }]);
  assert.equal(req.body.style.legendPosition, 'none');   // pie defaults its legend off
});

test('a box graph with one y column and no x groups by the group column', () => {
  const req = buildChartRequestForGraph(
    ctx({ graph: { type: 'box' }, config: { x_axis: '', y_axes: ['v'], grouping: 'g' } }),
    [{ g: 'a', v: 1 }, { g: 'a', v: 2 }, { g: 'b', v: 5 }]);
  assert.equal(req.chartType, 'box');
  assert.deepEqual(req.body.data, [{ label: 'a', values: [1, 2] }, { label: 'b', values: [5] }]);
});

test('every chart type the page can draw from persisted fields is re-drawable, the others are not', () => {
  const full = { xAxis: 'x', yAxis: 'y', yAxes: ['y'], grouping: '', category: 'c', value: 'v' };
  for (const type of ['bar', 'column', 'barh', 'line', 'scatter', 'mean_point', 'mean_line', 'dose_response',
    'box', 'violin', 'pie', 'donut', 'heatmap', 'well_plate', 'swarm', 'doseresponse', 'violinjitter', 'enzymekinetics', 'radar']) {
    assert.equal(canRebuildGraph(type, full), true, type);
  }
  for (const type of ['histogram', 'bubble', 'volcano', 'survival', 'ternary', 'clusteredheatmap', 'pcabiplot',
    'circos', 'sequencelogo', 'dendrogram', 'not-a-type']) {
    assert.equal(canRebuildGraph(type, { ...full, column: 'x', zAxis: 'z', fc_col: 'f', columns: ['a'] }), false, type);
  }
});

test('a type is not re-drawable when a field it needs is empty', () => {
  assert.equal(canRebuildGraph('bar', { xAxis: '', yAxes: ['y'] }), false);
  assert.equal(canRebuildGraph('bar', { xAxis: 'x', yAxes: [] }), false);
  assert.equal(canRebuildGraph('pie', { category: 'c', value: '' }), false);
});

test('chartSlugFromEndpoint extracts the chart type', () => {
  assert.equal(chartSlugFromEndpoint('/api/chart/bar/base64'), 'bar');
  assert.equal(chartSlugFromEndpoint('/api/chart/well_plate/base64'), 'well_plate');
  assert.equal(chartSlugFromEndpoint('/nope'), null);
});

test('styleFromOverrides applies the defaults the chart endpoint expects', () => {
  const s = styleFromOverrides({});
  assert.equal(s.title_fontsize, 14);
  assert.equal(s.bg_color, 'transparent');
  assert.equal(s.show_grid, true);
  assert.equal(s.legendPosition, 'best');
  assert.equal(styleFromOverrides({ showGrid: false, titleFontSize: 20 }).show_grid, false);
  assert.equal(styleFromOverrides({ titleFontSize: 20 }).title_fontsize, 20);
});

test('buildGraphPayload falls back to a bar request for an unknown graph type (page behaviour kept)', () => {
  const req = buildGraphPayload('mystery', rows, { xAxis: 'dose', yAxes: ['response'], yAxis: 'response' }, 'T', 'X', 'Y', {});
  assert.equal(req.endpoint, '/api/chart/bar/base64');
});
