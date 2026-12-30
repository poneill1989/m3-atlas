// The exhaust course: nine lessons from turbine to tailpipe, and a deeper note for the main parts.
// Facts about the sensors, flaps and catalysts come from BMW's S58 training document, retold. Figures marked "drawn", "modelled" or "estimated" are this model's.
import { SR, SL, SO, SI, TIPS, MUF, XP } from './car/exhaust.js';
const p = (S, x, dy = 0, from = 0) => { const q = S.at(S.x(x, from)).p; return [q.x, q.y + dy, q.z]; }, st = (t, x, on, cam, o = {}) => ({ t, x, on, cam, ...o });
const T0 = SR.at(.02).p.toArray(), T1 = SL.at(.02).p.toArray(), CAT0 = p(SR, 1.385, .05), CAT1 = p(SL, 1.105, .05), UC = p(SR, .72, .05), UL = p(SL, .72, .05, 1), BOX1 = [-.18, .21, 0], BOX2 = [-.73, .213, 0], FLAP = [-1.743, .235, .228], TIP = [-2.42, .35, TIPS.zo];
const BACK = ['exhaust', 'front-box', 'centre-box', 'rear-pipes', 'exhaust-flaps', 'flap-motors', 'muffler', 'exhaust-tips', 'exhaust-mounts'], FRONT = ['downpipes', 'crossover', 'under-cats', 'flex-joint', 'exhaust-clamps', 'o2-sensors'], ALL = [...FRONT, ...BACK], INSIDE = ['muffler', 'muffler-baffles', 'muffler-pipes', 'box-wool'];
const WHOLE = [[-5.75, 3.25, 4.75], [-.50, .02, .02]], REAR = [[-3.55, 1.45, 1.20], [-2.0, .24, .02]];

