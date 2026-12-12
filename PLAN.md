# Art Reference: plan

A personal 3D reference viewer for drawing and painting practice. Terms are defined in [GLOSSARY.md](GLOSSARY.md); architectural decisions are in [docs/adr/](docs/adr/).

## Status

Updated: 2026-12-12
MVP steps 1 and 2 done; step 2 is committed but not pushed or checked in a browser by hand. You can load built-in basic shapes and local GLB models (Draco and meshopt supported) by dragging them in or with "Open model…"; every model is fitted to the stage. Orbit, pan and zoom, plus a focal-length slider (14–200 mm, quick picks 24/50/85) that dollies the camera so only the perspective changes. Live at https://minkhantmk.github.io/art-reference/ (repo minkhantmk/art-reference, public; deploys from `main` via GitHub Actions).
Next: try it with a few real GLBs and the lens on iPad, then MVP step 3: clay toggle.

## Goals

- **Why build it rather than use Sketchfab, PoseMyArt, Magic Poser or Clip Studio:** study modes those tools lack, plus your own models and saved scenes.
- **Subjects:** figures, heads and portraits, objects and still life.
- **Devices:** laptop first (mouse and keyboard, shortcuts); usable on iPad; on phone, mainly for viewing.

## Tech

- Vite, React, React Three Fiber and drei; glTF/GLB first, with OBJ and FBX later through loaders.
- Static site, no backend, hosted anywhere, installable as an offline app (PWA). See [ADR 0001](docs/adr/0001-static-site-no-backend.md).
- Local models are copied into IndexedDB. See [ADR 0002](docs/adr/0002-local-models-in-browser-storage.md).
- Camera, light and study mode are also stored in the URL, so a setup can be bookmarked.

## Stages

### MVP: "can I draw from this tonight?"
The smallest slice to draw from, so real use decides what comes next from v1.
1. Load a GLB by dragging it in, plus the built-in basic shapes.
2. Orbit, pan and zoom, with a focal-length slider.
3. Clay toggle.
4. One key light you can move, plus a fill.
5. Value steps: off, 2, 3 or 5.
6. Deployed to GitHub Pages.

Not in the MVP: saving and storage, presets, overlays, colour, posing, installing as an app (PWA). After it ships, draw from it for a week and note every "I wish it…"; those notes reorder the v1 list below.

