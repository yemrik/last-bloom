import * as THREE from 'three';
import { state } from '../core/store.js';
import { SITES } from '../world/layout.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const DEPS = { POWER: [], WATER: ['POWER'], NETWORK: ['POWER'], SENSORS: ['NETWORK'], DATABASE: ['POWER', 'NETWORK'], 'AI MODEL': ['SENSORS', 'DATABASE'] };

// Current goal for the player: short title, two escalating hints, and where it is.
// Hint 1 nudges; hint 2 tells you exactly what to do.
export function currentGoal(g) {
  const P = state.puzzles, pz = g.puzzles, pos = g.player.pos;
  switch (state.stage) {
    case 0: {
      const W = P.winter || {};
      if (!state.tools.scanner) return { id: 'w1', title: 'Search the research station', pos: V(SITES.station.x, SITES.station.z),
        hints: ['The wooden cabin with the SCC sign, just ahead on the left. Go inside.', 'Pick up the Field Scanner from the desk inside the cabin (look at it and press E, then E again to take it).'] };
      if (!W.fuseFound) return { id: 'w2', title: 'Find the missing fuse', pos: pz.winter.mound.position.clone(),
        hints: ['The panel note says the fuse went up to pole P-3 — west of the generator shed. Follow the beacon.', 'Stand near pole P-3 and press Q to scan. A mound glows blue: look at it and press E to dig the fuse out.'] };
      if (!W.fuseIn) return { id: 'w3', title: 'Power up the generator panel', pos: V(SITES.shed.x, SITES.shed.z),
        hints: ['The generator shed is just south of the station, open on its east side.', 'Look at the empty fuse slot at the top-right of the panel and press E.'] };
      return { id: 'w4', title: 'Start the heat exchanger', pos: V(SITES.shed.x, SITES.shed.z),
        hints: ['Read the procedure pinned next to the panel. Run the steps in order and watch the gauge before the last one.', 'FUEL VALVE → IGNITION → the needle goes red, so pull PRESSURE VENT and wait for green → CIRC. PUMP. After a fault, wait two seconds for the reset and start again.'] };
    }
    case 1: {
      const S = P.spring || {};
      const site = V(SITES.sluice.x, SITES.sluice.z);
      if (!state.tools.repair) return { id: 's1', title: 'Reach the weirs across the river', pos: site,
        hints: ['Cross the lowered bridge and follow the wooden signs to WEIRS.', 'At the stone channel, open the toolbox next to the inlet and take the Repair Tool.'] };
      if (!S.repaired) return { id: 's2', title: 'Repair the jammed crank', pos: site,
        hints: ['One of the four cranks is rusted brown.', 'Hold E on the rusty crank between gates [2] and [3] until the ring fills.'] };
      const h = S.h || [];
      let i = -1; for (let k = 0; k < h.length - 1; k++) if (h[k] < h[k + 1]) { i = k; break; }
      if (i < 0) return { id: 's4', title: 'Test the water flow', pos: site, hints: ['The gates are in order. Run the test!', 'Pull the blue TEST FLOW lever at the inlet end.'] };
      return { id: 's3', title: 'Sort the gates so water can flow', pos: site,
        hints: ['Gates must go from HIGHEST to LOWEST along the flow (h[i] > h[i+1]). Each crank swaps two neighbours. The screen shows the array.', `Next useful swap: crank between [${i}] and [${i + 1}] (${h[i]} < ${h[i + 1]}). Repeat until the array reads [5, 4, 3, 2, 1], then pull TEST FLOW.`] };
    }
    case 2: {
      const U = P.summer || {};
      const hub = V(SITES.hub.x, SITES.hub.z);
      if (!state.tools.detector) return { id: 'u1', title: 'Find the Relay Hub', pos: hub,
        hints: ['North of the weirs — follow the RELAY HUB signs to a stone building.', 'Take the Signal Detector from the table inside the hub.'] };
      const dead = SITES.towers.filter(t => !(U.repaired || {})[t.id]);
      if (dead.length) {
        const n = pz.summer.nearestDead(pos);
        return { id: 'u2', title: `Repair the relay towers (${3 - dead.length}/3)`, pos: V(n.T.t.x, n.T.t.z),
          hints: ['Hold the Signal Detector (key 3). Its arrow points to the nearest dead tower on a hill; it chirps faster as you get close.', `Go to ${n.T.t.name} and hold E on the grey cabinet at the base of the tower.`] };
      }
      return { id: 'u3', title: 'Patch each tower into its subnet', pos: hub,
        hints: ['Take a cable from the left of the panel and plug it into a port. /24 means the first 3 numbers must match, /16 only the first 2. If all ports are full, plugging into a used port swaps the cables.', 'North Ridge (10.20.4.77) → PORT B · East Spur (10.20.9.3) → PORT A · West Fell (192.168.7.130) → PORT C.'] };
    }
    case 3: {
      const A = P.autumn || { running: {}, quarantined: {} };
      const core = V(SITES.core.x, SITES.core.z);
      if (!state.tools.terminal) return { id: 'a1', title: 'Return to the Core', pos: core,
        hints: ['The round stone platform with bronze rings, near where your journey began.', 'Read the manifest on the wooden lectern at the Core and take the Portable Terminal beside it.'] };
      if (!A.quarantined['UPDATE-7']) return { id: 'a2', title: 'Find the untrusted module', pos: core,
        hints: ['Compare each module\'s signature (press Q to scan, or hold the terminal with 4) with the manifest.', 'UPDATE-7 is not on the manifest. Pull the red QUARANTINE lever on its pedestal — and never boot it.'] };
      const next = Object.keys(DEPS).find(m => !A.running[m] && DEPS[m].every(d => A.running[d]));
      if (next) return { id: 'a3', title: 'Boot the modules in dependency order', pos: core,
        hints: ['A module only starts when everything it depends on is already running. The manifest lists the dependencies.', `Boot ${next} next (green button on its pedestal). Full order: POWER → WATER → NETWORK → SENSORS → DATABASE → AI MODEL.`] };
      return { id: 'a4', title: 'Run the integration test', pos: core,
        hints: ['Everything is running and the intruder is contained.', 'Press the magenta button on the bronze console just south of the Core.'] };
    }
    default: return { id: 'end', title: 'Explore the restored valley', pos: null, hints: ['There is nothing left to fix. Walk back through the places you restored.', 'Visit the waterfall in the north — and the station where it all started.'] };
  }
}

// A soft light pillar marking the current goal, visible from far away.
export function makeBeacon(scene) {
  const geo = new THREE.CylinderGeometry(0.7, 1.4, 70, 20, 1, true); geo.translate(0, 35, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; uniform float uA; varying vec2 vUv;
      void main(){ float f = pow(1.0 - vUv.y, 1.6) * (0.75 + 0.25*sin(uTime*2.0 - vUv.y*20.0));
        vec3 c = mix(vec3(0.84,0.09,0.86), vec3(0.42,0.04,0.8), vUv.y);
        gl_FragColor = vec4(c * f * uA, 1.0); }`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 5;
  scene.add(m);
  return m;
}
