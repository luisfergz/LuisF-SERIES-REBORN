import { createClient } from '@supabase/supabase-js'
import { imgbbAlbumUrl, imgbbViewerUrl } from '../../src/imgbbUrls.js'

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
  return null
}

async function verifyAlbum(request) {
  const { viewer, album } = await request.json()
  const viewerUrl = imgbbViewerUrl(viewer)
  const albumUrl = imgbbAlbumUrl(album)
  if (!viewerUrl || !albumUrl) return json({ error: 'Los enlaces de imagen y álbum deben ser válidos.' }, 400)
  const response = await fetch(viewerUrl, {
    headers: { Accept: 'text/html', 'User-Agent': 'LuisFSeriesPlus/1.0' },
    redirect: 'error', signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) return json({ error: 'No se pudo comprobar la imagen en ImgBB. Inténtalo de nuevo.' }, 502)
  const html = await response.text()
  const albumLinks = [...html.matchAll(/<a\b[^>]*\bhref\s*=\s*["'](https:\/\/ibb\.co\/album\/[A-Za-z0-9]+\/?)["']/gi)]
  const inAlbum = albumLinks.some(match => imgbbAlbumUrl(match[1]) === albumUrl)
  return json({ inAlbum, albumUrl })
}

async function upload(request) {
  const key = process.env.IMGBB_API_KEY?.trim()
  if (!key) return json({ error: 'Falta configurar la clave privada de ImgBB en el servidor.' }, 503)
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > maxImageBytes + 32768) return json({ error: 'La imagen optimizada supera los 2 MB.' }, 413)
  const form = await request.formData()
  const albumUrl = imgbbAlbumUrl(form.get('album'))
  const image = form.get('image')
  if (!albumUrl) return json({ error: 'Vincula un álbum de ImgBB válido.' }, 400)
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
  return json({ url, viewerUrl, albumUrl, inAlbum: false })
}

export default async function handler(request) {
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  try {
    const denied = await authenticate(request)
    if (denied) return denied
    const contentType = request.headers.get('content-type') || ''
    if (contentType.startsWith('application/json')) return await verifyAlbum(request)
    if (contentType.startsWith('multipart/form-data')) return await upload(request)
    return json({ error: 'Formato de solicitud no válido.' }, 400)
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) return json({ error: 'No se pudo procesar la solicitud o conectar con ImgBB.' }, 502)
    return json({ error: 'No se pudo completar la operación. Intenta nuevamente.' }, 502)
  }
}
