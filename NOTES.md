# WW3 graphics — state notes for next run

## Deploy
- repo: mokhles-mohab/world-war-3 (GitHub Pages) — live at https://mokhles-mohab.github.io/world-war-3/
- push over SSH with the deploy key in /workspace/deploy_key (copy to ~/.ssh/id_ed25519, chmod 600; ~/.ssh/config already set).
- Do NOT use a PAT: extracting one was blocked. The deploy key is the sanctioned path.

## Verification (important)
- headless chrome in the workspace box eventually jams (hundreds of stuck processes). If `--screenshot` hangs, use the in-page capture:
  `?auto=1&bot=1&q=low&shot=2&frames=5&debug=1` + `--dump-dom` then decode `#shotdata` (jpeg base64).
  It only works while chrome is healthy; otherwise use the cloud browser on the LIVE url.
- `?debug=1` prints models loaded, instance count, timings, and console errors into the page.

## Known bugs fixed
- interleaved gltf buffers broke mergeGeometries silently -> no vegetation/props ever rendered. Fixed with plainify() before merge.
- quiver_tree_01.glb was missing (404).

## Open work (priority order from main)
1. Verify visuals (canvas capture or cloud browser).
2. Atmosphere: low warm sun, cool fill, colour grade (GradeShader in main.js), fog. Written, unverified.
3. Mobile audio unlock: create/resume AudioContext on first pointerdown anywhere + silent buffer; show ctx.state on screen.
4. Minimap top-down with player arrow, enemy dots, north marker.
5. Sprite-based FX (blood/sparks/dust/muzzle) instead of geometric shapes.
6. Real CC0 first-person weapon with hands (Poly Pizza / Sketchfab CC0 / Quaternius / OpenGameArt / Mixamo arms).
7. Settings: quality (low/mid/high) + frame cap (30/60/90/120/unlimited) as separate controls.

## Payload
6.5 MB total (was 34 MB). glb 5.1 MB, tex 371 KB, sky.jpg 42 KB, vendor 932 KB.

## Weapon assets (CC0, downloaded 2026-12-26)
- `assets/weapon/arms.opt.glb` - "WRAD ARMS" first-person viewmodel arms, IK-rigged, from
  https://github.com/wwwriks/wrad-arms (repo licence: CC0-1.0). No animations, 3.5k verts,
  one 512 albedo texture. Original 456 KB -> 38 KB after meshopt + webp 256.
- `assets/weapon/rifle.opt.glb` - "Low Poly FPS Rifle and Hands" from
  https://opengameart.org/content/low-poly-fps-rifle-and-hands (licence field: CC0).
  Original 57 KB -> 15 KB after meshopt + webp 256.
Both are public domain, no attribution required. Recorded here so the licence claim is checkable.
