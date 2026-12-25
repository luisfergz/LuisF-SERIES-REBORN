import { parseImdbId } from '../../src/imdbId.js'
import { lookupArtwork, lookupFanartMetadata, fanartArtwork, tvmazeArtwork, commonsPoster } from './metadata-artwork.mjs'

const userAgent = 'LuisFSeriesPlus/1.0 (https://luisfseriesplus.netlify.app/)'
const wikidataApi = 'https://www.wikidata.org/w/api.php'

export class MetadataError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.status = status
  }
}

async function getJson(endpoint, parameters, signal, allowMissing = false) {
  const url = new URL(endpoint)
  url.search = new URLSearchParams(parameters).toString()
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': userAgent },
    signal,
  })
  if (allowMissing && response.status === 404) return null
  if (response.status === 429) throw new MetadataError('El servicio de datos ha limitado temporalmente las consultas. Inténtalo más tarde.', 503)
  if (!response.ok) throw new MetadataError('Wikimedia no está disponible en este momento.')
  const data = await response.json()
  if (data.error) throw new MetadataError('El servicio de datos no pudo completar la consulta.')
  return data
}

function values(entity, property) {
  const claims = (entity.claims?.[property] || []).filter(claim => claim.rank !== 'deprecated' && claim.mainsnak?.datavalue)
  const preferred = claims.filter(claim => claim.rank === 'preferred')
  return (preferred.length ? preferred : claims).map(claim => claim.mainsnak.datavalue.value)
}

function entityIds(entity, property) {
  return [...new Set(values(entity, property).map(value => value?.id).filter(id => /^Q\d+$/.test(id || '')))]
}

function localized(valuesByLanguage) {
  return valuesByLanguage?.es?.value || valuesByLanguage?.en?.value || ''
}

function capitalize(value) {
  return value ? value[0].toLocaleUpperCase('es') + value.slice(1) : ''
}

function primaryGenre(names, classes, description) {
  const text = [...names, ...classes, description].join(' ').toLowerCase()
  if (/\banime\b|animaci[oó]n japonesa/.test(text)) return 'Anime'
  if (/animaci[oó]n|animad[ao]s?|dibujos animados|\banimation\b/.test(text)) return 'Animación'
  const first = names[0] || ''
  const lower = first.toLowerCase()
  if (lower.includes('ciencia ficción') || lower.includes('science fiction')) return 'Ciencia ficción'
  if (lower.includes('comedia') || lower.includes('comedy')) return 'Comedia'
  if (lower.includes('drama')) return 'Drama'
  if (lower.includes('acción') || lower.includes('action')) return 'Acción'
  if (lower.includes('terror') || lower.includes('horror')) return 'Terror'
  return capitalize(first)
}

function positiveInteger(entity, property) {
  const number = Number(values(entity, property)[0]?.amount)
  return Number.isSafeInteger(number) && number > 0 ? number : 0
}

function releaseYear(entity, type) {
  const dates = type === 'serie' ? [...values(entity, 'P580'), ...values(entity, 'P577')] : values(entity, 'P577')
  const years = dates.filter(date => date?.precision >= 9).map(date => Number(date.time?.match(/^\+(\d{4})-/)?.[1])).filter(Number.isFinite)
  return years.length ? String(Math.min(...years)) : ''
}

