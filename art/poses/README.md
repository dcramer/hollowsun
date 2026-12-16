# Character motion

[Watch the five attacks](../../docs/station/brood-attacks.mp4) · [Earlier stride study](../../docs/stride.mp4) · [Open the editable Blender scene](Hollow%20Sun.blend)

The original locomotion poses came from three studies made with the built-in imagegen tool using the [original character lineup](../../public/art/sculpts.png). The [prompt log](prompts.md) records the reference and the three generation prompts.

| Sheet | Blender actions |
| --- | --- |
| [Vanguard](vanguard.png) | Run and low crouched walk |
| [Hunters](hunters.png) | Skitter stride, stalk and pounce. Ravager stride and bound |
| [Brood](brood.png) | Spitter stride, Luna wingbeat, Behemoth stride and Earthbreak |

## Inspect and edit

Open **Hollow Sun.blend** in Blender 4.0.2 and press Space to play the six in-place loops. For a side view, select an armature in the Outliner, frame the selection with Numpad Period and use Numpad 3. Turn on overlays in the viewport toolbar if you want to see the bones. In the Dope Sheet's Action Editor, select an action belonging to that armature. The `stalk` actions are crouch cycles. The `surge` actions are one-shot abilities. Each Brood armature also has an `attack` action. Scrub those once through frame 49.

The stage uses a shared cycle duration so you can compare poses side by side. Keys fall on the odd frames from 1 to 49. Frame 49 closes the loop. The game chooses the playback rate from ground speed. Keep the first and last keys equal when editing a stride. The motions are keyed on the current Kestrel bodies, with a static equipment reference on the Blender Vanguard. The game animates its modular gloves, equipment, aiming, recoil, wounds, turns and landing in addition to the clip.

Save in Blender, then run this from the project root to update the browser motion data.

```sh
blender -b 'art/poses/Hollow Sun.blend' --python-exit-code 1 -P art/poses/export_motion.py
node --test --test-isolation=none test/motion.test.js
npm run browser
```

[export_motion.py](export_motion.py) samples the evaluated armatures, converts joint rotations out of Blender's rest axes and extracts each ankle's position and pitch in character space. [motion.js](../../public/motion.js) samples the result. [beasts.js](../../public/beasts.js) solves the planted leg for the player's current direction. The animated camera, hands, ripples and footsteps use the same stride phase.

## Rebuild the source scene

[rigs.mjs](rigs.mjs) loads the browser meshes in Node 24, including the additional hinges and the weights defined in [vanguard.js](../../public/vanguard.js). [actions.py](actions.py) defines the starting poses, timing, foot paths and two-link leg solves. [combat.py](combat.py) keys five strikes on those armatures. The rebuild uses Blender’s bundled Python and the project’s Node dependencies.

**Rebuilding replaces the Blender file and its exported tracks.** Save a copy of any hand edits first.

```sh
blender -b --factory-startup --python-exit-code 1 -P art/poses/studio.py
```

## Review combat

In the field manual, select a Brood body and press the motion button three times. Each attack takes one second with a brief pause for inspection. Drag to change the viewing angle or toggle weak points to check the skeleton. During a match the same keys play over the form’s real cooldown. The pose follows the side and time remaining in the server snapshot. Damage still uses the original contact timing and does not trace individual animated claw tips.

| Form | What to inspect |
| --- | --- |
| Skitter | A foreclaw sweeps across the body while the other braces. The tail follows the turn. |
| Ravager | The mandibles open as the shoulders drive forward. |
| Spitter | The head snaps back and the recoil travels through the tail. |
| Luna | Both hooks open together. The wing train settles after the strike. |
| Behemoth | The front legs load before the horn scoops upward. |

[The attack capture](../../test/attacks.js) drives the live manual at a fixed timestep and turns each body during recovery. The silent clip runs for 13 seconds. To record it on a hardware WebGL runner, use a fresh capture directory.

```sh
frames=$(mktemp -d)
WEBGL_TEST_GPU=1 REEL=1 CAPTURE_DIR="$frames" node test/attacks.js
ffmpeg -framerate 30 -i "$frames/%04d.jpg" -c:v libx264 -crf 17 -pix_fmt yuv420p -movflags +faststart "$frames/attacks.mp4"
```

The earlier 13.9-second stride clip is a staged browser rig study, captured at 30 fps with studio lighting and the game's animated skeletons. It uses an offline render of the game's Web Audio cues timed to the poses. Character framing and camera distance change between shots. See the [fixed-distance lineup](../../docs/scale.png) for scale comparisons.
