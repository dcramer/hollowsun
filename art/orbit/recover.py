"""Infer the closed rest mesh for each of the Kestrel character references.

Run from the TripoSG checkout with art/geometry.patch applied, each invocation
uses the local model only. No inference at runtime.
"""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from reconstruct import condition
from triposg.pipelines.pipeline_triposg import TripoSGPipeline
import torch
import numpy as np
from PIL import Image

from references import root, cells


@torch.no_grad()
def build():
    print(torch.cuda.get_device_name(), flush=True)
    pipe = TripoSGPipeline.from_pretrained("model", torch_dtype=torch.float16, local_files_only=True).to(
        "cuda"
    )
    pipe.set_progress_bar_config(disable=True)
    for name in sys.argv[1:] or cells:
        file, box = cells[name]
        if Path(name + ".ply").exists():
            continue
        print("Processing", name, flush=True)
        sheet = np.asarray(Image.open(root / (file + ".png")))
        mesh = pipe(
            image=condition(sheet, box),
            generator=torch.Generator(device="cuda").manual_seed(42),
            num_inference_steps=50,
            guidance_scale=7.0,
            flash_octree_depth=9,
        ).meshes[0]
        mesh.remove_unreferenced_vertices()
        if mesh.volume < 0:
            mesh.invert()
        print(name, mesh.bounds, len(mesh.faces), mesh.volume, flush=True)
        mesh.export(name + ".ply")
        torch.cuda.empty_cache()


if __name__ == "__main__":
    build()
