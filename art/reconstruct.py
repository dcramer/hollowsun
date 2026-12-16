"""Run in a temporary TripoSG checkout with the project patch applied.
This is authoring code. The game itself only reads the packed meshes.
"""
import os,sys
from pathlib import Path
import numpy as np
import torch
import torch.nn.functional as F
import trimesh
import sites
from PIL import Image

sys.path.insert(0,os.getcwd())
from triposg.pipelines.pipeline_triposg import TripoSGPipeline
# Bounding boxes in the shared alpha reference, in deployment order.
subjects={
    'ravager': (999,6,1535,454),
    'behemoth': (1037,454,1536,1023),
    'skitter': (0,107,511,461),
    'spitter': (526,0,982,463),
    'knight': (63,464,447,1024),
    'luna': (463,484,1024,1024),
}
appendages=['talons','mandibles','bile','moths','ivory']
def condition(sheet,box):
    # Pack just the chosen subject into the image encoder's input tensor.
    x,y,r,b=box
    rgba=sheet[y:b,x:r]
    rows,cols=np.where(rgba[:,:,3]>102)
    rgba=rgba[rows.min():rows.max()+1,cols.min():cols.max()+1]
    tensor=torch.as_tensor(rgba.copy(),device='cuda').float()/255
    rgb=1+(tensor[:,:,:3]-1)*tensor[:,:,3:]
    h,w,_=rgb.shape
    d=int(max(h,w)*1.2)
    tensor=F.pad(rgb.permute(2,0,1),((d-w)//2,(d-w+1)//2,(d-h)//2,(d-h+1)//2),value=1)
    return Image.fromarray((tensor.permute(1,2,0)*255).byte().cpu().numpy())

@torch.no_grad()
def main():
    sheet=np.asarray(Image.open(Path(__file__).resolve().parents[1]/'public/art/sculpts.png'))
    print(torch.cuda.get_device_name(), torch.cuda.mem_get_info(),flush=True)
    pipe=TripoSGPipeline.from_pretrained('model',torch_dtype=torch.float16,local_files_only=True).to('cuda')
    pipe.set_progress_bar_config(disable=True)
    for name in (sites.names if '--sites' in sys.argv else sys.argv[1:] or subjects.keys()):
        if Path(name+'.ply').exists():continue
        print('reconstruct',name,flush=True)
        if name in sites.names:
            t=int(name[-1])
            reference=condition(sites.sheet(t),sites.boxes(t)[sites.kinds.index(name[:-1])])
        elif name in appendages:
            tex=np.asarray(Image.open(Path(__file__).resolve().parents[1]/('public/art/'+name+'.png')))
            reference=condition(tex,(0,0,887,887))
        else:reference=condition(sheet,subjects[name])
        model=pipe(image=reference,generator=torch.Generator(device='cuda').manual_seed(42),
                   num_inference_steps=50,guidance_scale=7.,flash_octree_depth=9).meshes[0]
        model.remove_unreferenced_vertices()
        if model.volume<0:model.invert()
        print(name,model.bounds,len(model.faces),model.volume,torch.cuda.max_memory_allocated(),flush=True)
        model.export(name+'.ply')
        torch.cuda.empty_cache()
if __name__=='__main__':main()
