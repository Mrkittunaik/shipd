# 3D

Use it when turning the object helps: a building, furniture, a machine, a shoe. Otherwise a good photo is faster and clearer.

**A realistic building needs a real model.** Code can draw a clean massing model, and `building-viewer` has one as a sample. For realism, in this order:
1. Ask the owner for the architect's file (SketchUp, Revit, Blender) exported as GLB.
2. Search Sketchfab for a downloadable model with a licence that allows the use. Credit it. Say on the page that it is only an example if it is not the real building.
3. Low-poly CC0 models from Kenney or Quaternius, if that look fits.

**Light does most of the work.** Use a light map from Poly Haven (`find_3d` with type `hdris`), one sun with soft shadows, and ACES tone mapping.

**Weight.** Aim for under 5 MB. Compress with `npx @gltf-transform/cli optimize in.glb out.glb --texture-compress webp`. Check whether Draco or Meshopt was used and add the matching decoder.

**In the page**
- Three.js for plain pages, React Three Fiber for React.
- Give buttons to turn the model as well as drag. Keep page scroll working on touch.
- Show a still picture while it loads and if it fails.
- Limit pixel ratio to 2. Stop drawing off screen. Dispose of things you remove.
- To walk inside rooms, link 360-degree photos or a second model. Do not fake a room that will not be built.
- For property, get the owner to confirm sizes and finishes shown in the model.
