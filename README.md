# THE LAST BLOOM — an SCC production

A first-person 3D adventure for the **Start Coding Club (SCC)**. You wake in a frozen valley called Elaria with no tools and no knowledge. By restoring the forgotten *Living System* you move the same world from Winter through Spring, Summer and Autumn to a final Bloom. Each season teaches part of the path from beginner to builder.

No music, no characters. The world tells the story through notes, machines, sound and the changing landscape.

## Run it

```bash
npm install
npm run dev        # local development at http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the build locally
```

**Deploy to Vercel:** import the repo and pick the *Vite* preset (build command `npm run build`, output `dist`). No server or environment variables are needed. The build uses relative paths, so any static host also works.

Desktop browser with keyboard and mouse. Recent Chrome, Edge or Firefox with hardware acceleration on. Headphones recommended.

## Controls

| Action | Keys |
|---|---|
| Look | Mouse (click to capture; falls back to drag-to-look if pointer lock is blocked) |
| Move / Sprint / Jump / Crouch | WASD · Shift (or *Always run* in Settings) · Space · C or Ctrl |
| Interact (hold when prompted) | E |
| Field Scanner | Q |
| Equipment | 1–4, 0 to holster |
| Hint (press again for the solution) | H |
| Field Journal | J or Tab |
| Inspect a picked-up object | move mouse to rotate · E take · X put back |
| Pause / settings | Esc |

## The journey

| Season | Place | Challenge | Concepts | What changes in the world |
|---|---|---|---|---|
| Winter | Field Station + generator shed | Find the scanner, dig out the buried fuse, run the G-1 startup procedure. It includes an **IF pressure is red → vent** step | Input/output, sequences, conditions, debugging | Station lights come on, heated conduit steams, river ice cracks and melts, drawbridge lowers, snow recedes |
| Spring | Terrace weirs | Sort five weir gates using **only neighbour swaps**. *Test Flow* reports the first failing index. One crank is jammed (repair tool) | Arrays, indices, loops, bubble sort, inversions, test-driven fixes | Water cascades, meadows and blossoms grow, waterfall returns |
| Summer | Relay Hub + 3 towers | Repair the towers (signal detector guides you) and patch each cable into the right subnet port (`/16` vs `/24`, longest prefix) | IPv4 addressing, subnet masks, routing, records & primary keys, objects | Tower beacons, signal links across the valley |
| Autumn | The Core (in the starting valley) | Boot 6 modules in dependency order. Spot the unsigned `UPDATE-7` against the manifest and quarantine it. Run the integration test | Dependency graphs / topological order, cybersecurity (integrity, trust), AI needs data, integration testing | The Core wakes and **The Last Bloom** opens. The valley turns into its restored final state |

Every mistake is recorded in the journal's **Logbook** with an exact explanation, and the run's ending counts them. The ending shows the valley **as you entered it next to the valley you restored**, both shot from the same vantage point.

## Architecture

Plain **Three.js (r170) + Vite** with independent modules. I chose this over React Three Fiber and Rapier: the game needs custom shaders, a lightweight capsule-vs-heightfield/AABB controller and tight frame control, and a component tree or WASM physics engine adds nothing there.

```
src/
  core/        store (state, events, save/load), input (pointer lock + fallback), noise, procedural textures
  world/       terrain (heightfield + snow/melt shader), atmosphere (sky, sun, fog, far ranges),
               water (river, ice, waterfall), vegetation (chunked instanced trees/rocks),
               groundcover (GPU grass + flowers), weather (snow/petals/leaves/rain), seasons (keyframes),
               structures + builder (station, shed, bridge, ruins, signposts, colliders), fx (particles)
  player/      player controller (walk/sprint/jump/crouch/swim/ice), viewmodel (hands + tools, own render pass)
  interaction/ raycast interaction (tap & hold), inspect mode
  puzzles/     winter, spring, summer, autumn (each owns its geometry, logic, feedback, persistence)
  audio/       procedural Web Audio ambience & SFX — no music
  ui/          menu, HUD, compass, journal, notes, settings, pause, finale
  content/     research notes (lore + in-world manuals)
public/brand/  SCC logo assets extracted from the official brand identity
```

- **One world, re-parameterised:** `seasons.js` holds keyframes. Snow melts in patches first, then ice breaks, then plants grow, so transitions play as a sequence rather than a colour filter.
- **Performance:** instanced vegetation split into spatial chunks (frustum culled), GPU-wrapped grass sampling a half-float height/mask texture, a shadow frustum that follows the player, and a quality preset (High/Medium/Low) for pixel ratio, shadows and densities.
- **Persistence:** progress auto-saves to `localStorage` (tools, notes, puzzle state, season, position). *Continue* rebuilds the world in its saved state.
- **Brand:** official SCC logo (unaltered, extracted from the brand PDF), palette `#6b0acb #d517db #0310ff #fff #000`, Montserrat. Used on the title, loading screen, station sign, journal, tools and finale.

## Status and known limits

Fully implemented and tested end-to-end in headless Chrome, with no console errors: all four puzzles including every failure path, the season transitions, save/continue and the finale.

Not in this version: caves/underground tunnels, climbing, and real-time positional reverb. Swimming is basic (buoyant, slow). Databases and OOP are touched through the tower records/objects and notes rather than a dedicated puzzle. A Database/OOP challenge is the natural next addition.
