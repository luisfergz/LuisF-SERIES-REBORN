import artwork from './data/season-artwork.json'

const normalize = value => String(value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// The original catalog stored season names as strings. Preserve manually edited
// entries, while restoring the artwork and groups from the original Wix cards.
export function seasonEntries(source) {
  const legacy = artwork[source.source_url]
  const entries = source.seasons || []
  if (legacy && entries.length === legacy.original.length && entries.every((entry, index) => entry === legacy.original[index])) {
    return legacy.cards.map(card => ({ ...card, url: card.url || '' }))
  }

  return entries.map(entry => {
    const season = typeof entry === 'string' ? { label: entry } : entry
    const matching = legacy?.cards.find(card => card.anchor === season.anchor) ??
      legacy?.cards.find(card => normalize(card.label) === normalize(season.label) && (!season.group || normalize(card.group) === normalize(season.group)))
    return {
      label: season.label || '',
      group: season.group ?? matching?.group ?? '',
      poster: season.poster ?? matching?.poster ?? '',
      anchor: season.anchor ?? matching?.anchor ?? '',
      url: season.url ?? matching?.url ?? '',
    }
  })
}

function seasonNumber(label) {
  const match = /^temporadas?\s+(\d+)/i.exec(label)
  return match ? Number(match[1]) : Infinity
}

export function seasonGroups(source) {
  const groups = new Map()
  for (const season of seasonEntries(source)) {
    const title = season.group || ''
    if (!groups.has(title)) groups.set(title, [])
    groups.get(title).push(season)
  }
  return [...groups].map(([title, entries]) => ({ title, entries: entries.sort((a, b) => seasonNumber(a.label) - seasonNumber(b.label)) }))
}
