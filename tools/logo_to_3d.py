"""Logo PNG -> temiz vektör (SVG) + ince 3D katman (STL).

Kullanım: python3 tools/logo_to_3d.py LOGO.png CIKTI_KLASORU [genislik_mm] [kalinlik_mm]
"""
import sys
import numpy as np
from PIL import Image
from skimage import measure
from shapely.geometry import Polygon
from shapely.ops import unary_union
import trimesh

src, out = sys.argv[1], sys.argv[2]
width_mm = float(sys.argv[3]) if len(sys.argv) > 3 else 18.0
depth_mm = float(sys.argv[4]) if len(sys.argv) > 4 else 0.4

im = np.asarray(Image.open(src).convert("RGBA")).astype(float) / 255
r, g, b, a = im[..., 0], im[..., 1], im[..., 2], im[..., 3]
# Logo pikseli: opak ve beyazdan belirgin şekilde farklı (turuncu)
mask = (a > 0.5) & ((r - b) > 0.35)
mask = np.pad(mask, 2).astype(float)

contours = measure.find_contours(mask, 0.5)
polys = []
for c in contours:
    p = Polygon(c[:, ::-1])  # (x, y)
    if p.is_valid and p.area > 30:
        polys.append(p)
# Çift-tek kuralı: iç içe konturlar delik olur
polys.sort(key=lambda p: -p.area)
shape = Polygon()
for p in polys:
    shape = shape.symmetric_difference(p)
shape = shape.simplify(0.6).buffer(0)

minx, miny, maxx, maxy = shape.bounds
s = width_mm / (maxx - minx)
from shapely import affinity
shape = affinity.translate(shape, -minx, -maxy)
shape = affinity.scale(shape, s, -s, origin=(0, 0))  # y eksenini çevir (görüntü -> CAD)
shape = shape.buffer(0)
w, h = shape.bounds[2] - shape.bounds[0], shape.bounds[3] - shape.bounds[1]

# SVG
def ring(coords):
    return "M " + " L ".join(f"{x:.3f},{h - y:.3f}" for x, y in coords) + " Z"
geoms = getattr(shape, "geoms", [shape])
d = " ".join(ring(g.exterior.coords) + " " + " ".join(ring(i.coords) for i in g.interiors) for g in geoms)
with open(f"{out}/logo.svg", "w") as f:
    f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.2f}mm" height="{h:.2f}mm" '
            f'viewBox="0 0 {w:.3f} {h:.3f}"><path fill="#FC4C02" fill-rule="evenodd" d="{d}"/></svg>\n')

# STL
meshes = [trimesh.creation.extrude_polygon(g, depth_mm) for g in geoms]
m = trimesh.util.concatenate(meshes)
m.export(f"{out}/logo_{width_mm:g}mm_{depth_mm:g}mm.stl")

# En ince çizgi kalınlığı tahmini (nozul uyumu için)
thin = 0.0
for t in np.arange(0.05, 3, 0.05):
    if shape.buffer(-t / 2).area < shape.area * 0.02:
        thin = t; break
print(f"boyut: {w:.2f} x {h:.2f} mm, kalınlık {depth_mm} mm, watertight={m.is_watertight}, "
      f"çizgi kalınlığı ~{thin:.2f} mm, parça sayısı={len(geoms)}")
