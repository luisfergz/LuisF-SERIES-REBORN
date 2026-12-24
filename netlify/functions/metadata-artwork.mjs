import { authenticate, json } from '../lib/catalog-admin.mjs'
import { artworkSourceUrl } from '../../src/importedArtwork.js'
import { downloadDirectImage } from '../lib/direct-image.mjs'

const maxBytes = 3 * 1024 * 1024
const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

async function download(url, signal) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url, {
      redirect: 'manual', signal,
      headers: { 'User-Agent': 'LuisFSeriesPlus/1.0 (https://luisfseriesplus.netlify.app/)' },
    })
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel()
      const location = response.headers.get('location')
      if (!location) return null
      const next = new URL(location, url)
      if (next.protocol === 'http:') next.protocol = 'https:'
      const validated = artworkSourceUrl(next.href)
      if (!validated || validated === url) return null
      url = validated
      continue
    }
    const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    if (!response.ok || !imageTypes.includes(mime) || Number(response.headers.get('content-length') || 0) > maxBytes || !response.body) {
      await response.body?.cancel()
      return null
    }
    const reader = response.body.getReader()
    const chunks = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
    if (!size) return null
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
    return new Response(bytes, { headers: { 'Content-Type': mime, 'Cache-Control': 'no-store' } })
  }
  return null
}

export default async function handler(request) {
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  try {
    const client = await authenticate(request)
    if (client instanceof Response) return client
    if (Number(request.headers.get('content-length') || 0) > 20000) return json({ error: 'La solicitud es demasiado grande.' }, 413)
    const body = await request.json().catch(() => null)
    if (body?.direct === true) {
      const image = await downloadDirectImage(body.url).catch(() => null)
      return image || json({ error: 'No se pudo importar el enlace. Copia la dirección directa de una imagen JPG, PNG, WebP o AVIF de hasta 3 MB, o descarga el archivo y súbelo.' }, 422)
    }
    const origin = artworkSourceUrl(body?.url)
    const preview = artworkSourceUrl(body?.preview)
    if (!origin) return json({ error: 'El origen de la imagen no es válido.' }, 400)
    const urls = [...new Set([origin, preview].filter(Boolean))]
    const signal = AbortSignal.timeout(16000)
    for (const url of urls) {
      try {
        const image = await download(url, signal)
        if (image) return image
      } catch {
        if (signal.aborted) break
      }
    }
    return json({ error: 'No se pudo obtener esta imagen del proveedor.' }, 502)
  } catch {
    return json({ error: 'No se pudo preparar la imagen externa.' }, 502)
  }
}
