# The Hollow Sun

**Game design document · Kestrel Station · 5v5 multiplayer**

Kestrel Station runs on fusion. A drilling crew brought back a living colony and the owners sent the Vanguard to recover the plant. The Brood can turn the same infrastructure into a dark, connected nest.

Destroy the opposing stronghold. The costliest decision is whether to bring a valuable body or loadout into a room your team has yet to scout. A commander needs territory to pay for research. A field player needs the same territory to afford a replacement. Both need someone to protect the person doing the building.

[Match loop](#first-contact) · [Economy](#two-budgets) · [Vanguard](#vanguard) · [Brood](#brood) · [Specializations](#specializations) · [Research](#research-tree) · [Command and construction](#holding-ground) · [Playbooks](#squad-playbooks) · [Validation](#playtest-questions)

## What the reference games teach

The source material below describes design patterns across different NS2 builds. All timings, costs, abilities and geography in the remaining sections belong to The Hollow Sun.

| Reference decision | Adaptation for five seats | Test in play |
| --- | --- | --- |
| NS2 separates commander funds from personal resources. A death can erase a player's investment. [Resource model](https://naturalselection.fandom.com/wiki/Resource_Model) and [community guide on the Unknown Worlds forums](https://forums.unknownworlds.com/discussion/131205/natural-selection-2-a-complete-guide-updating-soon) | Field a free generalist on every life. Buy each upgrade explicitly, and protect an expensive survivor on the way out. | Someone who loses a heavy form should still have a useful job on the next push. |
| Marine equipment sits behind technology and a physical [Armory](https://naturalselection.fandom.com/wiki/Armory). | A Vanguard keeps the same body. A forward station lets a squad change its mix of ranged pressure, protection and support without a trip home. | Destroy a frontline Drill and see whether the enemy falls back to refit. |
| Aliens spend on bodies and traits. A [Skulk](https://naturalselection.fandom.com/wiki/Skulk_%28Natural_Selection_2%29) retains a movement and scouting role. [Hive development](https://naturalselection.fandom.com/wiki/Aliens) expands the available abilities. | The free Skitter alone can travel through vents. An ambush can become a pack signal after research. A paid heavy loses the shortcut. | At minute fifteen, check whether an unupgraded scout still chooses a vent over a direct fight. |
| Fixed [resource towers](https://unknownworlds.com/en/news/meet-the-resource-tower-2) finance map expansion. Room power affects local lighting and buildings. | One rig controls production, local light and outpost supply. Both factions can raid the same location for different tactical reasons. | In a blackout, a patrol should have to choose between sweeping with its flashlight and staying hidden. |
| Savage puts a human commander in direct collaboration with field players. | Keep five combat bodies even when a player takes command. They can direct an escort and return to their own body. | Switching to command should create a coordination advantage with a real risk to the unattended body. |

Unknown Worlds [excluded Crossroads from Summit’s starting rooms](https://unknownworlds.com/en/news/ns2-build-188-released-happy-thanksgiving-2) and [assigned different starting eligibility to rooms on Docking](https://unknownworlds.com/en/news/gorgeous-changelog). Kestrel reserves the middle for expansion. Restricting each side to two outer bays gives scouts a meaningful question to answer while keeping early supply within reach.

## First contact

The round starts with five seats on each side. A player can take command with **G**. Their body remains in the fight on autopilot. An empty command seat delegates construction and research to an AI director. The same rules govern human and bot movement, abilities, ammunition and damage.

Private rooms default to a ready check. Time, income, movement, construction and combat wait until all ten seats are filled and every human confirms. Bots fill open seats if the host enables them. A new arrival, cancellation or disconnect interrupts the three-second countdown. After a match the same rule applies to the next round. Quick Play and private sessions with the check disabled start immediately.

**Swap sides after round one** is optional in private rooms. Both rounds require a ready check. Each squad plays one round as Vanguard and one as Brood on the same opening. The room preserves seats, including disconnected players within the reconnect window. Both rounds start with fresh scouting, commanders, loadouts, buildings and resources. The room cycles through all four starting combinations in random order before repeating one. Scores follow the squads. A draw awards neither squad a win.

The [round report](docs/station/side-swap.png) becomes available when play ends. Milestones measure elapsed time to the first working extractor, completed paid refit or evolution, confirmed sighting of the enemy base, damage to that base and completion of breach research. Rig time sums productive seconds across extractors, so two running for one minute count as two minutes. Missing milestones stay blank in the data as `null`. The JSON export includes the lowest human count seen on each side during play. It omits names, room codes and reconnect tokens. Save the report before another round ends.

Press **H** to mark your position for ten seconds. The call asks for extraction inside a captured, empty ring. Elsewhere it prioritizes healing below half health, empty reserves, help with nearby construction or repairs, then backup. **Y** answers the latest outstanding teammate call from the field or command view. The team sees the reply. After 2.5 seconds without an answer a nearby available bot can respond. Orders, carriers and base defense take priority.

Kestrel Station occupies a 190 m × 141.25 m footprint. Angled hull sections, four shafts and doglegs break long sight lines. The northern Skyway rises 2.85 m and the cargo bridge rises 3.6 m. Both crests stop fire. Crossing a crest exposes a player's head before their feet.

The interior has 30 doorways. With the four progression gates closed, [a clearance test](test/approaches.test.js) blocks each remaining doorway in turn and checks that both homes and all five wells stay connected at a 1.1 m radius.

[Compare the approaches from each side](docs/routes.html) in the offline level study for all four start pairs. The dashed path avoids every doorway on the solid one. Distances run from 5 m in front of the base to the well centre using the largest navigation radius. Run `node test/approaches.js` after changing the geometry to refresh the diagram.

![Initial routes from Dock A to Fusion](docs/station/routes.png)

Vanguard start in Dock A or Uplink. Brood start in Dock B or Med Lab. The two rolls are independent. The enemy base stays hidden until scouted. Losing sight leaves the last observed health reading. Recheck the base before committing to a push.

| Well | Landmark | First decision |
| --- | --- | --- |
| A · [Coolant](docs/station/coolant.png) | Blue cryogenic cylinders above a flooded deck | Contest the first fragment or cut power on the retreat route. |
| B · [Fusion](docs/station/fusion.png) | Rotating plasma assembly | Take the middle for income or ambush a team crossing it. |
| C · [Biosphere](docs/station/biosphere.png) | Green cultivation pods | Secure the second drop from the south. |
| D · Freight | Western cargo deck | Send one scout past the first marine Drill. |
| E · Launch | Eastern loading bay | Raid the first Root before the colony spreads. |

[Compare the six game meshes at scale](docs/station/lineup.png). A 0.66 m Skitter can use the overhead ducts. A 3.54 m Behemoth can still take either ground approach. All Vanguard equipment fits a single 1.94 m marine rig.

Fixed work lights mark the two Armory lanes, whether occupied or empty. They take power from the same field as the moving lights.

The field HUD leaves the floor plan hidden. Hold **C** to see allied observations and remembered passages. An unexplored tile conceals its layout. A stale observation conceals current ownership and production. An enemy standing in the dark can vanish even in a scouted passage. The server sends different observations to each side.

At each [extraction well](docs/station/coolant.png), read ownership from the inlaid ring. Its 48 segments fill as the team gains control. Capturing the site earns a personal reward. The commander must still pay for a [Drill](docs/station/drill.png) or [Root](docs/station/root.png) and finish construction before the well produces income. The extraction structure holds the site until destroyed.

Twelve striped ventilation ducts cross the walls at a sill height of 3.42 m. They are 1.46 m wide, 1.14 m high and 5 or 12.5 m deep. Only a Skitter can fit. Hold **Space** and move into the wall under the opening to climb, then keep moving through. A defender has to look up to check the mouth.

## Light and living ground

The first few encounters are dangerous for both sides. A Skitter can crouch-walk or wait in shadow for one second, pounce and land a double-damage opener within 1.05 seconds. A Vanguard can point a flashlight at a suspicious corner or wait for a moving light to sweep it. The beam exposes its bearer to the other team. Noise, marking and carrying a sun fragment deny concealment.

A Drill lights nearby corridors. Under half health its lamps flicker. Under one fifth the cuts last longer. Destroying an active Drill blacks out the area for 11 seconds, with light returning gradually over the last three. This can hide a Skitter without giving it a healing bonus. Flashlights and brief combat flashes can still reveal movement during a cut. Compare [blackout](docs/station/blackout.png), [flashlight](docs/station/flashlight.png), [powered deck](docs/station/fusion.png) and [Brood view](docs/station/brood.png).

The [living colony](docs/station/compare.html#creep) smothers lights as it crosses a room. A grounded Brood on connected tissue regenerates six extra HP per second after combat. Skitters need 0.6 seconds in concealment to ready an ambush there. A stray patch remains dark until it withers. A concealed Skitter on it can still prepare an ambush in one second. Grounded marines lose up to 8% of movement speed in proportion to the thickness underfoot. Drill illumination offsets shadow and drag where the two fields overlap.

**F** controls flashlights or echolocation. Brood eyes adapt at short range. An echo travels through visible geometry every 3.85 seconds, highlighting warm bodies out to 25 m. A wall still occludes the target. The game uses the same pendulum positions, power field and recesses in rendering and server visibility. The rendering adds details such as contact shadows and surface roughness that have no effect on server damage.

### Listening in the dark

Run with **WASD** on either team. Hold either **Shift** key to walk quietly. Hold **Ctrl** or **X** to crouch and move even more quietly. A shallow touch-stick input walks. A body still moving at running speed stays loud until it slows down. Quiet walking alone does not prime a Skitter ambush. Crouch or stop in shadow.

| Grounded body | Running footstep range |
| --- | ---: |
| Vanguard | 19 m |
| Skitter | 12 m |
| Ravager | 20 m |
| Spitter | 16 m |
| Luna | 14 m |
| Behemoth | 24 m |

At a steady walk, a step carries 31.5% of that distance. Fully crouched, it carries 13.5%. For a marine that works out to about 6 m and 2.6 m. The same range governs bot hearing. Floors, walls and cover muffle sound. A client hearing a hidden opponent receives only a side and a loudness band for each step. The commander gets no such cues. The personal footstep slider only affects the listener's own mix.

The [pressure vents](docs/station/compare.html#pressure) alternate ends of a passage. A mechanical latch precedes the hiss. Coolant has four additional outlets and low fog. The match clock sets the timing independently of player positions and research. A release can interrupt a quiet approach without revealing if anyone is there. It becomes less conspicuous during combat.

## Two budgets

Both factions start with **84 team lumen** and **4 personal lumen per player**. A basic Vanguard with Vesper and Jet dash or a Skitter can deploy at zero. The initial four buy exactly one piece of field cover. A completed capture pays three personal lumen to each participant on the winning side. Kills pay nothing. Every living teammate, including a commander's body, earns from completed rigs. Team reserves cap at 500 and personal reserves at 60. Income accrues continuously, and menus show whole spendable units.

<!-- rules income -->

| Online rigs | Team per minute | Per living player per minute | Earn 12 from zero | Earn 48 from zero |
| --- | --- | --- | --- | --- |
| 0 | 29.4 | 0.0 | No income | No income |
| 1 | 88.8 | 3.6 | 3m 20s | 13m 20s |
| 2 | 148.2 | 7.2 | 1m 40s | 6m 40s |
| 3 | 207.6 | 10.8 | 1m 07s | 4m 27s |
| 4 | 267.0 | 14.4 | 0m 50s | 3m 20s |
| 5 | 326.4 | 18.0 | 0m 40s | 2m 40s |

<!-- end income -->

These are steady rates without captures, deliveries, downtime or spending. For example, two rigs earn 7.2 personal lumen per minute. Losing one for 60 seconds costs each living player 3.6 and the team 59.4. The baseline team trickle can still fund an extractor when a team has lost the entire map.

### Armories, evolution and death

[Choose a side](docs/station/equipment.png) and optionally take command. Every life starts with the same free body and tools, including late joins, forward spawns and bots. A Vanguard gets Vesper and Jet dash. A Brood gets Skitter. The server rejects orders for future lives. Wait five seconds after taking damage and deliver any fragment before spending on yourself.

**Vanguard.** Each team of five Vanguard starts with one destructible [Armory](docs/station/armory.png) beside the core. Approach within 4.5 m with a clear path and press **E**. Building and repair work takes priority on E. **L** opens the equipment list everywhere, with prices, prerequisites and distance to the closest operational station. The station is required to equip. **B** opens its upgrades. A core or gate alone can resupply ammunition. Neither can issue equipment.

- Buy any unlocked primary and utility together in [one transaction](docs/station/refit.png). Pay full price for each changed slot. Keep the other slot for free. Returning an item gives no credit. Changing only the utility leaves the current magazine and reserves alone. Swapping primaries preserves health percentage and the ability cooldown.
- With 34 personal lumen, buy Cinder and Restore for 30. Keep four for a barricade. To replace Restore with Fortify later, earn another six and spend ten. Replacing both slots with the free kit costs nothing.
- A commander can spend **55 team lumen** (41 with Foundry) to build another Armory or replace a lost one. A new station takes five seconds unaided. A forward gate moves free bodies. Pair it with a supplied Armory for equipped reinforcements. Cutting its supplying Drill disables both services unless another source is in range. The initial home station is outside the eight-structure build limit.

**Brood.** Choose a form with **L** on clear, solid ground outside a vent. No building is required. [The evolution panel](docs/station/evolution.png) shows personal cost, team research and growth time. Spend immediately. The visible shell has the previous body's health and hit volume. Growth ends spawn protection and concealment. You can look around but cannot move, attack, use a skill, contest a well, pick up a fragment, build, repair or make another purchase. Finishing preserves the surviving health fraction and remaining cooldown. If construction blocks the new body before it hatches, the old body survives and the form price returns up to the wallet limit.

- A scout can slip through a vent, drop behind a door and spend **12** to grow a [Spitter](docs/station/spitter.png) there in **2.5 seconds**. A teammate must guard it or the team risks losing its builder before the first repair. A Behemoth takes seven seconds and needs a much larger opening. Returning to Skitter costs no lumen and takes 1.5 seconds while alive.
- **B** adds a trait in the field. Both factions can carry one specialization per life. It stays through a living equipment or body change.

**Death.** The next spawn is free. Savings survive, equipped purchases and a growing form are lost, and income pauses while dead. The wait is eight seconds, or five with Signal tower or Early hatch and an active forward spawn. Salvage or Husk feast refunds half the value of equipped purchases plus any unfinished form, rounded down and limited by wallet space. The 30-lumen Cinder and Restore combination thus returns 15 with Salvage. Previously discarded items and placed cover give no refund.

## Vanguard

Every Vanguard uses the same 125 HP body. Combine one primary with any one **Q** module. **F** always operates the flashlight. A tick is 1/30 second. Damage below is before research, critical hits, protection and target modifiers.

The [wrist display](docs/station/cuff.png) and the [rear display](docs/station/scope.png) show loaded rounds over reserve. Both stay legible during power cuts. The ten segments measure the equipped magazine, including Ammo rig capacity. At 23% or less the count turns orange. During a reload the segments show elapsed progress in amber. A small backup count appears when the wrist leaves the frame, while reloading, in a magnified scope and on small or touch screens.

<!-- rules vanguard -->

| Primary | Personal | Requires | Magazine + reserve | Hit | Interval | Reload | Use |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vesper | Free | Open | 30 + 120 | 27 | 6 ticks | 1.75s | Automatic mid-range fire. |
| Cinder | 18 | Open | 8 + 40 | 15 × 8 | 26 ticks | 2.16s | Eight pellets per shell. Focus tightens the spread. |
| Finch | 14 | Open | 44 + 176 | 19 | 4 ticks | 1.48s | Rapid fire and a short reload for close pursuits. |
| Vigil | 24 | Recon optics | 7 + 28 | 78 | 27 ticks | 2.05s | Hold focus for a magnified sight. |
| Bastion | 36 | Heavy industry | 64 + 192 | 37 | 7 ticks | 2.85s | Sustained fire for suppressing an approach. |

<!-- end vanguard -->

<!-- rules utility -->

| Q module | Personal | Requires | Cooldown | Effect |
| --- | --- | --- | --- | --- |
| Jet dash | Free | Open | 6s | Dash in your direction of travel. |
| Fortify | 10 | Open | 15s | Reduce damage by 42% for three seconds. |
| Restore | 12 | Open | 15s | Give allies within 10 m and yourself 54 HP and one spare magazine. |
| Echo sight | 16 | Recon optics | 18s | Mark foes within 28 m for your squad for six seconds. |
| Dome shield | 20 | Heavy industry | 21s | A six-metre ward halves damage for seven seconds. |

<!-- end utility -->

At five metres the Vesper takes four body hits to drop a Skitter at full health. The first hit lands on tick zero and the fourth on tick 18. A miss pushes the last hit back six ticks. A Skitter with 35 extra HP survives the fifth hit. Restore gives 54 HP and a spare magazine on a 15-second cooldown. Fortify absorbs 42% of incoming damage for three seconds.

A Skitter's pounce stops on contact. The player must still land a strike. With 44 damage every 11 ticks, a Skitter takes 0.73 seconds from the first hit to the third against a Vanguard. A double-damage opener cuts that to 0.37 seconds. An extra 35 HP buys the Vanguard one more attack interval in either case. These timings assume full health, no healing, no other upgrades and uninterrupted contact.

The simulation advances rounds through the world, checks their entire path and applies gravity. Cover catches both teams' rounds. Movement, air time and sustained fire affect accuracy. Focus tightens the pattern and slows movement. Firing ends a Vanguard sprint. Bases, active gates, Armories and Restore replenish ammunition.

Primary projectiles deal 85% to structures before specialization and shield effects. Cinder's listed value is per pellet. Empty reserves require a resupply trip, a teammate with Restore or commander support. The core and online gates refill reserves within 6 m, Armories within 10 m, with a clear path.

### Weak points

The server checks each moving projectile against the nearest exposed part of the animated body. A Skitter attacking head-on presents its skull. From behind, its back can take the same shot for normal damage. The [Field manual](public/inspect.html) shows the [same hitboxes](public/zones.js) on the moving rig when **Weak points** is on. A sharper impact sound confirms a critical hit during combat.

| Target | Critical region | Damage multiplier |
| --- | --- | ---: |
| Skitter, Ravager, Luna | Head | 1.5× |
| [Spitter](docs/station/weak-spitter.png) | Head, paired upper sacs and rear sac | 1.5× |
| Behemoth | Head and jaw | 1.5× |
| [Vanguard](docs/station/weak-vanguard.png) | Helmet and visor struck by a Spitter or Luna | 1.25× |

Melee, automated defenses, area damage and hits on a cocoon keep their own damage rules. Head and visor bonuses never stack.

Enemies block movement where their bodies overlap in height. Strafe around them to slide past. Allies can pass each other in a doorway. Talons, mandibles and horns sweep three directions from the attacker's view. Height, pitch, reach, cover and the target's animated body all determine contact. A Skitter above a marine has to look down to bite.

The server keeps six ticks of prior joint poses for network play. It checks the last snapshot seen by the attacker against its own round-trip measurement and limits compensation to 200 ms. Obstacles use current geometry. Spawn protection, a new life or a form change invalidate past poses. Spore compensation fades over the first third of a second so long-range shots can be dodged.

Only a direct Spitter hit on the outside of the faceplate leaves [bile on the glass](docs/station/visor.mp4). The impact spreads a thick sheet across most of the visor, centred on the contact point. Gaps at the edges let the marine keep their bearings. The sheet slides down in streaks and clears in 2.2 seconds. Another hit still hurts, but cannot refresh the film until 0.8 seconds after it clears. The victim alone receives the timed effect. There is no aim, speed or input penalty.

## Brood

Body choice fixes the attack, movement profile and **Q** ability together. **F** operates echolocation. Height includes extremities at rest.

<!-- rules brood -->

| Form | Personal | Requires | Growth | Height | HP | Attack | Hit | Interval | Reach | Q and cooldown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Skitter | Free | Open | 1.5s | 0.66 m | 105 | Talons | 44 | 11 ticks | 1.87 m | Pounce · 4s |
| Ravager | 30 | Carapace | 4s | 1.60 m | 215 | Mandibles | 67 | 17 ticks | 2.55 m | Bound · 4.5s |
| Spitter | 12 | Open | 2.5s | 1.63 m | 100 | Bile sacs | 25 | 9 ticks | 23 m | Nursing mist · 11s |
| Luna | 26 | Moon silk | 4.5s | 1.96 m | 111 | Moth swarm | 26 | 7 ticks | 29 m | Take flight · 13s |
| Behemoth | 48 | Giant strain | 7s | 3.54 m | 403 | Ivory horns | 89 | 21 ticks | 3.33 m | Earthbreak · 14s |

<!-- end brood -->

The wing train trails below a flying Luna and folds on landing. Hits register on the central body. A projecting horn, wispy train or extended talon does not enlarge the body to the full silhouette.

A Spitter has 100 HP and deals 25 damage, or 31.25 to the helmet or visor. Against an unmodified 125 HP marine that takes five body hits in 1.20 seconds or four critical hits in 0.90 seconds, timed from first to last impact. A Skitter wins the close-range race with three 44-damage strikes in 0.73 seconds, even without a pounce.

| Job | Execution | Counterplay |
|---|---|---|
| Skitter scouts and breaks supply | Climb into a vent, wait for the light to move, pounce and connect. A player hit restores seven HP. Blood trail turns a surviving target into a six-second squad contact. | Cover the upper exit. Sweep the ledge or use Echo sight. A revealed or noisy hunter loses the ambush. |
| Spitter keeps a foothold | Eight arcing shots replenish in 1.6s. Nursing mist restores 70 HP to nearby Brood and 94 to finished non-hive structures within 7 m and in sight. Help build with E. | Cut the route between the Root and the fight. Pressure the healer during replenishment. |
| Ravager punishes isolated players | Bound about five metres along the movement direction. Hold it for an escape when a target is already in reach. | Fall back through a long sight line. Force the bound before spending Jet dash. |
| Luna attacks a high crossing | Fly for six seconds and steer height with pitch. Thirteen moths replenish in 1.28s. Send them above cover. | Track the landing. A low doorway restricts flight, and the next takeoff has a cooldown. |
| Behemoth breaks a position | Horns deal 1.6 times normal damage to buildings. Earthbreak hits visible enemies within 7 m for 44, slows players by 48% for three seconds and deals 210 to structures. | Split the defense. Raid the back route while the heavy takes the wide entrance. Losing one costs four Spitters. |

## Specializations

<!-- rules gear -->

| Side | Specialization | Personal | Requires | Effect |
| --- | --- | --- | --- | --- |
| Vanguard | Ammo rig | 14 | Open | +50% magazine capacity and 35% faster reloads. |
| Vanguard | Jump pack | 22 | Plating | Jump again in midair. Run 18% faster. |
| Vanguard | Siege rounds | 26 | Overcharge | Deal triple damage to structures. |
| Brood | Bloodroot | 14 | Open | Drain 12 HP on each hit against an enemy. |
| Brood | Quickmolt | 22 | Carapace | Recover abilities twice as fast. Accelerate by 12%. |
| Brood | Acid glands | 26 | Frenzy | Attacks corrode structures for 3 seconds. |

<!-- end gear -->

A player can save for a body, improve their current life or place cover for teammates. At two rigs a single four-lumen barricade delays the next purchase by about 33 seconds. A 48-lumen Behemoth and 26-lumen Acid glands exceed the wallet cap together. Buy the body first and survive long enough to complete the pair.

## Research tree

Press **T** to open [research](docs/station/research.png) and check the unlocks and the current timer. **G** takes the command seat. Only the commander can start projects. The team pays at the start. One slot runs at a time. A completed parent opens both children, and researching either child leaves the other available. Projects last through death until round reset. Well counts are checked at purchase. Destroying a rig cannot cancel paid research.

```text
Vanguard                               Brood
Overcharge ─┬─ Recon optics                  Frenzy ─────┬─ Moon silk
         └─ Arc cascade                            └─ Blight
Plating ─┬─ Heavy industry                Carapace ───┬─ Giant strain
         └─ Field medicine                         └─ Regrowth
Foundry ─┬─ Signal tower                Spore farm ─┬─ Early hatch
         └─ Salvage                                └─ Husk feast

One active well                         One active well
  └─ Afterimage                           └─ Blood trail
(Overcharge OR Plating) + two wells        (Frenzy OR Carapace) + two wells
  └─ Decryption                              └─ Eclipse
```

<!-- rules projects -->

### Vanguard research

| Project | Requires | Team | Lab time | Effect | Purchases opened (personal) |
| --- | --- | --- | --- | --- | --- |
| Overcharge | Open | 178 | 62s | Squad attacks deal 20% more damage. | Siege rounds (26) |
| Recon optics | Overcharge | 149 | 55s | Unlock the Vigil rifle and Echo sight scanner. | Vigil (24), Echo sight (16) |
| Arc cascade | Overcharge | 118 | 31s | Shots chain 25% damage to a second enemy within 4 m. | — |
| Plating | Open | 176 | 60s | Grant all allies 35 extra HP. | Jump pack (22) |
| Heavy industry | Plating | 233 | 93s | Unlock the Bastion LMG and Dome shield projector. | Bastion (36), Dome shield (20) |
| Field medicine | Plating | 86 | 19s | Regeneration begins after 3s and heals twice as fast. | — |
| Foundry | Open | 90 | 34s | Drill light reaches 25 m. Double repairs. Support costs −25%. | — |
| Signal tower | Foundry | 104 | 22s | Reduce respawn time to 5s while a forward gate stands. | — |
| Salvage | Foundry | 96 | 26s | Recover half the value of lost equipment on death. | — |
| Afterimage | 1 active well | 112 | 41s | Hold a flashlight on a target for 0.6s to mark it for the squad for 3s. | — |
| Decryption | Attack or armor + 2 active wells | 332 | 88s | Bypass most hive resistance. Requires research and two working drills. | — |

### Brood research

| Project | Requires | Team | Lab time | Effect | Purchases opened (personal) |
| --- | --- | --- | --- | --- | --- |
| Frenzy | Open | 178 | 62s | Increase Brood damage by 20%. | Acid glands (26) |
| Moon silk | Frenzy | 149 | 55s | Hatch flying Lunas. Strike from above the gantries. | Luna (26) |
| Blight | Frenzy | 118 | 31s | Lash another enemy within 4 m for 25% damage on hit. | — |
| Carapace | Open | 176 | 60s | Grant all allies 35 extra HP and unlock the Ravager. | Ravager (30), Quickmolt (22) |
| Giant strain | Carapace | 233 | 93s | Grow Behemoths. Crush fortifications and slow clusters of enemies. | Behemoth (48) |
| Regrowth | Carapace | 86 | 19s | Regeneration begins after 3s and heals twice as fast. | — |
| Spore farm | Open | 90 | 34s | Infestation spreads to 25 m. Double repairs. Support costs −25%. | — |
| Early hatch | Spore farm | 104 | 22s | Respawn in 5s while a Clutch stands. | — |
| Husk feast | Spore farm | 96 | 26s | Recover half the value of lost forms and evolutions on death. | — |
| Blood trail | 1 active well | 112 | 41s | A Skitter ambush strike marks its victim for the pack for 6s. | — |
| Eclipse | Attack or armor + 2 active wells | 332 | 88s | Bypass most core resistance. Requires research and two working roots. | — |

<!-- end projects -->

**Timing example.** The Vanguard precision path takes 327 team lumen and 117 seconds of continuous lab time. Each player still needs 24 for Vigil, or 40 with Echo sight. The Brood heavy path takes 409 team lumen and 153 lab seconds before a player can pay 48 for a Behemoth. Adding tracking first costs both commanders 112 team lumen and 41 lab seconds. A player who buys a support role early may miss the first heavy deployment even if the commander finishes on schedule.

**Scouting tradeoff.** Afterimage takes 18 consecutive ticks of clear flashlight exposure within 15 m. A sweep still breaks an ambush immediately. Multiple beams cannot speed the timer. Blood trail needs an actual ambush hit, so the scout has to risk contact. Marks expose the target to allies after it breaks sight. They do not reveal an entire unexplored room.

## Holding ground

Each well has a 6.4 m capture radius. One player takes five seconds from neutral. Extra bodies add 35% capture speed each up to double speed. Equal numbers stall progress, and a majority advances at the rate of the difference. An enemy-owned well must be neutralized before capture. Destroy any existing rig first, including one under construction. The glass panes around the [well](docs/station/coolant.png) change in sequence with control. A captured well earns recurring income only after the commander fits a Drill or Root.

<!-- rules sites -->

| Vanguard / Brood | Team | With industry | Health | Build time | Vanguard service | Brood service |
| --- | --- | --- | --- | --- | --- | --- |
| — / Runner cyst | 14 | 10 | 135 | 4s | — | Plant on living tissue. Extend infestation 10 m. Cut links starve the branch. |
| Drill / Root | 18 | 18 | 1155 | 8s | Harvest lumen and light the nearest 13 m of open passages. | Harvest lumen. Infest 13 m of passages to smother lights, recover faster and speed ambushes. |
| Sentry / Thorn pod | 75 | 56 | 390 | 6s | Defends a 23 m radius. Cannot target concealed Brood. | Flings thorns at enemies within 17 m. |
| Spawn gate / Clutch | 95 | 71 | 550 | 7s | Forward respawns for your team. | Hatch Brood at this nest. |
| Armory / Bloom | 55 | 41 | 320 | 5s | Buy equipment within 4.5 m. Heals 21 HP/s and resupplies within 10 m. | Heals nearby Brood at 32 HP/s. |

<!-- end sites -->

<!-- rules cover -->

| Field work | Personal | Health | Height | Build time |
| ---------- | -------- | ------ | ------ | ---------- |
| Barricade  | 4        | 340    | 1.23 m | 4s         |
| Bone reef  | 4        | 275    | 1.39 m | 4s         |

<!-- end cover -->

Cover builds in four seconds, a healing station in five, a sentry in six, a forward spawn in seven and extraction in eight. Hold **E** beside the site to build at 2.3 times normal speed, or 3.65 times as a Spitter. Construction starts at 55% health. The remaining 45% arrives as the structure rises. Damage taken during construction persists. A partially built wall can stop a shot at its current height. A growing outpost provides its service only after completion and while supplied.

The [Vanguard work crew](docs/station/construction.png) sets the footing, raises a framework and fits the machinery. The [Brood colony](docs/station/root.png) roots, gestates and hatches. Taking out an extractor changes both the light on the ground and the availability of nearby support.

Place **V** cover on clear floor 3.5 m ahead. Each player keeps two pieces. A valid third retires the oldest. Allied and enemy shots both hit cover. Hold **E** within 4.5 m and in sight to help. Multiple helpers use the best rate available. Repair restores 34 HP/s, doubled by industry, with a further 1.6 multiplier for a Spitter. Cores cannot be field repaired.

Each side can maintain up to eight major support structures. Vanguard build on scouted open ground within 21 m of home or an active friendly rig. Brood need living tissue under the site. Field cover and extraction rigs are independent of those supply checks. Gates, defenses and healers shut down when disconnected and reactivate when reconnected. A finished sentry fires for 10 damage every 0.23s and a Thorn pod launches a 10-damage projectile every 0.16s, subject to the simulation tick.

### Advancing the colony

[See the growth cycle](docs/station/infestation.mp4) · [Compare a cleared wall with the colony](docs/station/compare.html#wall) · [Compare both factions in darkness](docs/station/compare.html#adaptation)

The Hive begins with a 13 m bed. A completed Root seeds a separate 5.7 m bed at a captured well. This lets a squad establish a beachhead across the station. The front moves at 0.62 m/s, measured along passages. The outer 3 m develop gradually. Closed gates, tall walls and crawlways block growth. When a gate opens, tissue advances from the opening. Spore farm expands the Hive and Root limit from 13 to 25 m.

A Brood commander can push beyond these beds with **7**, the Runner cyst. Each cyst takes four seconds to build, costs 14 team lumen and has 135 HP. Ten can stand in addition to the eight major structures. The Clutch extends growth 13 m, the Bloom 11 m, the Runner 10 m and the Thorn pod 8 m. Each begins growing only when complete. A Spitter can help the next link mature faster.

The chart traces a feeding route to each connected outpost. A second supply can take over if the first fails. Severing the last connection immediately disables services, construction sites for new placements and enhanced recovery. Isolated cysts cannot sustain one another. The outer edge curls back first and the last cells die within 60 seconds. A disconnected Runner also collapses after 60 seconds. Larger structures remain dormant until supplied again.

**Vanguard counterplay.** Trace the luminous tissue to a cyst or attack its Root. No manual clearing is required. For a temporary opening, hold **E** without moving, aiming, firing or reloading for 1.6 seconds. Damage interrupts the action. Nearby repairs, construction and Armory access take priority. The purge clears up to 5.25 m along open routes. Regrowth starts at the outer edge after 12 seconds and works toward the middle if a source survives.

### Commander interventions

<!-- rules support -->

| Vanguard / Brood | Team | Cooldown | Vanguard effect | Brood effect |
| --- | --- | --- | --- | --- |
| Med drop / Siphon | 40 | 12s | Heal 100 HP and replenish two spare magazines within 12 m. | Drain 35 HP from foes and heal allies for 65 HP in 12 m. |
| Orbital strike / Spore bomb | 90 | 30s | After 3 s, deal 200 damage within 8 m. | After 2 s, deal 145 damage within 10 m. |

<!-- end support -->

These consume team funds on use without occupying the research slot. A 90-lumen strike costs as much as the entire first industry project. Place it on a contested crossing or to dislodge defenders during a fragment pickup. Opponents see the warning and can leave the area.

Drag-select allies and right-click to order movement for 28 seconds. No selection issues an order to the whole team. Shift with Z, X or V saves a group. Human players see an objective and retain control. Bots follow orders. Commander view relies on allied observations. The vacant-seat director checks the board every six seconds, builds on secured wells and reserves funds for its next project. Field bots pay the same prices, save for assigned roles and may choose to repurchase on later lives.

## Escalation and victory

Each working rig contributes one pressure per second to a shared total. At 840 and 1,900 the station opens paired shortcuts and drops a fragment at Coolant, then Biosphere. With four continuously active rigs these thresholds take 3m 30s and 7m 55s from the start of production. A carrier moves 20% slower, is visible to both sides and drops the fragment on death. Take it within 7 m of home before the 83-second window expires to earn 70 team lumen, five per player and up to 16 seconds off an active research timer.

Each core or hive starts at 2,575 HP. Before minute 21, the shield passes 10% of incoming damage. Skitter talons pass only 5% against the shield, so early raiders get more value from destroying extraction. Breach research raises both rates to 78%. Player attacks from beyond 13 m receive an additional 0.24 multiplier during this period. Minute 21 removes both protections. Destroy a base or lead on remaining base HP at minute 24. Ties go to cumulative rig-seconds, then a draw. The match resets 15 seconds later.

## AI openings

Each side independently picks a [plan](server/strategy.js) on round reset. Every plan sends a pair to its first crossing, reserves a defender for the home well and sends a scout along another route. Scouts approach the last doorway quietly and Skitters can crouch in darkness to prepare a pounce. Once the team has income and 75 seconds have passed, the scout can bypass a contested ring to search for the enemy base. The first two raiders search different bays and share sightings.

The pair and scout compare travel from their own bay using the paths available to their starting bodies. They swap outer crossings if doing so saves the pair over eight metres. Brood takes Coolant from Dock B and Biosphere from Med Lab. Neither side needs to know the other team's starting location. The two central plans still open at Fusion.

| Side | Plan | First crossing | Early research priorities |
| --- | --- | --- | --- |
| Vanguard | Escort | Coolant | Plating, Overcharge, Recon optics |
| Vanguard | Crossfire | Fusion | Overcharge, Plating, Recon optics |
| Vanguard | Entrench | Coolant | Plating, Foundry, Overcharge, Field medicine |
| Brood | Hunt | Coolant or Biosphere | Frenzy, Moon silk, Carapace |
| Brood | Stampede | Fusion | Carapace, Frenzy, Spore farm, Giant strain |
| Brood | Overgrow | Coolant or Biosphere | Frenzy, Spore farm, Carapace |

Every six seconds the director checks for exposed enemies and working sentries around the wells. The pair can switch routes after 24 seconds, prioritizing threatened production and avoiding approaches with too many defenders. Heavy opposition on two fronts brings heavy research forward. Available support units heal nearby allies. Spitters and Vigil users keep their distance while close-range teammates advance. A base alarm recalls one autonomous teammate, or two below half integrity. A human commander controls spending and explicit orders override autonomous patrols.

### Field decisions

Bots choose actions every 140–230 ms and turn on the 30 Hz simulation clock. Their feet can keep moving toward a doorway while their eyes follow a contact. They have to face a target to attack. After losing sight, they can watch the last observed position for 1.15 seconds. A wall blocks further updates to that position.

Two nearby teammates with the same target look for room to approach on opposite sides. A concealed Skitter can hold its pounce until a packmate commits. An injured bot or a reloading shooter checks nearby routes for shelter, including a crouched position behind a low barrier. A paid unit seeks cover sooner. Shooters with rounds left can fire during the retreat and wait until they break sight to reload. A direct movement order or a fragment delivery takes priority over this retreat.

After a failed raid, the bot remembers the crossing for its next life. It tries a different well, favoring friendly territory and fewer reported defenders. A scout on a team with fewer than two producing rigs helps the pair establish supply first. The detour expires after 51 seconds or on reaching the crossing. It reveals no new information about the enemy.

When a patrol sees a Luna or a Vigil, the director can bring forward Moon silk or Recon optics for its own side. A sighting of a Behemoth or a Bastion user favors armor and heavy units. The report expires after 90 seconds. Orders still require the usual resources, prerequisites and research time.

## Squad playbooks

| Situation | Commander decision | Field decision | Opposition response |
| --- | --- | --- | --- |
| Opening split | Send two toward Freight or Launch, two toward Coolant or Biosphere and one to observe Fusion. Keep 36 in reserve for the first two rigs. | Choose whether the first four personal lumen should buy cover or shorten the wait for a support role. | Contest a second well or cut a builder off from the retreat. |
| Skitters control a dark corridor | Buy Afterimage before damage, or save for Overcharge and Recon optics. | Pair one flashlight with an unlit escort. Sweep the vent before crossing. | Wait around the next bend for the beam to pass. Destroy the Drill to cut illumination and the forward station. |
| Vanguard occupy a lit bridge | Brood can rush Carapace for the Ravager or Spore farm to extend nearby shadow and speed repairs. | Send a Skitter through a vent to raid production while a Spitter maintains pressure. | Keep one defender watching the rig. Rotate via the second doorway. |
| Expensive squad wipe | Choose between faster forward waves and partial refunds. A gate without supply cannot accelerate spawns. | Return on the free kit and recover the nearest income source. | Attack a second producer before the opponent can afford replacements. |
| Last siege | Compare 332 for breach against a forward spawn, heal station and support. With little time left the scheduled shield collapse may arrive first. | Escort the heavy past the 13 m boundary. Protect its withdrawal when the push stalls. | Break the supporting rig, then surround the heavy as its support goes offline. |

## Playtest questions

On revision `4b424a9`, [52 seeded matches](docs/station/strategy-rounds.jsonl) reached both gate phases. The original 16 seeds split evenly. In a further 36 games covering every pair of AI plans on every layout, Vanguard won 21. They won seven of nine Uplink against Dock B games and four of nine Dock A against Med Lab games. The [playtest ledger](PROGRESS.md#bot-results) tracks the remaining matchup questions. Switch sides with the same players and compare successful flanks, contested vents and time to discover each base. A vent entry counts when a player reaches the sill, including a return trip through the same vent.

1. Does the opening allow a scout to see an enemy rotation and act on it before the first paid unit arrives? Record time to first earned purchase and the number of players who saved their initial four.
2. After a lost fight, can a team reestablish extraction with free bodies? Track time to the next working rig and whether a second loss locks out upgrades for the rest of the round.
3. Does each commander have a reason to delay damage? Compare first project, number of successful marks and time to first advanced form. Track how many marks lead to kills versus escapes.
4. Are paid heavy lives worth protecting? Record spend at death, survival time, damage to supply and time from a free respawn to the next purchase. Track Armory downtime and deaths during evolution separately. Review both factions by round and by player.
5. Do early vent routes and later crossings both see use? Watch for safe repeats, invisible vent exits and capture points that can be held from a single angle. Verify the darkest ambushes on different physical displays.

The tables read [shared balance data](public/world.js) and [construction rules](public/fieldworks.js). Run `node test/design.js` after tuning. The [reference test](test/design.test.js) checks that generated rows match. Recheck tactical examples and timing assumptions manually when the rules change.
