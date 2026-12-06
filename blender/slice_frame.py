# Cuts a Poly Haven picture frame into two pieces the web can fit round any artwork:
# a straight edge (the top side between the original corners) and a corner mitred from two lengths of it.
# The web turns the corner for the other three corners and repeats the edge along each side.
#
#   Blender -b --factory-startup --python blender/slice_frame.py -- <model.gltf> <out dir> <name> [texture size]
#
# Writes <name>.glb (nodes frame-corner and frame-edge) in glTF axes (y up, the front facing +z), with the back of the
# frame at z = 0, the inner edge of the moulding at x = 0 (corner, edge) and y = 0, and <name>.json with the
# moulding width, the edge length and the depth of the canvas plane in the original frame.
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix

args = sys.argv[sys.argv.index('--') + 1:]
source, out, name = args[0], args[1], args[2]
size = int(args[3]) if len(args) > 3 else 1024
os.makedirs(out, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
canvas_plane = None
for obj in list(bpy.context.scene.objects):
    if obj.type == 'MESH' and 'canvas' in obj.name.lower():
        canvas_plane = max(v.co.y * -1 for v in obj.data.vertices)  # glTF z of the painting
        bpy.data.objects.remove(obj)
frame = next(obj for obj in bpy.context.scene.objects if obj.type == 'MESH')
bpy.context.view_layer.objects.active = frame
frame.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Blender axes: x right, z up, the front of the frame towards -y (glTF +z).
verts = [v.co.copy() for v in frame.data.vertices]
outer_x = max(v.x for v in verts); outer_z = max(v.z for v in verts)
back = max(v.y for v in verts)  # glTF z minimum
# The inner edge is where the moulding rises off the back: the back board reaches further in, so skip it.
raised = [v for v in verts if v.y < back - .002]
inner_x = min(v.x for v in raised if v.x > outer_x * .6 and abs(v.z) < outer_z * .5)
inner_z = min(v.z for v in raised if v.z > outer_z * .6 and abs(v.x) < outer_x * .5)
print('frame', outer_x, outer_z, inner_x, inner_z, back)

for image in bpy.data.images:
    if image.size[0] > size:
        image.scale(size, size)
    image.file_format = 'JPEG'


def piece(name, keep):
    copy = frame.copy(); copy.data = frame.data.copy(); copy.name = name
    bpy.context.collection.objects.link(copy)
    mesh = bmesh.new(); mesh.from_mesh(copy.data)
    for co, no in keep:
        geom = mesh.verts[:] + mesh.edges[:] + mesh.faces[:]
        bmesh.ops.bisect_plane(mesh, geom=geom, plane_co=co, plane_no=no, clear_inner=True)
    mesh.to_mesh(copy.data); mesh.free()
    return copy


# bisect_plane with clear_inner removes what lies behind the plane normal, so each normal points at what stays.
edge = piece('frame-edge', [((0, 0, inner_z), (0, 0, 1)), ((-inner_x, 0, 0), (1, 0, 0)), ((inner_x, 0, 0), (-1, 0, 0))])
for v in edge.data.vertices:
    v.co.z -= inner_z; v.co.y -= back
width = max(outer_x - inner_x, outer_z - inner_z)

def select_only(*objs):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def duplicate(obj, name):
    copy = obj.copy(); copy.data = obj.data.copy(); copy.name = name
    bpy.context.collection.objects.link(copy)
    return copy


def cut(obj, keep):
    mesh = bmesh.new(); mesh.from_mesh(obj.data)
    for co, no in keep:
        bmesh.ops.bisect_plane(mesh, geom=mesh.verts[:] + mesh.edges[:] + mesh.faces[:], plane_co=co, plane_no=no, clear_inner=True)
    mesh.to_mesh(obj.data); mesh.free()


# Make the edge mirror-symmetric (its left half and that half mirrored), so both ends show the same
# ornament: copies laid end to end then meet in mirror joints, and every corner leg starts the same way.
cut(edge, [((0, 0, 0), (-1, 0, 0))])
mirror = duplicate(edge, 'edge-mirror')
mirror.scale.x = -1
select_only(mirror); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)  # also flips the faces
select_only(edge, mirror); bpy.ops.object.join()

# The corner is mitred from two lengths of that edge, like cut moulding. The top leg is the edge's left
# end moved to x 0..width, cut above the diagonal. The right leg is its right end moved to x -width..0 and
# turned a quarter about y, so (x, z) becomes (z, -x), then cut below the diagonal. Mesh.transform turns
# the normals with it.
top = duplicate(edge, 'frame-corner')
for v in top.data.vertices:
    v.co.x += inner_x
cut(top, [((0, 0, 0), (1, 0, 0)), ((width, 0, 0), (-1, 0, 0)), ((0, 0, 0), (-1, 0, 1))])
right = duplicate(edge, 'corner-right')
for v in right.data.vertices:
    v.co.x -= inner_x
right.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
cut(right, [((0, 0, 0), (0, 0, 1)), ((0, 0, width), (0, 0, -1)), ((0, 0, 0), (1, 0, -1))])
select_only(top, right); bpy.ops.object.join()
corner = top

# Both pieces in one file so they share the textures; the web finds them by name.
bpy.ops.object.select_all(action='DESELECT')
for obj in (corner, edge):
    obj.select_set(True)
bpy.context.view_layer.objects.active = corner
bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.glb'), use_selection=True, export_format='GLB',
                          export_image_format='JPEG', export_yup=True)

info = {'moulding': round(max(outer_x - inner_x, outer_z - inner_z), 4), 'edge': round(2 * inner_x, 4),
        'depth': round(max(-v.y for v in verts) + back, 4), 'canvas': round((canvas_plane or 0) + back, 4)}
json.dump(info, open(os.path.join(out, name + '.json'), 'w'), indent=1)
print('wrote', info)
