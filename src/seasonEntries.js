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

export function isMovieEntry(entry) {
  const label = normalize(entry.label)
  return /^peliculas?\b/.test(label) || (/^peliculas?$/.test(normalize(entry.group)) && !/^especial(es)?\b/.test(label))
}

export function downloadSections(type, sources) {
  const sections = []
  const movies = []
  let movieCount = 0
  const seasonNumbers = new Set()
  let hasSeasonPack = false
  let hasMoviePack = false
  for (const source of sources) {
    const entries = seasonEntries(source)
    const title = source.label && source.label !== 'Ficha original' ? source.label : ''
    if (type === 'pelicula') {
      if (entries.length) sections.push({ title: title || 'Descargas', entries, source_url: source.source_url })
      continue
    }
    // Each related film can have multiple download versions.
    if (source.kind === 'pelicula') {
      if (entries.length) movieCount++
      if (entries.some(entry => normalize(entry.label) === 'peliculas')) hasMoviePack = true
      movies.push(...entries.map(entry => ({ ...entry, source_url: source.source_url })))
      continue
    }
    const seasons = []
    for (const entry of entries) {
      // Some imported cards were stored among the seasons, including specials.
      const label = normalize(entry.label)
      const movieGroup = /^peliculas?$/.test(normalize(entry.group))
      if (isMovieEntry(entry)) {
        movies.push({ ...entry, group: '', source_url: source.source_url })
        movieCount++
        if (label === 'peliculas') hasMoviePack = true
      } else {
        seasons.push(movieGroup ? { ...entry, group: 'Especiales' } : entry)
        if (/^temporadas\b|^temporada \d+\s*[-&]/.test(label)) hasSeasonPack = true
        const number = seasonNumber(label)
        if (Number.isFinite(number)) seasonNumbers.add(number)
      }
    }
    if (seasons.length || (!entries.length && source.source_url)) {
      sections.push({ title, entries: seasons, source_url: source.source_url })
    }
  }
  const seasonTitle = seasonNumbers.size === 1 && !hasSeasonPack ? 'Temporada' : 'Temporadas'
  const movieTitle = movieCount === 1 && !hasMoviePack ? 'Película' : 'Películas'
  if (movies.length) sections.push({ title: movieTitle, entries: movies })
  return { sections, seasonTitle, movieTitle: movies.length ? movieTitle : '' }
}

export function seasonGroups(entries) {
  const groups = new Map()
  for (const season of entries) {
    const title = season.group || ''
    if (!groups.has(title)) groups.set(title, [])
    groups.get(title).push(season)
  }
  return [...groups].map(([title, entries]) => ({ title, entries: entries.sort((a, b) => seasonNumber(a.label) - seasonNumber(b.label)) }))
}