async function wikidataTitleMatches(title, type, signal) {
  const searches = await Promise.allSettled(['es', 'en'].map(language => getJson(wikidataApi, {
    action: 'wbsearchentities', search: title, language, uselang: language,
    type: 'item', limit: '15', format: 'json',
  }, signal)))
  if (searches.every(result => result.status === 'rejected')) throw searches[0].reason
  const found = new Map()
  for (const result of searches) {
    if (result.status !== 'fulfilled') continue
    for (const entry of result.value.search || []) {
      if (/^Q\d+$/.test(entry.id || '') && !found.has(entry.id)) found.set(entry.id, entry)
    }
  }
  const ids = [...found.keys()]
  if (!ids.length) return []
  const response = await getJson(wikidataApi, {
    action: 'wbgetentities', ids: ids.join('|'), props: 'labels|descriptions|claims',
    languages: 'es|en', format: 'json',
  }, signal)
  return ids.flatMap(id => {
    const entity = response.entities?.[id]
    if (!entity) return []
    const classes = entityIds(entity, 'P31')
    if (classes.includes('Q7889')) return []
    if (type === 'serie' && classes.includes('Q11424') && !classes.includes('Q5398426')) return []
    if (type === 'pelicula' && classes.includes('Q5398426') && !classes.includes('Q11424')) return []
    const name = localized(entity.labels) || found.get(id).label
    if (!name) return []
    return values(entity, 'P345').filter(value => /^tt\d{7,12}$/.test(value || '')).map(imdbId => ({
      imdbId, title: name, originalTitle: entity.labels?.en?.value || '',
      description: localized(entity.descriptions) || found.get(id).description || '', year: releaseYear(entity, type),
    }))
  })
}

export async function searchArtworkTitles(title, type, signal) {
  const providers = [wikidataTitleMatches(title, type, signal)]
  if (type === 'serie') providers.push(getJson('https://api.tvmaze.com/search/shows', { q: title }, signal).then(results =>
    (Array.isArray(results) ? results : []).map(entry => ({ imdbId: entry.show?.externals?.imdb, title: entry.show?.name,
      year: entry.show?.premiered?.slice(0, 4) || '', description: '', originalTitle: '',
    })).filter(entry => entry.title && /^tt\d{7,12}$/.test(entry.imdbId || ''))))
  const results = await Promise.allSettled(providers)
  if (results.every(result => result.status === 'rejected')) throw results[0].reason
  const matches = new Map()
  for (const result of results) {
    if (result.status !== 'fulfilled') continue
    for (const entry of result.value) if (!matches.has(entry.imdbId)) matches.set(entry.imdbId, entry)
  }
  const normalizeTitle = value => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const query = normalizeTitle(title)
  const exact = entry => [entry.title, entry.originalTitle].some(value => normalizeTitle(value) === query)
  return [...matches.values()].sort((a, b) => Number(exact(b)) - Number(exact(a))).slice(0, 15)
}

function durationMinutes(entity) {
  const minutes = values(entity, 'P2047').map(value => {
    const unit = value?.unit?.split('/').pop()
    const factor = { Q7727: 1, Q25235: 60, Q11574: 1 / 60 }[unit]
    return Math.round(Number(value?.amount) * factor)
  }).filter(value => Number.isFinite(value) && value > 0)
  if (!minutes.length) return ''
  const min = Math.min(...minutes)
  const max = Math.max(...minutes)
  return `${min === max ? min : `${min}–${max}`} min`
}

