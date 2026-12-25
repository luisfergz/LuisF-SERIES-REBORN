import { authenticate, json } from '../lib/catalog-admin.mjs'
import { lookupWikidataMetadata, MetadataError } from '../lib/wikidata-metadata.mjs'

export default async function handler(request) {
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  try {
    const client = await authenticate(request)
    if (client instanceof Response) return client
    if (Number(request.headers.get('content-length') || 0) > 4096) return json({ error: 'El enlace es demasiado largo.' }, 413)
    const body = await request.json().catch(() => null)
    if (!body) return json({ error: 'Introduce un enlace de IMDb.' }, 400)
    const metadata = await lookupWikidataMetadata(body.url, body.type, body.selectedId)
    return json(metadata)
  } catch (error) {
    if (error instanceof MetadataError) return json({ error: error.message }, error.status)
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return json({ error: 'La consulta tardó demasiado. Inténtalo nuevamente.' }, 504)
    return json({ error: 'No se pudo consultar Wikidata. Inténtalo nuevamente.' }, 502)
  }
}
