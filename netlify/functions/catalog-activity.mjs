import { getStore } from '@netlify/blobs'
import { authenticate, json, publicCatalog } from '../lib/catalog-admin.mjs'
import { readVersioned } from '../lib/read-versioned.mjs'

const key = 'totals'

async function update(store, id, action) {
  // Two visitors can open different fichas at the same time. Retry with fresh totals.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { value, version } = await readVersioned(store, key, {})
    const record = value[id] ?? {}
    if (action === 'addedAt') {
      if (record.addedAt) return record
      record.addedAt = Date.now()
    } else {
      record[action] = (record[action] || 0) + 1
    }
    const condition = version === null ? { onlyIfNew: true } : { onlyIfMatch: version }
    const result = await store.setJSON(key, { ...value, [id]: record }, condition)
    if (result.modified) return record
  }
  throw new Error('Hay otras actualizaciones pendientes.')
}

export default async function handler(request) {
  try {
    if (request.method === 'GET') {
      const store = getStore({ name: 'catalog-activity', consistency: 'strong' })
      return json(await store.get(key, { type: 'json' }) ?? {})
    }
    if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
    if (!request.headers.get('content-type')?.startsWith('application/json') || request.headers.get('sec-fetch-site') === 'cross-site') {
      return json({ error: 'Solicitud no válida.' }, 400)
    }
    const raw = await request.text()
    if (raw.length > 512) return json({ error: 'Solicitud demasiado grande.' }, 413)
    const { id, action } = JSON.parse(raw) ?? {}
    if (typeof id !== 'string' || !id.trim() || id.length > 180 || Object.hasOwn(Object.prototype, id)
      || !['views', 'downloads', 'addedAt'].includes(action)) return json({ error: 'Actividad no válida.' }, 400)

    const client = action === 'addedAt' ? await authenticate(request) : publicCatalog()
    if (client instanceof Response) return client
    const { data, error } = await client.from('catalog').select('id').eq('id', id).maybeSingle()
    if (error) return json({ error: 'Catálogo no disponible.' }, 503)
    if (!data) return json({ error: 'Título no disponible.' }, 404)

    const store = getStore({ name: 'catalog-activity', consistency: 'strong' })
    return json(await update(store, id, action))
  } catch (error) {
    if (error instanceof SyntaxError) return json({ error: 'Formato no válido.' }, 400)
    return json({ error: 'No se pudo registrar la actividad.' }, 503)
  }
}
