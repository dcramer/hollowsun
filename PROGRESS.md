# The Hollow Sun playtest ledger

## LAN play · 2026-12-15

- [x] Added [LAN hosting](README.md#play-over-a-lan), [direct IP joins](docs/station/lan-join.png) and address-aware invites. One computer can host and play. A guest only needs a browser.
- [x] Tested two Chromium clients served from different ports. The guest looked up a private room, joined, copied an invite and reconnected to the same seat after dropping the socket. Both clients launched together with eight bots.
- [x] Verified the Windows LAN IP on a WSL NAT installation. Ten Windows socket clients received game state. Chromium in WSL loaded the game over HTTP from the Windows address and deployed using a bare IP. Ctrl+C closed the Windows listener.
- [x] Passed 165 automated tests, the WebGL browser run and multiplayer checks. The eight-second load test delivered 15 updates per second per client with ten clients and refused the eleventh.
- [ ] Check a second physical machine on the same network and run a full ten-person session. The Windows and WSL tests share a computer.

## Paired playtests · 2026-12-15

- [x] Added optional [side swaps](docs/station/side-swap-lobby.png) to private rooms. The same squads play both factions on the same opening. Every four pairs cover all four starts. Quick Play keeps its existing rules.
- [x] Added a [two-round report](docs/station/side-swap.png) and JSON export. The example uses two complete AI rounds on Dock A and Med Lab. The Chromium test uses forced endings to check the swap, command tools, scoring, export and next lobby. Verified the report layout at 960×720, 1152×648, 1280×768 and 1440×900.
- [x] Passed 160 automated tests and the hardware WebGL browser run. Tested ten socket clients including a reconnect after a side change, team visibility, team chat and stale orders. The load check delivered 15 updates per second to all ten clients for eight seconds and refused the eleventh.

### What the AI games suggest

The [first 36 games](docs/station/field-tactics.jsonl) and [72 more](docs/station/field-tactics-repeat.jsonl) cover each of nine opening strategy combinations three times on every layout. The station and bot code were held fixed at `6731207` for the repeats. Replay the additional seeds with `node test/balance.js 72 6264 matrix`. Vanguard won 68 of 108 games. Median length was 20:10. Bases fell in 105 games and three reached the time limit.

| Starting bays | Vanguard wins | Vanguard led kills | Vanguard led rig time | Vanguard found enemy base | Brood found enemy base |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dock A vs Dock B | 17/27 | 21/27 | 13/27 | 02:56 (27) | 00:53 (27) |
| Uplink vs Dock B | 24/27 | 22/27 | 18/27 | 03:14 (27) | 01:10 (24) |
| Dock A vs Med Lab | 7/27 | 24/27 | 5/27 | 07:14 (20) | 00:58 (27) |
| Uplink vs Med Lab | 20/27 | 26/27 | 17/27 | 12:29 (25) | 02:57 (27) |

Times are medians among successful scouts. Counts in parentheses show how often each side found the enemy. At Dock A against Med Lab the Vanguard dealt base damage in 19 games, first doing so at a median 08:00. Brood did so in all 27 at a median 01:47. Vanguard won 8 of 9 at Uplink against Dock B in each batch. All three Vanguard opening plans struggled at Dock A against Med Lab. Even Entrench, with 26 wins in 36 games overall, won only 4 of 9 on that start.

In a separate copy, moving Coolant and Biosphere 6.25 m toward the center line on seeds 6228–6263 changed Vanguard wins in table order from 5, 8, 3, 5 to 3, 5, 3, 8 out of nine each. The weakest start stayed at three wins. The live map and combat values are unchanged.

### Next human test

- [ ] Play all four pairs with AI fill off and ten people. Repeat with the squads starting on opposite factions. Prioritize control of Coolant at Uplink against Dock B and Biosphere at Dock A against Med Lab. Record whether a team wins fights but loses extractor time or leaves its base exposed.
- [ ] Save the report after each pair. [Compare the exports](scripts/compare.js) with `node scripts/compare.js ~/Downloads/hollow-sun-round-*.json`. Check first damage, scouting and production separately for each round. Players may remember the return route even though map knowledge resets. A full roster counts connected seats and cannot verify that the same ten people stayed for both rounds.

## Combat motion and squad movement · 2026-12-15

- [x] Rebuilt the [six Blender rigs](art/poses/README.md) on the current models and exported 16 actions. Reopening the saved scene produced the same animation file byte for byte. The [field manual clip](docs/station/brood-attacks.mp4) shows the five attacks in slow motion from two angles.
- [x] Matched the first-person claw to the attacking limb and carried the attack phase in snapshots. On ramps, feet adjust to local height and the body follows the grade. Wall poses use the surface normal and actual distance to the face. The server applies the same body adjustments to hit regions. The browser test checks the five grounded rigs at 16 angles on a 32% incline, with a 35 mm limit on settled ankle height error.
- [x] Shooters can return fire on the way to cover. A failed scout can help retake a second rig and try another crossing. Opening routes now account for the team's own starting bay. See [squad decisions](DESIGN.md#field-decisions).
- [x] Passed 152 tests, Chromium on hardware WebGL at 30, 60 and 144 Hz animation timesteps, and the multiplayer tests with 30–174 ms simulated round trips. The eight-second socket load check delivered 15 updates per second to each of ten clients. The eleventh was turned away.

[36 bot matches](docs/station/field-tactics.jsonl) covered the nine opening pairs on each of four layouts. Replay with `node test/balance.js 36 6228 matrix`. Vanguard won 21 games and Brood won 15. There were 34 base destructions and two time limits. Median duration was about 21 minutes.

| Vanguard wins by start | Dock B | Med Lab |
| --- | ---: | ---: |
| Dock A | 5/9 | 3/9 |
| Uplink | 8/9 | 5/9 |

- [ ] Check Uplink against Dock B and Dock A against Med Lab in human 5v5 with sides swapped. Compare time to scout the opposing bay and first core damage. Vanguard led in kills in 30 games but led in production in only 13. One game per strategy and layout combination leaves substantial uncertainty.
- [ ] Inspect foot contact in moving crowds and at catwalk edges. The ramp test measures settled poses. The contact tests check directional melee traces against animated hit regions, which still approximate the full claw path.

## Field tactics · 2026-12-15

- [x] Added continuous turns, short visual memory, flanking pairs, pack ambushes, retreats behind cover and research responses to visible equipment. [Six new tests](test/tactics.test.js) exercise these decisions, including a target disappearing behind a wall.
- [x] 145 unit tests passed. Repeating seeds 1000–1015 produced ten Vanguard wins, six Brood wins and sixteen base destructions. Brood won all four Dock A vs Med Lab starts. Keep that layout under review alongside the strategy pairings.

## Combat, squad AI and private matches · 2026-12-15

- [x] Vanguard and Brood each roll one of [three squad plans](DESIGN.md#ai-openings). They change research, move the pair to a different well, investigate separate bays, react to base alarms and check for observed targets before calling a strike. Fixed an assignment that sent both early raiders to the same bay. Scouts can approach quietly. Spitters keep their distance, and both teams can heal nearby allies.
- [x] Reduced the Spitter from 126 to 100 HP and from 34 to 25 damage. A marine with 125 HP survives four body impacts or three visor hits. The broad bile effect stays. A shielded core takes half as much direct damage as before from a Skitter until Eclipse or minute 21. Extraction damage is unchanged.
- [x] Rechecked the original 1.82 m downward bite and the straight run through a stationary opponent. Three directional traces now check the animated victim, walls and cover. These approximate the swing. They do not follow each rendered claw tip. Enemies stop forward movement and allow a slide. Allies can share a doorway. See [contact tests](test/contact.test.js).
- [x] [Private ready room](docs/station/ready-room.png), frozen economy before launch, shared countdown and team-only support requests. Press **H** to request help or **Y** to answer. A nearby bot can respond if teammates leave a call unanswered.
- [x] All 139 unit tests passed. Hardware Chromium checked both sides, the six animated rigs, visor effect, lobby controls and a bot answering a support call. [Ten socket clients](test/latency.js) tested 30–174 ms simulated round trips plus jitter, interruption, reconnection, synchronized launch, a crossing shot, a subsequent miss and reset. The separate eight-second load test delivered 15 updates per second to each of ten clients and refused an eleventh.

### Bot results

[52 full match logs](docs/station/strategy-rounds.jsonl) include time to discover the opposing base, first damage, damage sources, hits without a nearby defender, rig uptime, spending decisions, research and changes of target well. All 52 reached both gate phases. Fifty ended in a destroyed base and two reached the time limit.

| Sample | Vanguard wins | Brood wins | Median duration |
| --- | ---: | ---: | ---: |
| Original seeds on 60bc3d9 | 1/16 | 15/16 | 18m 40s |
| Same seeds with the current rules and AI | 8/16 | 8/16 | 18m 22s |
| All nine strategy pairs on all four layouts | 21/36 | 15/36 | 18m 07s |

Reproduce the two samples on `4b424a9` with `node test/balance.js 16 1000` and `node test/balance.js 36 5040 matrix`. Append `--detail` for player hits, structure hits, misses, ambushes and critical contacts by form or loadout. Pellets count separately. The changes to contacts, strategy and damage interact, so the comparison cannot isolate a single cause.

| Vanguard wins by start | Dock B | Med Lab |
| --- | ---: | ---: |
| Dock A | 6/9 | 4/9 |
| Uplink | 7/9 | 4/9 |

- [x] **Balance.** Ran two further batches of 36 games. See [paired playtests](#paired-playtests--2026-12-15) for the start breakdown and the remaining human checks.
- [ ] **Human 5v5.** Test ten people across real connections, swap factions on every start pair and compare aim, ambushes, climbing hitboxes, requests, reconnection and time to first paid life.

## Spitter splash · 2026-12-15

- [x] A direct hit spreads a dense film across most of the marine's view. The lower edge stretches and drains, opening sight lines from the top. Replaced the [live capture](docs/station/visor.mp4) and checked both factions in Chromium. The film lasts 2.2 seconds. The subsequent combat pass changed damage separately.
- [x] The [render test](test/materials.js) compares a frozen, powered Fusion frame with and without the film. It counts pixels where any colour channel changes by at least 12 of 255. At 0.24 s a central hit changed 64% of pixels, up from 7% on `60bc3d9`. An off-centre hit changed 58%. At 1.45 s the centre hit affected 33%, and at 2.21 s zero pixels differed. These figures measure screen coverage, not opacity.

## Earlier 5v5 review · 2026-12-15

[Paired bot matches](docs/station/hitbox-rounds.jsonl) use the same 16 seeds on each build, four per start pair. Reproduce with `node test/balance.js 16 1000` on the indicated revision. Each run simulates ten bots at 30 Hz without a browser or network. A seed fixes the opening and random sequence. Different actions during play can change which random values each bot uses.

| Build | Brood wins | Vanguard led in kills | Vanguard led in production | Median duration |
| --- | ---: | ---: | ---: | ---: |
| fa24350 · initial | 10/16 | 16/16 | 12/16 | 19m 21s |
| 60bc3d9 · animated hitboxes | 15/16 | 12/16 | 4/16 | 18m 40s |

All 16 rounds on 60bc3d9 reached both gate phases and ended with a destroyed core or hive. Vanguard lost all 12 games where they led in kills. Brood won 3/4 Dock A vs Dock B starts and 4/4 of each other pairing. Six winners finished before the scheduled shield collapse without researching breach. These results flag a change in bot outcomes. Human balance and the cause of the shift remain open.

- [ ] **Presentation.** Replace older first-person Brood limbs and outpost art, check foot and wall contact, and verify the same hiding places in blackout, flashlight and mature infestation conditions. Measure dense fights and cold loading on midrange and integrated GPUs. Test directional cues over speakers as well as headphones.

## Visor and weak points · 2026-12-15

- [x] Replaced the height cutoff with oriented body, head and weak-point volumes on all six rigs. The server and the [Field manual](public/inspect.html) use the same region definitions and share the torso, head, jaw and tail animation. Verified idle, running and crouching views, rear impacts, wall climbing, cover and cocoon protection. See [damage rules](DESIGN.md#weak-points).
- [x] Added a marine faceplate, refraction, sliding bile and a clear interval between splashes. Recorded a [silent local WebGL capture](docs/station/visor.mp4) of a Spitter hitting the glass in a socket match. Verified that the commander and shooter do not receive the victim's visor state.
- [x] Passed 125 automated tests, both browser factions, four material checks, socket scenarios and the 5v5 load run. Ten clients received 15 updates per second each. The eleventh was refused.
- [ ] Playtest the 1.25× and 1.5× multipliers and splash duration with human players. Compare server contacts with the displayed poses at higher latency, especially for a climbing Skitter. The volumes approximate the surface and omit decorative extremities.

## Field lighting, sound and instruments · 2026-12-15

- [x] Fitted the [Blender inspection light](art/orbit/Lamp.blend) to all five Vanguard loadouts. The beam moves with the animated case. A nearby wall constrains the light source. Other players see the [illuminated lens](docs/station/compare.html#front). Added [wet deck reflections](docs/station/compare.html#gear) from a second camera and sampled flashlight bounce on HDR hardware. Rebuilding the Blender scene reproduced the same browser mesh.
- [x] Timed vapor, latch sounds and hissing to the match clock at 24 duct grilles and four Coolant outlets. Releases alternate sides independently of combat and game phase. [Watch the 16-second staged game capture](docs/station/night-watch.mp4) with game audio mixed separately or [compare the pressure cycle](docs/station/compare.html#pressure).
- [x] Gave both teams quiet walking on Shift and quieter crouching on X or Ctrl. Checked the [six hearing ranges](DESIGN.md#listening-in-the-dark), AI hearing, movement momentum and private muffled cues. An unseen step transmits a side and volume band to the listener.
- [x] Added reserve digits and reload progress on the [cuff](docs/station/live-cuff.png) and [under the sights](docs/station/live-aim.png). The camera checks whether all four corners of the glass fit onscreen. Removed the redundant flashlight pop-up. Checked Ammo rig, aiming and all five loadouts.
- [x] In Quick Play, verified the transition from [running](docs/station/live-run.png) to [walking](docs/station/live-walk.png). Logged each change from 30 / 120 down to [04 / 120](docs/station/live-low.png) after 26 shots. [Reloading](docs/station/live-reload.png) brought the counter to 30 / 094 before the base resupplied the reserve. The same session used one socket with no browser errors and measured 16.7 ms median and 18.5 ms at the 95th percentile over 241 frames.
- [x] Passed all four lighting checks. The unpowered armor, deck and gear samples measured 1/255. The beam raised the head and armor to 86 and 177 while the unlit deck stayed at 1. The display remained readable. With two lamps and three characters in Fusion at 1440 × 810 on an RTX 5090, 180 frames measured 16.6 ms median and 18 ms at the 95th percentile.
- [x] Passed 119 automated tests, both Chromium factions, WebSocket round reset and a ten-client local load run. All ten clients received 15 updates/s and an eleventh was refused.
- [ ] Measure the reflection and vapor passes on integrated graphics. Check first-contact audibility and reads from the wrist during fights with ten human players, including a laptop speaker mix.

## Living colony and station lighting · 2026-12-15

- [x] Added [Blender growth meshes](art/orbit/Colony.blend), a displaced membrane, climbing vascular tissue, moving capillaries, luminous sacs and drifting spores. [Watch the staged 18-second game render](docs/station/infestation.mp4) or [compare 31 views](docs/station/compare.html#cyst).
- [x] Connected the Hive, Roots, Runner cysts and Brood outposts to server-simulated growth. Verified isolation, alternate supply, reconnecting a cut branch, timed decay, concealment, drag, [optional marine purge](docs/station/purging.png), AI extension and [commander placement](docs/station/runner-order.png). See the [match rules](DESIGN.md#advancing-the-colony).
- [x] Installed the tenth station assembly. Moved the forked support clear of the crawlways. Checked all 457 support placements and the rest of the kit against all twelve vents. Added directional light probes, contact shadows, reflected colour, GGX highlights, depth-filtered light shafts and HDR targets on supported GPUs. Corrected the bridge windows, crane lights and canopy lighting.
- [x] Passed formatting, 116 automated tests, four material checks and the Chromium scenarios for both factions. On an RTX 5090 the staged mature room at 1440 × 810 took 16.6 ms median and 17.4 ms at the 95th percentile across 180 animation frames. Quick Play measured 16.7 ms median over 241 frames on the same machine.
- [x] Verified socket privacy, reconnection, victory and round reset. Ten local clients each received 15 updates/s over eight seconds. An eleventh was refused. [Four seeded AI matches](docs/station/colony-rounds.jsonl) reached both gate phases and ended with core destruction after 14m 11s to 22m 56s. Each side won twice.
- [ ] Measure dense late-game fights on integrated graphics and test visibility, cyst cost and marine drag with ten human players. The four AI results are a progression check.

## Station interiors · 2026-12-14

- [x] Added [nine Blender assemblies](art/README.md#station-equipment) with baked occlusion and simplified meshes. The [comparison viewer](docs/station/compare.html) opens on the Uplink bulkhead. Its Station row compares twelve views taken before and after this pass. Earlier keeps the previous character and lighting studies.
- [x] Lined short piers, both faces of angled dividers and both raised routes. Added pressure gauges, hatches, fan guards, relays, grates and service conduits. [Skyway](docs/station/skyway.png) and [Cargo Bridge](docs/station/bridge.png) follow the ramp heights.
- [x] Added heat recovery cells at [Coolant](docs/station/coolant.png), suspended freight and crane feeds at the loading wells, [optical heads](docs/station/optical.png) at Uplink and a separate [surgical light array](docs/station/medlab.png) in Med Lab. The new fixtures use the station power field.
- [x] Corrected a grid conversion that narrowed the three long flues by 22 cm. Checked equipment bounds against all twelve passages and ran the climb, crossing and descent from both ends. Fixed stale base positions in the capture script.
- [x] Passed 105 tests, formatting, the four lighting checks and the hardware browser scenarios. [Quick Play at Dock A](docs/station/quickplay.png) used one WebSocket with AI backfill. Chromium recorded 241 frames in four seconds at 1440 × 810 on the RTX 5090. Median frame time was 16.6 ms and the 95th percentile was 17.5 ms.
- [ ] Check the additional scenery on integrated graphics and in a ten-human match, including visibility from both sides of each bridge.

## Character reconstruction · 2026-12-14

- [x] Replaced all six field bodies with [registered Blender surfaces](art/README.md#character-sources). Generated original reference sheets, reconstructed the initial meshes locally with TripoSG, then shaped and rigged them in Blender. Two clean exports from the saved masters produced identical browser data.
- [x] Fitted the marine’s pressure seal to the head joint. Moved the [five utility packs](docs/station/utilities.png) off the moving arm and onto the back. Updated the [evolution screen](docs/station/evolution.png) and the two deployment portraits to match the new forms.
- [x] Checked idle, movement, crouch, lamp and room power in the [interactive field manual](docs/station/inspect.png). It opens from the title screen and uses the game renderer without occupying a multiplayer slot. The [portraits](docs/station/cast.png) use different camera distances. The [lineup](docs/station/lineup.png) uses a common metre grid.
- [x] Checked the new crest and jaw sample against the actual Ravager pixels. The previous rectangle included the wall and floor between the blades. The same brightness bounds apply. Checked deployment, refits, growth, controls and six skeletons in Chromium on the RTX 5090.
- [ ] Refine the texture transitions at the marine’s side straps and the inner leg folds on the larger Brood. Check the new silhouettes in a full human match and profile the larger download on slower connections.

## Kestrel Station · 2026-12-14

- [x] Rebuilt the [six character masters and playable rigs](art/README.md#character-sources) in Blender. [Clay study](docs/station/clay.png) shows the surface detail before texturing. [Scale study](docs/station/lineup.png) shows the game materials and poses under studio lights.
- [x] Exported the [glove and forearm](art/orbit/Gauntlets.blend) for both camera distances. Checked the wrist display in [live play](docs/station/burst.png) and four lighting conditions.
- [x] Preserved individual claws, teeth and small fittings during reduction. Checked that soft skin blends across joints, rigid parts keep their own bone and the Luna's fins lift clear when crouched.
- [x] Saved [six matched character close-ups and six room comparisons](docs/station/compare.html). Each pair uses the same camera and lighting setup. [Quick Play](docs/station/quickplay.png) shows a separate live deployment with AI.
- [x] Replaced the first-person surface treatment, cut real openings through the sights and linked the wrist counter to the player's magazine. Added checks for sight clearance and the initial cursor capture click.
- [x] Reworked the [hatches](docs/station/hall.png), [Fusion return lines](docs/station/reactor.png), [Coolant intakes](docs/station/coolant.png) and [Biosphere](docs/station/biosphere.png). Added light scattering, local shadows and reflections on wet deck panels. The extra shadow camera and screen-space reflection pass run on hardware WebGL.
- [x] Checked the blackout, flashlight and powered encounters. Updated the Brood material sampling coordinates for its lower camera. The old regions covered the floor and legs. The original brightness thresholds still apply.
- [x] Checked a local [Quick Play deployment](docs/station/quickplay.png) with AI, a locked pointer and a single WebSocket. The first click preserved 30 rounds. The [wrist and HUD](docs/station/burst.png) both read 26 after four shots. Over four seconds at 1440 × 810 in headless Chromium on an RTX 5090, the median interval between animation callbacks was 16.7 ms and the 95th percentile was 33.9 ms in the glove test. The sample covered a reload and the spawn corridor.
- [x] Reduced the remote gloves and sleeves from 110,724 to 25,400 triangles per marine. The local player keeps the full-detail pair.
- [ ] Compare performance and visibility on lower-end GPUs and displays during a human 5v5. Screen-space reflections fade at the screen edge and only include visible objects.

## Kestrel Station · 2026-12-13

- [x] Replaced the setting, [title art](docs/station/title.png), field signage, gear and surface palette. [Coolant](docs/station/coolant.png), [Fusion](docs/station/fusion.png), [Biosphere](docs/station/biosphere.png) and [the dock](docs/station/dock.png) each have a landmark. Pressure doors show the destination and use the same well letters as command.
- [x] Built [six playable bodies](docs/station/lineup.png) in Blender. The single Vanguard rig takes interchangeable equipment. The five Brood forms have different silhouettes, joint layouts, surface finishes and movement. Checked skeleton updates at 30, 60 and 144 Hz. The [art notes](art/README.md) include both source scenes and export steps.
- [x] Rebuilt six human structures and extraction sockets. Checked [construction](docs/station/construction.png), [Armory refits](docs/station/refit.png), [Drill](docs/station/drill.png), [Root](docs/station/root.png), [evolution](docs/station/evolution.png) and [research](docs/station/research.png) in Chromium.
- [x] Verified the same encounter under [blackout](docs/station/blackout.png), [flashlight](docs/station/flashlight.png), [Drill power](docs/station/fusion.png) and [Brood vision](docs/station/brood.png). The 95th percentile of sampled display luma for the Ravager head and marine armor was 1/255 without power and 192/255 in the beam. The deck outside the beam stayed at 1/255. Keep these samples separate from display calibration on real hardware.
- [x] Added four possible start pairs and hidden enemy bases. Checked all 40 faction, opening and well combinations in the [route viewer](docs/routes.html). Tested all 20 starting positions for five metres of clear movement. Staggered the first marine beside each Armory to allow an immediate barricade.
- [x] Tested free deployment, paid gear, hidden growth, research, gate phases, delivery, reconnect, victory and reset over WebSockets. A separate eight-second local run carried ten clients at 15 snapshots per second each and refused an eleventh. [Simulation results](DESIGN.md#playtest-questions) cover each starting configuration.
- [x] Made the server accept delayed heartbeat replies from joined players. A loopback client deliberately ignored one ping and then responded. It received 642 snapshots across three heartbeat intervals and left normally. A subsequent live Quick Play run received 814 packets on one socket without a browser error. The field and command browser test now checks socket counts across both deployments.

### Hardware verification

On WSLg, headless Chromium reported ANGLE over D3D12 on an NVIDIA GeForce RTX 5090. The full browser run passed with one connection per deployment, both firing and aiming orders, reloads, crouch, repair, command, research, all six skeletons, evolution and audio. The software reruns under load timed out once at reload and once entering the equipment panel. The field client now transmits reload and ability inputs on keydown.

A separate [Quick Play](docs/station/quickplay.png) run with AI and the [flashlight on](docs/station/beam.png) used one connection and reported no browser errors. From click to field visibility took 14.9 seconds. A stationary 1600 × 900 view in Uplink recorded 499 animation frame intervals over 9.016 seconds, averaging 55.3 FPS. Median frame time was 16.7 ms and p95 was 33.3 ms. The host was under heavy CPU load. This short sample cannot predict combat performance or end-to-end input latency.

### Outstanding checks

- [ ] Profile cold server startup and join time. Repeat the first-frame connection check with several simultaneous software WebGL clients.
- [ ] Run paired human 5v5 matches on each layout. Brood won both Dock B starts and Vanguard won both Med Lab starts in the four-game sample. Repeat each pairing with different seeds and players. Record time in starter form, vent use, equipment losses, southern rotations and sight lines from bases to the two outer wells.
- [ ] Profile frame times, loading and texture memory in a full fight on lower-end discrete and integrated GPUs. Compare visibility on multiple calibrated displays. Confirm that turning toward a lit doorway does not give away a stationary scout in an adjacent recess.
- [ ] Measure latency, hit registration and reconnects across physical networks. Check high-polling mice, headphones and speakers with ten people playing.
- [ ] Replace remaining first-person limb geometry and organic structure meshes with species-specific sculpts. Inspect foot placement on ramps, wall attachments and collisions between adjacent bodies under heavy movement.

---

## Historical development notes

The following entries, screenshots, teaser and balance results document the earlier gothic setting. The current build and remaining work are listed above.

## Equipment, evolution and research

- [x] Wrote the [game design document](DESIGN.md) with research dependencies, abilities, costs, recovery rules and counterplay. A test checks the numeric tables against shared gameplay data. Each faction gets eleven permanent research choices. Afterimage rewards a sustained lantern sweep. Blood trail turns a successful ambush into a signal for the pack.
- [x] Removed the class picker and queued equipment. Every life begins with a free [starter](docs/equipment.png). Vanguard change slots at a supplied [Armory](docs/armory.png). Checked two-slot costs, purchase failures, salvage, a destroyed home station and a forward station losing power when its Drill dies.
- [x] Brood spend in the field and stay vulnerable inside a [pulsing shell](docs/molt.png). Checked immobilization, lost spawn protection, interruption by death, blocked growth, capture exclusion, hatch timing and carried health. Bots follow the same prices, station and growth rules.
- [x] Built the [solar well](docs/well.png) in [Blender](art/Well.blend) and checked the WebGL capture inlays, eclipse lens and both factions' installations. The well changes shape with control and construction.

## Combat and controls

- [x] Added raw mouse input with a pointer-lock fallback. Tested coalesced events and single-axis spikes. Under Chromium pointer lock an injected 610-pixel vertical jump left the intended one-pixel vertical movement and eight horizontal pixels intact.

- [x] Built 11 editable actions in [Blender](art/poses/Hollow%20Sun.blend) from [three pose studies](art/poses/README.md). Checked a second export from the saved scene against the browser data byte for byte. The [motion study](docs/stride.mp4) shows all six bodies under studio lighting in WebGL.
- [x] Separated the Vanguard's gloves and bracers from the chest, reweighted the boots and cloak, and tied the camera and first-person limbs to the movement cycle. Checked 2,160 first-person frames across all ten loadouts. The [motion tests](test/motion.test.js) cover loop closure, negative preview IDs, foot travel and wing timing.
- [x] Rebuilt boot, claw, tread and splash cues. Five repeated steps at 4.33 m/s with music and room beds disabled measured about 18 dB lower on dry stone and 22 dB lower in water than the previous recordings at the same master setting. Verified that **Your footsteps** persists after a reload and changing it leaves other players' levels alone.

- [x] Redid damage and recovery for all ten primary attacks on the 30 Hz server clock. The Vesper now needs four hits instead of eight against a starting Skitter. The interval is six ticks instead of four. A Skitter's pounce stops at contact and still requires an aimed strike.
- [x] Removed the field reticle and central hit indicators. Checked the five physical sights, movement, reload, recoil, ejection and impacts. A [reload frame](docs/reload.jpg) and [sight picture](docs/sights.png) show the first-person view.
- [x] Fixed shooting while zoomed. Real left and right mouse presses in both orders reached the server and expended ammunition. Verified reload and command handoff.
- [x] Added hold-to-crouch on X or Ctrl for both sides. Camera, third-person stance, hit height, movement and footfalls change together. Checked [crouching behind field cover](docs/crouch.png).
- [x] Smoothed directional gait, stopping, wing folding and dash transitions. Exercised all six skeletons at simulated 30, 60 and 144 Hz, including a turn, dash, jump, crouch and stop. Checked Skitter wall movement and Luna flight separately.

### Opening duels

Measured by [the combat tests](test/combat.test.js) with full health, no team upgrades and no healing. Elapsed time runs from the first damaging contact to the killing blow. The last column gives the same engagement with 35 additional target HP.

| Engagement                             | Hits | Elapsed | Hits against plating |
| -------------------------------------- | ---: | ------: | -------------------: |
| Vesper at 5 m against a Skitter        |    4 |  0.60 s |                    6 |
| Skitter against a Vanguard in the open |    3 |  0.73 s |                    4 |
| Skitter with a charged ambush          |    2 |  0.37 s |                    3 |

A missed Vesper shot adds 0.20 seconds. In the missed-opener test the target falls 0.80 seconds after the first trigger press. [Design notes](DESIGN.md) list equipment stats and progression.

## World and construction

- [x] Matched the lighting on bodies, first-person gear, claws and structures to the room. The [same-camera comparison](docs/materials.jpg) shows the earlier materials on the left and the revised ones on the right. In the powered Nave, 95th-percentile brightness on the Vanguard cuff fell from 185 to 137 and on the Ravager claw from 203 to 112. The sample of stone beside the Vanguard stayed at 110. These are 8-bit display values from the staged full-quality WebGL frames. Run [`npm run materials`](test/materials.js) to check relative brightness, blackout and lantern response on the local renderer.
- [x] Rebuilt the [Nave](docs/eclipse.png) with a chained shell, branching [fractures](docs/fracture.png) as passages open, upper windows, moving firelight and [broken reflections](docs/reflection.png). Checked all five Brood first-person views, including the [Skitter at the same approach](docs/stalk.png). These are staged WebGL captures with the HUD hidden.
- [x] Linked footfalls and splashes to the camera stride and visible leg poses. Tested quiet movement, airborne suppression, Skitter ambushes and closed gates in the [acoustics suite](test/acoustics.test.js). Verified five stereo layers and playback from the 35-cue sound bank in Chromium. The [16-second example](docs/field-audio.m4a) uses staged events recorded from the game's Web Audio output. The encoded clip measured −21.6 LUFS integrated and −4.4 dB true peak.

- [x] Rebuilt the Sepulchre around two bent gatehouses, projecting chapels, rear approaches and four shafts. The playable floor spans 190 × 141.25 m. Tested the slopes of the [Aqueduct](docs/aqueduct.png) and [Ash Walk](docs/ash-walk.png) in both directions, including visibility over the crest, impacts, build exclusions and sliding along angled walls. Updated the field chart and commander view.
- [x] [Sealed each of 30 doorways in turn](test/approaches.test.js) with the progression gates still closed. All five wells remained connected to both starting areas on a 0.625 m grid with 1.1 m clearance. Then blocked every door on the first path at once and found a second path for all ten combinations of base and well. [Compare both routes in a browser](docs/routes.html) or [view the Nave example](docs/routes.png).
- [x] Replaced floor tunnels with 12 unlit [high flues](docs/flue.png). Tested both lips, wall ascent, passage, exit and exclusion of larger bodies. The bot matches recorded 57 to 105 flue entries per round. An entry counts a Skitter reaching the sill and does not imply a full traversal.
- [x] One [Vanguard body with interchangeable equipment](docs/refit.png) and five [Brood forms](docs/forms.png). Compared the six [in-engine models at a common scale](docs/scale.png). The smallest is 0.66 m and the largest reaches 3.54 m including tusks.
- [x] Compared [Drill power](docs/drill.png), [blackout](docs/hidden.png), [lantern](docs/lantern.png) and [combat flash](docs/flash.png) with the Ravager and camera fixed in the Nave. The [comparison sheet](docs/light.jpg) uses the field renderer with the view model hidden. Damaged Drills flicker. Losing one interrupts local power for eleven seconds. A crouching Skitter can keep an ambush ready while moving quietly through a dark pocket.
- [x] Created two new structure sheets and twelve solid meshes. Compared [Vanguard](docs/citadels.png) and [Brood](docs/colonies.png) structures against players. Both home bases start complete. All ten deployables build over time.
- [x] Verified [footing, framework and fitting](docs/stages.png) and [rooting, gestation and hatching](docs/hatching.png). Tested assistance, damage, collision height, repairs, supply loss, recovery and activation. Placed and helped finish a [barricade](docs/fort.png) in the browser.

The [nine-second silent clip](docs/motion.mp4) uses staged events rendered frame by frame in WebGL. It shows aimed combat, reload, a Brood attack and accelerated construction. It does not measure rendering performance.

## Cinematic teaser

- [x] Produced a [32-second film](docs/the-hollow-sun-teaser.mp4) with ten original animated shots, custom title effects and a stereo score. The film contains no gameplay capture. The [production notes](art/teaser/README.md) link the boards, motion prompts and source files.

## Match verification

- [x] Passed 91 automated tests with `npm test`. The [Chromium test](test/browser.js) passed at 1152 × 648 with both faction paths, the locked mouse spike, audio, placement, repairs beside the Armory, aimed fire, command, exit and all six skeletons. The private fixture grants lumen so it can verify both transaction failures and successful purchases. Run `DISPLAY= npm run browser` for headless Chromium on Linux.
- [x] Two browser sessions shared a private match, invite, team chat, equipment selection, exclusive command and transfer on disconnect. Placed a Drill at a well and checked the [commander view](docs/command.png).
- [x] Tested [research](docs/research.png), refitting, an evolved attack, [victory](docs/result.png) and a fresh round using a browser fixture with extra resources, faster research and a forced base defeat. Separately verified spending, gate openings, delivery, late join, reconnection, victory and reset across compressed and plain WebSockets with `npm run network`.
- [x] Ten local WebSocket clients each received 15 snapshots per second for eight seconds. The server sent 1.50 Mbps total in this run and rejected the eleventh client. Reproduce with `npm run load`.
- [x] [24 seeded 5v5 bot matches](docs/rounds.jsonl) ended in base destruction between 13:36 and 22:51, with a median of 21:00. Vanguard won 10 and Brood won 14. Both shortcuts opened every round. Teams delivered 46 of 48 fragments. The first rig came online at 0:16. The first new primary or hatched form appeared between 0:46 and 1:56. The first damage or armor project finished between 2:20 and 3:45. Luna and Vigil appeared in 23 matches each, Behemoth in 17 and Bastion in 11. Run `node test/balance.js 24` for seeds 1000 through 1023.
- [x] Checked the [title screen](docs/title.png). Prepared a WebGL field frame before taking a seat. Verified live [Vanguard](docs/vanguard.png) and [Brood](docs/brood.png) spawns in private rooms. Joined a public bot match, moved and used the lantern at full health.

## Open playtest work

- [ ] Measure how long a forward spawn leaves a player without access to an Armory. Check whether denying the home station is too punishing and whether a teammate can reasonably protect a seven-second evolution.
- [ ] Reproduce vertical jumps with physical mice at different polling rates. An isolated very fast flick may be filtered. Check raw input and the ordinary pointer-lock fallback.

- [ ] Review heel slip on stairs, cloak intersections in deep crouches and paw or belly clipping during fast changes of direction. The animation tests allow some surface penetration. The runtime leg solve redirects the Blender contacts for strafing.

- [ ] Check whether human squads use the raised crossings to rotate between wells. Watch for spawn pressure from the rear entrances and repetitive flue entries by bots.
- [ ] Compare direct attacks on the shield to researching a breach. Fourteen of 24 bot matches finished that project.
- [ ] Test ambush reaction time, equipment loss and the influence of early research with coordinated human 5v5 teams. The bot sample cannot establish competitive balance.
- [ ] Measure latency, reconnection and shot registration with players across internet connections. The concurrency test used loopback.
- [ ] Profile real gaming GPUs and compare shadow visibility on several physical displays. Chromium used software WebGL here.
- [ ] Playtest the mix on headphones and speakers with full squads. Check whether distant attacks mask nearby steps and whether listeners can locate a moving Skitter before and after a gate opens.
- [ ] Inspect backs of reconstructed meshes and extreme wall, wing and cloth poses from additional player viewpoints. Hidden surfaces were inferred from the painted references and tips can still intersect geometry.
