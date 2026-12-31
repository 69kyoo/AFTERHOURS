# Performance report

Measured 2026-12-28 with `npm run perf`: production build, 1920 × 1080, Chrome, NVIDIA GeForce RTX 2060, Windows 11, Node 24. Client, server and bots all ran on this one machine.

**This is one fairly capable desktop. No low-end or typical mid-range computer has been measured.** The only hint is a run with Chrome slowing the CPU 4 times, below.

## Method

Frame time is the median of 64 frames, each followed by a 1-pixel read that forces the GPU to finish, so the display's refresh rate cannot hide the cost. Configurations are interleaved and rotated. An earlier version timed them one after another and made the full-quality setting look slowest only because it ran first; those numbers were thrown away. Differences below about 0.3 ms are noise.

## A full street

One browser at high quality, then with 15 bots that connect over real sockets and drift constantly.

| | alone | full | full, CPU 4x slower |
| --- | --- | --- | --- |
| Frames per second (display limit 170) | 170 | 170 | 67 |
| 99th percentile frame, ms | 6.6 | 6.6 | 23 |
| Frame with forced GPU sync, ms | 4 | 5.3 | 15 |
| Client CPU per frame, ms | 1.21 | 2.1 | 13.05 |
| Client physics per frame, ms | 0.09 | 0.1 | 0.56 |
| Draw calls | 124 | 257 | 253 |
| Triangles | 125,764 | 176,724 | 165,564 |
| Particles | 5 | 1,333 | 1,366 |
| Engine voices | 1 | 7 | 7 |
| Download, KB/s | 3.3 | 16.4 | 9.8 |
| JS heap, MB | 66 | 63 | 75 |
| Server tick, ms (budget 16.7) | 0.26 | 1.41 | 1.32 |

## What each optimisation does

"high" has everything on. Each other column switches one thing off; "none of the three" switches off occlusion, impostors and the detail distance together.

Frame time, ms:

| View | none of the three | no occlusion | no tree impostors | no detail distance | high |
| --- | --- | --- | --- | --- | --- |
| Kossuth tér | 3.2 | 2.9 | 3.1 | 3 | 3 |
| City street | 3.5 | 2.9 | 3 | 3 | 2.8 |
| Stadium loop | 3.1 | 3 | 3 | 3.1 | 2.9 |
| Nagyerdő | 3.7 | 3 | 3.1 | 3.8 | 3.1 |

Draw calls:

| View | none of the three | no occlusion | no tree impostors | no detail distance | high |
| --- | --- | --- | --- | --- | --- |
| Kossuth tér | 187 | 141 | 139 | 163 | 133 |
| City street | 239 | 139 | 125 | 139 | 119 |
| Stadium loop | 139 | 115 | 115 | 135 | 113 |
| Nagyerdő | 397 | 121 | 123 | 375 | 121 |

Triangles:

| View | none of the three | no occlusion | no tree impostors | no detail distance | high |
| --- | --- | --- | --- | --- | --- |
| Kossuth tér | 275,824 | 173,900 | 254,984 | 183,436 | 169,220 |
| City street | 242,540 | 117,548 | 222,468 | 118,040 | 111,820 |
| Stadium loop | 298,016 | 128,188 | 292,720 | 131,772 | 127,332 |
| Nagyerdő | 374,180 | 157,988 | 298,952 | 232,604 | 157,988 |

What this says:

- Together the three cut draw calls by up to two thirds and triangles by up to 60% (Nagyerdő). On this GPU that is worth roughly 0 to 0.8 ms a frame.
- Tree impostors save the most triangles, 34 to 56%. On this GPU the time saved is within noise.
- The detail distance matters in the forest and little elsewhere.
- **Horizon occlusion alone shows no measurable time saving here.** It removes 0 to 20 draw calls per view. It stays because it is cheap and should help weaker CPUs, but that is unproven.

## Quality levels

Frame time, ms:

