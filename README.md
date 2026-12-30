# M3 Competition xDrive, taken apart

An interactive 3D BMW M3 Competition Sedan with M xDrive (G80). Open it, explode it into 74 parts, look inside the engine, then launch it, brake it and drive it.

**Live: https://poneill1989.github.io/m3-atlas/**

![The car in exploded view](og.jpg)

| Module | What it does |
|---|---|
| Showroom | Eight paints, opening doors, hood and trunk |
| Anatomy | Exploded view, x-ray, and notes on every part |
| S58 engine | Running cutaway with firing order, boost and exhaust flow |
| xDrive | Torque split by mode, surface, throttle and cornering load |
| Launch | Quarter mile with 4WD or 2WD on dry, damp or snow |
| Wind tunnel | Smoke lines, surface pressure and drag force |
| Brakes | Disc temperature over repeated stops, steel or ceramic |
| Drive | Proving ground with cones, skidpad, oval and drift scoring |

## Running it

It is a static site with no build step:

```bash
python3 -m http.server 4173
```

## What is real and what is modelled

Dimensions, gearing, tyre and brake sizes, weight, torque and drag coefficient come from BMW's published figures. The car is generated in code from those dimensions, so small details differ from the real one. Frontal area, tyre grip, brake thermal mass, the xDrive control map and the airflow are estimates or simplified models.

## Credits

[three.js](https://threejs.org) (MIT) and the Barlow typefaces (OFL) are vendored with their licences. This is an unofficial fan project and is not affiliated with BMW. BMW, M3 and xDrive are trademarks of BMW AG.
