# M3 Competition xDrive, taken apart

An interactive 3D BMW M3 Competition Sedan with M xDrive (G80). Open it, explode it into 92 parts, learn how the engine works from the inside, then launch it, brake it and drive it.

**Live: https://poneill1989.github.io/m3-atlas/**

![The car in the showroom](og.jpg)

| Module | What it does |
|---|---|
| Showroom | Eight paints, opening doors, hood and trunk |
| Anatomy | Exploded view, x-ray, and notes on every part |
| S58 engine | A running engine in 34 parts, with ten step-by-step lessons (timing chain, VANOS, VALVETRONIC, turbos, oil and more), cutaway and exploded views, and notes on every part |
| xDrive | Torque split by mode, surface, throttle and cornering load |
| Launch | Quarter mile with 4WD or 2WD on dry, damp or snow |
| Wind tunnel | Smoke lines, surface pressure and drag force |
| Brakes | Disc temperature over repeated stops, steel or ceramic |
| Drive | Proving ground with cones, skidpad, oval, drift scoring and three stability-control settings |

## Running it

It is a static site with no build step:

```bash
python3 -m http.server 4173
```

## What is real and what is modelled

Dimensions, gearing, tyre and brake sizes, weight, torque and drag coefficient come from BMW's published figures. The bodywork is generated in code: its surfaces, panel gaps and lamps were matched by hand to photographs of a 2021 G80 M3 Competition, with the headlights redrawn from photographs of 2025 facelift cars, and no downloaded 3D model is used. Small details still differ from the real car, and hidden parts such as the driveline are simplified.

In the engine, bore, stroke, compression ratio, power and torque are published figures, and the rod length comes from an S58 engine builder. The firing order is the usual one for an inline-six. Tooth counts, cam timing, the VANOS range, the VALVETRONIC linkage, cylinder pressures and the shapes between published dimensions are estimates chosen so that the mechanism works: the chain closes exactly, the valves clear the pistons, and every moving part follows from the crank angle.

Engine, turbo, brake and tyre sounds are synthesised live in the browser. No recordings are used.

Frontal area, tyre grip, brake thermal mass, the xDrive control map and the airflow are estimates or simplified models.

## Credits

[three.js](https://threejs.org) (MIT) and the Barlow typefaces (OFL) are vendored with their licences. This is an unofficial fan project and is not affiliated with BMW. BMW, M3 and xDrive are trademarks of BMW AG.
