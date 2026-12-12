/**
 * The stage background: one flat colour behind the model, the same in every
 * view and value mode. Colours are sRGB hex (`#rrggbb`), as shown on screen.
 *
 * The default is a muted blue: value modes turn the model grey, and no grey
 * can match it, so the silhouette always reads. A neutral grey can merge with
 * the model in value modes, which is why most swatches have some colour.
 */
export const BACKGROUND_DEFAULT = '#46617d'

export const BACKGROUND_SWATCHES = [
  { name: 'Blue', color: BACKGROUND_DEFAULT },
  { name: 'Green', color: '#5d7360' },
  { name: 'Brown', color: '#7a604e' },
  { name: 'Paper', color: '#c9c2b4' },
  { name: 'Grey', color: '#7f7f7f' },
] as const

/** A `#rrggbb` colour from text with or without the `#`, or null if it isn't one. */
export function parseBackground(text: string): string | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(text.trim())
  return match ? `#${match[1].toLowerCase()}` : null
}

/** A `#rrggbb` colour as sRGB 0–1 components, for the value shader. */
export function toSrgb(color: string): [number, number, number] {
  const n = parseInt(color.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
