"""Builds the opening-screen assets from the drawing (run once; needs numpy, pillow, scipy, scikit-image).

  python tools/make-opening.py path/to/drawing.jpg

Writes img/opening.jpg (the drawing), img/opening-map.png and img/opening-paper.png.
The map says, for every pixel, WHEN the spreading ink reaches it (red, 0..TMAX seconds)
and how much ink sits there, softened (green). The ink is made to travel along the drawn
lines (cheap through ink, slow across bare paper), starting from a few wet drops."""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.graph import MCP_Geometric

TMAX = 8.0
BOOTH = 1.7  # ink speed factor for the drawing (the title keeps its own speed)
src = sys.argv[1]
im = Image.open(src).convert('RGB')
W, H = im.size
a = np.asarray(im).astype(np.float32)
L = a @ np.array([.299, .587, .114], np.float32)

# --- paper with the ink taken out: normalised blur of the bare-paper pixels ---
bare = (ndi.maximum_filter(L < 200, size=7) == 0).astype(np.float32)
def fill(sig):
    w = ndi.gaussian_filter(bare, sig)
    return np.stack([ndi.gaussian_filter(a[..., c] * bare, sig) / np.maximum(w, 1e-4) for c in range(3)], -1), w
p1, w1 = fill(10); p2, w2 = fill(40)
k = np.clip(w1 / .2, 0, 1)[..., None]
paper = p1 * k + p2 * (1 - k)
pl = paper @ np.array([.299, .587, .114], np.float32)

# --- how much ink: 0 on paper .. 1 in solid black ---
D = np.clip((pl - L) / (pl - 25), 0, 1)
Db = np.clip(ndi.gaussian_filter(D, 2.0) * 1.7, 0, 1)

# --- arrival time: shortest path through ink, at half resolution ---
s = 2
Dh = ndi.maximum_filter(D, size=2)[::s, ::s]
Dh = ndi.gaussian_filter(Dh, .7)
cost = 1 + 7 * (1 - np.clip(Dh * 3, 0, 1))
mcp = MCP_Geometric(cost)
def drop(y, x):  # nearest inked pixel to a point in full-res coords
    yy, xx = int(y // s), int(x // s)
    r = 40
    sub = Dh[max(0, yy - r):yy + r, max(0, xx - r):xx + r]
    j, i = np.unravel_index(np.argmax(sub - .002 * np.hypot(*np.mgrid[:sub.shape[0], :sub.shape[1]] - r)), sub.shape)
    return max(0, yy - r) + j, max(0, xx - r) + i

# title: wet drops, (y, x, start second, speed in image-px per second)
# the title: a drop in every letter, left to right
lab, n = ndi.label(ndi.binary_opening(D[430:700] > .5, iterations=2))
cents = sorted(ndi.center_of_mass(D[430:700] > .5, lab, range(1, n + 1)), key=lambda c: c[1])
seeds = []
t = .1  # the title starts with the booth
for cy, cx in cents:
    seeds.append((cy + 430, cx, t, 330 * .3 / BOOTH)); t += .11
arr = np.full(cost.shape, 1e9, np.float32)
for y, x, t0, sp in seeds:
    c, _ = mcp.find_costs([drop(y, x)])
    arr = np.minimum(arr, t0 + c * s / (sp * BOOTH))
arr = np.array(Image.fromarray(arr).resize((W, H), Image.BILINEAR))
# the drawing, part 1: the whole outline (the thick structural lines) fades in at once, quickly
rows = np.arange(H)[:, None]
S = ndi.binary_opening(D > .5, structure=np.ones((3, 3))) & (rows > 800)
lab, n = ndi.label(S, structure=np.ones((3, 3)))
S = np.isin(lab, 1 + np.where(ndi.sum(S, lab, range(1, n + 1)) > 150)[0])
rng = np.random.default_rng(3)
Sd = ndi.binary_dilation(S, iterations=2)
tdone = 1.1  # the outline appears halfway through the title; the splashes begin at the same moment
As = np.full((H, W), tdone, np.float32)
# part 2: small splashes fill in the details, starting as the outline appears
from scipy.spatial import cKDTree
ys, xs = np.where((D > .4) & ~Sd & (rows > 820))
pick = rng.choice(len(ys), 650, replace=False)
sy, sx = ys[pick], xs[pick]
st = tdone + (sy - 826) / 735 * .25 + rng.random(len(pick)) * .6
ssp = 75 * (.7 + .6 * rng.random(len(pick)))
tree = cKDTree(np.c_[sy, sx])
gy, gx = np.mgrid[780:H, 0:W]
dd, ii = tree.query(np.c_[gy.ravel(), gx.ravel()], k=6)
arr[780:] = (st[ii] + dd / ssp[ii]).min(1).reshape(-1, W)
arr[Sd] = As[Sd]
print('arrival range', arr.min(), arr.max())
arr = np.clip(arr, 0, TMAX - .01)

bi = (D > .3) & (np.arange(H)[:, None] > 800)
print('booth ink done', arr[bi].max(), 'title ink done', arr[(D > .3) & ~bi].max())
print('height vs time correlation', np.corrcoef(np.where(bi)[0], arr[bi])[0, 1])
# the booth's filled outline: no rain is drawn across it
sil = ndi.binary_fill_holes(ndi.binary_closing((D > .25) & (np.arange(H)[:, None] > 800), iterations=8))
sil = ndi.binary_opening(sil, iterations=10)
sil = ndi.gaussian_filter(ndi.binary_dilation(sil, iterations=3).astype(np.float32), 2)
m = np.zeros((H, W, 3), np.uint8)
m[..., 0] = sil * 255
m[..., 1] = ndi.gaussian_filter(Sd.astype(np.float32), 1) * 255
Image.fromarray(m).resize((W // 2, H // 2), Image.BILINEAR).save('img/opening-mask.png', optimize=True)
out = np.zeros((H, W, 3), np.uint8)
out[..., 0] = (arr / TMAX * 255).round()
out[..., 1] = (Db * 255).round()
out[..., 2] = (D * 255).round()
Image.fromarray(out).save('img/opening-map.png', optimize=True)
Image.fromarray(np.clip(paper, 0, 255).astype(np.uint8)).resize((W // 8, H // 8), Image.BILINEAR).save('img/opening-paper.png', optimize=True)
im.save('img/opening.jpg', quality=90, optimize=True)