export const LESSONS = [
  {
    id: 'tour', name: 'Turbo to tailpipe', sub: 'The whole path, and what “cat-back” means',
    lede: 'About 14 feet of pipe takes hot gas from the turbos to the rear bumper. On the way the gas is cleaned, cooled and quietened.',
    s: [...ALL, 'turbos'], x: [], cam: WHOLE, flow: '', rpm: 2600,
    labels: [['downpipes', CAT0], ['crossover', p(SL, .971, .03, .4)], ['under-cats', UC], ['front-box', BOX1], ['centre-box', BOX2], ['exhaust-flaps', FLAP], ['muffler', [MUF.x, .378, -.20]], ['exhaust-tips', TIP], ['rear-pipes', p(SR, -1.16, .035)]],
    steps: [
      st('Two turbos, two pipes', 'Cylinders 1 to 3 feed the front turbo and cylinders 4 to 6 the rear one. Each turbo has its own pipe, and the two run side by side almost to the back of the car.', ['turbos', 'downpipes', 'exhaust-clamps', 'flex-joint'], [[2.35, 1.05, 1.75], [1.24, .33, .24]]),
      st('Crossing to the other side', 'Both turbos sit on the right of the engine. The rear turbo’s pipe ducks under the gearbox to reach the left side. It is pressed flatter there, to keep it off the road.', ['crossover', 'downpipes', 'under-cats', 'exhaust-clamps'], [[1.95, 1.35, -1.25], [.96, .20, .02]], { g: ['transmission'] }),
      st('Where “cat-back” starts', 'Behind the last pair of catalysts. Pipes, both flat boxes, flaps, rear silencer and tips together are the cat-back. “Axle-back” means only the last section, behind the rear axle. The split matters because the catalysts are emissions equipment and have to stay.', BACK, [[-4.6, 2.4, 3.2], [-.95, .12, 0]]),
      st('Two boxes in the tunnel', 'The front resonator and the centre silencer sit flat between the seats, under the floor. Gas runs straight through both. Sound is what gets caught.', ['exhaust', 'front-box', 'centre-box'], [[-1.35, 1.25, 1.35], [-.45, .15, 0]]),
      st('Around the rear axle', 'The pipes spread to pass either side of the differential. Then each one splits in two, and the bigger branch carries a flap.', ['rear-pipes', 'exhaust-flaps', 'flap-motors', 'exhaust-mounts'], [[-2.75, 1.15, 1.45], [-1.45, .19, .05]], { g: ['m-diff', 'rear-subframe'] }),
      st('Four ways out', 'One wide silencer spans the back of the car and feeds four 100 mm tips. With the M Sport exhaust the tips are black chrome.', ['muffler', 'exhaust-tips', 'exhaust-mounts'], [[-3.95, 1.0, 1.25], [-2.08, .28, 0]]),
    ],
  },
  {
    id: 'clean', name: 'Cleaning the gas', sub: 'Four catalysts and what happens inside',
    lede: 'Burning gasoline leaves carbon monoxide, unburned fuel and nitrogen oxides. The catalysts turn nearly all of it into carbon dioxide, water and nitrogen.',
    s: ['downpipes', 'cat-bricks', 'under-cats', 'crossover', 'flex-joint', 'exhaust-clamps', 'o2-sensors'], x: ['turbos', 'exhaust'], cut: 1, cam: [[2.15, 1.35, 1.75], [1.02, .22, .10]], flow: 'flow', rpm: 2200,
    labels: [['cat-bricks', CAT0], ['cat-bricks', UC, 'Second core'], ['downpipes', T1], ['under-cats', UL], ['flex-joint', p(SR, 1.14, .04)], ['o2-sensors', [1.453, .470, .289]]],
    steps: [
      st('A wall of tiny channels', 'Each core is a ceramic honeycomb with about 400 channels in every square inch. A quart of it has roughly 28 square feet of wall for the gas to touch. A thin coating on that wall carries platinum, palladium and rhodium.', ['cat-bricks', 'downpipes'], [[1.80, .72, .86], [1.385, .35, .295]], { flow: '' }),
      st('Three jobs at once', 'Carbon monoxide picks up oxygen and becomes carbon dioxide. Leftover fuel burns to carbon dioxide and water. Nitrogen oxides give up their oxygen and leave as plain nitrogen. All three only work together when air and fuel are balanced, close to 14.7 parts air to 1 of fuel.', ['cat-bricks', 'under-cats'], [[1.18, .78, .92], [.72, .18, .14]]),
      st('Hot enough to work', 'A cold catalyst does almost nothing. It wakes up at around 480 to 570 °F. After a cold start the electric wastegates open wide, so hot gas goes around the turbine wheels and reaches the first pair sooner.', ['downpipes', 'cat-bricks', 'turbos'], [[2.05, .72, 1.05], [1.36, .37, .25]], { heat: 1 }),
      st('Held by a mat that swells', 'Steel grows more than ceramic when it gets hot, so a tight can would come loose. The core is wrapped in a fibre mat that swells with heat and keeps its grip.', ['cat-bricks', 'under-cats'], [[.98, .56, .62], [.80, .19, .17]], { flow: '' }),
      st('The second pair', 'US cars have another catalyst on each side of the gearbox. Cars for other markets have a particulate filter in the system as well, to trap soot.', ['under-cats', 'cat-bricks'], [[1.45, 1.05, 1.0], [.73, .17, 0]], { g: ['transmission', 'crossover', 'exhaust'] }),
    ],
  },
  {
    id: 'sense', name: 'Reading the gas', sub: 'Two oxygen sensors per side',
    lede: 'The engine computer cannot see a flame. It reads the leftovers instead, before and after the first catalyst, many times a second.',
    s: ['downpipes', 'o2-sensors', 'cat-bricks', 'exhaust-clamps', 'flex-joint'], x: ['turbos', 'exhaust-manifold', 'crossover'], cut: 1, cam: [[2.0, .98, 1.45], [1.24, .38, .29]], flow: 'flow', rpm: 1800, chart: 'lambda', tools: ['health'],
    labels: [['o2-sensors', [1.453, .470, .289], 'Ahead of the catalyst'], ['o2-sensors', [1.327, .372, .350], 'Behind the catalyst'], ['cat-bricks', CAT0], ['downpipes', T1]],
    steps: [
      st('Ahead: how far off, and which way', 'This is a wideband sensor. It does not just say rich or lean, it says by how much. It is ready in under 7 seconds and quick enough to tell one cylinder’s gas from the next.', ['o2-sensors', 'downpipes'], [[1.95, .78, .98], [1.44, .42, .30]]),
      st('A deliberate wobble', 'The computer swings the mixture slightly rich, then slightly lean, over and over. The coating soaks up oxygen in the lean half and hands it back in the rich half. The first trace below shows the swing.', ['cat-bricks', 'o2-sensors', 'downpipes'], [[1.84, .80, 1.02], [1.36, .35, .30]]),
      st('Behind: is it still working?', 'After a healthy catalyst the swing is gone and the second trace is nearly flat. Drag the slider to wear the catalyst out. Once the second trace copies the first, the computer turns the engine light on.', ['o2-sensors', 'downpipes', 'cat-bricks'], [[1.70, .72, 1.02], [1.29, .31, .34]]),
    ],
  },
  {
    id: 'heat', name: 'Heat and movement', sub: 'A system that grows as you drive',
    lede: 'Through the heat camera, yellow is hottest. Move the slider from a gentle cruise to full power. The temperatures are estimates, not measurements.',
    s: [...ALL, 'turbos'], x: [], cam: WHOLE, flow: '', heat: 1, rpm: 3000, tools: ['hard'], chart: 'temp',
    labels: [['downpipes', CAT0], ['under-cats', UC], ['centre-box', BOX2], ['muffler', [MUF.x, .378, -.20]], ['exhaust-mounts', [-1.075, .205, .262]]],
    steps: [
      st('It gets longer', 'Steel stretches as it heats. From cold to flat out, this system grows by close to an inch between the turbos and the rear silencer. The front end is bolted to the engine, so the back end has to move.', [...BACK, ...FRONT], [[-3.9, 1.5, 2.5], [-1.35, .18, 0]]),
      st('Hung on rubber', 'The hangers are blocks of soft silicone with two holes. One pin belongs to the car, the other to the exhaust. Watch the block lean as the slider goes up: that is the growth at true size.', ['exhaust-mounts', 'rear-pipes'], [[-1.30, .40, .72], [-1.075, .185, .255]], { heat: 0 }),
      st('A joint that bends', 'The engine rocks on its mounts every time you press the pedal. A thin steel bellows under a woven sleeve takes that up before it reaches the floor.', ['flex-joint', 'downpipes'], [[1.52, .60, .80], [1.14, .27, .30]], { heat: 0, cut: 1 }),
      st('Keeping heat to itself', 'Dimpled aluminium sheets sit between the pipes and the floor, fuel tank and bumper. The flap motors stand off on legs for the same reason.', ['exhaust-shields', 'exhaust', 'front-box', 'centre-box', 'under-cats', 'muffler', 'rear-pipes', 'exhaust-tips', 'flap-motors'], [[-3.6, 2.1, 2.6], [-.75, .15, 0]], { heat: 0 }),
      st('Why the metal turns gold and blue', 'Hot steel grows a skin of oxide thinner than a soap film. Light bouncing off the top and bottom of that skin cancels some colours and leaves others. Straw means a thin skin, purple and blue a thicker one. The model is tinted that way: strongest by the turbos and along the welds.', ['downpipes', 'crossover', 'under-cats', 'exhaust-clamps', 'flex-joint'], [[1.95, .85, 1.35], [1.15, .28, .25]], { heat: 0 }),
    ],
  },
  {
    id: 'pulse', name: 'Two pipes, two rhythms', sub: 'Watch the sound travel',
    lede: 'Exhaust does not flow like water from a tap. It arrives in bursts. Bright orange is a burst of high pressure, blue is the echo coming back.',
    s: ['turbos'], x: ALL, cam: WHOLE, flow: 'pulse', rpm: 3000, slow: 300, chart: 'pulse',
    labels: [['turbos', T0, 'Cylinders 1–3'], ['turbos', T1, 'Cylinders 4–6'], ['centre-box', BOX2], ['exhaust-tips', TIP]],
    steps: [
      st('One burst per cylinder', 'Each time an exhaust valve opens, a pressure wave leaves the turbo and runs down the pipe at around 1,100 mph. The gas itself follows far more slowly.', ['turbos', 'exhaust-manifold'], [[-3.4, 2.2, 3.4], [.2, .15, .05]]),
      st('Three and three', 'The firing order 1-5-3-6-2-4 deals the bursts out in turn: right pipe, left pipe, right pipe. Each pipe hears only three cylinders, evenly spaced.', ['turbos'], [[1.2, 4.6, .9], [-.1, .1, .02]]),
      st('The echo', 'When a burst meets the open air at the tip, part of it bounces back as low pressure. That happens in any open pipe, an organ pipe included. The length of the pipe sets the timing, which is why pipes tuned to one length sound different from others.', [], [[-4.4, 1.5, 2.1], [-1.6, .2, 0]]),
      st('Sharing in the centre box', 'An opening inside the centre silencer lets the two sides mix. One bank’s bursts drop into the gaps left by the other.', ['centre-box', 'box-pipes'], [[-1.65, 1.15, 1.05], [-.80, .16, 0]], { cut: 1 }),
      st('Why it sounds like a straight six', 'Mixed together, six even bursts every two turns make one clean note: engine speed divided by 20 gives its pitch in hertz. Keep the two sides apart and you hear more of each three-cylinder half, which is rougher.', ['turbos'], WHOLE),
    ],
  },
  {
    id: 'flap', name: 'The flaps', sub: 'One button, two personalities',
    lede: 'A flap in each outer branch decides how the gas leaves. Pick a mode, press the Sound button, and move the pedal. The dot on the map shows where you are.',
    s: ['exhaust-flaps', 'flap-motors', 'muffler', 'muffler-baffles', 'box-wool', 'flap-gears'], x: ['rear-pipes', 'muffler-pipes', 'exhaust-tips', 'exhaust', 'centre-box'], cut: 1, cam: [[-3.30, 1.50, 1.55], [-1.93, .20, .06]], flow: 'flow', rpm: 2000, chart: 'map', tools: ['mode', 'pedal'],
    labels: [['exhaust-flaps', FLAP], ['flap-motors', [-1.67, .19, .32]], ['muffler-pipes', [XP.x, XP.y + .02, .02], 'Cross pipe'], ['muffler-baffles', [-2.0, .37, .208]], ['exhaust-tips', TIP], ['rear-pipes', [-1.67, .22, .12], 'The Y']],
    steps: [
      st('Shut', 'The outer branches are blocked, so all the gas takes the inner ones and has to find its way through the silencer. It still leaves by all four tips, because the rooms inside are connected.', ['exhaust-flaps', 'muffler', 'muffler-baffles'], [[-2.95, 1.18, 1.10], [-1.95, .22, .12]], { flap: 0 }),
      st('Open', 'Now most of the gas goes straight through the outer pipes to the tips. The path is shorter and louder. At high speed and full throttle it also lowers the pressure the turbos push against, so the flaps open then in every mode.', ['exhaust-flaps', 'muffler', 'muffler-baffles'], [[-2.95, 1.18, 1.10], [-1.95, .22, .12]], { flap: 1 }),
      st('Who decides', 'The engine computer. In Sport and Sport Plus, the M Sport exhaust opens fully. In Efficient it opens as the engine works harder. Switch Sound off and it stays shut as long as it can. The shape of the map below is this model’s estimate.', ['exhaust-flaps', 'flap-motors'], [[-2.35, .85, 1.35], [-1.72, .20, .18]]),
      st('Inside the motor', 'A motor about as thick as a thumb spins fast and weak. Two pairs of gears slow it 18 times and make it 18 times stronger, less friction. A quarter turn of the flap takes four and a half turns of the motor. The gear sizes are drawn, not BMW’s.', ['flap-gears', 'flap-motors', 'exhaust-flaps'], [[-1.50, .36, .66], [-1.685, .195, .285]], { swing: 1 }),
      st('One wire for the order', 'Three wires reach the motor: power, ground and a signal that flickers on and off. On for 10% of the time means open, 90% means shut, and the M Sport system uses everything between. The motor’s own circuit reports back if the flap sticks.', ['flap-motors', 'flap-gears', 'exhaust-flaps'], [[-1.36, .46, .58], [-1.69, .19, .29]], { swing: 1 }),
    ],
  },
  {
    id: 'silencer', name: 'Inside the rear silencer', sub: 'Two ways to lose a noise',
    lede: 'BMW shows the principle of this silencer, not a drawing for the M3. The plates and pipes here follow that principle, sized to fit the real shell.',
    s: [...INSIDE, 'exhaust-flaps', 'exhaust-tips'], x: ['rear-pipes', 'exhaust'], cut: 1, cam: REAR, flow: 'flow', rpm: 2400, tools: ['flaps'],
    labels: [['muffler-baffles', [-2.0, .37, 0], 'Middle plate'], ['muffler-baffles', [-2.0, .37, -.208], 'Outer plate'], ['muffler-pipes', [XP.x, XP.y + .02, .03], 'Cross pipe'], ['box-wool', [-2.05, .31, .33]], ['muffler-pipes', [-1.968, .335, .208], 'Short pipe between rooms'], ['exhaust-tips', TIP]],
    steps: [
      st('Four rooms', 'Three pressed plates divide the barrel. A sound wave spreads out as it enters a big room, bounces off the walls and meets itself coming back. Peaks land on troughs and part of the noise cancels. This works best on low notes.', ['muffler-baffles', 'muffler'], [[-3.2, 1.35, .80], [-2.03, .27, .0]], { flow: '' }),
      st('The long way round', 'With the flaps shut, gas enters an inner room, squeezes through short pipes into an outer room and turns back into the tailpipes. Every turn costs the sound some energy, and the gas some pressure.', ['muffler-baffles', 'muffler', 'exhaust-flaps'], [[-2.75, 1.05, .62], [-2.03, .27, .17]], { flap: 0 }),
      st('The short way out', 'With the flaps open, the outer pipes carry gas straight from front to back. It never has to enter the rooms.', ['muffler', 'exhaust-flaps', 'box-wool'], [[-2.85, 1.00, .95], [-2.03, .27, .28]], { flap: 1 }),
      st('Holes and wool', 'The straight pipes are drilled with small holes where they pass through a sleeve of heat-proof wool. Sound pushes in and out through the holes, and the air rubbing past the fibres turns it into a trace of heat. This works best on high notes.', ['box-wool', 'muffler-pipes', 'muffler'], [[-2.42, .72, .62], [-2.06, .28, .325]], { flap: 1 }),
      st('Left meets right', 'A cross pipe links the two halves, with holes along its middle. It evens out the pressure between the sides and gives sound one more place to get lost.', ['muffler-pipes', 'muffler', 'muffler-baffles'], [[-2.95, .95, .35], [-2.08, .25, 0]], { flap: 0 }),
    ],
  },
  {
    id: 'press', ped: 1, name: 'Back-pressure and the turbos', sub: 'Why easy breathing matters',
    lede: 'Pushing gas through pipes takes pressure. The turbos have to supply it, and they would rather spend it on boost.',
    s: ['turbos', 'turbo-wheels'], x: ALL, cam: [[-4.0, 2.6, 4.1], [-.3, .15, .05]], flow: 'flow', rpm: 4000, chart: 'press', tools: ['flaps', 'pedal'],
    labels: [['turbos', T0], ['cat-bricks', CAT0], ['centre-box', BOX2], ['muffler', [MUF.x, .378, -.20]]],
    steps: [
      st('A turbine works on a difference', 'It is not flow alone that spins the wheel. It is high pressure on one side and low pressure on the other. Every pound of pressure left in the pipe behind the wheel is a pound it cannot use.', ['turbos', 'turbo-wheels', 'downpipes'], [[2.25, .85, 1.50], [1.36, .40, .22]]),
      st('Twice the flow, four times the loss', 'Pressure lost in a pipe grows with the square of the flow. At a gentle cruise the exhaust hardly matters. At full power it matters a lot, which is why the curves below bend upward.', [], [[-4.2, 2.0, 3.0], [-1.0, .15, 0]]),
      st('Where it goes', 'Long straight pipe costs little. Catalysts, sharp turns and the maze inside a silencer cost most. BMW designed this system for low back-pressure: wide pipes, straight-through boxes, and flaps that open when flow is high.', ['downpipes', 'under-cats', 'muffler', 'crossover'], WHOLE),
    ],
  },
  {
    id: 'change', name: 'Changing the cat-back', sub: 'What it really buys you',
    lede: 'The cat-back is the part owners swap most. These are the figures sellers and testers publish. The car keeps its catalysts and sensors either way.',
    s: BACK, x: FRONT, cam: [[-5.0, 2.45, 3.45], [-1.06, .12, .04]], flow: '', rpm: 2600, tools: ['loud'], table: [
      ['Factory cat-back, without tips', '62 lb'], ['Factory rear section', '46.5 lb'], ['BMW M Performance titanium rear', 'Under 30.5 lb'], ['Akrapovič titanium, weight', '18 lb lighter'], ['Akrapovič titanium, power', '+10.7 hp at 6,000 rpm, claimed'], ['AWE Track, power', '+3 hp, +5 lb-ft, claimed']],
    labels: [['exhaust', p(SR, .40, .035)], ['front-box', BOX1], ['centre-box', BOX2], ['rear-pipes', p(SR, -1.16, .035)], ['muffler', [MUF.x, .378, -.20]], ['exhaust-tips', TIP]],
    steps: [
      st('Weight first', 'Titanium is a little over half as heavy as steel. A titanium rear section saves around 16 pounds, and it comes off the far end of the car, behind the rear axle.', ['muffler', 'exhaust-tips', 'rear-pipes', 'exhaust-flaps'], [[-3.9, 1.5, 1.9], [-1.95, .24, 0]]),
      st('A little power', 'The factory system already flows well, so the published gains are small: from 3 to about 11 horsepower on a car with 503. Bigger gains come from new engine software.', BACK, [[-4.6, 2.4, 3.2], [-.95, .12, 0]]),
      st('Mostly sound', 'Taking out the two boxes and most of the wool lets the raw note through. Try the switch above with the sound on. The price is drone: at a steady highway speed one low note can fill the cabin.', ['front-box', 'centre-box', 'box-pipes', 'box-wool'], [[-1.35, 1.25, 1.35], [-.45, .15, 0]], { cut: 1 }),
      st('What has to stay', 'In the US it is illegal to remove a working catalyst from a road car. The oxygen sensors stay too. If the new system has no flaps, the car misses the motors’ reply and can store a fault, so kits either reuse the motors or include a stand-in.', ['downpipes', 'under-cats', 'o2-sensors', 'crossover', 'flex-joint', 'exhaust-clamps'], [[2.15, 1.35, 1.75], [1.02, .22, .10]]),
    ],
  },
];

