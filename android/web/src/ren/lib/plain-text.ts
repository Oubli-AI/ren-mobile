const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}

/** Any value as plain lines people read (no JSON): text blocks as their text, objects as `key: value` lines. */
export function plainText(value: unknown, indent = ''): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return indent ? value.replace(/\n/g, `\n${indent}`) : value
  if (typeof value !== 'object') return String(value)
  if (Array.isArray(value)) return value.map((item) => plainText(item, indent)).filter(Boolean).join(`\n${indent}`)
  const entry = asRecord(value)
  if (typeof entry['text'] === 'string' && Object.keys(entry).length === 1) return plainText(entry['text'], indent)
  if ('json' in entry && Object.keys(entry).length === 1) return plainText(entry['json'], indent)
  return Object.entries(entry)
    .filter(([, item]) => item !== undefined && item !== null && item !== '')
    .map(([key, item]) =>
      item !== null && typeof item === 'object'
        ? `${key}:\n${indent}  ${plainText(item, `${indent}  `)}`
        : `${key}: ${plainText(item, indent)}`,
    )
    .join(`\n${indent}`)
}
