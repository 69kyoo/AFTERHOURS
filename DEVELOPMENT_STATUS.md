# Development status

As of 2026-12-28.

## Implemented

- **Driving**: twenty-three cars (RWD, FWD, AWD), a van, a twelve-metre bus and an electric scooter, handbrake, countersteer, weight transfer, gearbox, turbo, nitro, purge, launch control, drift scoring with combos.
- **World**: Kossuth tér, stadium loop, Nagyerdő, industrial park, two-level underground garage, flyover, all joined by road. Wet reflections, neon, fog, baked lighting.
- **Multiplayer**: 16 per street, server-authoritative, prediction and interpolation, street picker, player list, join and leave notes, emotes, reconnection.
- **Vehicles**: twenty-eight, modelled in code after real ones, with real names, badges and liveries (unlicensed, see the README). They are recognisable low-poly likenesses, not measured copies. The Bárdi Autó Caddy's sides and bonnet follow photos of the real fleet; its rear door lettering is a guess, because no photo of the back was found. The GLS Sprinter carries the older arrow sign, after a photo of a van in Budapest. The M5 E60 has a V12 because that was asked for; the real one has a V10. The Charger, Challenger and Trackhawk share one engine model but not one sound. The vans, bus and scooter only offer the parts that fit them.
- **Detailed Passat**: its own body with rounded corners, a one-piece cabin, lamps with reflectors behind clear covers, a chrome-edged grille with the VW badge, padded seats and a silver caliper. All garage parts fit it.
- **Metal flake paint**: a fifth finish, usable on every car. Its colour comes from the reflections, with flakes that sparkle close up.
- **Front badge**: fitted by default on every car, removable in the garage under BODY. On the Passat the chrome grille turns body colour with it.
- **Raging Passat**: revved at a standstill it switches to a distorted voice with bass bangs and a loud turbo whistle, and shows flames, sparks, soot, a dust ring, a glowing grille and a shaking body. Other players see and hear it too. The camera shake follows the setting.
- **Scooter rider**: kick-off, cruising, tucking at speed, leaning into turns, braking, hopping, foot down at rest, looking round, stepping on and off. The scooter has a bell and an electric motor sound, and is limited to 45 km/h.
- **Crash cinematics**: big hits cut to a low, letterboxed camera with flying glass and sparks. Slow motion works in single-player only: online, the server cannot slow time for one player, so the shot plays in real time. Cars do not deform. Can be skipped with the camera key or turned off in Settings.
- **Tuning**: setups, engine, turbo, anti-lag, gears and handling. Every setting changes the physics, the sound or the flames, and a test checks that none of the physics ones is dead. Bigger turbos pull harder and arrive later. Settings that would do nothing on a car are not offered. The dyno and the numbers come from the function the physics uses. Builds saved before this keep working; their anti-lag switch becomes the Rally level.
- **Anti-lag**: strength, when it fires, bang sound, volume, bangs per second, unevenness, starting point and flames. On a turbo car it holds boost with the throttle shut and softens engine braking. On a car without a turbo it only bangs, and the page says so.
- **Flames**: shader-drawn tongues in five shapes (jet, fireball, dragon, shock diamonds, torch) and ten colour schemes including rainbow and a custom core and edge colour, with size, length, afterburn, sparks and smoke. Side exhausts fire sideways. Other players see your flames.
- **Modelled parts**: 151 parts built by Blender scripts in `tools/blender`: 25 engines, a supercharger rotor, turbos, dump valves, intercoolers, exhausts, gear levers, differentials, struts, brakes, bumpers, skirts, spoilers, bonnet and roof parts, mirrors, tailpipes and wheels. One design is fitted to the shape of each car, so the same bumper style differs between cars but is not a separate model for every one. Vans and the bus do not take body kits.
- **X-ray**: the inside tabs show the running gear through the bodywork, light up what is being changed and move the camera to it. It can be switched off.
- **Opening panels**: bonnet, boot and doors on every car and van, passenger doors and engine lid on the bus, nothing on the scooter. They work in the garage and at a standstill in the street, other players see them, and they shut when you drive off. They are visual only: no collision, and passengers cannot get in.
- **Loud engine camera**: revving hard at a standstill pulls the camera low, close and round to the exhaust side, widens the lens, leans with the torque and shakes at the engine's pace, on the street and in the garage. How loud a car counts as depends on its exhaust and anti-lag. It has its own setting and starts off for players whose system asks for less motion.
- **Garage cameras**: 14 angles including wheels, interior, top and a turntable; Auto follows the part being edited.
- **Audio**: per-cylinder synthesis for each car, turbo, blow-off, pops with flames, tyres, crashes, city ambience, garage reverb, four original songs.
- **Customisation**: body, wheels, paint, up to 8 vinyl layers, stance, lights and tuning, all visible or audible at once. Saved builds.
- **Characters**: body, hair, clothes, shoes, hats, accessories, colours, walking, getting in and out, five emotes.
- **Interface**: one floor plan for every page: car in the middle, navigation along the bottom, settings on the right, information on the left. Rev ribbon and slanted map while driving. HUD, radar, name tags, photo mode, key rebinding, settings, performance overlay.
- **Accounts**: guest, claim, sign in, sign out. Garage, look, builds and rep are stored in SQLite.
- **Offline**: with no server you can still drive alone, clearly labelled.

