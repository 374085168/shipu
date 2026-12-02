export interface AdditiveEntry {
  id: string
  name: string
  ins: string
  func: string
  aliases: string[]
}

export interface AdditiveHit {
  id: string
  name: string
  ins: string
  func: string
  index: number
  token: string
}

interface Alias {
  token: string
  entry: AdditiveEntry
}

export function parseAdditives(text: string, dict: AdditiveEntry[]): AdditiveHit[] {
  if (!text || !text.trim() || !dict.length) return []
  const aliases: Alias[] = []
  const seen = new Set<string>()
  for (const entry of dict) {
    const tokens = [entry.name, entry.ins, ...(entry.aliases || [])]
    for (const token of tokens) {
      const clean = (token || '').trim()
      if (clean.length < 2) continue
      const key = clean.toLowerCase()
      if (seen.has(entry.id + '|' + key)) continue
      seen.add(entry.id + '|' + key)
      aliases.push({ token: clean, entry })
    }
  }
  aliases.sort((a, b) => b.token.length - a.token.length)
  const source = text
  const lower = text.toLowerCase()
  const taken: Array<[number, number]> = []
  const hits: AdditiveHit[] = []
  const overlaps = (start: number, end: number) => taken.some(([s, e]) => start < e && end > s)
  for (const alias of aliases) {
    const needle = alias.token.toLowerCase()
    let from = 0
    while (from < lower.length) {
      const index = lower.indexOf(needle, from)
      if (index < 0) break
      const end = index + needle.length
      if (!overlaps(index, end)) {
        taken.push([index, end])
        hits.push({
          id: alias.entry.id,
          name: alias.entry.name,
          ins: alias.entry.ins,
          func: alias.entry.func,
          index,
          token: source.slice(index, end),
        })
      }
      from = index + needle.length
    }
  }
  hits.sort((a, b) => a.index - b.index || b.token.length - a.token.length)
  const unique: AdditiveHit[] = []
  const placed: Array<[number, number]> = []
  for (const hit of hits) {
    const end = hit.index + hit.token.length
    if (placed.some(([s, e]) => hit.index < e && end > s)) continue
    placed.push([hit.index, end])
    unique.push(hit)
  }
  return unique
}
