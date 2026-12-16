# The Hollow Sun

Kestrel Station promised clean fusion power. The drill crew brought back a colony. Corporate sent the Vanguard to recover its investment.

A browser FPS/RTS for two teams of five. Marines buy equipment at an Armory. Brood evolve in the field. Both need a working supply line, and whoever holds the wells controls the light.

![A Ravager and a Vanguard at the Fusion well](docs/station/fusion.png)

The **Field manual** on the title screen opens a [3D viewer](public/inspect.html) in the running game. Drag to turn a character, scroll to zoom and use the motion button to cycle through idle, running and crouching. On a Brood body, press it again for a slow [attack preview](docs/station/brood-attacks.mp4). **Weak points** shows critical hitboxes in orange and the marine's front visor in blue. Switch the station power and flashlight independently. Select the Vanguard’s utility to see its mount from behind.

[Character portraits](docs/station/cast.png) · [Vanguard equipment](docs/station/utilities.png) · [Compare the previous and current WebGL scenes](docs/station/compare.html) · [Coolant intake](docs/station/coolant.png) · [Biosphere canopy](docs/station/biosphere.png) · [Reactor](docs/station/reactor.png)

[Blender clay study](docs/station/clay.png) · [Character sources and triangle budgets](art/README.md#character-sources) · [Quick Play at Dock A](docs/station/quickplay.png) · [See the six playable bodies at scale](docs/station/lineup.png) · [Look out from the dock](docs/station/dock.png) · [Explore the routes from all four starts](docs/routes.html) · [Read the design](DESIGN.md)

[Station equipment in Blender](art/README.md#station-equipment) · [Uplink bulkhead](docs/station/hall.png) · [Skyway](docs/station/skyway.png) · [Cargo Bridge](docs/station/bridge.png) · [Med Lab](docs/station/medlab.png) · [Freight](docs/station/freight.png)

## Play

Use Node 26 or newer and a desktop browser with WebGL 2, hardware acceleration, a keyboard and a mouse. If you use fnm, run `fnm use --install-if-missing` in the repo to install and select the version pinned in `.node-version`.

```sh
npm ci
npm run play
```

Run `npm ci` once after cloning. Then use `npm run play` to start a local game and open your default browser. Under WSL the server runs in Linux and the browser opens in Windows. The launcher waits for navigation to load and reuses an existing game on the same port. The default is [localhost on port 3000](http://localhost:3000). To use another port in WSL, run `PORT=3002 npm run play`. Press **Ctrl+C** in the terminal that started the server to stop it.

**Quick Play** joins Frontline on the server that supplied the page. A new server started by `npm run play` listens on localhost only.

### Play over a LAN

One computer runs the match server and can also run a player. The server handles movement, combat, AI, resource production and command orders. Closing the host's browser leaves the server running. Stopping the server ends its matches.

1. **Host** on a trusted local network with `npm run host`. Keep the terminal open. The command opens the game and prints a shareable address such as `http://192.168.1.42:3000/`.
2. **Join** from another computer on the same network by opening that URL in a browser and selecting Quick Play. Only the host needs Node and the game files. For a private match, open the host's invite link instead.
3. **Already running the game?** Open [Match Browser](docs/station/lan-browser.png) → [Join by IP](docs/station/lan-join.png). Enter the host IP, an `IP:port` pair or a full invite link. A bare IP uses port 3000. The optional six-character code selects a private room. Leave it blank for Frontline. Your callsign and settings stay local.
4. **Stop hosting** with **Ctrl+C**. There is no automatic host migration.

On WSL, `npm run host` runs the simulation in Linux and uses `node.exe` on Windows to accept connections on the Windows LAN IP. It requires Windows Node on the WSL PATH and working localhost forwarding. The launcher selects a private IPv4 address and makes no permanent port or firewall changes. If the host can play but a guest cannot connect, check the printed address, that both machines can reach each other, and whether the host firewall allows the game on the private network.

Use `npm run host -- --no-open` to host without opening a browser. To choose an adapter or alternate port from a Linux or WSL shell, run `LAN_IP=192.168.1.42 PORT=3002 npm run host` with your own address. On WSL use the Windows adapter address.

### Private matches

Choose **Match Browser** to create a private 5v5. Use **Invite** in the [ready room](docs/station/ready-room.png) or **Esc → Invite link** in play. For a LAN game, open the host machine's LAN address before copying the link. Leave AI fill on to play with fewer than ten people. Turn it off to reserve all ten spots for people. Once both sides are full and every human is ready, a shared three-second countdown starts. Cancel ready or disconnect to stop the countdown. For immediate practice, turn off the ready check when creating the room.

For a rematch, choose **Match Browser → Private match → Swap sides after round one**. Your squad stays together and [changes factions](docs/station/side-swap-lobby.png) on the same two starting bays. Ready up before each round. After the second game, choose **Compare rounds** on the results screen or **View both rounds** in the lobby. You can [compare scouting, income and base damage](docs/station/side-swap.png) and use **Save JSON** to keep the results. The next pair uses different starting bays.

The Node process serves the browser client, the live room list at `/rooms` and the game socket at `/play`. Running the server directly with `npm start` defaults to `0.0.0.0` and port `3000`. Set `HOST` and `PORT` to override either. For an internet host, use HTTPS with a reverse proxy that forwards WebSocket upgrades on `/play` to the same process. Rooms are held in memory. A private room code works as an invitation and anyone with the link can join a vacant slot.

## First match

1. Start as a Vanguard with a Vesper and Jet dash or a Brood Skitter. Go with a teammate. Follow the signs to Freight (D) or Launch (E). Scout both enemy bays before committing to a raid. Hold **C** briefly to check passages your team has scouted. If a door is defended, try a rear passage or follow the rising floor to one of the two bridges. Every well has multiple approaches.
2. Stand inside a well ring to claim it. Ask for a Drill or Root, then hold **E** next to the structure to help build. A vacant commander slot has an AI director.
3. Try **F** in a dark corridor. Vanguard flashlights expose ambushes and give away the bearer. Brood echoes briefly reveal warm bodies in line of sight. As a Skitter, hold **Space** and move into the wall beneath a striped ventilation hatch to climb inside. You can crouch or wait in shadow for one second, pounce with **Q**, then strike within a second for double damage. On the veined floor of a working Root, the wait drops to 0.6 seconds and injured Brood regenerate faster after combat.
4. Secure two working wells. As Vanguard, press **E** at an [Armory](docs/station/armory.png) to change your primary and utility. As Brood, find a sheltered spot on open ground and press **L** to [evolve](docs/station/evolution.png). You are vulnerable while growing. **B** buys one upgrade per life. Each death costs your equipment or form. You keep your savings and respawn with the free starter. See the [prices and research tree](DESIGN.md#research-tree).
5. Destroy enemy extraction to cut supply. Breaking a working Drill also cuts the local lights for 11 seconds. Carry a fragment home when the pressure gates open. Destroy the rival core or hive to win. At the 24-minute limit the healthier base wins. Accumulated production breaks a tie.

| Field controls        | Action                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| WASD, Shift, Space    | Run, hold Shift to walk quietly, jump. Hold Space against a wall as a Skitter                      |
| X or Ctrl             | Hold to crouch for the quietest steps on either team                                               |
| Mouse, left, right, R | Look, attack, hold for sights or focus, reload. Fire while aiming with either button pressed first |
| Q, F                  | Use equipped ability, toggle flashlight or echolocation                                            |
| V, left, right        | Preview cover, build, cancel                                                                       |
| E                     | Equip at an Armory, hold to build or repair, hold on infested ground to purge                      |
| B, L                  | Buy a specialization, inspect Armory equipment or evolve as Brood                                  |
| C, Tab                | Hold to check scouted territory and resources, hold to see the scoreboard                          |
| H, Y                  | Ask for help at your location, acknowledge the most recent open request from a teammate            |
| Enter, Esc            | Team chat, menu                                                                                    |
| G, T                  | Enter or leave command, inspect research                                                           |

Read the large number on the [Vanguard cuff](docs/station/cuff.png) for rounds loaded and the smaller number for reserve. **04 / 093** means four loaded and 93 left in reserve. The digits turn orange when low. The bar fills in amber during a [reload](docs/station/reload.png). Raise the [sights](docs/station/scope.png) to see the same numbers on the rear display.

There is no field crosshair. Against a fresh Skitter, four Vesper body hits take 0.60 seconds from the first hit to the last. Three head hits take 0.40 seconds. A single miss costs 0.20 seconds. At close range a Skitter needs three strikes in the open or two with a successful ambush.

[Watch a Spitter hit the visor](docs/station/visor.mp4). A direct hit on the glass obscures most of the marine's view. The upper edge clears first as the film slides off over 2.2 seconds. A Spitter needs five body hits or four helmet hits against a fresh marine. Stay behind your melee teammates and use Nursing mist to keep the group alive. [See which parts of each body take extra damage](DESIGN.md#weak-points).

Listen for splashes near [Coolant](docs/station/coolant.png). Gates muffle sound until the passages open. Under **Settings**, adjust **Your footsteps** to change your own steps, landings and splashes independently of allies and enemies. The **Music** slider controls the score.

### Light at Fusion

[Watch Night Watch with sound](docs/station/night-watch.mp4) · [Sweep a dark room](docs/station/compare.html#lamp) · [Check the pressure vents](docs/station/compare.html#pressure) · [Compare the ammo displays](docs/station/compare.html#scope)

The 16-second clip uses staged frames from the game renderer with game sounds mixed separately. The vent latch clicks just before the vapor hits the beam. Both teams see the release at the same time. It gives no indication of an enemy's presence.

Compare the [power outage](docs/station/blackout.png), [flashlight sweep](docs/station/flashlight.png), [restored power](docs/station/fusion.png) and [Brood perspective](docs/station/brood.png). These are staged WebGL captures of the same encounter. The scale lineup uses the game meshes under studio lights.

### The colony

[Watch the colony spread and retreat](docs/station/infestation.mp4) · [Compare the same room across stages](docs/station/compare.html#cyst)

The Hive and completed Roots feed living tissue. It spreads along open routes, climbs machines, dims lights and slows a grounded marine by up to 8%. A grounded Brood on connected tissue recovers 6 extra HP/s after combat. A concealed Skitter primes an ambush in 0.6 seconds.

**Brood command.** Select **7** and plant a Runner cyst on a living edge for 14 team lumen. It extends the network another 10 m. The preview follows the room layout. Look for pulses on the supply paths. An alternate link can save an outpost.

**Vanguard.** Break the supplying Root or cyst. Disconnected branches lose their services immediately. The growth shrivels on its own within a minute. For a faster way through, stand still on it and hold **E** for 1.6 seconds. Taking damage interrupts the purge. A fed patch grows back.

## Command

One teammate can direct each side. Their body stays in play on autopilot. Drag to select allies and right-click to order movement. With no selection, the order applies to the team. Shift + Z, X or V assigns a squad and the letter recalls it. Use the wheel to zoom and middle-drag to pan. Start projects from **T**. Only the commander can spend team resources.

[See a commander’s field of view after scouting](docs/station/commander.png) · [Open the research panel](docs/station/research.png)

See [the match design](DESIGN.md) for counterplay, [verification notes](PROGRESS.md) for test coverage and [the art pipeline](art/README.md) for the references and rigging process.

## Development

There is no bundler or external asset service. The browser loads Three.js, fonts, baked meshes and textures from the host. The simulation uses fixed 30 Hz updates and sends team-specific snapshots at 15 Hz. Clients predict field movement and replay unacknowledged inputs. A dropped connection can reclaim the same player for 15 seconds. A deliberate exit releases the slot.

```sh
npm run check
npm test
npm run network
npm run load
node test/balance.js 36 5040 matrix
npx playwright install chromium
npm run browser
npm run materials
node test/station.js
node test/colony.js
node test/lighting.js
```

The network check includes a synchronized launch with ten socket clients, simulated latency, jitter and a reconnect. The load check measures update delivery. The balance command plays each of the nine AI opening matchups on all four start pairs. Omit `matrix` to let teams roll their plans as in live play. The browser check starts a private loopback server, exercises field and command input in Chromium and checks all six animated bodies. Set `CAPTURE_DIR` to save its screenshots. Blender and the modeling environment are only needed to regenerate assets.

To compare saved matches locally, run `node scripts/compare.js ~/Downloads/hollow-sun-round-*.json` from the project directory. Pass any number of exported files. The summary counts identical reports once, skips incomplete pairs and separates full human rosters from games with empty or AI seats. Round two has its own row because players can remember the opposing bay. The scout and base hit columns give median times among games that reached each milestone, with the number of those games in parentheses.

To reproduce the [108-game AI comparison](PROGRESS.md#paired-playtests--2026-12-15), run `node scripts/compare.js docs/station/field-tactics.jsonl docs/station/field-tactics-repeat.jsonl`.

For a hardware run on WSLg with the NVIDIA D3D12 driver, use the following from the project root.

```sh
GALLIUM_DRIVER=d3d12 MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA WEBGL_TEST_GPU=1 npm run browser
GALLIUM_DRIVER=d3d12 MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA CAPTURE_DIR=/tmp/kestrel node test/station.js
```

These runs check the WebGL renderer string and fail on a software fallback. The browser test verifies both mouse button orders, sight clearance, reloads, construction, research and evolution. It expects a single connection for each voluntary deployment. The station script checks equipment clearance in all twelve vents and saves nineteen fixed views of the game. Open `docs/station/compare.html` locally to review the saved comparisons.

The lighting test needs a hardware WebGL 2 context with HDR targets. It checks the lamp positions, shadows, light reflected from the deck, all five ammo readouts and the Ammo rig. Set `SEQUENCE=1` to save 384 frames at 24 fps in `CAPTURE_DIR`.

## License

The Hollow Sun is licensed under the [Apache License, Version 2.0](LICENSE). Third-party components retain their own licenses. See the [TripoSG license](art/TRIPOSG-LICENSE) and [notices](art/TRIPOSG-NOTICE) for the art tooling.
