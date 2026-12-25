const common = [
  ['Formato', 'MKV'],
  ['Calidad', 'WEBRIP'],
  ['Codec', 'x264'],
  ['Vídeo Bit Rate Promedio', '500 Kb/s'],
  ['Audio Principal', 'Español Latino AAC 2.0 (128 Kb/s)'],
  ['Audio Secundario', 'Inglés E-AC3 5.1 (640 Kb/s)'],
  ['Resolución', '1920 x 1080'],
  ['Subtítulos', 'Latino e inglés'],
]

const templates = {
  serie: [
    ['Tamaño promedio por episodio', '115 Megas'], ...common,
    ['Duración', '23 minutos por episodio'], ['Temporadas', '2'], ['Episodios', '52/52'],
  ],
  pelicula: [
    ['Tamaño promedio', '3,870 Megas'], ...common, ['Duración', '1 hora 30 minutos'],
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