## Partially implemented

- **Progression**: rep and levels only. Every car and part is free from the start, and levels unlock nothing.
- **Gamepad**: drives the car and character. Menus need a mouse or keyboard, and buttons cannot be remapped.
- **Small screens**: menus fit, but there are no touch controls.
- **Debrecen**: a loose interpretation, not a survey. Shop names are invented.
- **Public site**: https://ps2.vendordeb.hu runs the client only, so it is single-player until the game server is hosted somewhere.
- **Deployment**: `npm start` works in production mode. The `Dockerfile` has never been built, because Docker is not installed here.

## Not implemented

- Password reset (accounts have no email address).
- Moderation tools: no reporting, blocking or name filter.
- Running on more than one server process.
- Car damage, day and night, changing weather, traffic.

## Tested

- `npm test`: 219 tests over physics, modelled parts, car bodies against their measured outlines, opening panels on every car, build validation, tuning trade-offs, setups, audio levels and differences between cars, API, sync, reconnection, input flooding, origins and performance budgets.
- `npm run test:browser`, in real Chrome windows on the production build: every screen, four players seeing each other move, smoke, honk, repaint and reconnect (stopped cars agree within 2 cm), sound starting only after a click, saving across reloads, rebinding, accounts, photo mode, the tuning shop, turbo parts, bangs per second against the slider, the loud engine camera, opening panels, the x-ray, custom flames, offline driving, every garage camera, and crash cinematics offline and online.
- `npm run perf`: 16 players in one street, 15 of them bots.

## Not tested

- **How it sounds to a person.** Levels, clipping and differences between cars are measured, but nobody has listened. Expect to want mixing changes.
- **How it feels to a person.** Handling was tuned with scripted drives.
- Real internet latency or packet loss. Every test ran on one machine.
- Low-end or typical mid-range computers. See [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).
- Firefox and Safari. A physical gamepad.
- 16 human players, or sessions lasting hours.

## Known issues

- `npm audit` reports 18 advisories (2 low, 16 moderate) in packages that Colyseus pulls in. The offered fix for some of them is a breaking downgrade of Colyseus, so nothing was changed. Review them before a public launch.
- The physics engine makes up more than half of the 3 MB download.
- Node prints a warning that its built-in SQLite is experimental.

## Placeholders

None. All art and audio is generated and original; the car parts are modelled by the project's own Blender scripts. The font is Barlow Condensed (SIL Open Font License).
