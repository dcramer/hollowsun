# The Hollow Sun

[Watch the cinematic](../../docs/the-hollow-sun-teaser.mp4) · [Read the prompts](boards.md)

A Vanguard patrol follows a light into the Sepulchre. When the shell breaks, the audience hears the Brood before they see it. The lantern appears twice. The second time it hits the water on the downbeat at 23 seconds.

This is a pre-rendered short made independently of the browser renderer. The ten shots use original ImageGen boards animated with Wan 2.2 on a local GPU. The characters, scale and locations are cinematic interpretations. The edit finishes the 1152 × 480 takes at 1920 × 804 inside a 1080p frame. The title uses its own higher resolution plate, with particles and grazing light rendered in C++. The 48 kHz stereo score, creature calls, metal, water and stone reverb are synthesized from scratch.

## Shot order

| First frame | Board                  | Sound                                      |
| ----------: | ---------------------- | ------------------------------------------ |
|           0 | [Bridge](3.png)        | Wind and distant voices                    |
|          92 | [Lantern](4.png)       | Armor, footfalls and the flare of the wick |
|         160 | [Vanguard](6.png)      | A second set of footsteps                  |
|         232 | [Chained sun](0.png)   | Low brass and an accelerating pulse        |
|         324 | [Shell](7.png)         | Fracture, then silence                     |
|         384 | [Claws](2.png)         | A drop and a ripple                        |
|         436 | [Sentry](1.png)        | The turn of a helmet                       |
|         510 | [Behemoth](5.png)      | The roar                                   |
|         552 | [Fallen light](10.png) | Glass and a plunge below the surface       |
|         594 | [Skitter](8.png)       | Rush of air and a hard cut                 |
|         644 | [Title](9.png)         | Final chord and one last pulse             |

## Rebuild

Use a separate working directory for the intermediate clips. The game server has no dependency on this toolchain. The video render reads a local copy of [Wan 2.2 TI2V 5B](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B-Diffusers/tree/b8fff7315c768468a5333511427288870b2e9635) in Diffusers format. The original workstation used an RTX 5090, PyTorch 2.11.0 with CUDA 12.8, Diffusers 0.37.1, Transformers 5.1.0, Accelerate 1.15.0, Pillow 12.3, NumPy 2.5.4 and SciPy 1.18.1. The finishing steps use FFmpeg with libx264, ffprobe and g++ with C++17.

Run these commands from the project root with WAN_DIR pointing at the local model directory.

```sh
work=$(mktemp -d)
python art/teaser/render.py "$WAN_DIR" "$work"
python art/teaser/score.py "$work/mix.wav"
python art/teaser/edit.py "$work" docs/the-hollow-sun-teaser.mp4
```

The render skips existing takes. Use a new working directory for a fresh generation. The seeds and camera directions are fixed, but GPU kernels and library changes can affect the movement. Inspect the cut points before releasing a regenerated version.
