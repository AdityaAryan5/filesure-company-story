// A preview has a fixed work budget, even if the imported value is deeply nested.
export const maxPreview = 12000
export function previewEvidence(raw: unknown) {
  let remaining = 240
  let shortened = false
  const clip = (text: string) => {
    if (text.length <= 512) return text
    shortened = true
    return text.slice(0, 512) + '…'
  }

  function visit(value: unknown, depth: number): unknown {
    remaining--
    if (typeof value === 'number' && !Number.isFinite(value)) return '[non-finite number]'
    if (typeof value === 'string') return clip(value)
    if (!value || typeof value !== 'object') return value
    if (depth >= 8) {
      shortened = true
      return '[depth limit]'
    }
    const copy: Record<string, unknown> | unknown[] = Array.isArray(value) ? [] : Object.create(null)
    for (const key in value) {
      if (!Object.hasOwn(value, key)) continue
      if (!remaining) {
        shortened = true
        break
      }
      const child = visit((value as Record<string, unknown>)[key], depth + 1)
      if (Array.isArray(copy)) copy.push(child)
      else copy[clip(key)] = child
    }
    return copy
  }
  try {
    const text = JSON.stringify(visit(raw, 0), null, 2) ?? '[unavailable]'
    return shortened || text.length > maxPreview
      ? text.slice(0, maxPreview - 64) + '\n… Preview shortened. See original JSON.'
      : text
  } catch {
    return 'Preview unavailable. See original JSON.'
  }
}
