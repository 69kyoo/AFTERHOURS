# Architecture

```
shared/   Runs identically in the browser and on the server: car specs, tuning, physics, world layout, wire format, validation
server/   Colyseus room (authoritative), Express API, SQLite store
client/   three.js game, Web Audio synthesis, React menus
tools/    Bots, browser tests, measurement, screenshots
tests/    Vitest
```

## Simulation

- `shared/sim/vehicle.ts` is a custom arcade car on a Rapier rigid body: ray-cast suspension, slip-based tyres, drivetrain (RWD, FWD, AWD), gearbox, turbo, nitro, launch control and drift assists. Fixed 60 Hz ticks with two substeps.
- `shared/build.ts` declares every customisation option once in `FIELDS`. The editor, the server's validation, the 3D model and the physics (`tune`) all read that table, so an option cannot exist in one place only.
- `shared/world/` generates the city from seeds: roads as splines, terrain, buildings, trees, colliders. Client and server build the same colliders from it.

## Networking

- The server is the authority. Clients send inputs only, as 11-byte packets with a sequence number. The room consumes exactly one input per player per tick, so sending faster does not make a car faster.
- Snapshots go out at 20 Hz in binary: your own full state plus a compact record for each other player. Players more than 320 m away are sent at 5 Hz.
- `client/src/net/predictor.ts` runs the same simulation locally, replays unacknowledged inputs when the server disagrees, and blends the visible error away.
- Other players are drawn 100 ms in the past, interpolated. Their colliders are extrapolated so contact feels right.
- Smoke, flames, nitro, engine sound and lights are never sent as events. They are derived from each player's state by `game/Actor.ts`, the same code for you and for everyone else.
- Names, builds and outfits use Colyseus schema state. Builds and outfits are re-sanitised by the server. Drift rep is scored by the server.
- A dropped connection keeps its seat and resumes. If inputs stop arriving for 0.75 s the server parks the car.

## Accounts

Guests get an account on first visit and can claim it with a name and password. Passwords are hashed with a salt, sessions are random bearer tokens, sign-in and sign-up are rate limited, and browsers from unknown origins cannot read the API.

## Rendering

Plain three.js with React only for menus. React Three Fiber and Drei were considered and left out: the scene is a few hundred objects updated every frame by a simulation, and routing that through React's reconciler adds cost and a second source of truth without removing any code. The driving HUD is plain DOM and two small canvases for the same reason.

