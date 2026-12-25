import { getStore } from '@netlify/blobs'
import { authenticate, json } from '../lib/catalog-admin.mjs'
import { defaults, sectionProblem } from '../../src/siteSections.js'

function sectionStore() {
  return getStore({ name: 'site-sections', consistency: 'strong' })
}

async function readPage(store, key) {
  const entry = await store.getWithMetadata(key, { type: 'json' })
  if (!entry) return { value: defaults[key], version: null }
  if (entry.etag) return { value: entry.data, version: entry.etag }

  // Netlify's local Blobs server only supplies ETags when listing entries.
  const { blobs } = await store.list({ prefix: key })
  const version = blobs.find(blob => blob.key === key)?.etag
  if (!version) throw new Error('Falta la versión del apartado.')
  return { value: await store.get(key, { type: 'json' }), version }
}

export default async function handler(request) {
  try {
    if (request.method === 'GET') {
      const store = sectionStore()
      const pages = await Promise.all(Object.keys(defaults).map(async key => [key, await readPage(store, key)]))
      return json(Object.fromEntries(pages))
    }

    if (request.method !== 'PUT') return json({ error: 'Método no permitido.' }, 405)
    const client = await authenticate(request)
    if (client instanceof Response) return client
    const raw = await request.text()
    if (raw.length > 100000) return json({ error: 'El apartado es demasiado grande.' }, 413)
    let body
    try { body = JSON.parse(raw) } catch { return json({ error: 'Formato no válido.' }, 400) }
    const { page, value, version } = body ?? {}
    if (typeof page !== 'string' || !Object.hasOwn(defaults, page)
      || !(version === null || (typeof version === 'string' && /^"?[a-zA-Z0-9._-]+"?$/.test(version)))) {
      return json({ error: 'Apartado o versión no válidos.' }, 400)
    }
    const error = sectionProblem(page, value)
    if (error) return json({ error }, 400)
    const condition = version === null ? { onlyIfNew: true } : { onlyIfMatch: version }
    const store = sectionStore()
    const result = await store.setJSON(page, value, condition)
    if (!result.modified) return json({ error: 'Otra persona modificó el apartado. Recarga la página antes de volver a editar.' }, 409)
    return json(result.etag ? { value, version: result.etag } : await readPage(store, page))
  } catch {
    return json({ error: 'No se pudo acceder a los apartados. Inténtalo de nuevo.' }, 503)
  }
}
