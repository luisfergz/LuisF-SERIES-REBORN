import originalCatalog from './data/catalog.json'
import recovered from './data/technical-sections.json'
import { isMovieEntry, seasonEntries } from './seasonEntries'

// Recover fields lost to duplicate labels only for the original malformed import.
function restoreSeries(source, original, sections) {
  const series = { ...sections.serie }
  for (const [label, value] of Object.entries(source.technical)) {
    if (value !== original[label]) series[label] = value
  }
  for (const label of Object.keys(original)) {
    if (!Object.hasOwn(source.technical, label)) delete series[label]
  }
  return series
}

export function catalogSources(item) {
  const sources = item?.sources || []
  const sections = recovered[item?.id]
  if (item?.type !== 'serie') return sources
  const original = sections && originalCatalog.find(entry => entry.id === item.id)?.sources[0]?.technical

  const expanded = sources.flatMap(source => {
    if (source.kind) return [source]
    const restore = original?.Episodios && source.technical?.Episodios === original.Episodios
    const movies = []
    const seasons = []
    const specials = []
    for (const entry of seasonEntries(source)) {
      if (isMovieEntry(entry)) movies.push({ ...entry, group: '' })
      else if (restore && sections.especiales && /^especial/i.test(entry.label)) specials.push({ ...entry, group: '' })
      else seasons.push(entry)
    }

    if (!restore && !movies.length) return [source]
    const technical = restore ? restoreSeries(source, original, sections) : source.technical
    const result = [{ ...source, seasons, technical }]
    if (movies.length) {
      result.push({
        kind: 'pelicula', label: '', source_url: source.source_url,
        seasons: movies, technical: restore && sections.pelicula ? sections.pelicula : {}, technical_text: '',
      })
    }
    if (specials.length) {
      result.push({
        label: 'Especiales', source_url: source.source_url,
        seasons: specials, technical: sections.especiales, technical_text: '',
      })
    }
    return result
  })
  return expanded.every((source, index) => source === sources[index]) ? sources : expanded
}
