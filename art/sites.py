"""Reference cells for each of the two structure atlases."""
from pathlib import Path
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]/'public/art'
kinds=['core','tap','sentry','gate','well','cover']
atlases=['citadels','colonies']
names=[kind+str(t) for t in range(2) for kind in kinds]
def sheet(t):
    return np.asarray(Image.open(ROOT/(atlases[t]+'.png')))
def boxes(t):
    mid=512 if t else 494
    return [(512*i,0 if j==0 else mid,512*i+512,mid if j==0 else 1024) for j in range(2) for i in range(3)]
