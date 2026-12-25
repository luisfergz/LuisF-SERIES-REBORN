const video = [
  ['Codec', 'x264'],
  ['Calidad', 'WEBRIP'],
  ['Formato', 'MKV'],
]

const playback = [
  ['Resolución', '1920 x 1080'],
  ['Subtítulos', 'Latino e inglés'],
  ['Audio Principal', 'Español Latino AAC 2.0 (128 Kb/s)'],
  ['Audio Secundario', 'Inglés E-AC3 5.1 (640 Kb/s)'],
  ['Vídeo Bit Rate Promedio', '500 Kb/s'],
]

const templates = {
  serie: [
    ...video,
    ['Duración', '23 minutos por episodio'],
    ['Episodios', '52/52'],
    ['Temporadas', '2'],
    ...playback,
    ['Tamaño promedio por episodio', '115 Megas'],
  ],
  pelicula: [
    ...video,
    ['Duración', '1 hora 30 minutos'],
    ...playback,
    ['Tamaño promedio', '3,870 Megas'],
  ],
}

export function technicalKey(label) {
  const key = String(label).trim().toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
  if (['tamano', 'tamanopromedio', 'tamanopromedioporepisodio', 'tamanoporepisodio', 'pesopromedio'].includes(key)) return 'tamano'
  if (['videobitrate', 'videobitratepromedio', 'bitrate', 'bitratedevideo'].includes(key)) return 'videobitratepromedio'
  if (key === 'audio' || key === 'audioprincipal') return 'audioprincipal'
  return key
}

export function sourceType(type, source) {
  return source.kind === 'pelicula' ? 'pelicula' : type
}

export function movieHeading(source) {
  return /^pel[ií]culas$/i.test(source.seasons?.[0]?.label?.trim()) ? 'Películas' : 'Película'
}

export function technicalSections(type, sources) {
  return sources.map(source => ({
    source, rows: technicalRows(source, type), extra: source.technical_text?.trim(),
  })).filter(({ source, rows, extra }) =>
    rows.length || extra || (source.kind === 'pelicula' && source.seasons?.length)
  )
}

export function technicalRows(source, type, includeEmpty = false) {
  const movie = sourceType(type, source) === 'pelicula'
  const entries = Array.isArray(source.technical)
    ? source.technical
    : Object.entries(source.technical || {}).map(([label, value]) => ({ label, value }))
  const values = new Map()
  for (const { label, value } of entries) {
    const key = technicalKey(label)
    const text = String(value ?? '')
    if (text.trim()) values.set(key, { label, value: text })
  }
  const rows = (movie ? templates.pelicula : templates.serie).map(([label, example]) => {
    const key = technicalKey(label)
    const value = values.get(key)?.value ?? ''
    values.delete(key)
    return { label, value, example }
  })
  // Keep previously imported attributes after the common fields.
  for (const [key, row] of values) {
    if (movie && (key === 'temporadas' || key === 'episodios')) continue
    rows.push(row)
  }
  return includeEmpty ? rows : rows.filter(row => row.value.trim())
}

export function changeTechnical(rows, label, value) {
  const key = technicalKey(label)
  return [...rows.filter(row => technicalKey(row.label) !== key), { label, value }]
}

export function serializeTechnical(rows) {
  return Object.fromEntries(rows.filter(row => row.label.trim() && row.value.trim())
    .map(row => [row.label.trim(), row.value.trim()]))
}