function plainMarkdown(value) {
  return value.replace(/([\\*_\[\]<>#\x60])/g, '\\$1')
}

async function wikipediaDescription(entity, signal) {
  const site = entity.sitelinks?.eswiki ? 'es' :
    entity.descriptions?.es?.value ? null : entity.sitelinks?.enwiki ? 'en' : null
  if (!site) return null
  const title = entity.sitelinks[`${site}wiki`].title
  const data = await getJson(`https://${site}.wikipedia.org/w/api.php`, {
    action: 'query', prop: 'extracts', titles: title, exintro: '1', explaintext: '1',
    exchars: '1200', format: 'json', formatversion: '2', redirects: '1',
  }, signal)
  const page = data.query?.pages?.[0]
  if (!page?.extract?.trim()) return null
  const url = `https://${site}.wikipedia.org/wiki/${encodeURIComponent(page.title.replaceAll(' ', '_'))}`
  const extract = plainMarkdown(page.extract.trim())
  return {
    text: `${extract}\n\n*Extracto de [Wikipedia](<${url}>) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).* `.trim(),
    url,
    language: site,
    title: page.title,
  }
}

async function lookupEntity(imdbId, signal, preferredType, selectedId) {
  // Lookup uses the exact public external identifier, never the input URL.
  const query = `SELECT DISTINCT ?item ?type WHERE {
    ?item wdt:P345 "${imdbId}".
    { ?item wdt:P31/wdt:P279* wd:Q5398426. BIND("serie" AS ?type) }
    UNION
    { ?item wdt:P31/wdt:P279* wd:Q11424. BIND("pelicula" AS ?type) }
  } LIMIT 12`
  const result = await getJson('https://query.wikidata.org/sparql', { query, format: 'json' }, signal)
  const matches = (result.results?.bindings || []).map(row => ({
    id: row.item?.value?.match(/\/entity\/(Q\d+)$/)?.[1],
    type: row.type?.value,
  })).filter(row => row.id && ['serie', 'pelicula'].includes(row.type))
  if (!matches.length) throw new MetadataError('No se encontró una película o serie asociada a este enlace en Wikidata.', 404)
  const ids = [...new Set(matches.map(row => row.id))]
  const response = await getJson(wikidataApi, {
    action: 'wbgetentities', ids: ids.join('|'), props: 'labels|descriptions|claims|sitelinks',
    languages: 'es|en', sitefilter: 'eswiki|enwiki', redirects: 'yes', format: 'json',
  }, signal)

  // The index can still point to old or merged records. Verify each live claim.
  const candidates = new Map()
  for (const row of matches) {
    const entity = response.entities?.[row.id]
    if (!entity || !values(entity, 'P345').includes(imdbId)) continue
    const id = entity.id || row.id
    if (!/^Q\d+$/.test(id)) continue
    if (!candidates.has(id) || row.type === (preferredType || 'serie')) {
      candidates.set(id, { id, type: row.type, entity })
    }
  }
  if (selectedId) {
    if (!candidates.has(selectedId)) throw new MetadataError('La ficha elegida ya no coincide con ese enlace. Vuelve a buscar.', 400)
    return candidates.get(selectedId)
  }
  const verified = [...candidates.values()]
  if (!verified.length) throw new MetadataError('Wikidata aún no confirma el identificador de esta ficha.', 404)
  if (verified.length === 1) return verified[0]
  const preferred = verified.filter(entry => entry.type === preferredType)
  if (preferred.length === 1) return preferred[0]
  const choices = (preferred.length ? preferred : verified).map(({ id, type, entity }) => ({
    id, type, title: entityTitle(entity) || id, year: releaseYear(entity, type),
    description: localized(entity.descriptions).slice(0, 300),
  }))
  choices.sort((a, b) => (Number(a.year) || Infinity) - (Number(b.year) || Infinity))
  return { choices }
}

function entityTitle(entity) {
  const titles = values(entity, 'P1476')
  return (entity.labels?.es?.value || titles.find(value => value.language === 'es')?.text ||
    entity.labels?.en?.value || titles.find(value => value.language === 'en')?.text ||
    entity.sitelinks?.eswiki?.title || entity.sitelinks?.enwiki?.title || titles[0]?.text || '').trim().slice(0, 200)
}

export async function lookupFieldArtwork(type, imdbId, kind, signal) {
  const field = kind === 'season' && type === 'pelicula' ? 'poster' : kind
  const empty = { title: '', poster: null, backdrop: null, seasons: [] }
  let partial = false
  async function fallback(operation) {
    try { return await operation() }
    catch { partial = true; return empty }
  }
  const seasonLookup = field === 'season' ? fallback(() => tvmazeArtwork(imdbId, getJson, signal, field)) : null
  const fanart = await fallback(() => fanartArtwork(type, imdbId, signal, field === 'season'))
  const tvmaze = seasonLookup ? await seasonLookup : type === 'serie' && !fanart[field] ?
    await fallback(() => tvmazeArtwork(imdbId, getJson, signal, field)) : empty
  let title = fanart.title || tvmaze.title || ''
  let image = fanart[field] || tvmaze[field] || null
  if (!title || (field === 'poster' && !image)) {
    try {
      const match = await lookupEntity(imdbId, AbortSignal.any([signal, AbortSignal.timeout(6500)]), type)
      if (match.type === type) {
        title ||= entityTitle(match.entity)
        if (field === 'poster' && !image) image = await commonsPoster(match.entity, getJson, signal)
      }
    } catch (error) { if (error.status !== 404) partial = true }
  }
  const seasons = new Map([...tvmaze.seasons, ...fanart.seasons].map(season => [season.number, season]))
  return { title, image, seasons: [...seasons.values()].sort((a, b) => a.number - b.number),
    partial: partial || Boolean(tvmaze.partial) || fanart.status === 'unconfigured' }
}

export async function lookupWikidataMetadata(input, preferredType, selectedId) {
  if (selectedId != null && (typeof selectedId !== 'string' || !/^Q[1-9]\d{0,17}$/.test(selectedId))) {
    throw new MetadataError('Selecciona una ficha válida.', 400)
  }
  const imdbId = parseImdbId(input)
  if (!imdbId) throw new MetadataError('Pega un enlace de una película o serie de IMDb válido.', 400)
  const signal = AbortSignal.timeout(20000)
  const entitySignal = process.env.FANART_API_KEY?.trim() ? AbortSignal.any([signal, AbortSignal.timeout(8500)]) : signal
  let match
  try {
    match = await lookupEntity(imdbId, entitySignal, preferredType, selectedId)
  } catch (error) {
    if (selectedId) throw error
    const fallback = await lookupFanartMetadata(imdbId, signal).catch(() => null)
    if (fallback) return fallback
    // If the artwork provider has no matching title, keep the full metadata lookup available.
    if (!entitySignal.aborted || signal.aborted) throw error
    match = await lookupEntity(imdbId, signal, preferredType, selectedId)
  }
  if (match.choices) return { imdbId, choices: match.choices }
  const { id, type, entity } = match

  const genreIds = entityIds(entity, 'P136')
  const countryIds = entityIds(entity, 'P495')
  const classIds = entityIds(entity, 'P31')
  const labelIds = [...new Set([...genreIds, ...countryIds, ...classIds])].slice(0, 50)
  const [labelsResult, wikiResult, artworkResult] = await Promise.allSettled([
    labelIds.length ? getJson(wikidataApi, {
      action: 'wbgetentities', ids: labelIds.join('|'), props: 'labels', languages: 'es|en', format: 'json',
    }, signal) : Promise.resolve({ entities: {} }),
    wikipediaDescription(entity, signal),
    lookupArtwork(entity, type, imdbId, getJson, signal),
  ])
  const labelEntities = labelsResult.status === 'fulfilled' ? labelsResult.value.entities || {} : {}
  const names = ids => [...new Set(ids.map(qid => localized(labelEntities[qid]?.labels)).filter(Boolean))]
  const genres = names(genreIds)
  const countries = names(countryIds)
  const classes = names(classIds)
  const wiki = wikiResult.status === 'fulfilled' ? wikiResult.value : null
  const artwork = artworkResult.status === 'fulfilled' ? artworkResult.value : { poster: null, seasons: [], partial: true }
  const shortDescription = localized(entity.descriptions)
  const title = entityTitle(entity)
  if (!title) throw new MetadataError('La ficha de Wikidata no tiene un título disponible.', 404)

  const seasonCount = type === 'serie' ? positiveInteger(entity, 'P2437') : 0
  const episodes = type === 'serie' ? positiveInteger(entity, 'P1113') : 0
  const technical = Object.fromEntries([
    ['Año de estreno', releaseYear(entity, type)],
    ['País de origen', countries.join(', ')],
    ['Géneros', genres.map(capitalize).join(', ')],
    ['Duración', durationMinutes(entity)],
    ['Temporadas', seasonCount ? String(seasonCount) : ''],
    ['Episodios', episodes ? String(episodes) : ''],
  ].filter(([, value]) => value))

  return {
    imdbId, title, type, genre: primaryGenre(genres, classes, shortDescription),
    description: wiki?.text || capitalize(shortDescription),
    summary: capitalize(shortDescription), technical,
    seasonCount: seasonCount <= 100 ? seasonCount : 0, artwork,
    wikidataUrl: `https://www.wikidata.org/wiki/${id}`,
    wikipediaUrl: wiki?.url || '',
    language: wiki?.language || (entity.descriptions?.es?.value ? 'es' : 'en'),
    partial: labelsResult.status === 'rejected' || wikiResult.status === 'rejected',
  }
}
