# Art pipeline

## Kestrel Station

The [Blender clay study](../docs/station/clay.png) shows the Vanguard and Ravager before texturing. The [comparison viewer](../docs/station/compare.html) uses the in-game camera and light. The [scale study](../docs/station/lineup.png) keeps the game materials under studio lights with one metre between grid lines. The [visual references](orbit/prompts.md) cover the crew, lifeforms, equipment and station.

### Station equipment

Open [Station.blend](orbit/Station.blend) in Material Preview for ten assemblies, including the forked steel braces. The [maintenance atlas](../public/art/maintenance.png) and service texture are packed into the file. The nearer assemblies are visible by default. The hidden objects ending in `Far` use the same mounting points with fewer parts.

[station.py](orbit/station.py) generates the source scene and [indexed browser meshes](../public/art/station.js). Rebuild both from the project root with Blender 4.0. The script overwrites the scene, so save hand edits in a separate file first.

```sh
blender -b --factory-startup --python-exit-code 1 -P art/orbit/station.py
```

The kit uses metres, local +Y up and local +Z facing into the room. Blender bakes short-range occlusion into each vertex. [interiors.js](../public/interiors.js) shares the indexed buffers between placements and changes detail beyond 21 m, restoring the close model inside 18 m. The station shader adds sector paint, local wear, flashlight response and grid power. [Station captures](../test/station.js) check the installed parts against all twelve crawlways before rendering the comparison views.

### Inspection light

[Lamp.blend](orbit/Lamp.blend) holds the 8,500-triangle light fitted to each of the five Vanguard loadouts. Rebuild the Blender source and [browser mesh](../public/art/lamp.js) together from the project root.

```sh
blender -b --factory-startup --python-exit-code 1 -P art/orbit/lamp.py
```

[lamp.js](../public/lamp.js) merges the housing and luminous glass into each rigid mesh. The lens marker is shared by the first-person and field rigs. [The lighting check](../test/lighting.js) projects the marker through both camera fields of view and checks the shadow projection as the player raises and reloads each primary.

### Living colony

[Colony.blend](orbit/Colony.blend) contains arterial knots, a lymph nest, a comb of chitin and a mature Runner. Local XY mounts to a surface. +Z points away from it. Each vertex carries the organ type and longitudinal and transverse coordinates. Rebuild the Blender scene and its [packed meshes](../public/art/colony.js) together.

```sh
blender -b --factory-startup --python-exit-code 1 -P art/orbit/colony.py
```

[Colony rendering](../public/colony.js) instances the sculpts across wall bays and a displaced continuous deck. [Tissue shading](../public/tissue.js) uses the same world-space growth field on the hull, relief and machinery. Live glands cast short-range light, release drifting spores and pulse through the capillaries. Dying tissue loses pigment as it recedes.

[Station lighting](../public/lighting.js) combines a [directional irradiance volume](../public/probes.js), shadow maps, GGX highlights, [screen-space contact shadows and reflected colour](../public/contact.js) and [volumetric scattering](../public/air.js). The software renderer uses fewer samples. Unseen surfaces cannot contribute to the screen-space passes.

Run `node test/colony.js` for fixed camera views. Set `MEASURE=1` to sample 180 frames in the mature colony or `SEQUENCE=1` for the [18-second time-lapse](../docs/station/infestation.mp4). The camera is staged. The simulation advances at 2.5× during the first six seconds, normal speed for five seconds of Runner construction, then 9× during retreat. These captures use the game renderer without the HUD.

### Character sources

Open [Lineup.blend](orbit/Lineup.blend) for the six reduced bodies and their armatures. Toggle the armatures in the Outliner to pose the skeletons. The [WebGL portraits](../docs/station/cast.png) use independent framing. Compare their heights in the [scale study](../docs/station/lineup.png).

Each master is a continuous surface in its bind pose. Sculpt in Edit Mode or Sculpt Mode and keep the object name, axis transform, point attributes and topology intact. The local coordinates are metres with Y up and forward along negative Z. Set viewport color to Attribute to inspect `Pigment`. `Projection` stores the source UV and a visibility weight. `Dorsal` supplies a second projection on four species. The Luna carries its wing veins through the membrane. The marine has three registered angles on one sheet. The uncut marine includes forearms in the master. In play, [gloves and forearms](orbit/Gauntlets.blend) follow the equipment sockets. [Fittings.blend](orbit/Fittings.blend) contains the visor seal, [five interchangeable utility modules](../docs/station/utilities.png) and jump pack.

