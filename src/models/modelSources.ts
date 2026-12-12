/**
 * Other places to get models. None of them can be loaded from inside the app
 * (no API, zip downloads, or a sign-in), so the dialog links out to them and
 * you open what you download with "Open model…".
 */
export type ModelSource = {
  name: string
  url: string
  goodFor: string
  /** CC0 ones could become built-in models; the rest are for loading yourself. */
  license: 'CC0' | 'Free to use' | 'Varies per model' | 'Local use only'
  format: string
}

export const MODEL_SOURCES: ModelSource[] = [
  {
    name: 'Poly Haven',
    url: 'https://polyhaven.com/models',
    goodFor: 'Photoscanned objects for still life',
    license: 'CC0',
    format: 'Browse it above, or download glTF',
  },
  {
    name: 'Quaternius',
    url: 'https://quaternius.com/',
    goodFor: 'Low-poly rigged characters and props',
    license: 'CC0',
    format: 'glTF or FBX in a zip',
  },
  {
    name: 'Kenney',
    url: 'https://kenney.nl/assets/category:3D',
    goodFor: 'Simple clean props for form and light studies',
    license: 'CC0',
    format: 'GLB in a zip',
  },
  {
    name: 'MakeHuman',
    url: 'https://static.makehumancommunity.org/',
    goodFor: 'Human figures with adjustable proportions (desktop app)',
    license: 'CC0',
    format: 'Export FBX or OBJ, convert in Blender',
  },
  {
    name: 'Three D Scans',
    url: 'https://threedscans.com/',
    goodFor: 'Classical statues and busts',
    license: 'Free to use',
    format: 'STL or OBJ, convert in Blender',
  },
  {
    name: 'Smithsonian 3D',
    url: 'https://3d.si.edu/',
    goodFor: 'Museum scans: busts, skulls, objects',
    license: 'Varies per model',
    format: 'glTF or OBJ; check each license',
  },
  {
    name: 'Scan the World',
    url: 'https://www.myminifactory.com/scantheworld/',
    goodFor: 'Large library of sculpture scans',
    license: 'Varies per model',
    format: 'STL, convert in Blender',
  },
  {
    name: 'Sketchfab',
    url: 'https://sketchfab.com/search?features=downloadable&type=models',
    goodFor: 'Heads, skulls, écorchés, anatomy',
    license: 'Varies per model',
    format: 'Download as GLB (auto-converted)',
  },
  {
    name: 'Mixamo',
    url: 'https://www.mixamo.com/',
    goodFor: 'Rigged figures with animations (Adobe sign-in)',
    license: 'Local use only',
    format: 'FBX, convert in Blender',
  },
]
