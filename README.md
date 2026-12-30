# M3 Competition xDrive, taken apart

An interactive 3D BMW M3 Competition Sedan with M xDrive (G80). Open it, explode it into 148 parts, learn how the engine and exhaust work from the inside, then launch it, brake it and drive it.

**Live: https://poneill1989.github.io/m3-atlas/**

![The car in the showroom](og.jpg)

| Module | What it does |
|---|---|
| Showroom | 34 paints (launch colours, BMW Individual, 50 Jahre BMW M and Frozen), opening doors, hood and trunk |
| Anatomy | Exploded view, x-ray, and notes on every part |
| S58 engine | A running engine in 44 parts, laid out after BMW's own training manual, with 18 step-by-step lessons (castings, timing chain, VANOS, VALVETRONIC, turbos, crankcase ventilation, belt drive, oil, piston cooling, coolant, the engine computer and more), cutaway and exploded views, and notes on every part |
| Cat-back | The exhaust from turbo to tailpipe in 23 parts, with nine lessons on catalysts, sensors, heat, sound, flaps and back-pressure. Complete, cutaway, exploded and on-a-lift views, a heat camera, and sound that follows the flaps |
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

The engine is rebuilt from BMW's technical training document ST1926, S58 Engine (BMW of North America, 2019), retold in original words and redrawn as our own geometry. Its layout, part names, bore, stroke, rod length, compression ratio, valve sizes, lifts and opening times, the VANOS range, the number of chain links, pressures and pump behaviour come from there. That document covers the engine in the X3 M and X4 M. Power and torque are the M3's, and the engine cover and air boxes follow photographs of the M3. Tooth counts, the lever proportions of VALVETRONIC, the main bearing caps, pulley and casting sizes, cylinder pressures, the height of the engine in the car and the routes of pipes and wires are estimates chosen so that the mechanism works: both chains close exactly, the valves clear the pistons, and every moving part follows from the crank angle.

Facts about the exhaust sensors, catalysts and flaps, and about the cooling and electronics, come from the same document. The exhaust's route, joints, boxes, flaps and hangers follow photographs and parts diagrams of the US car, with sizes fitted by eye. The inside of the rear silencer follows the principle BMW describes, not a drawing of the M3's own. Exhaust temperatures, pipe growth, pressure pulses, back-pressure and the exact point where the flaps open are estimates.

Weights and power figures in the last cat-back lesson are published by [Turner Motorsport](https://www.turnermotorsport.com/p-10583950-turner-titanium-valved-catback-exhaust-g80-m3-g82-m4/), [BimmerWorld](https://www.bimmerworld.com/Exhaust/Cat-Backs/M-Performance-Titanium-Exhaust-Kit-BMW-G8X-M3-M4.html), [BMWBLOG](https://www.bmwblog.com/2022/03/08/akrapovic-exchaust-bmw-m3-m4-g80-g82/) on Akrapovič, and [Machines With Souls](https://machineswithsouls.com/best-g80-m3-exhaust/) on AWE. Power gains are the makers' claims.

The paint list comes from [M3 Archive](https://m3archive.com/g80/colors/), [BMWBLOG](https://www.bmwblog.com/2020/09/23/g80-m3-g82-m4-bmw-individual/) and [CarPaints](https://www.carpaints.co/cars/model/variant/bmw-m3-edition-50-jahre-bmw-m-g80). Paint colours are matched by eye to photographs, not measured from paint samples.

Engine, exhaust, turbo, brake and tyre sounds are synthesised live in the browser. No recordings are used.

Frontal area, tyre grip, brake thermal mass, the xDrive control map and the airflow are estimates or simplified models.

## Credits

[three.js](https://threejs.org) (MIT) and the Barlow typefaces (OFL) are vendored with their licences. This is an unofficial fan project and is not affiliated with BMW. BMW, M3 and xDrive are trademarks of BMW AG.
