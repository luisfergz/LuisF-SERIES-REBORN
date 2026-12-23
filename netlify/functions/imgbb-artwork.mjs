import { createClient } from '@supabase/supabase-js'
import { imgbbViewerUrl } from '../../src/imgbbUrls.js'

// These are the project's public Supabase client settings. Functions can also
// use runtime variables when the repository is deployed to another project.
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ssveotgarmzacudmtvio.supabase.co'
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_FcesX3Sc__EhXk4t5Pgz3A_PucZ2539'
const maxImageBytes = 2 * 1024 * 1024

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function authenticate(request) {
  const authorization = request.headers.get('authorization') || ''
  const token = authorization.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return json({ error: 'Inicia sesión.' }, 401)
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: { user }, error } = await client.auth.getUser(token)
  if (error || !user) return json({ error: 'La sesión no es válida.' }, 401)
  const { data: admin, error: roleError } = await client.from('catalog_admins').select('user_id').eq('user_id', user.id).maybeSingle()
  if (roleError) return json({ error: 'No se pudieron comprobar los permisos.' }, 503)
  if (!admin) return json({ error: 'Se requieren permisos de administrador.' }, 403)
  return client
}

async function upload(request, client) {
  const key = process.env.IMGBB_API_KEY?.trim()
  if (!key) return json({ error: 'Falta configurar la clave privada de ImgBB en el servidor.' }, 503)
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > maxImageBytes + 32768) return json({ error: 'La imagen optimizada supera los 2 MB.' }, 413)
  const form = await request.formData()
  const catalogId = form.get('catalogId') || ''
  const kind = form.get('kind')
  const image = form.get('image')
  if (typeof catalogId !== 'string' || catalogId.length > 200 || !['poster', 'backdrop', 'season', 'gallery'].includes(kind)) {
    return json({ error: 'Los datos del álbum no son válidos.' }, 400)
  }
  if (catalogId) {
    const { data, error } = await client.from('catalog').select('id').eq('id', catalogId).maybeSingle()
    if (error) return json({ error: 'No se pudo comprobar el título del catálogo.' }, 503)
    if (!data) return json({ error: 'El título del catálogo no existe.' }, 404)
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
      }, { onConflict: 'catalog_id,url', ignoreDuplicates: true })
      albumSaved = !error
    } catch { /* Preserve the uploaded image links for a registration retry. */ }
  }
  // If registration fails after ImgBB accepted the file, return its links so
  // the editor can retry registration without uploading the image again.
  return json({ url, viewerUrl, kind, albumSaved })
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
