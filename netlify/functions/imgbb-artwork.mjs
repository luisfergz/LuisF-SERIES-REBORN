import { authenticate, json } from '../lib/catalog-admin.mjs'
import { imgbbViewerUrl } from '../../src/imgbbUrls.js'
import { artworkSourceUrl, importedCredit } from '../../src/importedArtwork.js'

const maxImageBytes = 2 * 1024 * 1024

async function upload(request, client) {
  const key = process.env.IMGBB_API_KEY?.trim()
  if (!key) return json({ error: 'Falta configurar la clave privada de ImgBB en el servidor.' }, 503)
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > maxImageBytes + 32768) return json({ error: 'La imagen optimizada supera los 2 MB.' }, 413)
  const form = await request.formData()
  const catalogId = form.get('catalogId') || ''
  const kind = form.get('kind')
  const image = form.get('image')
  const originRaw = form.get('originUrl') || ''
  const originUrl = artworkSourceUrl(originRaw)
  let credit = {}
  if (originRaw) {
    try { credit = importedCredit(JSON.parse(form.get('credit') || '{}'), originUrl) } catch { credit = null }
    if (!credit) return json({ error: 'No se pudo verificar el origen y la licencia de esta imagen.' }, 400)
  }
  if (typeof catalogId !== 'string' || catalogId.length > 200 || !['poster', 'backdrop', 'season', 'gallery'].includes(kind)) {
    return json({ error: 'Los datos del álbum no son válidos.' }, 400)
  }
  if (catalogId) {
    const { data, error } = await client.from('catalog').select('id').eq('id', catalogId).maybeSingle()
    if (error) return json({ error: 'No se pudo comprobar el título del catálogo.' }, 503)
    if (!data) return json({ error: 'El título del catálogo no existe.' }, 404)
    if (originUrl) {
      const { data: existing, error: lookupError } = await client.from('catalog_artwork')
        .select('url,viewer_url,origin_url,credit').eq('catalog_id', catalogId).eq('origin_url', originUrl).maybeSingle()
      if (lookupError) return json({ error: 'No se pudo comprobar el álbum de imágenes.' }, 503)
      if (existing) return json({ url: existing.url, viewerUrl: existing.viewer_url, kind, albumSaved: true, originUrl: existing.origin_url, credit: existing.credit })
    }
  }
  if (!(image instanceof File) || image.type !== 'image/webp' || !image.size || image.size > maxImageBytes) {
    return json({ error: 'Se requiere una imagen WebP de hasta 2 MB.' }, 400)
  }
  const signature = new Uint8Array(await image.slice(0, 12).arrayBuffer())
  if (signature.length < 12 || String.fromCharCode(...signature.slice(0, 4)) !== 'RIFF' || String.fromCharCode(...signature.slice(8, 12)) !== 'WEBP') {
    return json({ error: 'El archivo WebP no es válido.' }, 400)
  }
  const name = image.name.replace(/\.webp$/i, '').replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 120) || 'lfs-artwork'
  const uploadForm = new FormData()
  uploadForm.set('key', key)
  uploadForm.set('name', name)
  uploadForm.set('image', image, `${name}.webp`)
  const response = await fetch('https://api.imgbb.com/1/upload', {
    method: 'POST', body: uploadForm, redirect: 'error', signal: AbortSignal.timeout(20000),
  })
  const result = await response.json()
  const viewerUrl = imgbbViewerUrl(result.data?.url_viewer)
  const url = result.data?.url
  if (!response.ok || !result.success || !viewerUrl || typeof url !== 'string' || !/^https:\/\/i\.ibb\.co\/[A-Za-z0-9]+\/[A-Za-z0-9_.%-]+\.webp$/i.test(url)) {
    return json({ error: 'ImgBB no confirmó la carga. Revisa la conexión y la clave de API.' }, 502)
  }
  let albumSaved = false
  if (catalogId) {
    try {
      const { error } = await client.from('catalog_artwork').upsert({
        catalog_id: catalogId, url, viewer_url: viewerUrl, kind,
        origin_url: originUrl, credit,
      }, { onConflict: 'catalog_id,url', ignoreDuplicates: true })
      albumSaved = !error
      if (error && originUrl) {
        const { data: matching } = await client.from('catalog_artwork')
          .select('url,viewer_url,origin_url,credit').eq('catalog_id', catalogId).eq('origin_url', originUrl).maybeSingle()
        if (matching) return json({ url: matching.url, viewerUrl: matching.viewer_url, kind, albumSaved: true, originUrl: matching.origin_url, credit: matching.credit })
      }
    } catch { /* Preserve the uploaded image links for a registration retry. */ }
  }
  // If registration fails after ImgBB accepted the file, return its links so
  // the editor can retry registration without uploading the image again.
  return json({ url, viewerUrl, kind, albumSaved, originUrl, credit })
}

export default async function handler(request) {
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  try {
    const client = await authenticate(request)
    if (client instanceof Response) return client
    const contentType = request.headers.get('content-type') || ''
    if (contentType.startsWith('multipart/form-data')) return await upload(request, client)
    return json({ error: 'Formato de solicitud no válido.' }, 400)
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) return json({ error: 'No se pudo procesar la solicitud o conectar con ImgBB.' }, 502)
    return json({ error: 'No se pudo completar la operación. Intenta nuevamente.' }, 502)
  }
}
