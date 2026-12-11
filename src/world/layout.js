// World layout of ELARIA: river course, key sites and old pathways.
export function riverX(z) { return 18 * Math.sin(z * 0.012) + 8 * Math.sin(z * 0.031 + 1.0); }
export function riverY(z) { return 2 - z * 0.03; } // water surface; river flows south (+z)
export const RIVER_HALF = 9;           // half width of the water channel
export const RIVER_NORTH = -184;       // river starts at the waterfall pool

const rx = riverX;
export const SITES = {
  spawn:   { x: rx(168) - 16, z: 168, yaw: 0 },
  station: { x: rx(128) - 40, z: 128, r: 16 },
  shed:    { x: rx(128) - 40, z: 141, r: 0 },
  core:    { x: rx(60) - 36,  z: 60,  r: 17 },
  bridge:  { x: rx(96),       z: 96 },
  sluice:  { x: rx(4) + 40,   z: 4,   r: 16 },
  hub:     { x: rx(-78) + 44, z: -78, r: 14 },
  waterfall: { x: rx(-187), z: -187 },
  towers: [
    { id: 'N', name: 'NORTH RIDGE', x: rx(-150) - 52, z: -150, ip: '10.20.4.77' },
    { id: 'E', name: 'EAST SPUR',   x: 128,          z: -36,  ip: '10.20.9.3' },
    { id: 'W', name: 'WEST FELL',   x: -122,         z: -60,  ip: '192.168.7.130' },
  ],
};

// Old trails linking the sites (segments). Used by terrain shading + vegetation clearing.
function P(s) { return [s.x, s.z]; }
export const PATHS = [
  [P(SITES.spawn), P(SITES.station)],
  [P(SITES.station), P(SITES.shed)],
  [P(SITES.station), [rx(96) - 14, 96]],
  [[rx(96) - 14, 96], P(SITES.core)],
  [[rx(96) + 14, 96], [rx(50) + 30, 50]],
  [[rx(50) + 30, 50], P(SITES.sluice)],
  [P(SITES.sluice), [rx(-40) + 40, -40]],
  [[rx(-40) + 40, -40], P(SITES.hub)],
  [P(SITES.hub), [SITES.towers[1].x - 10, SITES.towers[1].z + 6]],
  [P(SITES.hub), [SITES.towers[0].x + 10, SITES.towers[0].z + 8]],
  [P(SITES.core), [SITES.towers[2].x + 12, SITES.towers[2].z + 10]],
];

export function distToSegment(px, pz, a, b) {
  const vx = b[0] - a[0], vz = b[1] - a[1];
  const wx = px - a[0], wz = pz - a[1];
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz)));
  const dx = px - (a[0] + vx * t), dz = pz - (a[1] + vz * t);
  return Math.sqrt(dx * dx + dz * dz);
}
export function distToPath(x, z) {
  let d = 1e9;
  for (const s of PATHS) d = Math.min(d, distToSegment(x, z, s[0], s[1]));
  return d;
}
