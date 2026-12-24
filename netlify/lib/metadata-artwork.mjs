import { artworkSourceUrl, importedCredit } from '../../src/importedArtwork.js'

function candidate(url, preview, credit) {
  const origin = artworkSourceUrl(url)
  if (!origin) return null
  const verifiedCredit = importedCredit(credit, origin)
  if (!verifiedCredit) return null
  return { url: origin, preview: artworkSourceUrl(preview) || origin, credit: verifiedCredit }
}

function tvmazeImage(item, title, sourceUrl) {
  if (!item.image) return null
  return candidate(item.image.original || item.image.medium, item.image.medium, {
    provider: 'TVmaze', sourceUrl, title, author: '',
    licenseName: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  })
}

export async function tvmazeArtwork(imdbId, getJson, signal, kind = 'all') {
  const show = await getJson('https://api.tvmaze.com/lookup/shows', { imdb: imdbId }, signal, true)
  if (!show || show.externals?.imdb !== imdbId || !Number.isSafeInteger(show.id)) return { poster: null, seasons: [] }
  const poster = tvmazeImage(show, show.name, show.url)
  if (kind === 'poster' || kind === 'backdrop') {
    const images = new Map()
    if (kind === 'poster' && poster) images.set(poster.url, poster)
    try {
      const gallery = await getJson(`https://api.tvmaze.com/shows/${show.id}/images`, {}, signal)
      const imageType = kind === 'backdrop' ? 'background' : 'poster'
      for (const item of (Array.isArray(gallery) ? gallery : []).filter(entry => entry.type === imageType)) {
        const image = tvmazeImage({ image: { original: item.resolutions?.original?.url, medium: item.resolutions?.medium?.url } },
          kind === 'backdrop' ? `${show.name} · Fondo` : show.name, show.url)
        if (image && !images.has(image.url)) images.set(image.url, image)
      }
    } catch {
      return { title: show.name, poster: kind === 'poster' ? poster : null, backdrop: null, seasons: [], partial: true }
    }
    const [first, ...alternatives] = images.values()
    return { title: show.name, [kind]: first ? { ...first, alternatives } : null, seasons: [] }
  }
  let seasons
  try { seasons = await getJson(`https://api.tvmaze.com/shows/${show.id}/seasons`, {}, signal) }
  catch { return { title: show.name, poster, seasons: [], partial: true } }
  return {
    title: show.name, poster,
    seasons: (Array.isArray(seasons) ? seasons : [])
      .filter(season => Number.isSafeInteger(season.number) && season.number >= (kind === 'season' ? 0 : 1) && season.number <= 100)
      .map(season => ({ number: season.number, image: tvmazeImage(season, `${show.name} · Temporada ${season.number}`, season.url || show.url) }))
      .filter(season => season.image).sort((a, b) => a.number - b.number),
  }
}

function fanartImage(items, title) {
  if (!Array.isArray(items)) return null
  const languageRank = lang => ({ es: 3, '00': 2, en: 1 })[String(lang || '').split('-')[0]] || 0
  const sorted = [...items].sort((a, b) => languageRank(b.lang) - languageRank(a.lang) || Number(b.likes || 0) - Number(a.likes || 0))
  const images = new Map()
  for (const item of sorted) {
    const url = artworkSourceUrl(String(item.url || '').replace(/^http:/i, 'https:'))
    if (!url || !url.startsWith('https://assets.fanart.tv/fanart/') || images.has(url)) continue
    const image = candidate(url, url.replace('/fanart/', '/bigpreview/'), {
      provider: 'Fanart.tv', sourceUrl: url, title,
      author: item.copyright && item.copyright !== 'Unknown' ? item.copyright : '',
      licenseName: 'Derechos de sus titulares', licenseUrl: '',
    })
    if (image) images.set(url, { ...image, language: String(item.lang || '').slice(0, 20) })
  }
  const [first, ...alternatives] = images.values()
  return first ? { ...first, alternatives } : null
}

export async function fanartArtwork(type, imdbId, signal, includeSpecials = false) {
  const empty = { poster: null, backdrop: null, seasons: [] }
  const key = process.env.FANART_API_KEY?.trim()
  if (!key) return { ...empty, status: 'unconfigured' }
  const series = type === 'serie'
  const url = new URL(`https://webservice.fanart.tv/v3.2/${series ? 'tv' : 'movies'}/${imdbId}`)
  if (series) url.searchParams.set('source', 'imdb')
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'api-key': key },
    redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (response.status === 404) return { ...empty, status: 'ready' }
  if (!response.ok) throw new Error('Fanart.tv no está disponible.')
  const data = await response.json()
  if (!data?.name || (data.imdb_id && data.imdb_id !== imdbId)) return { ...empty, status: 'ready' }
  const seasons = []
  if (series && Array.isArray(data.seasonposter)) {
    const bySeason = new Map()
    for (const item of data.seasonposter) {
      if (!/^\d+$/.test(String(item.season))) continue
      const number = Number(item.season)
      if (!Number.isSafeInteger(number) || number < (includeSpecials ? 0 : 1) || number > 100) continue
      if (!bySeason.has(number)) bySeason.set(number, [])
      bySeason.get(number).push(item)
    }
    for (const [number, images] of bySeason) {
      const image = fanartImage(images, `${data.name} · Temporada ${number}`)
      if (image) seasons.push({ number, image })
    }
  }
  return {
    title: String(data.name).trim().slice(0, 200),
    poster: fanartImage(series ? data.tvposter : data.movieposter, data.name),
    backdrop: fanartImage(series ? data.showbackground : data.moviebackground, `${data.name} · Fondo`),
    seasons, status: 'ready',
  }
}

