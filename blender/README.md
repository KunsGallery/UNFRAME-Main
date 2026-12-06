# Baked gallery rooms (Blender)

The virtual gallery's room shell can be modelled, lit and baked in Blender, then shown on the web
unlit (fast on phones). Artworks are not baked: the web hangs them as before and draws a
pre-rendered light pool behind each one, scaled to the work.

## Files

- `export-scene.mjs` writes the room size, the sample artworks and camera views as JSON, using the
  site's own layout and tour camera code, so Blender matches the web.
- `build_gallery.py` builds the room from that JSON (walls, beams, window, rails, bench, garden),
  with Poly Haven CC0 assets, and renders the camera views.
  Options: `floor=concrete|parquet`, `lighting=general|museum`, `light=frame|wide`,
  `views=a,b`, `prefix=name-`.
- `bake_room.py` runs after it in the same Blender session and writes `room.glb`, `room.jpg`
  (lighting), `garden.jpg` (360° view for the window) and `pool-*.png` (artwork light shapes).
- `bake_all.sh` bakes small, medium and large in both lighting modes (about 30–40 minutes).

Assets (`assets/`, about 185 MB) and renders (`out/`) are not committed. Download the Poly Haven
files listed in `build_gallery.py` and `bake_room.py` into `assets/polyhaven/` first.

## Run

```sh
node blender/export-scene.mjs large > blender/scene.json
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
  --python blender/build_gallery.py -- blender/scene.json blender/out 128
sh blender/bake_all.sh 256 4096
```

`bake_all.sh` copies each bake into `site/assets/virtual/baked/<size>-<lighting>/` (room, garden
ground and fence, tree cards, planting strips, panorama) and the `pool-*.png` into
`site/assets/virtual/baked/pools/`, and writes half-size `room-2k.jpg` and `garden-2k.jpg` for phones.
A gallery shows the baked room when "고품질 공간" is ticked in its admin settings; `?room=baked` or
`?room=live` forces either room for a preview, and `&light=frame|wide` picks the light pool style.

The bake matches the web: works centred at 1.55 m, track rails and lights 2.4 m out from the hanging
walls, and the walls exported as their own mesh (`Walls`), baked in warm white (general) or charcoal
(museum) so the web can tint them to the gallery's wall colour.

## Picture frames

`slice_frame.py` turns a Poly Haven picture frame model into pieces the web fits round any artwork:
a mirror-symmetric straight edge and a corner mitred from two lengths of it, in one GLB with a JSON of
its sizes. The classic gold frame comes from "Fancy Picture Frame 01" (CC0):

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/slice_frame.py -- \
  blender/assets/polyhaven/fancy_picture_frame_01/fancy_picture_frame_01_2k.gltf site/assets/virtual/frames classic-gold 1024
```

The oak and walnut frame textures in `site/assets/virtual/frames/` are Poly Haven's `oak_veneer_01`
(turned so the grain runs along u) and `american_walnut_veneer` (CC0), as 1024 px WebP.