| Blender master                           | Height in bind pose | Master triangles | Body triangles in the browser |
| ---------------------------------------- | ------------------: | ---------------: | ----------------------------: |
| [Skitter](orbit/Sculpts/Skitter.blend)   |              0.66 m |        1,090,344 |                        63,898 |
| [Ravager](orbit/Sculpts/Ravager.blend)   |              1.60 m |        1,041,714 |                        95,100 |
| [Spitter](orbit/Sculpts/Spitter.blend)   |              1.63 m |        1,436,868 |                        86,200 |
| [Luna](orbit/Sculpts/Luna.blend)         |              1.96 m |          216,294 |                        63,300 |
| [Behemoth](orbit/Sculpts/Behemoth.blend) |              3.54 m |        2,102,958 |                        97,800 |
| [Vanguard](orbit/Sculpts/Vanguard.blend) |              1.94 m |          591,816 |                        97,800 |

Counts exclude separate equipment, hands and helmet fittings. Luna’s height includes the long trailing fins, which sweep back in motion.

### Export from the editable Blender masters

The default export reads the six saved masters, fits the skeletons, writes `Lineup.blend` and updates the playable bodies. It runs on CPU. The other scripts regenerate the specified fittings, glove, clay study or structure scene from source. Match the embedded Blender Python version for the native modules. This workstation uses Blender 4.0.2 and Python 3.12. Run from the project root.

```sh
uv venv --python 3.12 /tmp/kestrel-art
uv pip install --python /tmp/kestrel-art/bin/python numpy==1.26.4 scipy==1.17.1 fast-simplification==0.2.0
export ORBIT_SITE=/tmp/kestrel-art/lib/python3.12/site-packages
export OPENBLAS_NUM_THREADS=1
blender -b --factory-startup --python-exit-code 1 -P art/orbit/subjects.py
blender -b --factory-startup --python-exit-code 1 -P art/orbit/fittings.py
blender -b --factory-startup --python-exit-code 1 -P art/orbit/gauntlets.py
blender -b --factory-startup --python-exit-code 1 -P art/orbit/study.py
blender -b --factory-startup --python-exit-code 1 -P art/orbit/outposts.py
```

- [subjects.py](orbit/subjects.py) loads the Blender surfaces and [bones.json](orbit/bones.json). [anatomy.py](orbit/anatomy.py) diffuses weights across connected faces. [workshop.py](orbit/workshop.py) transfers the surface samples through topology reduction, bakes occlusion with short rays and exports the armatures. The browser reads 22 bytes per vertex for positions, pigment, cavity, visibility, normals, joint indices and weights, plus either four or ten bytes of texture coordinates and reverse visibility in a second stream.
- [character.js](../public/character.js) combines the registered views with the vertex pigment at seams and occluded surfaces. Detail stays attached in the rest frame during deformation. [fittings.py](orbit/fittings.py) updates the utility packs, jump harness and helmet seal in `public/art/meshes.js`. Run it after any rebuild of the old equipment library.
- [gauntlets.py](orbit/gauntlets.py) builds the articulated glove shape and forearm console. The browser mirrors the glove and uses a lighter export of the same shapes in third person. Both remote arms together use 25,400 triangles. The first-person pair uses 110,724. [study.py](orbit/study.py) lights the high-resolution surfaces in Cycles with a single clay material. The game loads only reduced meshes.
- [outposts.py](orbit/outposts.py) generates [Outposts.blend](orbit/Outposts.blend) and updates the six human machines in `public/art/strongholds.js`. The script reads the existing export to preserve organic Brood structures. Run it last if regenerating the older building library. [structures.js](../public/structures.js) reveals each model as construction advances.
- [station.js](../public/station.js) builds the hull, signs, port glass, gantries and room machinery. [terrain.js](../public/terrain.js) places these against the same geometry used for movement. [lighting.js](../public/lighting.js) supplies fixture light, power, shadows and reflections. [vision.js](../public/vision.js) combines those with the local flashlight and Brood adaptation.
- [fabrication.js](../public/fabrication.js) builds the pressure hatches, recessed wall panels and shared stencil atlas. [process.js](../public/process.js) builds the intakes and hanging plants. [enamel.js](../public/enamel.js) generates a tile of scratches, grain and grime for the surface shaders.
- [test/station.js](../test/station.js) captures nineteen fixed scene views, six character close-ups, two contact sheets and the scale study using the game's WebGL renderer. Set `CAPTURE_DIR` and run it on a hardware GPU. Keep the previous camera cuts in `docs/station/previous` when updating the [comparison](../docs/station/compare.html).