### v1: first usable version
- Load a local model (drag and drop or file picker), orbit, pan, zoom; built-in models.
- Clay toggle (switch between the model's textures and clay).
- **Lighting:** movable key light, fill, light presets (Rembrandt, loop, split, rim), shadow softness, light colour and temperature, HDRI environment.
- **Value modes:** greyscale, value steps (2/3/5), squint blur, silhouette.
- **Camera and perspective:** focal-length slider, orthographic toggle, camera roll, horizon line, grid, rule-of-thirds overlays, saved views.
- **Basic colour:** object and material colour; warm light with cool fill.
- **Posing stage A:** play or scrub the poses and animations already in a loaded model file (e.g. your Mixamo or Magic Poser exports).
- Save and load scenes in the browser; export and import a scene file.

### Later, in this order
1. **Posing B:** built-in mannequin plus the pose list.
2. **Timed drills:** random angle and light every N seconds, mirror flip, PNG export.
3. **Compare with my drawing:** load a photo of your drawing and overlay or flip it against the view.
4. **Colour v2:** eyedropper with hue, saturation and value readout; limited-palette mapping (e.g. Zorn); colour temperature view.
5. **Posing C+E:** click and rotate joints (FK) with joint limits; save your own poses into the pose list.
6. **Posing D (maybe):** drag hands and feet into place (IK).
- Optional cloud sync, whenever it's needed.

## Built-in models

All must be CC0 or self-made. Basic shapes (cube, sphere, cylinder, cone, torus) are generated in code. The planar head, skull and unposed mannequin are added as suitable assets are found; they don't block v1.

## Decisions

- 2026-12-12: Personal project; notes live in this folder, not in the work notes repo.
- 2026-12-12: Posing is staged A → B → C+E → D (maybe), so lighting, values and camera aren't held up by posing work.
- 2026-12-12: The planar head is a generic one, not a copy of the commercial Asaro head.
- 2026-12-12: Built-in mannequin must be CC0 (e.g. Quaternius) or self-made; Mixamo files can't be redistributed, but you can load them yourself as local models.
- 2026-12-12: Colour is split: basic colour in v1, the analysis tools in v2.
- 2026-12-12: Timed drills were deliberately left out of v1 and come after the pose list.
- 2026-12-12: Claude commits in this repo (it's personal), but never pushes without asking.
- 2026-12-12: Build the MVP first instead of planning further: the remaining unknowns (how useful it is while drawing, iPad performance, real model sizes) can only be answered by using it. Value steps are in the MVP on purpose, because they're the hard part technically.
- 2026-12-12: Sync later is local-first: browser storage stays the main copy (fast, works offline) and the cloud is a copy of it. The most recent edit to a scene wins, which is enough for one person on 2–3 devices.
- 2026-12-12: Sync provider not chosen yet. Preferred is your own Google Drive app folder: no server to run, stays fully static, uses storage you already have. Every address the site runs on must be registered with Google. Fallback if the Drive code is too painful: Supabase (no server code to write; free projects pause after a week without use and get about 1 GB of file storage). Rejected: running our own server (too much for a one-person tool). Cloudflare R2 plus a Worker is a possibility if storage costs ever matter. Whatever is chosen, the cloud copy must sit behind your sign-in, because the site is public but the models aren't.
- 2026-12-12: Make the data easy to sync from the first version that saves anything (not the MVP): every scene and model gets a permanent unique ID and an "updated at" time; models are stored separately from scenes and scenes point at a model ID (so changing a scene never re-uploads a model); each model stores a content fingerprint (hash) so the same file is never uploaded twice; the scene format carries a `version` number.
- 2026-12-12: The MVP has a file picker as well as drag and drop, because you can't drag files in on iPad.
- 2026-12-12: Every model is scaled so its largest side is 2 units, centred, and set on the ground, so one set of lights, grid and camera works whatever unit the file uses. The fit is applied to a wrapper group; the model's own transforms are left alone.
- 2026-12-12: No Draco or meshopt decoders for now: drei fetches them from Google's CDN, which would break working offline. If real models need them, bundle the decoder files in `public/` instead.
- 2026-12-12: Only self-contained files load (.glb, or a .gltf with embedded data); a .gltf with separate texture files fails with a message telling you to export a .glb.
- 2026-12-12: Supersedes the "no Draco or meshopt" decision above: both are supported, with decoders bundled from three's own copy through Vite `?url` imports (no CDN, no copy script, always matching the installed three). The Draco decoder downloads only when a compressed file is first opened; meshopt (about 29 KB) is a normal import. KTX2 textures wait until a real file needs them.
- 2026-12-12: The build also contains three's default Draco files (about 1 MB, never fetched) because DRACOLoader refers to them in its own code. When the app becomes installable (PWA), leave `draco_decoder-*.js` and the unused general-build files out of the offline cache.
- 2026-12-12: Changing the focal length dollies the camera along its line of sight to keep the framing (a dolly zoom), so the slider changes perspective, not size. Resizing the window only updates the lens.
- 2026-12-12: Focal length uses the full-frame convention, with 36 mm of film across the screen's longer side (three's `filmGauge`), so a portrait phone gets the same look as a landscape laptop.
- 2026-12-12: Slider range is 14–200 mm on a logarithmic scale, with quick picks at 24, 50 and 85 mm. Below 14 is a fisheye toy; above 200 is the orthographic toggle's job (v1).
- 2026-12-12: The focal length stays when you switch models, because the lens suits the kind of drawing, not the model. It isn't in the URL yet; that comes with the URL state in v1.