| View | high | mirror off | medium | low |
| --- | --- | --- | --- | --- |
| Kossuth tér | 3 | 2.4 | 2.3 | 1.4 |
| City street | 2.8 | 2.5 | 2.4 | 1.5 |
| Stadium loop | 2.9 | 2.4 | 2.4 | 1.4 |
| Nagyerdő | 3.1 | 2.6 | 2.3 | 1.3 |

The wet-road mirror is the largest single cost, about 0.4 to 0.7 ms, because it draws the scene twice. Low turns it off and keeps baked light and streak reflections. That is the only visible feature dropped for speed, and Settings can force it on.

"Auto" times the showroom at start-up, picks a level, then lowers the resolution in steps if frames average over 19.5 ms while driving.

## Also in place, not measured separately

Merged city chunks with one material, quantised vertices, baked lighting, three detail levels for cars and people, pooled particles and skid marks, a limit on full engine voices, physics kept out of React, and engine libraries split into their own cached files.

## Loading

The title screen appears after 2.4 s from a local server. The download is about 3 MB compressed, of which 1.7 MB is the Rapier physics engine. On a slow connection that will dominate.

## Budgets that fail the build check

`npm run perf`: 200 draw calls and 260,000 triangles in every fixed view, 8 ms client CPU, 16.7 ms synced frame and 8 ms server tick with 16 players. `npm test`: 6 ms to simulate 16 cars, and a full snapshot under 1,400 bytes.

## Remodelled cars: before and after

The previous version and the one with detailed cars, crash cinematics and garage cameras, measured one after the other on the same machine.

| | before | after |
| --- | --- | --- |
| Your car close up, triangles | about 7,300 to 8,500 | about 13,300 to 16,000 |
| Four fixed views, high quality, ms | 3.2 / 3.1 / 2.8 / 3.2 | 3.1 / 2.9 / 3.0 / 2.9 |
| Same views, draw calls | 133 / 119 / 113 / 121 | 141 / 127 / 121 / 125 |
| Same views, triangles | 169k / 112k / 127k / 158k | 180k / 123k / 138k / 169k |
| 16 players, synced frame, ms | 5.7 | 5.4 |
| 16 players, CPU 4x slower, frames per second | 69 | 65 |

The frame times match within noise. The slowed-CPU run is slightly worse; one run each cannot say whether that is real. All budgets still pass.

## Twelve vehicles: before and after

"Before" is the row above, measured earlier on the same machine, so small differences are not meaningful. The 16-player street now mixes all twelve vehicles.

| | six cars | twelve vehicles |
| --- | --- | --- |
| Four fixed views, high quality, ms | 3.1 / 2.9 / 3.0 / 2.9 | 3.2 / 3.0 / 2.9 / 2.9 |
| 16 players, synced frame, ms | 5.4 | 5.8 |
| 16 players, server tick, ms | not recorded here | 1.46 |
| 16 players, CPU 4x slower, frames per second | 65 | 65 |

Close-up triangles: hatchbacks about 14,000, post van 12,000, bus 18,000, scooter 5,000. All budgets still pass.

## The detailed Passat and its rage

BMW and Passat measured one after the other on the same square, in the public build, two runs of 4 s each. The screen runs at about 170 Hz, so frame times cannot drop below about 6 ms; they only show that no frames were lost.

| | BMW 328i | Passat, calm | Passat, raging |
| --- | --- | --- | --- |
| Median / slowest 1% frame, ms | 6.0 / 6.7 | 6.0 to 6.1 / 6.6 to 6.7 | 6.0 / 6.6 to 6.7 |
| Client CPU, ms | 1.00 to 1.14 | 1.15 to 1.20 | 1.11 to 1.22 |
| Draw calls | 139 | 139 | 139 |
| Triangles, mirror included | 178k | 211k | 211k |
| Particles | 5 to 7 | 7 to 13 | 234 to 257 |