Run `npm run materials` for the four lighting conditions, `npm run browser` for motion and controls, and `npm test` for mesh, hit volume and movement checks. Set `CAPTURE_DIR` to save frames from either WebGL run.

### Optional GPU reconstruction of new masters

Only use this path to start fresh from the [reference sheets](orbit/prompts.md). Setting `ORBIT_SCAN` replaces all six master files. Keep any hand edits separately. [recover.py](orbit/recover.py) uses the local [TripoSG](https://github.com/VAST-AI-Research/TripoSG) model for the initial surfaces. [register.py](orbit/register.py) fits cameras and uses depth and normals to exclude occluded surfaces. [references.py](orbit/references.py) defines the source cells. Blender handles symmetry, rest-pose adjustments, surface relief, articulation and export. For changed silhouettes, review the camera angles, fitted joints, bilateral cut and wrist boundary before shipping.

Use the TripoSG checkout, geometry patch and isolated environment described below. The Kestrel build used [model revision 2c1c516](https://huggingface.co/VAST-AI/TripoSG/tree/2c1c516d22d58db486a058d98d31bb6177344e06). From that checkout with `ART` pointing to the game’s art directory, run the following commands. Recovery skips existing PLY files. Use a clean working folder for new references.

```sh
uv pip install --python .venv/bin/python accelerate==1.16.0 trimesh==5.2.5 fast-simplification==0.2.0
.venv/bin/python -c "from huggingface_hub import snapshot_download; snapshot_download('VAST-AI/TripoSG', revision='2c1c516d22d58db486a058d98d31bb6177344e06', local_dir='model', allow_patterns=['*.json','*.safetensors'])"
.venv/bin/python "$ART/orbit/recover.py"
.venv/bin/python "$ART/orbit/register.py"
ORBIT_SCAN="$PWD" ORBIT_SITE="$PWD/.venv/lib/python3.12/site-packages" OPENBLAS_NUM_THREADS=1 blender -b --factory-startup --python-exit-code 1 -P "$ART/orbit/subjects.py"
```

## Earlier production pipeline

The rest of this file documents older assets. The current game still uses the first-person limb geometry, motion data and organic structures from this pipeline. The older character exports and gothic environment studies are historical.

The browser reads the packed files in [public/art](../public/art). These authoring steps are optional. The weights, high-resolution intermediate surfaces and Python environment stay outside the game.

[ImageGen inputs](prompts.md) document the reference sheet, material scans and equipment studies. [TripoSG](https://github.com/VAST-AI-Research/TripoSG) converts the six isolated subjects and five left appendages into solid meshes. Its [weights](https://huggingface.co/VAST-AI/TripoSG) run locally during authoring. The checkout used here was `fc5c40990181e2a756c4e0b1c2f4d6b5202faf8c`. See the [license](TRIPOSG-LICENSE) and [upstream notices](TRIPOSG-NOTICE). The art already has alpha so this pipeline has no background-removal stage.

## Reconstruct the bodies, limbs and structures

Use a separate empty directory for a checkout and its intermediate files. The reference run used Python 3.12, an NVIDIA GPU and Blender 4.0.2 with Python 3.12. Begin in the game root.

```sh
ART="$PWD/art"
WORK="$(mktemp -d)"
git clone https://github.com/VAST-AI-Research/TripoSG.git "$WORK"
cd "$WORK"
git checkout fc5c40990181e2a756c4e0b1c2f4d6b5202faf8c
git apply "$ART/geometry.patch"
uv venv --python 3.12 .venv
uv pip install torch==2.8.0 torchvision==0.23.0 transformers==4.49.0 diffusers==0.32.2 peft==0.14.0 'huggingface_hub<1' 'numpy<2' scipy trimesh fast-simplification pillow scikit-image einops omegaconf jaxtyping typeguard
.venv/bin/python -c "from huggingface_hub import snapshot_download; snapshot_download('VAST-AI/TripoSG', local_dir='model', allow_patterns=['*.json','*.safetensors'])"
.venv/bin/python "$ART/reconstruct.py"
.venv/bin/python "$ART/reconstruct.py" talons mandibles bile moths ivory
.venv/bin/python "$ART/reconstruct.py" --sites
.venv/bin/python "$ART/rig.py" --prepare
.venv/bin/python "$ART/strongholds.py" --prepare
blender --background --factory-startup --python-exit-code 1 --python "$ART/ambient.py"
.venv/bin/python "$ART/rig.py"
.venv/bin/python "$ART/strongholds.py"
.venv/bin/python "$ART/limbs.py"
blender --background --factory-startup --python-exit-code 1 --python "$ART/build.py"
```

The patch uses marching cubes from scikit-image. The code caches each surface and fitted camera in the working directory. Start with a new directory after changing the reference artwork or crop coordinates. For Blender installations that bundle NumPy, the additional module path in `ambient.py` is optional.

## Runtime surfaces

See the [Blender motion workspace](poses/README.md) for the editable actions, pose studies and browser export process.

- [finish.js](../public/finish.js) softens highlights already painted into the body and equipment atlases before the room lights are applied. It shares the surface gradient calculation across skin, metal and stone. Both equipment views use the same wear texture and engraving. Compare the [before and after frames](../docs/materials.jpg) under Drill power. Run `CAPTURE_DIR=/tmp/surfaces npm run materials` to save four fixed-camera shots with the current renderer.
- [sun.js](../public/sun.js) draws the anchored chains, crust, cracks and corona. [gallery.js](../public/gallery.js) shares the upper windows with the atmosphere, surface lighting and [water](../public/water.js). The two pools share their footprints with the [sound model](../public/acoustics.js).

- [rig.py](rig.py) simplifies the meshes, aligns the reference camera, transfers projected color, fits skeletal chains and diffuses the four strongest joint influences along connected edges. [ambient.py](ambient.py) uses Blender's ray intersections to bake 32 samples per vertex. `casts.js` holds metric bodies with 22 bytes per vertex and 16-bit indices. The upper nibble of byte 9 stores cavity occlusion and the lower stores projection confidence.
- [beasts.js](../public/beasts.js) binds the bones, plants the feet and animates mandibles, wings, tails, cloth and movement. Some backs and obscured joints are inferred. [build.py](build.py) reads the rest meshes in `casts.js` after rigging. Blender fits rows of spines to the backs and builds the modular Vanguard fittings and three personal upgrades. Compare [all six bodies at the same distance](../docs/scale.png).
- [limbs.py](limbs.py) fits each close-up to its own painted camera. [appendages.js](../public/appendages.js) mirrors the geometry and animates each side independently with skeletal weights.
- [armory.js](../public/armory.js) builds the five primaries used in both [third person](../public/knights.js) and first person, gauntlets, cuffs and separate moving parts around the [equipment atlas](../public/art/relics.png). [firstperson.js](../public/firstperson.js) drives the poses, reload timing, footfall and impacts. The view models use a dedicated near plane and sample the room's light sources.
- [alcove.js](../public/alcove.js) shapes the draped stone reliefs and recessed lettered tablets. [flues.js](../public/flues.js) builds the unlit broken grilles, brick courses and reveals around each raised crawlway. Both take their light from the room.
- [sites.py](sites.py) splits the [Vanguard](../public/art/citadels.png) and [Brood](../public/art/colonies.png) sheets into six objects each. [strongholds.py](strongholds.py) fits the twelve TripoSG meshes to their footprints, bakes colors and orders the triangles in 96 height bands. [structures.js](../public/structures.js) draws the completed bands, scaffold or hinged shell, working lights and construction effects. Compare the in-engine [Vanguard](../docs/citadels.png) and [Brood](../docs/colonies.png) deployments.

- Run `blender -b --factory-startup --python-exit-code 1 -P art/well.py -- --save` to rebuild the [editable well](Well.blend) and [indexed meshes](../public/art/well.js). The [runtime model](../public/well.js) turns the rings, updates the eclipse lens and lights the twelve inlays from capture progress. [Structures](../public/structures.js) reuse the handheld models in the Armory and the Brood shell hinges for field evolution.

## Field audio

Run `python3 art/sound.py` from the project root with NumPy, SciPy and FFmpeg installed to rebuild [the sound bank and cue sheet](../public/sound). The generator shares synthesis routines with [the teaser score](teaser/score.py). It writes mono effects at 48 kHz for positional playback and five looping stereo tracks. [Web Audio](../public/audio.js) mixes them according to room, health, combat, extraction and command state.

[Listen to the browser mix](../docs/field-audio.m4a). In the staged sequence a Vanguard wades into the Nave, a Skitter approaches from the left, the Vanguard fires and reloads, the shell cracks and a Behemoth closes in.
