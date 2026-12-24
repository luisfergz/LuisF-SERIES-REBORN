import { authenticate, json } from '../lib/catalog-admin.mjs'
import { fanartArtwork } from '../lib/metadata-artwork.mjs'
import { searchArtworkTitles, MetadataError } from '../lib/wikidata-metadata.mjs'
import { parseImdbId } from '../../src/imdbId.js'

function variants(image) {
  if (!image) return []
  const { alternatives = [], ...first } = image
  return [first, ...alternatives]
}

export default async function handler(request) {
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  try {
    const client = await authenticate(request)
    if (client instanceof Response) return client
    if (!process.env.FANART_API_KEY?.trim()) return json({ error: 'Falta configurar la clave de Fanart.tv.' }, 503)
    if (Number(request.headers.get('content-length') || 0) > 4096) return json({ error: 'La búsqueda es demasiado larga.' }, 413)
    const body = await request.json().catch(() => null)
    const query = typeof body?.query === 'string' ? body.query.trim() : ''
    const { type, kind } = body || {}
    if (!query || query.length > 2048 || !['serie', 'pelicula'].includes(type) || !['poster', 'backdrop', 'season'].includes(kind)) {
      return json({ error: 'Introduce un título o enlace de IMDb válido.' }, 400)
    }
    const imdbId = parseImdbId(query)
    const signal = AbortSignal.timeout(15000)
    if (!imdbId) {
      if (query.length > 200 || /https?:\/\/|imdb\.com\//i.test(query)) return json({ error: 'Introduce un título o enlace de IMDb válido.' }, 400)
      return json({ matches: await searchArtworkTitles(query, type, signal) })
    }
    const artwork = await fanartArtwork(type, imdbId, signal, kind === 'season')
    if (!artwork.title) return json({ error: 'Fanart.tv no encontró imágenes para este título y tipo de contenido.' }, 404)
    if (kind === 'season' && type === 'serie') {
      return json({ title: artwork.title, imdbId, seasons: artwork.seasons.map(season => ({
        number: season.number, images: variants(season.image),
      })).sort((a, b) => a.number - b.number) })
    }
    return json({ title: artwork.title, imdbId, images: variants(kind === 'backdrop' ? artwork.backdrop : artwork.poster) })
  } catch (error) {
    if (error instanceof MetadataError) return json({ error: error.message }, error.status)
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return json({ error: 'La búsqueda tardó demasiado. Inténtalo nuevamente.' }, 504)
    return json({ error: 'No se pudieron consultar las imágenes de Fanart.tv. Inténtalo nuevamente.' }, 502)
  }
}
