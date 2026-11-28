"""Logoyu DJI Mic Mini 2 kapağının dış yüzüne gömer ve iki renkli Bambu 3MF üretir.

Kullanım:
  python3 tools/inlay_logo.py KAPAK.3mf LOGO.svg CIKTI_KLASORU [genislik_mm] [derinlik_mm]

- Kapağın dış (görünen) yüzü baskı tablasına oturan alt yüzdür (z en düşük).
- Logo bu yüzden 'derinlik_mm' kadar içeri gömülür; toplam kalınlık değişmez.
- Logo alttan bakıldığında doğru okunsun diye X ekseninde aynalanır.
"""
import re, sys, zipfile, json, os
import numpy as np
import trimesh
from shapely import affinity
from shapely.geometry import Polygon
from shapely.ops import unary_union

src3mf, svg, out = sys.argv[1], sys.argv[2], sys.argv[3]
width_mm = float(sys.argv[4]) if len(sys.argv) > 4 else 16.0
depth_mm = float(sys.argv[5]) if len(sys.argv) > 5 else 0.28
LOGO_COLOR = "#FC4C02"

# --- Kapak ağını oku
z = zipfile.ZipFile(src3mf)
obj_path = [n for n in z.namelist() if n.startswith("3D/Objects/") and n.endswith(".model")][0]
txt = z.read(obj_path).decode()
v = np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', txt), float)
f = np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"', txt), int)
cover = trimesh.Trimesh(v, f, process=True)
assert cover.is_watertight
zmin = cover.bounds[0][2]

# --- SVG yolundan logo çokgeni
d = re.search(r' d="([^"]+)"', open(svg).read()).group(1)
vb = [float(x) for x in re.search(r'viewBox="([^"]+)"', open(svg).read()).group(1).split()]
rings = []
for sub in re.findall(r"M([^Z]+)Z", d):
    pts = [tuple(map(float, p.split(","))) for p in re.findall(r"-?[\d.]+,-?[\d.]+", sub)]
    rings.append(Polygon(pts))
rings.sort(key=lambda p: -p.area)
shape = Polygon()
for r in rings:
    shape = shape.symmetric_difference(r)
shape = shape.buffer(0)
# SVG'de y aşağı doğru; CAD'de yukarı. Ayrıca alttan bakış için X aynası.
shape = affinity.scale(shape, -1, -1, origin=(0, 0))
minx, miny, maxx, maxy = shape.bounds
s = width_mm / (maxx - minx)
shape = affinity.scale(shape, s, s, origin=(0, 0))
c = shape.centroid if False else shape.envelope.centroid
shape = affinity.translate(shape, -c.x, -c.y)

# --- Logo prizması: dış yüzden depth_mm içeri
geoms = getattr(shape, "geoms", [shape])
prism = trimesh.util.concatenate([trimesh.creation.extrude_polygon(g, depth_mm + 0.05) for g in geoms])
prism.apply_translation([0, 0, zmin - 0.05])
prism = trimesh.boolean.union([prism], engine="manifold") if len(geoms) > 1 else prism

logo = trimesh.boolean.intersection([cover, prism], engine="manifold")
body = trimesh.boolean.difference([cover, prism], engine="manifold")
for name, m in [("logo", logo), ("body", body)]:
    assert m.is_watertight, name
vol_ok = abs(logo.volume + body.volume - cover.volume) < 1e-3
print(f"kapak {cover.extents.round(2)} mm, logo {logo.extents.round(2)} mm, "
      f"hacim korunumu={vol_ok}, logo hacmi={logo.volume:.2f} mm3")

os.makedirs(out, exist_ok=True)
body.export(f"{out}/kapak_govde.stl")
logo.export(f"{out}/kapak_logo.stl")

# --- Bambu Studio 3MF: tek nesne, iki parça, iki filament
def mesh_xml(oid, uuid, m):
    vs = "\n".join(f'     <vertex x="{a:.6f}" y="{b:.6f}" z="{c:.6f}"/>' for a, b, c in m.vertices)
    ts = "\n".join(f'     <triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in m.faces)
    return (f'  <object id="{oid}" p:UUID="{uuid}" type="model">\n   <mesh>\n    <vertices>\n{vs}\n'
            f'    </vertices>\n    <triangles>\n{ts}\n    </triangles>\n   </mesh>\n  </object>\n')

head = txt[: txt.index("<resources>")]
objects = (head + "<resources>\n"
           + mesh_xml(1, "00050000-81cb-4c03-9d28-80fed5dfa1dc", body)
           + mesh_xml(3, "00050003-81cb-4c03-9d28-80fed5dfa1dc", logo)
           + " </resources>\n <build/>\n</model>\n")

root = z.read("3D/3dmodel.model").decode()
root = re.sub(r"<components>.*?</components>",
              '<components>\n    <component p:path="/' + obj_path + '" objectid="1" p:UUID="00050000-b206-40ff-9872-83e8017abed1" transform="1 0 0 0 1 0 0 0 1 0 0 0" />\n'
              '    <component p:path="/' + obj_path + '" objectid="3" p:UUID="00050003-b206-40ff-9872-83e8017abed1" transform="1 0 0 0 1 0 0 0 1 0 0 0" />\n   </components>',
              root, flags=re.S)

def part(pid, name, ext, m):
    return (f'    <part id="{pid}" subtype="normal_part">\n'
            f'      <metadata key="name" value="{name}"/>\n'
            f'      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n'
            f'      <metadata key="extruder" value="{ext}"/>\n'
            f'      <mesh_stat face_count="{len(m.faces)}" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>\n'
            f'    </part>\n')

cfg = z.read("Metadata/model_settings.config").decode()
cfg = re.sub(r'<object id="2">.*?</object>',
             '<object id="2">\n    <metadata key="name" value="Mic Mini Cover + Logo"/>\n'
             '    <metadata key="extruder" value="1"/>\n'
             + part(1, "Kapak gövde", 1, body) + part(3, "Logo", 2, logo) + "  </object>",
             cfg, flags=re.S)

ps = json.loads(z.read("Metadata/project_settings.config"))
ps["filament_colour"][1] = LOGO_COLOR  # 2. filament = logo rengi

skip = {"Metadata/plate_1.png", "Metadata/plate_no_light_1.png", "Metadata/top_1.png",
        "Metadata/pick_1.png", "Metadata/cut_information.xml", "Metadata/slice_info.config"}
with zipfile.ZipFile(f"{out}/Mic_Mini_2_Cover_Logo.3mf", "w", zipfile.ZIP_DEFLATED) as o:
    for n in z.namelist():
        if n in skip:
            continue
        if n == obj_path:
            o.writestr(n, objects)
        elif n == "3D/3dmodel.model":
            o.writestr(n, root)
        elif n == "Metadata/model_settings.config":
            o.writestr(n, cfg)
        elif n == "Metadata/project_settings.config":
            o.writestr(n, json.dumps(ps, indent=4))
        else:
            o.writestr(n, z.read(n))
print("yazıldı:", out)