The Passat has about twice the close-up triangles of the other cars: about 32,000 on the turntable, against 12,300 and 6,900 at the two distance levels. With all thirteen vehicles, 16 players take 5.5 ms per synced frame, 1.40 ms per server tick and run at 65 frames per second with a 4x slower CPU. All budgets still pass.

## Two more vans: before and after

The Bárdi Autó Caddy and the GLS Sprinter against the release before them, measured within minutes of each other on the same machine, 16 players on one street. The machine was slower that day than for the figures above (the old release also dropped from 65 to 42 frames per second with a 4x slower CPU), so only compare within this table.

| | thirteen vehicles, one run | fifteen vehicles, two runs |
| --- | --- | --- |
| Synced frame, ms | 8.3 | 7.0 and 6.8 |
| Client CPU, ms | 3.00 | 2.90 and 3.18 |
| Server tick, ms | 1.80 | 1.73 and 1.81 |
| Frames per second, CPU 4x slower | 42 | 43 and 42 |

No measurable difference; all budgets pass. Close up the Caddy has about 11,600 triangles and the Sprinter 12,300.

## Tuning, anti-lag and new interface

Measured after the change only, on the same machine, so this is not a comparison: 16 players on one street take 5.9 ms per synced frame, 2.52 ms client CPU and 1.62 ms per server tick, and run at 62 frames per second with a 4x slower CPU. All six budgets pass.

## Modelled parts, opening cars and new flames: before and after

The previous release and this one, built and measured one after the other on the same machine, 16 players on one street.

| | before | after |
| --- | --- | --- |
| Synced frame, ms | 6.7 | 6.5 |
| Client CPU, ms | 3.15 | 3.24 |
| Server tick, ms | 2.05 | 1.89 |
| Frames per second, CPU 4x slower | 43 | 48 |
| Triangles, alone | 137,184 | 199,280 |
| Triangles, full street | 163,888 | 309,376 |
| JS heap, MB | 96 | 122 |

Speed is the same within what varies from run to run; the bots move, so triangle counts on the full street vary too. The cost is in triangles, about 26 MB more memory and 0.88 MB more to download. All six budgets pass. The first version drew the modelled parts up to 26 m away and took 7.1 ms with 352,832 triangles, so other cars now switch to the simpler model at 16 m. That run was made earlier than the two in the table.

A car standing open or in x-ray takes about 40 to 53 draw calls and 50,000 to 108,000 triangles on its own. Cutting a body open takes 24 to 190 ms, once per car and build, the first time it is opened.

## Thirteen more cars: before and after

The previous release and this one, measured one after the other on the same machine, 16 players on one street.

| | 15 vehicles | 28 vehicles |
| --- | --- | --- |
| Synced frame, ms | 6.8 | 6.9 |
| Client CPU, ms | 3.14 | 2.89 |
| Server tick, ms | 1.76 | 1.99 |
| Frames per second, CPU 4x slower | 43 | 46 |
| Triangles, full street | 360,352 | 269,408 |
| JS heap, MB | 119 | 141 |

One run each, and the bots drive differently every time, so only large differences mean anything; the triangle count depends on who is near the camera. There is no measurable change in speed. The part library grew from 0.88 MB to 1.2 MB to download. All six budgets pass.

## Car bodies rebuilt from measurements: before and after

The previous release and this one, measured one after the other on the same machine on 2026-12-31, 16 players on one street.

| | old bodies | new bodies |
| --- | --- | --- |
| Synced frame, ms | 6.5 | 6.8 |
| Client CPU, ms | 2.89 | 3.28 |
| Server tick, ms | 1.95 | 2.35 |
| Triangles, full street | 252,014 | 279,862 |
| Triangles, alone | 199,280 | 208,824 |
| JS heap, MB | 129 | 189 |

One run each, so only large differences mean anything. The new bodies cost about 5% more triangles when alone. Heap size swings with garbage collection and was not investigated further. The run with the CPU slowed 4 times is left out, because the two runs showed different views. All six budgets pass.
