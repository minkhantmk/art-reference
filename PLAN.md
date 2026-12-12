# Art Reference: plan

A personal 3D reference viewer for drawing and painting practice. Terms are defined in [GLOSSARY.md](GLOSSARY.md); architectural decisions are in [docs/adr/](docs/adr/).

## Status

Updated: 2026-12-13
MVP feature-complete (steps 1–6) plus the Poly Haven "Find models…" dialog, mirror flip (M), and value modes Off / Grey / 2 / 3 / 5 (V) with Squint (Q), a background colour picker (no grid), light presets with a shadow-softness slider, Posing A (play, pause or scrub a file's own animations; Space plays), the MakeHuman figure with body sliders (sex, muscle, weight) and posing (click a body part, rotate with rings; presets), and the view saved in the URL and this browser, with local models kept in IndexedDB and a Recent list; all pushed and deployed, none of it checked in a browser by hand yet.
Next: the browser check on laptop and iPad, and a week of drawing from it.

## Goals

- **Why build it rather than use Sketchfab, PoseMyArt, Magic Poser or Clip Studio:** study modes those tools lack, plus your own models and saved scenes.
- **Subjects:** figures, heads and portraits, objects and still life.
- **Devices:** laptop first (mouse and keyboard, shortcuts); usable on iPad; on phone, mainly for viewing.

## Tech

- Vite, React, React Three Fiber and drei; glTF/GLB first, with OBJ and FBX later through loaders.
- Static site, no backend, hosted anywhere, installable as an offline app (PWA). See [ADR 0001](docs/adr/0001-static-site-no-backend.md).
- Local models are copied into IndexedDB. See [ADR 0002](docs/adr/0002-local-models-in-browser-storage.md).
- Camera, light and study mode are also stored in the URL, so a setup can be bookmarked (done: `src/state/viewState.ts`).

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

All must be CC0 or self-made. Basic shapes (cube, sphere, cylinder, cone, torus) are generated in code. The figure (`public/figure.glb`) is built by `node scripts/build-figure.mjs` from MakeHuman's CC0 data in the MPFB2 repo, pinned to one commit; rerun it only to change what goes into the figure. The planar head, skull and unposed mannequin are added as suitable assets are found; they don't block v1.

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
- 2026-12-13: Added a "Find models…" dialog before the clay toggle, on purpose (a detour from MVP-first): finding usable models was the friction in the "try real models" step, especially on iPad.
- 2026-12-13: Only Poly Haven loads inside the app: it has a public API with open cross-origin access, and everything on it is CC0. Its .gltf files point at buffers and textures in other folders, so loading maps each relative path to the download URL the API lists. Needs an internet connection; Poly Haven models aren't stored or cached yet.
- 2026-12-13: Other sources (Quaternius, Kenney, MakeHuman, Three D Scans, Smithsonian 3D, Scan the World, Sketchfab, Mixamo) are links only: no API, zip downloads or non-glTF formats. Sketchfab's download API was rejected for now: it needs an OAuth sign-in with every site address registered, and its downloads are zips.
- 2026-12-13: Poly Haven texture size defaults to 1k on touch devices and 2k otherwise; 4k is left out (too heavy for iPad, little gain for drawing).
- 2026-12-13: Clay keeps what describes form: normal maps, flat shading and which sides render. It drops colour, roughness, metalness and emission. Parts cut out by the texture's alpha (leaves, hair cards) keep their alpha so plants don't become grey rectangles; only the alpha is used, never the colour.
- 2026-12-13: Clay stays on when you switch models, like the lens, and C toggles it. It's applied before paint, so a new model never flashes its own textures. Basic shapes are made of clay already, so the toggle doesn't change them.
- 2026-12-13: The lens and clay controls sit together in the bottom view panel; value steps will go there too. The top toolbar is only for picking models.
- 2026-12-13: Claude pushes to `main` automatically after each finished step once build and lint pass (this replaces the 2026-12-12 "never pushes without asking"). It still asks when a push is rejected (never merges, rebases or force-pushes past another session's work) and before changing the deploy setup. The live site is effectively a test site.
- 2026-12-13: The key light is fixed to the world, not the camera, so orbiting walks you around a lit model as in a studio. It stays a directional light, and is kept across models.
- 2026-12-13: The key light is moved with a light ball (chosen over two sliders or dragging in the 3D view). The ball shows the light as the camera sees it, so the highlight lands where you drag. Inside the ball is the half facing you; the dashed ring around it is the half behind the model (rim and back light). Any direction is allowed, including from below. Double-click resets; arrow keys nudge by 5°.
- 2026-12-13: Camera orientation reaches the light ball through a small store, not React state, so orbiting doesn't re-render the app every frame.
- 2026-12-13: Value steps are a filter on the final image (after tone mapping and sRGB), so they include cast shadows and the background, like squinting at the screen. Bands are equal steps of CIELAB lightness L*, drawn as points on a black-to-white scale (2: black and white; 5: 0/25/50/75/100). The filter only runs while value steps are on, so normal rendering is untouched. The grid is hidden while they're on, because its lines turned into stray bands.
- 2026-12-13: The 2-step (notan) split is fixed at L* 50 for now; whether it falls between light and shadow depends on the key light's brightness. A threshold slider is the first thing to add if it doesn't. Smooth greyscale would be nearly free with the same filter but stays in v1 as planned.
- 2026-12-13: In value steps the background is a muted blue (#46617d), not a grey: the normal dark background always fell into the darkest step, so the shadow side merged with it. The scene renders onto a transparent background and only the model's pixels are put into steps. Floor shadows darken the blue so their shape stays visible, but they aren't part of the steps.
- 2026-12-13: Added the 2-step threshold slider (supersedes "fixed at L* 50 for now"): 0–100% lightness, default 50, shown only in 2-step mode, kept across models and step changes; double-click resets. 3 and 5 steps still split evenly.
- 2026-12-13: Reviewed the Poly Haven dialog against the live API: the file list's `include` keys match the URIs inside each .gltf, and both the API and the file host allow cross-origin requests. Fixed a missing-file error that surfaced as a misleading glTF parse error, stopped C and V from changing clay or value steps behind the open dialog, and guarded the dialog's opening against StrictMode's double run. Left as is: a superseded Poly Haven load keeps downloading in the background until it finishes (its result is discarded).
- 2026-12-13: GitHub Actions moved to the Node 24 majors (checkout v7, setup-node v7, upload-pages-artifact v5, deploy-pages v5). upload-pages-artifact v4+ skips dotfiles, which is fine because the Vite build has none.
- 2026-12-13: Superseded loads are now cancelled (supersedes "left as is" above): each load gets an AbortController, aborted when another load starts or a shape is picked. Poly Haven passes the signal to its fetches and aborts its LoadingManager, which cancels the glTF loader's buffer and texture requests. three only links those to the manager's signal where `AbortSignal.any` exists (Safari 17.4+, Chrome 116+); older browsers let them finish and discard the result, as before.
- 2026-12-13: Next batch, chosen before the browser check (pushed back on, accepted): mirror flip, the rest of the value modes, light presets with shadow softness, a built-in figure with Posing A, and saving the state (URL plus browser storage). Built in that order, with saving last so it covers every setting once.
- 2026-12-13: Mirror flip (M) is pulled forward from Timed drills. It's a CSS flip of the canvas: dragging still moves the scene in its unflipped direction, which looks reversed while mirrored; accepted for a quick check. The light ball flips with the view. Flipping the reference doesn't check a drawing (flip your own canvas for that); it's for matching a flipped canvas or drawing the mirror pose.
- 2026-12-13: Value modes become one row, Off / Grey / 2 / 3 / 5 (V cycles), plus a Squint toggle that blurs on top of any of them. Silhouette is left out for now: not useful enough.
- 2026-12-13: Local models are all kept in IndexedDB, with a Recent list to reopen or delete them; nothing is pruned automatically, because saved scenes will point at model IDs.
- 2026-12-13: The built-in figure is a Quaternius Universal Base Character (CC0, Standard tier) with the Universal Animation Library's free animations (CC0, same rig) baked into one GLB in `public/`. itch.io's download can't be scripted, so the zips are downloaded by hand.
- 2026-12-13: Squint is a separable Gaussian blur before the value filter, with sigma 0.8% of the view's height, so it looks the same on any screen. The blur runs on the image with its alpha, so the silhouette softens into the background; with value steps on, the bands stay crisp inside a soft outline (blurred, then stepped). Squint alone keeps the normal background and grid.
- 2026-12-13: Headless Chrome screenshots (puppeteer-core in the session scratchpad, against the dev server) are good enough to check shader output by eye; they don't replace the laptop and iPad check.
- 2026-12-13: Light presets are Butterfly, Loop, Rembrandt, Split and Rim (Butterfly added to the plan's four: cheap and the classic portrait light). They're aimed relative to the model's front (+z), and picking one only moves the light ball.
- 2026-12-13: Shadow softness (0–100, default 30) widens the PCF radius on a tighter shadow camera (±4 units around the stage). three's PCF takes only 5 taps, which is grainy when wide, so `installSmootherShadows()` patches its shadow chunk to 32 taps at startup and warns (falling back to three's own) if a three upgrade changes that code. Rejected: variance shadow maps, which blur smoothly but leak light through a model's own shadows once blurred (a torus lost its inner-ring shadow), and self-shadows are what you draw from. Rejected for now: drei's SoftShadows (PCSS); it patches the same chunk more invasively. Only cast shadows soften, not the terminator. Very low lights (Split) can push a long floor shadow past the shadow camera, where it ends abruptly.
- 2026-12-13: Posing A: an animation player per model (a plain store, like the camera orientation, so playback doesn't re-render the app). A model loads paused on the first frame of its first clip, and is fitted to the stage in that pose, not its bind pose. The controls (clip menu, play/pause, scrub slider) sit under the toolbar's status line and only show when the file has clips. Scrubbing pauses. Space plays or pauses unless a button has focus. No speed control or looping options yet.
- 2026-12-13: The view (model, camera position and target, lens, clay, light, softness, value mode, notan split, squint, mirror, animation clip by name and time) lives in the URL as `#/?…`, written with `replaceState` 600 ms after it stops changing (orbit damping settles) and on `pagehide`. Defaults are left out to keep URLs short. A copy goes to localStorage, so the bare address reopens the last view; a URL with state wins. Pasting a different `#/?…` into an open tab doesn't apply it until a reload (no `hashchange` handling yet).
- 2026-12-13: Models are referred to as `shape:<name>`, `local:<id>` or `polyhaven:<id>@<res>` (plus a `name` param for Poly Haven, so it needn't fetch the name). A reopened model carries the saved camera and pose with it (`restoredView`), so they apply only to that model object; while it loads the stage is blank and nothing is saved, and if it can't be reopened the sphere shows with the reason.
- 2026-12-13: Local models go into IndexedDB as two stores, metadata (`models`: id, name, SHA-256 hash, size, `updatedAt`, `version`) and bytes (`modelFiles`), so listing never reads files. The same file (same hash) is stored once and keeps its ID. A file is parsed before it's stored, so nothing broken gets kept; if storing fails, the model still shows with a warning. The Recent menu reopens or deletes them (with a confirm). `navigator.storage.persist()` is requested on first save. Named scenes, export and import are still v1 work; this is only "pick up where I left off".
- 2026-12-13: The built-in figure is MakeHuman (supersedes the Quaternius decision above): you asked for something more flexible and realistic. Its anatomy reads much better in clay, and its body-shape data allows sliders; Quaternius is a fixed game figure. Quaternius stays only as an optional side piece: baked in the scratchpad and opened as a local model (Recent), never committed, because a deleted GLB still lives in git history forever. Its clips don't fit MakeHuman's skeleton.
- 2026-12-13: Rejected for the figure: SMPL/SMPL-X, Daz, MetaHuman and Character Creator (licences forbid hosting the mesh), Mixamo and three's example figures (no redistribution), Anny (Apache 2.0 but a PyTorch research model that may pull non-commercial data), statue scans (one fixed pose each; maybe a "casts" list later).
- 2026-12-13: The figure is built by our own Node script from the CC0 data in the MPFB2 repo (base mesh, body-shape targets, the game-engine skeleton and its skin weights), not exported from Blender with MPFB2. Reading the data turned out simple, and a script gives full control over what goes in. MPFB2 itself remains the fallback if our skinning looks wrong. Checked in a prototype: every joint lands within a millimetre of MPFB2's stored positions, elbows, knees, hips and the spine bend cleanly in test poses, and the GLB is 2.2 MB with 18 body-shape targets. Licence: MakeHuman's assets are CC0 and the weights file says CC0; the "exports are CC0" exception names the standalone app, but nothing non-CC0 goes into our file.
- 2026-12-13: Skeleton is MakeHuman's game-engine rig: 53 bones (spine, neck, head, clavicles, arms, five fingers, legs, feet), no face bones. three.js skins with at most four bones per point; 608 of 13,380 points have more and keep their four strongest, renormalised.
- 2026-12-13: Body sliders reproduce MakeHuman's own mixing exactly, not an approximation: sex, muscle and weight give each of the 18 young-adult targets a weight by MakeHuman's formula (sex targets averaged over its three ethnicity bases, as its default does). Joints are averages of helper points the targets also move, so their per-target offsets are stored in the GLB and joints follow the sliders.
- 2026-12-13: Figure sliders are sex, muscle and weight only, young adult. Height and age were left out (more target files, less value for now).
- 2026-12-13: Posing for the figure is joint rotation plus a starter set of preset poses made with it, built together (reorders "Later": the plan's B pose list and C rotate joints merge into one step). The figure and its sliders ship first, standing in the rest pose; posing follows as its own step. Shipping decisions taken without objection: the build script lives in the repo and downloads MPFB2's data from a fixed commit into an uncommitted cache, only the GLB goes into `public/`; sliders reshape the mesh on the CPU when moved; body shape is saved in the URL; a Figure button sits with the basic shapes; test clips stay out of the shipped file.
- 2026-12-13: Body shape changes are measured from MakeHuman's ground cube (done in the build script), so the feet stay on the floor and the stage is never refitted when a slider moves; refitting would reset the camera. Height differences between bodies therefore show at the same camera. Sliders are saved as `body=<sex>,<muscle>,<weight>` in percent, kept when you switch to another model and back.
- 2026-12-13: Posing the figure: click a body part to pick its joint (no joint dots, so the figure stays clean to draw from), then rotate it with drei's TransformControls rings in the joint's own axes; orbiting pauses while dragging. Fingers aren't picked one by one: a click on them picks the hand, which gets a curl slider. Reset pose, reset joint and mirror to the other side are buttons. No joint limits yet. The pose lives in the URL and this browser like the rest of the view; presets ship in code, made with the tool; named "my poses" wait for saved scenes.
- 2026-12-13: One flat background colour in every view and value mode, default the muted blue (#46617d) that value modes already used; the dark grey and the grid are gone (neither helped when drawing, and the grid already had to hide in value modes). Swatches (blue, green, brown, paper, grey) plus a free colour picker, saved as `bg=<hex>`. A neutral grey is allowed even though it can merge with the model in value modes; the picker's tooltip warns. The shadow-catching floor stays.
- 2026-12-13: Posing as built: a pose is degrees per joint about its own axes, saved as `pose=<bone>:<x>,<y>,<z>;…` (only joints that moved). After every change the body is lifted or lowered so its lowest point is on the floor, so crouching, kneeling and sitting on the floor need no hip control; there's no move-the-whole-figure tool. Mirror reflects each turn across the body's centre plane through the rest frames (it works out to keeping X and flipping Y and Z, because MakeHuman's left and right bones are mirror images). Eight presets besides the rest pose: standing, contrapposto, walking, reaching up, looking back, crouching, kneeling, seated leaning back. Their angles were set by eye from headless screenshots, not with the rings by hand. "Hands on hips" was dropped: no combination tried put the forearms on the hips. The thumb barely moves with the hand curl.
