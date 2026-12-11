// Season keyframes. Index: 0 Winter, 1 Spring, 2 Summer, 3 Autumn, 4 Bloom (restored valley).
// The same world is re-parameterised continuously as `seasonT` moves between keys.
const K = {
  snow:       [1.0, 0.0, 0.0, 0.0, 0.0],
  ice:        [1.0, 0.0, 0.0, 0.0, 0.0],
  wet:        [0.0, 0.8, 0.2, 0.6, 0.3],
  grass:      [0.0, 0.75, 1.0, 0.85, 1.0],
  flowers:    [0.0, 0.75, 1.0, 0.25, 1.0],
  leafScale:  [0.0, 0.85, 1.0, 0.92, 1.0],
  leafDrop:   [0.0, 0.0, 0.0, 0.25, 0.0],
  fall:       [0.0, 0.0, 0.0, 1.0, 0.0],
  waterfall:  [0.0, 0.45, 1.0, 0.9, 1.0],
  sunElev:    [9, 32, 52, 11, 24],
  sunAz:      [205, 160, 175, 238, 215],
  sunI:       [1.7, 2.7, 3.1, 2.4, 2.8],
  hemiI:      [1.25, 1.35, 1.35, 1.25, 1.4],
  turbidity:  [11, 4, 2.4, 7.5, 4.5],
  rayleigh:   [0.9, 1.4, 1.9, 2.8, 2.2],
  fogD:       [0.0125, 0.0048, 0.0032, 0.0072, 0.0036],
  farSnow:    [40, 150, 210, 170, 170],
  exposure:   [0.82, 0.9, 0.92, 0.9, 0.95],
  snowFx:     [1.0, 0.0, 0.0, 0.0, 0.0],
  petalFx:    [0.0, 0.45, 0.15, 0.0, 0.8],
  leafFx:     [0.0, 0.0, 0.05, 0.9, 0.05],
  wind:       [0.55, 0.22, 0.14, 0.42, 0.16],
  birds:      [0.0, 0.85, 1.0, 0.35, 1.0],
  insects:    [0.0, 0.2, 0.7, 0.1, 0.45],
  sway:       [0.6, 0.35, 0.3, 0.75, 0.3],
};
const C = {
  grassCol:   [[0.36, 0.33, 0.24], [0.33, 0.55, 0.17], [0.21, 0.43, 0.12], [0.58, 0.46, 0.18], [0.27, 0.52, 0.16]],
  dryCol:     [[0.42, 0.37, 0.27], [0.42, 0.55, 0.22], [0.45, 0.48, 0.2], [0.62, 0.36, 0.14], [0.4, 0.55, 0.2]],
  leafA:      [[0.3, 0.3, 0.28], [0.48, 0.72, 0.26], [0.17, 0.4, 0.11], [0.88, 0.45, 0.08], [0.24, 0.5, 0.16]],
  leafB:      [[0.3, 0.3, 0.28], [0.95, 0.82, 0.9], [0.25, 0.5, 0.15], [0.75, 0.2, 0.06], [0.82, 0.32, 0.86]],
  conifer:    [[0.13, 0.2, 0.15], [0.14, 0.27, 0.14], [0.11, 0.25, 0.11], [0.15, 0.24, 0.12], [0.13, 0.27, 0.13]],
  sunCol:     [[0.82, 0.88, 1.0], [1.0, 0.96, 0.88], [1.0, 0.97, 0.9], [1.0, 0.68, 0.38], [1.0, 0.86, 0.72]],
  hemiSky:    [[0.62, 0.7, 0.85], [0.6, 0.72, 0.9], [0.55, 0.7, 0.95], [0.75, 0.6, 0.5], [0.7, 0.68, 0.85]],
  hemiGround: [[0.55, 0.55, 0.58], [0.28, 0.3, 0.2], [0.24, 0.28, 0.16], [0.35, 0.25, 0.15], [0.3, 0.3, 0.22]],
  fogCol:     [[0.71, 0.76, 0.83], [0.7, 0.8, 0.9], [0.68, 0.8, 0.95], [0.86, 0.62, 0.42], [0.88, 0.78, 0.8]],
  water:      [[0.5, 0.6, 0.65], [0.16, 0.3, 0.3], [0.08, 0.26, 0.3], [0.17, 0.22, 0.2], [0.08, 0.24, 0.3]],
};

function key(arr, t) {
  const i = Math.max(0, Math.min(arr.length - 2, Math.floor(t)));
  const f = Math.max(0, Math.min(1, t - i));
  const s = f * f * (3 - 2 * f);
  return arr[i] + (arr[i + 1] - arr[i]) * s;
}
function keyC(arr, t) {
  const i = Math.max(0, Math.min(arr.length - 2, Math.floor(t)));
  const f = Math.max(0, Math.min(1, t - i));
  const s = f * f * (3 - 2 * f);
  return [0, 1, 2].map(k => arr[i][k] + (arr[i + 1][k] - arr[i][k]) * s);
}

export function seasonParams(t) {
  const P = { t };
  for (const k in K) P[k] = key(K[k], t);
  for (const k in C) P[k] = keyC(C[k], t);
  // Sun slightly lower at the start of a transition for drama.
  return P;
}

// Per-system staged progress within a transition: snow melts first, ice cracks,
// then water flows, then plants grow (so the change reads as a sequence, not a fade).
export function stagedT(t, delay) {
  const i = Math.floor(t), f = t - i;
  if (f <= 0) return t;
  return i + Math.max(0, Math.min(1, (f - delay) / (1 - Math.min(0.9, delay))));
}