- The city is one material and one texture array, merged into chunks of about 96 m with quantised attributes. Light from lamps and signs is baked at load.
- Visibility: frustum, a horizon occlusion test, a distance limit for small props, and separate handling inside the garage.
- Vehicles are generated in code (cars in `car/body.ts`, vans and bus in `car/boxy.ts` and `car/boxskin.ts` with the Caddy's and the Sprinter's shapes and liveries in `car/caddy.ts` and `car/sprinter.ts`, scooter in `car/scooter.ts`, makers' badges in `car/badges.ts`), because body kits, wide arches, vinyls and paint all depend on knowing the shape. `car/shapes.ts` holds the lamp, grille and intake outlines, used by both the mesh (recesses, domed lenses) and the painter (`car/skin.ts`). Cars with a face of their own (`own` in the shape) keep those outlines, and the drawing of their nose, tail and sides, in `car/faces.ts`. Your own car gets a 2048 px skin, others 1024. The Passat replaces the shared surfaces with its own in `car/passat.ts`, under the same function names, so bolt-ons need no special cases. Its painter clears the lamp, grille and intake outlines to transparent, the shader drops those pixels, and modelled parts sit behind the holes. Paint alpha between 0.4 and 0.85 marks areas, such as plates, that the metal flake finish must skip.
- Car parts are modelled in Blender by the scripts in `tools/blender` and packed, quantised and gzipped, into `car/parts.bin`, which `car/parts.ts` reads. `car/kit.ts` bends body kit parts to the surface of each car. `car/mech.ts` places engine and running gear from the car's own dimensions and build. If the file fails to load, cars fall back to the coded parts.
- Car shapes: `car/forms.ts` holds the measured outline of 22 cars in centimetres (nose, bonnet, glass, roof, boot, every side window, doors, mirrors), `car/outline.ts` turns it into surface functions and `car/cabin.ts` builds the glasshouse. The body, kits, paint, lamps and shut lines all read the same outline. The Passat has its own in `car/passat.ts`. A test in `tests/car.test.ts` compares each finished mesh with its measurements.
- Opening panels: `car/panels.ts` cuts the finished body along each car's shut lines and adds the inner skins, so no car needs a second model. `car/Works.ts` owns the cut body, the running gear and the x-ray, and is only built the first time a car is opened or looked through. Which panels are open travels as four bits in the inputs and in the snapshot flags.
- Flames: `fx/Flames.ts` draws all of them in one instanced call. Each record is two quads, one along the pipe and one facing the camera for looking straight into it; the shader does the rest.
- Crash cinematics: `Game.watchCrash` compares speed with the last 8 ticks and starts `CrashCam` above a 9 m/s loss. Offline the frame time fed to the simulation is scaled down for slow motion. Online the server owns time, so only the camera changes.
- Each vehicle's collision shape and door position come from `shared/sim/hull.ts`. The rider's poses on the scooter are in `character/rider.ts`.
- Tuning fields are declared once in `FIELDS` (`shared/build.ts`). `offers` decides which ones make sense on a build, `tune` turns them into physics numbers, `dyno` turns those into the garage's curve, and `SETUPS` are plain sets of values. Anti-lag boost runs in the shared simulation; when each bang goes off, its sound and its flame are worked out in `Actor` from replicated state and the build, so other players see them without extra traffic.
- `Actor.roar` (0 to 1) is how loudly an engine is being revved at a standstill. It shakes the body, the rev counter and the haze behind the car, never the camera.
- `BangKick` (in `cameras.ts`) is a spring that every anti-lag bang of your own car hits through `FxContext.jolt`, on the street and in the garage. It is the only thing an engine does to the camera, scaled by "Camera shake". Ordinary backfires do not reach it.
- Every menu page leaves an empty `[data-stage]` box. `Game.stage` measures it and shifts the lens so the car sits in its middle, at any window size.
- Garage camera angles, and which part goes to which angle, are data in `game/views.ts`.
- Trees are instanced meshes near the camera, then one-quad impostors baked from the same meshes. Wind is in the vertex shader.
- Cars and people have three detail levels. The modelled parts are only drawn within 16 m, or 26 m for your own car and ones standing open. Particles, skid marks and glows are pooled in fixed buffers.
- Wet ground uses one planar mirror. Post-processing does low-resolution rendering, bloom, colour grading, speed blur and the optional ghosting and CRT.

## Audio

`audio/dsp.ts` synthesises each car per cylinder in an AudioWorklet: firing order, exhaust pipe resonance, intake, mechanical noise, turbo spool, flutter and blow-off, wastegate, supercharger, limiter, pops, nitro, purge, tyres. The combustion engines differ in cylinder count, firing pattern, pipes and induction, not in pitch alone. A voice marked `beast` (the Passat) has a second overdrive stage, driven by `rage`. `Actor.rave` works that out from the ordinary replicated state (speed, throttle, rev flag), so it needs nothing extra on the network. A voice with a `blower` whines at a pitch locked to the crank, and `pressure` in `shared/cars.ts` gives that car its boost from low revs. Diesels add knock, the bus adds air brakes, and the scooter is a separate hub-motor voice that is silent at rest. Parts you fit change it. The spools, dump valves, exhaust notes and bangs are tables at the top of the file, in the order of the option names in `shared/build.ts`. The nearest cars get full voices, and the garage adds reverb.
