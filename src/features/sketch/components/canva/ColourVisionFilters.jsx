/**
 * Colour-vision deficiency (CVD) simulation for the editor canvas.
 * View-only: the filters are applied to the Konva container's CSS `filter`, so
 * scene data, history, thumbnails and exports (which read the stage canvas
 * directly) are never affected.
 *
 * Simulation matrices are Machado, Oliveira & Fernandes (2009), severity 1.0, applied in
 * linear RGB (the default colour space for SVG filter primitives).
 *
 * "Correct" (daltonise) modes help a viewer who has the deficiency: the colour information
 * the viewer loses (original minus simulated) is moved into channels they can still tell
 * apart, so out = I + C(I - S) with S the simulation matrix. Being one 3x3 matrix it runs
 * through the same feColorMatrix path as the simulations.
 */
const SIMULATE_MODES = [
  {
    key: 'deuteranopia',
    kind: 'simulate',
    labelKey: 'colourVision.deuteranopia',
    matrix: [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881],
    ],
  },
  {
    key: 'protanopia',
    kind: 'simulate',
    labelKey: 'colourVision.protanopia',
    matrix: [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998],
    ],
  },
  {
    key: 'tritanopia',
    kind: 'simulate',
    labelKey: 'colourVision.tritanopia',
    matrix: [
      [1.255528, -0.076749, -0.178779],
      [-0.078411, 0.930809, 0.147602],
      [0.004733, 0.691367, 0.3039],
    ],
  },
];

// Where the lost information is sent. Red-green deficiencies (the usual daltonise shift):
// the red-green error goes into green and blue. Tritanopia (blue-yellow): the error goes
// into red and green.
const RED_GREEN_SHIFT = [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]];
const BLUE_YELLOW_SHIFT = [[1, 0, 0.7], [0, 1, 0.7], [0, 0, 0]];

const correctionMatrix = (sim, shift) => {
  // out = I + shift * (I - sim)
  const diff = sim.map((row, i) => row.map((v, j) => (i === j ? 1 : 0) - v));
  return sim.map((_, i) => diff[0].map((__, j) => (i === j ? 1 : 0)
    + shift[i].reduce((sum, w, k) => sum + w * diff[k][j], 0)));
};

const CORRECT_MODES = SIMULATE_MODES.map((m) => ({
  key: `correct-${m.key}`,
  kind: 'correct',
  labelKey: `colourVision.correct.${m.key}`,
  // The deficiency being corrected for, named in the badge.
  deficiencyLabelKey: m.labelKey,
  matrix: correctionMatrix(m.matrix, m.key === 'tritanopia' ? BLUE_YELLOW_SHIFT : RED_GREEN_SHIFT),
}));

export const COLOUR_VISION_MODES = [...SIMULATE_MODES, ...CORRECT_MODES];

/** Returns the CSS `filter` value for a mode key, or '' when the view is normal. */
export const colourVisionCssFilter = (modeKey) =>
  COLOUR_VISION_MODES.some((m) => m.key === modeKey) ? `url(#sk-cvd-${modeKey})` : '';

/** Hidden SVG holding one <filter> per mode; render once next to the canvas. */
export default function ColourVisionFilters() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        {COLOUR_VISION_MODES.map(({ key, matrix }) => (
          <filter key={key} id={`sk-cvd-${key}`} colorInterpolationFilters="linearRGB">
            <feColorMatrix
              type="matrix"
              values={matrix.map((row) => `${row.join(' ')} 0 0`).concat('0 0 0 1 0').join(' ')}
            />
          </filter>
        ))}
      </defs>
    </svg>
  );
}
