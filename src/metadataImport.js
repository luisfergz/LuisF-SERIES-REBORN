import { technicalKey } from './technicalInfo.js'

const basicFields = [
  ['title', 'Título'],
  ['type', 'Tipo'],
  ['genre', 'Género'],
  ['description', 'Descripción'],
  ['summary', 'Resumen corto'],
]

function mainSources(draft) {
  return draft.sources.filter(source => source.kind !== 'pelicula')
}

function missingTechnical(draft, metadata) {
  const existing = mainSources(draft).flatMap(source => source.technical).filter(row => row.value.trim())
  return Object.entries(metadata.technical || {})
    .filter(([label, value]) => value && !existing.some(row => technicalKey(row.label) === technicalKey(label)))
    .map(([label, value]) => ({ label, value }))
}

function canAddSeasons(draft, metadata) {
  return metadata.type === 'serie' && Number.isSafeInteger(metadata.seasonCount) &&
    metadata.seasonCount > 0 && metadata.seasonCount <= 100 &&
    !mainSources(draft).some(source => source.seasons.length)
}

function displayField(key, value) {
  return key === 'type' ? (value === 'pelicula' ? 'Película' : 'Serie') : value
}

function seasonNumber(label) {
  const match = /^(?:temporada|season)\s+0*(\d+)(?:\s*\([^)]*\))?$/i.exec(label.trim())
  return match ? Number(match[1]) : 0
}

function artworkCandidates(metadata, imageSelections = {}) {
  const choices = []
  if (metadata.artwork?.poster) choices.push({ key: 'poster-image', label: 'Imagen de portada', kind: 'poster', number: 0, image: metadata.artwork.poster })
  if (metadata.artwork?.backdrop) choices.push({ key: 'backdrop-image', label: 'Imagen de fondo', kind: 'backdrop', number: 0, image: metadata.artwork.backdrop })
  for (const season of metadata.artwork?.seasons || []) choices.push({
    key: `season-image-${season.number}`, label: `Carátula de temporada ${season.number}`,
    kind: 'season', number: season.number, image: season.image,
  })
  return choices.map(choice => {
    const variants = [choice.image, ...(choice.image.alternatives || [])]
    const image = variants.find(candidate => candidate.url === imageSelections[choice.key]) || choice.image
    return { ...choice, image, variants }
  })
}

export function selectedArtwork(metadata, selected, type, imageSelections) {
  return artworkCandidates(metadata, imageSelections).filter(choice =>
    selected.includes(choice.key) && (choice.kind !== 'season' || type === 'serie'))
    .map(({ variants, ...choice }) => choice)
}

export function artworkOptions(draft, metadata, imageSelections) {
  return artworkCandidates(metadata, imageSelections).map(choice => {
    const current = choice.kind === 'season' ?
      mainSources(draft).flatMap(source => source.seasons.filter(season => seasonNumber(season.label) === choice.number).map(season => season.poster)) : [draft[choice.kind]]
    const hasImage = current.some(url => url && url !== '/canal.jpg')
    return { ...choice, selected: !hasImage, unchanged: false, current: current.find(url => url && url !== '/canal.jpg') || '' }
  })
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
    const first = mainSources(draft)[0] || { label: '', source_url: '', seasons: [], technical: [], technical_text: '' }
    const rows = first.technical.map(row => {
      const replacement = technical.find(entry => technicalKey(entry.label) === technicalKey(row.label))
      return replacement ? { ...row, value: replacement.value } : row
    })
    const additional = technical.filter(row => !rows.some(entry => technicalKey(entry.label) === technicalKey(row.label)))
    const seasons = addSeasons ? Array.from({ length: metadata.seasonCount }, (_, index) => ({
      label: `Temporada ${index + 1}`, url: '', poster: '', group: '', anchor: '',
    })) : first.seasons
    patch.sources = [{ ...first, technical: [...rows, ...additional], seasons }, ...draft.sources.filter(source => source !== first)]
  }
  return patch
}

export function buildArtworkPatch(draft, uploaded) {
  const patch = {}
  const seasonImages = new Map()
  for (const choice of uploaded) {
    if (choice.kind !== 'season') {
      if (draft[choice.kind] !== choice.url) patch[choice.kind] = choice.url
    } else {
      seasonImages.set(choice.number, choice.url)
    }
  }
  if (!seasonImages.size) return patch
  const matched = new Set()
  const sources = draft.sources.map(source => source.kind === 'pelicula' ? source : ({
    ...source,
    seasons: source.seasons.map(season => {
      const number = seasonNumber(season.label)
      if (!seasonImages.has(number)) return season
      matched.add(number)
      return { ...season, poster: seasonImages.get(number) }
    }),
  }))
  const missing = [...seasonImages.entries()].filter(([number]) => !matched.has(number))
  if (missing.length) {
    if (!sources.some(source => source.kind !== 'pelicula')) sources.unshift({ label: '', source_url: '', seasons: [], technical: [], technical_text: '' })
    const primary = sources.find(source => source.kind !== 'pelicula')
    primary.seasons = [...primary.seasons, ...missing.map(([number, poster]) => ({
      label: `Temporada ${number}`, url: '', poster, group: '', anchor: '',
    }))]
  }
  patch.sources = sources
  return patch
}
