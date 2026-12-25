export async function readVersioned(store, key, fallback) {
  const entry = await store.getWithMetadata(key, { type: 'json' })
  if (!entry) return { value: fallback, version: null }
  if (entry.etag) return { value: entry.data, version: entry.etag }

  // Netlify's local Blobs server only supplies ETags when listing entries.
  const { blobs } = await store.list({ prefix: key })
  const version = blobs.find(blob => blob.key === key)?.etag
  if (!version) throw new Error('No se encontró la versión de los datos.')
  return { value: await store.get(key, { type: 'json' }), version }
}
