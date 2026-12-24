import { authenticate, json } from '../lib/catalog-admin.mjs'
import { lookupFieldArtwork, searchArtworkTitles, MetadataError } from '../lib/wikidata-metadata.mjs'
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
    if (Number(request.headers.get('content-length') || 0) > 4096) return json({ error: 'La búsqueda es demasiado larga.' }, 413)
    const body = await request.json().catch(() => null)
    const query = typeof body?.query === 'string' ? body.query.trim() : ''
    const { type, kind } = body || {}
    if (!query || query.length > 2048 || !['serie', 'pelicula'].includes(type) || !['poster', 'backdrop', 'season'].includes(kind)) {
      return json({ error: 'Introduce un título o enlace de IMDb válido.' }, 400)
    }
    const imdbId = parseImdbId(query)
    const signal = AbortSignal.timeout(imdbId ? 22000 : 15000)
    if (!imdbId) {
      if (query.length > 200 || /https?:\/\/|imdb\.com\//i.test(query)) return json({ error: 'Introduce un título o enlace de IMDb válido.' }, 400)
      return json({ matches: await searchArtworkTitles(query, type, signal) })
    }
    const artwork = await lookupFieldArtwork(type, imdbId, kind, signal)
    if (!artwork.title) return json({ error: artwork.partial ? 'No se pudo confirmar el título. Intenta buscar nuevamente o pega otro enlace de IMDb.' : 'No se encontró una ficha del tipo de contenido seleccionado.' }, artwork.partial ? 503 : 404)
    if (kind === 'season' && type === 'serie') {
      return json({ title: artwork.title, imdbId, seasons: artwork.seasons.map(season => ({
        number: season.number, images: variants(season.image),
      })), partial: artwork.partial })
    }
    return json({ title: artwork.title, imdbId, images: variants(artwork.image), partial: artwork.partial })
  } catch (error) {
    if (error instanceof MetadataError) return json({ error: error.message }, error.status)
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return json({ error: 'La búsqueda tardó demasiado. Inténtalo nuevamente.' }, 504)
    return json({ error: 'No se pudieron consultar las imágenes. Inténtalo nuevamente.' }, 502)
  }
}
