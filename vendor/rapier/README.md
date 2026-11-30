# Rapier

[Rapier](https://rapier.rs) 0.14.0 (npm `@dimforge/rapier3d-compat@0.14.0`), Apache-2.0 licensed (`LICENSE`), for what moves by physics in the
scene (`gl/physics.js`): rigid bodies, convex hulls and triangle meshes, joints (a rope is a chain of them), continuous collision detection. Only
`rapier.es.js` (the compat build, with the WebAssembly inlined as base64) and `package.json`, as published on npm, fetched from jsDelivr:
2,059,628 bytes.

`index.html` maps `rapier` here in the scene's import map. It loads with the scene and runs only while something moves. To update, replace the
file with the same path of the new version and run `python checks/room-gl-physics.py` and `python checks/willy-gl.py`.
