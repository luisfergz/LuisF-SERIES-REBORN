import { supabase } from './supabase'
import { artworkSourceUrl, importedCredit } from './importedArtwork'
import { directImageUrl } from './imageLink'

export const artworkTypes = 'image/jpeg,image/png,image/webp,image/avif'
const maxUploadBytes = 2 * 1024 * 1024

async function optimizeArtwork(file, kind) {
  if (!artworkTypes.split(',').includes(file.type)) throw new Error('Selecciona una imagen JPG, PNG, WebP o AVIF.')
  if (file.size > 20 * 1024 * 1024) throw new Error('Selecciona una imagen de hasta 20 MB.')

  const bitmap = await createImageBitmap(file)
  try {
    const maxWidth = kind === 'backdrop' ? 1600 : 600
    const maxHeight = kind === 'backdrop' ? 1000 : 900
    const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.82))
    if (!blob || blob.type !== 'image/webp' || blob.size > maxUploadBytes) throw new Error('No se pudo preparar la imagen WebP. Prueba una imagen más pequeña.')
    return blob
  } finally {
    bitmap.close()
  }
}

async function callArtworkFunction(body) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Inicia sesión para subir imágenes.')
  const headers = { Authorization: `Bearer ${data.session.access_token}` }
  const response = await fetch('/.netlify/functions/imgbb-artwork', { method: 'POST', headers, body })
  let result
  try { result = await response.json() } catch { throw new Error('El servicio de imágenes todavía no está disponible.') }
  if (!response.ok) throw new Error(result.error || 'No se pudo completar la operación con ImgBB.')
  return result
}

export async function uploadArtwork(file, { title, kind, catalogId = '', originUrl = '', credit = null }) {
  if (!title.trim()) throw new Error('Escribe primero el título del contenido.')
  const optimized = await optimizeArtwork(file, kind)
  const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'contenido'
  const name = `lfs-${slug}-${kind}-${crypto.randomUUID().slice(0, 8)}`
  const form = new FormData()
  form.set('catalogId', catalogId)
  form.set('kind', kind)
  form.set('image', optimized, `${name}.webp`)
  if (originUrl) {
    form.set('originUrl', originUrl)
    form.set('credit', JSON.stringify(credit))
  }
  return callArtworkFunction(form)
}

export async function importArtwork(candidate, options) {
  const originUrl = artworkSourceUrl(candidate.url)
  const credit = importedCredit(candidate.credit, originUrl)
  if (!originUrl || !credit) throw new Error('El origen de la imagen no es válido.')
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Inicia sesión para importar imágenes.')
  const response = await fetch('/.netlify/functions/metadata-artwork', {
    method: 'POST',
    headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: originUrl, preview: candidate.preview }),
    signal: AbortSignal.timeout(22000),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw new Error(result.error || 'No se pudo obtener la imagen.')
  }
  const blob = await response.blob()
  return uploadArtwork(new File([blob], 'importada', { type: blob.type }), { ...options, originUrl, credit })
}

export async function imageFileFromLink(value) {
  const link = value.trim()
  if (/^data:image\/(?:jpeg|png|webp|avif);base64,/i.test(link)) {
    if (link.length > 20 * 1024 * 1024 * 4 / 3 + 100) throw new Error('Selecciona una imagen de hasta 20 MB.')
    const blob = await (await fetch(link)).blob()
    return new File([blob], 'imagen-copiada', { type: blob.type })
  }
  const url = directImageUrl(link)
  if (!url) throw new Error('Pega la dirección directa de la imagen, por ejemplo https://sitio.com/imagen.jpg.')
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Inicia sesión para importar imágenes.')
  const response = await fetch('/.netlify/functions/metadata-artwork', {
    method: 'POST',
    headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, direct: true }),
    signal: AbortSignal.timeout(22000),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw new Error(result.error || 'No se pudo obtener la imagen. Prueba con otro enlace.')
  }
  const blob = await response.blob()
  return new File([blob], 'imagen-enlazada', { type: blob.type })
}
