"""Render the individual cinematic takes from the original boards on a CUDA GPU."""
from pathlib import Path
import argparse
import subprocess

import numpy as np
import torch
from diffusers import AutoencoderKLWan, WanImageToVideoPipeline
from PIL import Image

art = Path(__file__).resolve().parent
frames = {0: 97, 1: 69, 2: 57, 3: 97, 4: 73, 5: 89, 6: 77, 7: 49, 8: 45, 10: 49}
width, height = 1152, 480
style = ' One continuous live-action shot, extremely detailed cinematic realism, natural motion, chiaroscuro light.'
negative = (
    'still picture, static pose, freeze frame, cut, reverse, deformed faces, extra limbs, growing arms, '
    'merged bodies, deformed fingers, duplicate subjects, shape shifting, morphing, missing legs, moving '
    'background geometry, distortions, flickering details, stuttering, time-lapse, jitter, low resolution, '
    'low detail, watercolor painting, illustration, cartoon, washed out, oversaturated, overexposed, blurry, '
    'grainy, shadows too bright, watermark, subtitles, text, video game footage, UI, borders, transition, '
    'unnatural movement'
)


def load_pipeline(model):
    torch.set_num_threads(5)
    torch.backends.cuda.matmul.allow_tf32 = True
    vae = AutoencoderKLWan.from_pretrained(
        model, subfolder='vae', torch_dtype=torch.float32, local_files_only=True
    )
    pipe = WanImageToVideoPipeline.from_pretrained(
        model, vae=vae, torch_dtype=torch.bfloat16, local_files_only=True
    )
    # The checkpoint stores just the shared embeddings. Some Transformers
    # versions leave the encoder's duplicate input layer randomly initialized.
    pipe.text_encoder.set_input_embeddings(pipe.text_encoder.shared)
    assert pipe.text_encoder.shared is pipe.text_encoder.encoder.embed_tokens
    vae.enable_tiling(
        tile_sample_min_width=480, tile_sample_min_height=320,
        tile_sample_stride_width=384, tile_sample_stride_height=256
    )
    pipe.enable_model_cpu_offload()
    return pipe


def write_take(path, clip):
    temp = path.with_suffix('.partial.mp4')
    with subprocess.Popen([
        'ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pixel_format', 'rgb24',
        '-s', f'{width}x{height}', '-r', '24', '-i', '-', '-pix_fmt', 'yuv444p',
        '-c:v', 'libx264', '-crf', '10', '-preset', 'fast', temp
    ], stdin=subprocess.PIPE) as encoder:
        for frame in clip:
            encoder.stdin.write(np.rint(frame * 255).astype(np.uint8).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError(f'Could not encode {path}')
    temp.replace(path)


def render(model, work, takes):
    work.mkdir(parents=True, exist_ok=True)
    boards = (art/'boards.md').read_text()
    pipe = load_pipeline(model)
    for index in takes:
        path = work/f'take{index}.mp4'
        if path.exists():
            continue
        scene = boards.split(f'## Frame {index}\n', 1)[1].split('\n## ', 1)[0]
        prompt = scene.split('**Motion**', 1)[1].strip()
        print(f'Rendering {path}', flush=True)
        clip = pipe(
            image=Image.open(art/f'{index}.png').convert('RGB'),
            prompt=prompt + style, negative_prompt=negative, height=height, width=width,
            num_frames=frames[index], num_inference_steps=27, guidance_scale=5.0,
            generator=torch.Generator(device='cuda').manual_seed(18223 if index == 10 else 14813 + index),
            output_type='np',
        ).frames[0]
        write_take(path, clip)
        del clip


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path, help='Local Wan 2.2 TI2V 5B Diffusers directory')
    parser.add_argument('work', type=Path, help='Directory for intermediate footage')
    parser.add_argument('takes', type=int, nargs='*', help='Optional subset of numbered shots')
    args = parser.parse_args()
    render(args.model, args.work, args.takes or list(frames))
