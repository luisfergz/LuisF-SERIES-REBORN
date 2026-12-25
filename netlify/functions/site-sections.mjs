import { readVersioned } from '../lib/read-versioned.mjs'
import { getStore } from '@netlify/blobs'
import { authenticate, json } from '../lib/catalog-admin.mjs'
import { defaults, sectionProblem } from '../../src/siteSections.js'

function sectionStore() {
  return getStore({ name: 'site-sections', consistency: 'strong' })
}

export default async function handler(request) {
  try {
    if (request.method === 'GET') {
      const store = sectionStore()
      const pages = await Promise.all(Object.keys(defaults).map(async key => [key, await readVersioned(store, key, defaults[key])]))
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
    return json(result.etag ? { value, version: result.etag } : await readVersioned(store, page, defaults[page]))
  } catch {
    return json({ error: 'No se pudo acceder a los apartados. Inténtalo de nuevo.' }, 503)
  }
}
