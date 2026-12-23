const basicFields = [
  ['title', 'Título'],
  ['type', 'Tipo'],
  ['genre', 'Género'],
  ['description', 'Descripción'],
  ['summary', 'Resumen corto'],
]

const normalize = value => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

function missingTechnical(draft, metadata) {
  const existing = draft.sources.flatMap(source => source.technical).filter(row => row.value.trim())
  return Object.entries(metadata.technical || {})
    .filter(([label, value]) => value && !existing.some(row => normalize(row.label) === normalize(label)))
    .map(([label, value]) => ({ label, value }))
}

function canAddSeasons(draft, metadata) {
  return metadata.type === 'serie' && Number.isSafeInteger(metadata.seasonCount) &&
    metadata.seasonCount > 0 && metadata.seasonCount <= 100 &&
    !draft.sources.some(source => source.seasons.length)
}

function displayField(key, value) {
  return key === 'type' ? (value === 'pelicula' ? 'Película' : 'Serie') : value
}

export function metadataOptions(draft, metadata, existing) {
  const options = basicFields.filter(([key]) => metadata[key]).map(([key, label]) => ({
    key, label,
    value: displayField(key, metadata[key]),
    current: existing && draft[key] !== metadata[key] ? displayField(key, draft[key]) : '',
    selected: !existing || !draft[key]?.trim(),
    unchanged: draft[key] === metadata[key],
  }))
  const technical = missingTechnical(draft, metadata)
  if (technical.length) options.push({
    key: 'technical', label: 'Información técnica',
    value: technical.map(row => `${row.label}: ${row.value}`).join('\n'),
    current: '', selected: true, unchanged: false,
  })
  if (canAddSeasons(draft, metadata)) options.push({
    key: 'seasons', label: 'Temporadas',
    value: `${metadata.seasonCount} ${metadata.seasonCount === 1 ? 'temporada' : 'temporadas'} para completar con sus enlaces y carátulas.`,
    current: '', selected: !existing || draft.type === 'serie', unchanged: false,
  })
  return options
}

export function buildMetadataPatch(draft, metadata, selected) {
  const patch = {}
  for (const [key] of basicFields) {
    if (selected.includes(key) && metadata[key] && draft[key] !== metadata[key]) patch[key] = metadata[key]
  }
  const technical = selected.includes('technical') ? missingTechnical(draft, metadata) : []
  const addSeasons = selected.includes('seasons') && (patch.type || draft.type) === 'serie' &&
    canAddSeasons(draft, metadata)
  if (technical.length || addSeasons) {
    const first = draft.sources[0] || { label: '', source_url: '', seasons: [], technical: [], technical_text: '' }
    const rows = first.technical.map(row => {
      const replacement = technical.find(entry => normalize(entry.label) === normalize(row.label))
      return replacement ? { ...row, value: replacement.value } : row
    })
    const additional = technical.filter(row => !rows.some(entry => normalize(entry.label) === normalize(row.label)))
    const seasons = addSeasons ? Array.from({ length: metadata.seasonCount }, (_, index) => ({
      label: `Temporada ${index + 1}`, url: '', poster: '', group: '', anchor: '',
    })) : first.seasons
    patch.sources = [{ ...first, technical: [...rows, ...additional], seasons }, ...draft.sources.slice(1)]
  }
  return patch
}