export const DEEP = {
  downpipes: { how: 'Gas leaves the turbine spinning. The cone ahead of the core slows it and spreads it out, so the whole face of the honeycomb gets used and not just the middle.', eng: 'Placed far away a catalyst would run cooler and last longer, but it would take too long to wake up. Most of a trip’s pollution comes out in the first minute, so the first pair sits right at the turbos.', see: 'clean' },
  'cat-bricks': { how: 'The gas is in the channels for a few hundredths of a second. Molecules drift to the wall, stick to a speck of metal, swap atoms and let go.', eng: 'Thinner walls warm up faster and block less flow, but break more easily. The coating also holds cerium oxide, a material that stores oxygen for the moments when the mixture runs rich.', see: 'clean' },
  'o2-sensors': { how: 'A heated ceramic tip lets oxygen ions through when there is more oxygen on one side than the other. The small current that flows says how much is left in the gas.', eng: 'A cold sensor is blind, so each has its own heater. The front one gets 10 watts more than the version before it, which is how it is ready in under 7 seconds.', see: 'sense' },
  'flex-joint': { how: 'The bellows does the sealing and the bending. The woven sleeve stops it stretching too far and guards it from stones.', eng: 'Bending steel back and forth breaks it in the end. Many shallow folds share the bend, so no single fold works hard.', see: 'heat' },
  crossover: { how: 'It bolts to the rear turbo’s catalyst at one end and to the left underfloor catalyst at the other, with a bracket in the middle.', eng: 'Pressing a round pipe flatter costs some flow area. Here that buys ground clearance under the lowest part of the gearbox.', see: 'tour' },
  'under-cats': { how: 'They work on what the first pair misses, mostly at high load when gas rushes through too fast to be cleaned in one go.', eng: 'The cans are split and welded around the cores. A dimpled plate underneath keeps heat off dry grass when you park.', see: 'clean' },
  exhaust: { how: 'Two pipes of about 70 mm carry the same gas as one of about 100 mm would.', eng: 'Two smaller pipes fit in the tunnel where one large one would hang too low, and they keep each bank’s pulses apart until the centre box.', see: 'pulse' },
  'front-box': { how: 'Sound pressure pushes through the holes into the packing. Gas has no reason to follow, because the pressure outside the pipe is the same.', eng: 'A flat box gives the volume a silencer needs without lowering the car’s belly.', see: 'silencer' },
  'centre-box': { how: 'Like the front resonator, plus an opening between the two sides.', eng: 'Where the sides join sets how the car sounds. Join them early and it is smooth, late or never and it is raspier.', see: 'pulse' },
  'rear-pipes': { how: 'A bolted sleeve lets the back section come off for service. After it, the pipes swing outward, around the differential.', eng: 'The Y is pressed in two halves and welded. Its inner branch is smaller on purpose: with the flap open, gas prefers the wider way.', see: 'flap' },
  'exhaust-mounts': { how: 'Rubber passes slow movement and blocks fast shaking. The exhaust can swing, but its hum stays outside.', eng: 'Placed where the pipe moves least when it vibrates, a hanger passes on the least noise. Silicone stands the heat better than ordinary rubber.', see: 'heat' },
  'exhaust-flaps': { how: 'The disc turns a quarter turn on a shaft through its middle. Gas pushes equally on both halves, so the motor only fights friction.', eng: 'It must not rattle when shut or stick after a winter of salt. Sprung couplings and loose, dry bearings take care of both.', see: 'flap' },
  'flap-motors': { how: 'The computer sends the wanted angle as a flickering signal. The motor’s circuit turns the flap until it is there, then holds it.', eng: 'Everything here is about distance: legs, a thin spring coupling and moving air keep a hot pipe and a plastic cover a few inches apart.', see: 'flap' },
  'flap-gears': { how: 'The 9-tooth gear on the motor drives a wheel with 36. That wheel carries a 10-tooth gear, which drives the 45-tooth gear on the flap shaft.', eng: 'Two small steps fit in a much smaller box than one big one. The middle gear is plastic, which runs quietly and needs no oil.', see: 'flap' },
  muffler: { how: 'It is a set of rooms and pipes that make sound waves meet themselves out of step, plus wool that soaks up what is left.', eng: 'Silencers want volume. The space behind the rear axle is the biggest empty one under the car, which is why nearly every car has one there.', see: 'silencer' },
  'muffler-baffles': { how: 'Each plate has a rolled rim welded to the shell. Pipes and holes in it decide where the gas may go.', eng: 'Rooms of different sizes cancel different notes. The plates also brace the thin shell from inside.', see: 'silencer' },
  'muffler-pipes': { how: 'Flared ends let gas turn into a pipe without tearing away from the wall, which would hiss.', eng: 'Hole size and spacing choose which notes get out. Too many holes and the gas itself starts to whistle.', see: 'silencer' },
  'box-wool': { how: 'Long fibres are packed around the drilled pipes.', eng: 'It slowly burns and blows away over the years. That is why an old sports exhaust gets louder.', see: 'silencer' },
  'exhaust-tips': { how: 'A bigger sleeve over the working pipe. The gap between them stays cooler, so the finish lasts.', eng: 'The tips must stay centred in the bumper’s openings while the whole system moves an inch. That sets how the rear hangers are placed.', see: 'tour' },
  'exhaust-shields': { how: 'Bright aluminium reflects most of the heat that shines from the pipe, and the air gap behind it blocks the rest.', eng: 'A flat sheet would drum. Dimples make a sheet less than a millimetre thick stiff enough to stay quiet.', see: 'heat' },
};
