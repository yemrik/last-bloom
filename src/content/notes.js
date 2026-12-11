// Research notes left by the people who built the Living System.
// Lore is discovered, never narrated. Technical notes double as in-world manuals.
export const NOTES = {
  arrival: {
    title: 'Field log — Station 01, last entry',
    season: 'Winter',
    body: `The Living System has gone quiet. The heat exchanger stopped first, then the river froze, then everything downstream of it.

We came to Elaria to build something that tended itself: water, light, signals, all of it talking to each other. It worked for a long time.

If you are reading this, someone came back. Start small. Nothing here needs genius — only patience, order, and the willingness to be wrong a few times.

The generator shed is south of this cabin.`,
  },
  procedure: {
    title: 'G-1 Startup Procedure (pinned to the panel)',
    season: 'Winter',
    body: `HEAT EXCHANGER G-1 — run the steps in order:

1. INPUT: fuse in the slot. With no power nothing reads.
2. Open FUEL VALVE.
3. Engage IGNITION.
4. IF the gauge needle is in the RED zone:
       open PRESSURE VENT and wait for GREEN.
   ELSE:
       skip this step.
5. Start CIRCULATION PUMP.
   OUTPUT: heat to the river conduit.

Never start the pump while pressure is red.
The fuse went up to pole P-3 when the line iced over. Use the scanner if the snow has buried it.`,
  },
  scannerManual: {
    title: 'Field Scanner — quick card',
    season: 'Winter',
    body: `Hold Q (or press it to toggle) to sweep.

The scanner reads what the eye cannot: buried objects, cable runs, links between machines and the integrity signatures of System modules.

A scanner does not solve anything. It only shows you the state of the world so you can reason about it.`,
  },
  springWeirs: {
    title: 'Weir Manual — Terrace Channel',
    season: 'Spring',
    body: `The channel is an ARRAY of five weirs. Index 0 is at the inlet.

h = [2, 4, 1, 5, 3]      (gate heights, read the plates)

Water only flows on if each gate is LOWER than the one before it:
    h[i] > h[i+1]   for every i

You can only SWAP NEIGHBOURS (one crank between each pair).
That is exactly Bubble Sort:

repeat
    swapped = false
    for i = 0 to n-2:
        if h[i] < h[i+1]:
            swap(h, i, i+1)
            swapped = true
until not swapped

Pull TEST FLOW to run the water: it stops at the first index where the rule fails. That is your bug report.`,
  },
  springLore: {
    title: 'Letter, unsent',
    season: 'Spring',
    body: `The first winter I could not read a single line of the console. I copied every command into a notebook by hand and most of them were wrong.

By the thaw I could fix a weir without looking at the manual. Nobody taught me in one day. It was a thousand small things, one after another, each one changing what I could see.`,
  },
  summerNet: {
    title: 'Relay Hub — Addressing Notes',
    season: 'Summer',
    body: `Every tower has an IPv4 address: four numbers (octets), 0–255 each, 32 bits total.

A subnet like 10.20.4.0/24 means: the FIRST 24 BITS (the first three octets, 10.20.4) must match. The last octet is free: 10.20.4.0 – 10.20.4.255.

/16 means only the first two octets must match: 10.20.0.0/16 covers 10.20.0.0 – 10.20.255.255.

A /24 inside a /16 is more specific. Routers prefer the LONGEST matching prefix.

Each port accepts one cable. Repair the towers first — a dead tower has no address to read.`,
  },
  summerDB: {
    title: 'Station records (table excerpt)',
    season: 'Summer',
    body: `TOWERS
id | name         | ip             | status
---+--------------+----------------+---------
N  | North Ridge  | 10.20.4.77     | OFFLINE
E  | East Spur    | 10.20.9.3      | OFFLINE
W  | West Fell    | 192.168.7.130  | OFFLINE

'id' is the primary key: unique, never repeated. Every other table that mentions a tower stores only its id. Change the address in one place and every record stays correct.

(We modelled each tower as an object: the same class, three instances, each with its own state.)`,
  },
  autumnManifest: {
    title: 'Core Manifest — trusted modules',
    season: 'Autumn',
    body: `The Core boots modules one at a time. A module starts only if everything it DEPENDS ON is already running.

MODULE     DEPENDS ON            SIGNATURE
POWER      —                     a3f1
WATER      POWER                 7c22
NETWORK    POWER                 e910
SENSORS    NETWORK               4b8d
DATABASE   POWER, NETWORK        c05e
AI MODEL   SENSORS, DATABASE     91af

Anything whose signature is not on this list is UNTRUSTED. Do not run it — quarantine it.

When all six are running, start the INTEGRATION TEST at the Core.`,
  },
  autumnAI: {
    title: 'On the model',
    season: 'Autumn',
    body: `People kept asking if the model "thinks". It doesn't. It finds patterns in the data we give it — sensor readings, decades of records — and estimates what is likely to happen next. Rain on the north slope, flow at the weirs.

Bad data, bad predictions. No data, no predictions at all. That is why it boots last.`,
  },
  autumnLore: {
    title: 'Final entry',
    season: 'Autumn',
    body: `We left the Core sealed and the manifest on the lectern. Someone added a module we never signed. That was the end of trust, and soon after, the end of the System.

If you have come this far, you already know everything you need. Power, water, signals, data. Order, conditions, loops, addresses. Check what you run. Then let it bloom.`,
  },
};