export async function lookupFanartMetadata(imdbId, signal) {
  if (!process.env.FANART_API_KEY?.trim()) return null
  const types = ['serie', 'pelicula']
  const results = await Promise.allSettled(types.map(type => fanartArtwork(type, imdbId, signal)))
  const matches = results.flatMap((result, index) => result.status === 'fulfilled' && result.value.title ? [{ type: types[index], data: result.value }] : [])
  if (matches.length !== 1) return null
  const { type, data } = matches[0]
  return {
    imdbId, type, title: data.title, genre: '', description: '', summary: '', technical: {}, seasonCount: 0,
    artwork: { poster: data.poster, backdrop: data.backdrop, seasons: [...data.seasons].sort((a, b) => a.number - b.number), fanartStatus: data.status, partial: false },
    wikidataUrl: '', wikipediaUrl: '', language: '', partial: true, source: 'fanart',
  }
}

function textFromHtml(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
}

function commonsCandidate(page) {
  const info = page.imageinfo?.[0]
  if (!info || !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(info.mime)) return null
  const metadata = info.extmetadata || {}
  const licenseName = textFromHtml(metadata.LicenseShortName?.value)
  const licenseUrl = String(metadata.LicenseUrl?.value || '').replace(/^http:/i, 'https:')
  const freelyReusable = /^(public domain|cc0(?: 1\.0)?|cc by(?:-sa)? \d\.\d)$/i.test(licenseName)
    || /^cc by(?:-sa)? \d\.\d (?:[a-z]+\s*)+$/i.test(licenseName)
  const author = textFromHtml(metadata.Artist?.value || metadata.Credit?.value)
  if (!freelyReusable || (/^cc by/i.test(licenseName) && (!licenseUrl || !author))) return null
  // Use the sized Commons image when available. This is suitable for the
  // same WebP optimization limits as manually uploaded images.
  return candidate(info.url, info.thumburl || info.url, {
    provider: 'Wikimedia Commons', sourceUrl: info.descriptionurl,
    title: page.title.replace(/^File:/, ''), author, licenseName, licenseUrl,
  })
}

export async function commonsPoster(entity, getJson, signal) {
  const claimed = property => (entity.claims?.[property] || [])
    .filter(claim => claim.rank !== 'deprecated')
    .map(claim => claim.mainsnak?.datavalue?.value)
    .filter(value => typeof value === 'string')
  const posterNames = [...new Set([
    ...claimed('P3383'), ...claimed('P18').filter(name => /poster|cartel|affiche|plakat|portada/i.test(name)),
  ])].slice(0, 10)
  if (!posterNames.length) return null
  const response = await getJson('https://commons.wikimedia.org/w/api.php', {
    action: 'query', prop: 'imageinfo', iiprop: 'url|mime|extmetadata',
    titles: posterNames.map(name => `File:${name}`).join('|'), iiurlwidth: '600',
    format: 'json', formatversion: '2', redirects: '1',
  }, signal)
  const pages = response.query?.pages || []
  for (const name of posterNames) {
    const page = pages.find(entry => entry.title?.replaceAll('_', ' ').toLowerCase() === `File:${name.replaceAll('_', ' ')}`.toLowerCase())
    const image = page && commonsCandidate(page)
    if (image) return image
  }
  return pages.map(commonsCandidate).find(Boolean) || null
}

export async function lookupArtwork(entity, type, imdbId, getJson, signal) {
  const [fanartResult, tvmazeResult] = await Promise.allSettled([
    fanartArtwork(type, imdbId, signal),
    type === 'serie' ? tvmazeArtwork(imdbId, getJson, signal) : Promise.resolve({ poster: null, seasons: [] }),
  ])
  const fanart = fanartResult.status === 'fulfilled' ? fanartResult.value : { poster: null, backdrop: null, seasons: [], status: 'unavailable' }
  const tvmaze = tvmazeResult.status === 'fulfilled' ? tvmazeResult.value : { poster: null, seasons: [], partial: true }
  const seasonImages = new Map([...tvmaze.seasons, ...fanart.seasons].map(season => [season.number, season]))
  const artwork = {
    poster: fanart.poster || tvmaze.poster,
    backdrop: fanart.backdrop,
    seasons: [...seasonImages.values()].sort((a, b) => a.number - b.number),
    fanartStatus: fanart.status,
  }
  let partial = Boolean(tvmaze.partial || fanart.status === 'unavailable')
  if (!artwork.poster) {
    try { artwork.poster = await commonsPoster(entity, getJson, signal) }
    catch { partial = true }
  }
  return { ...artwork, partial }
}
