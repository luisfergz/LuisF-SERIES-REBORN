import originalCatalog from './data/catalog.json'
import recovered from './data/technical-sections.json'
import { seasonEntries } from './seasonEntries'

// The Wix import flattened repeated field names into one object. Restore the
// separate tables only while the record still contains that import's marker.
export function catalogSources(item) {
  const sources = item?.sources || []
  const sections = recovered[item?.id]
  if (!sections || item.type !== 'serie') return sources
  const original = originalCatalog.find(entry => entry.id === item.id)?.sources[0]
  if (!original?.technical?.Episodios) return sources

  return sources.flatMap(source => {
    if (source.kind || source.technical?.Episodios !== original.technical.Episodios) return [source]
    const series = { ...sections.serie }
    const movies = []
    const seasons = []
    const specials = []
    for (const entry of seasonEntries(source)) {
      if (/^pel[ií]culas?\b/i.test(entry.label)) movies.push({ ...entry, group: '' })
      else if (sections.especiales && /^especial/i.test(entry.label)) specials.push({ ...entry, group: '' })
      else seasons.push(entry)
    }

    // Respect fields edited after import, including intentionally cleared ones.
    for (const [label, value] of Object.entries(source.technical)) {
      if (value !== original.technical[label]) series[label] = value
    }
    for (const label of Object.keys(original.technical)) {
      if (!Object.hasOwn(source.technical, label)) delete series[label]
    }

    const result = [{ ...source, seasons, technical: series }]
    if (sections.pelicula && movies.length) {
      result.push({
        kind: 'pelicula', label: '', source_url: source.source_url,
        seasons: movies, technical: sections.pelicula, technical_text: '',
      })
    }
    if (sections.especiales && specials.length) {
      result.push({
        label: 'Especiales', source_url: source.source_url,
        seasons: specials, technical: sections.especiales, technical_text: '',
      })
    }
    return result
  })
}
