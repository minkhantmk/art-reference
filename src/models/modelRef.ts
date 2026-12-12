import { BASIC_SHAPES, type BasicShape } from './basicShapes'
import { TEXTURE_RESOLUTIONS, type TextureResolution } from './polyHaven'

/** Built-in models loaded from a file in `public/`, not generated in code. */
export const BUILT_IN_MODELS = ['figure'] as const
export type BuiltInModel = (typeof BUILT_IN_MODELS)[number]

/**
 * Which model is on the stage, in a form that survives a reload: enough to
 * load it again. Local models are referred to by their ID in this browser's
 * model store.
 */
export type ModelRef =
  | { kind: 'shape'; shape: BasicShape }
  | { kind: 'built-in'; name: BuiltInModel }
  | { kind: 'local'; id: string }
  | { kind: 'poly-haven'; id: string; name: string; resolution: TextureResolution }

export function sameModelRef(a: ModelRef | null, b: ModelRef | null) {
  return a !== null && b !== null && encodeModelRef(a) === encodeModelRef(b)
}

/** e.g. `shape:sphere`, `builtin:figure`, `local:<id>`, `polyhaven:<id>@2k`. The Poly Haven name travels separately. */
export function encodeModelRef(ref: ModelRef): string {
  switch (ref.kind) {
    case 'shape':
      return `shape:${ref.shape}`
    case 'built-in':
      return `builtin:${ref.name}`
    case 'local':
      return `local:${ref.id}`
    case 'poly-haven':
      return `polyhaven:${ref.id}@${ref.resolution}`
  }
}

export function decodeModelRef(text: string, name: string | null): ModelRef | null {
  const [kind, rest = ''] = splitOnce(text, ':')
  if (kind === 'shape' && (BASIC_SHAPES as readonly string[]).includes(rest)) {
    return { kind: 'shape', shape: rest as BasicShape }
  }
  if (kind === 'builtin' && (BUILT_IN_MODELS as readonly string[]).includes(rest)) {
    return { kind: 'built-in', name: rest as BuiltInModel }
  }
  if (kind === 'local' && rest) return { kind: 'local', id: rest }
  if (kind === 'polyhaven') {
    const [id, resolution = ''] = splitOnce(rest, '@')
    if (id && (TEXTURE_RESOLUTIONS as readonly string[]).includes(resolution)) {
      return { kind: 'poly-haven', id, name: name || id, resolution: resolution as TextureResolution }
    }
  }
  return null
}

function splitOnce(text: string, separator: string): [string, string?] {
  const at = text.indexOf(separator)
  return at < 0 ? [text] : [text.slice(0, at), text.slice(at + 1)]
}
