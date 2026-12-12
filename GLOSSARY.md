# Art Reference

A personal 3D viewer for drawing and painting practice: load a model, set up the view, light and study mode, and draw from what's on screen.

## Language

### Scenes and views

**Scene**:
One model together with its pose, camera, lights, study mode and colours. It's the thing you save, export and import.
_Avoid_: Project, setup, session

**Saved view**:
A camera position and lens bookmarked inside a scene.
_Avoid_: Camera preset, angle, snapshot

**Focal length**:
How wide or tight the virtual lens is, in mm. It controls how strong the perspective distortion looks.
_Avoid_: FOV, zoom

**Fisheye**:
The view bent like a fisheye lens of the same focal length: straight lines bow, the edges show more. Without it the lens is rectilinear (straight lines stay straight).
_Avoid_: Barrel distortion, wide angle (that's just a short focal length)

### Models

**Built-in model**:
A model that ships with the site, which anyone may redistribute (CC0 or self-made).
_Avoid_: Default model, sample, stock model

**Figure**:
The built-in human, built from MakeHuman's CC0 data by `scripts/build-figure.mjs`. It has a skeleton and body sliders.
_Avoid_: Mannequin (that's the jointed wooden kind), avatar, character

**Joint limits**:
How far each of the figure's joints can turn, like a real body. "Any angle" turns them off.
_Avoid_: Constraints, clamps

**Move (hands and feet)**:
Dragging a hand or foot to a point with arrows; the arm or leg bends to follow (IK). Rotate brings back its rings.
_Avoid_: Pin, effector

**Body sliders**:
The figure's sex, muscle and weight controls, mixed the way MakeHuman mixes them.
_Avoid_: Morphs, shape keys, blend shapes (those are how they're stored)

**Local model**:
A model you loaded from your own disk. It's stored only in that browser and never in the site's repo.
_Avoid_: Uploaded model, user model, custom model

**Recent**:
The list of local models kept in this browser, most recently opened first, where you reopen or delete them.
_Avoid_: History, library

**Poly Haven model**:
A CC0 model loaded straight from Poly Haven's site through "Find models…". It needs an internet connection and isn't stored.
_Avoid_: Online model, remote model, stock model

**Scan**:
A sculpture scan from Three D Scans (or any .stl or .obj you open). It's simplified to at most 500k triangles, stood upright and turned into a GLB in the browser, then kept as a local model. Shape only, no colour.
_Avoid_: Statue (not every scan is one), mesh, import

**Pose**:
The joint angles of a figure at one moment.
_Avoid_: Animation, posture

**Pose list**:
The built-in set of named poses for the built-in mannequin.
_Avoid_: Pose library, presets

### Studying

**Study mode**:
A way of showing the model for one kind of practice, such as values, silhouette or planes.
_Avoid_: Filter, render mode, shader, view mode

**Value mode**:
A study mode that shows only lightness. It can be smooth greyscale or grouped into a few steps.
_Avoid_: Grayscale filter, B&W mode

**Value steps**:
The number of flat lightness groups a value mode shows, e.g. 2 (notan), 3 or 5.
_Avoid_: Levels, bands, posterize count

**Squint**:
A blur over the view, like half-closed eyes, that hides detail so the big masses read. It combines with any value mode.
_Avoid_: Blur mode, soften

**Clay**:
The neutral matte grey surface that replaces a model's own textures.
_Avoid_: Matcap, plain material, untextured

**Light preset**:
A named lighting setup, such as Rembrandt, loop, split or rim.
_Avoid_: Lighting template, light rig

**Key light**:
The main light that sets the form's light and shadow.
_Avoid_: Main light, sun

**Fill**:
The weaker, usually cooler light that lifts the shadows.
_Avoid_: Ambient, bounce
