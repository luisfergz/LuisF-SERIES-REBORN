import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export const photoTypes = 'image/jpeg,image/png,image/webp,image/avif'
const prefix = 'data:image/webp;base64,'
const maxPhotoBytes = 10 * 1024 * 1024
const pendingPrefix = 'lfs:pending-photo:'
const photoPath = userId => `${userId}/avatar.webp`
const photos = () => supabase.storage.from('profile-photos')
const photoError = 'No se pudo guardar la foto. Vuelve a intentarlo desde tu perfil.'

export function photoLink(value) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch { /* Empty or incomplete link */ }
  return ''
}

export async function openPhoto(source, signal) {
  let file = source
  if (typeof source === 'string') {
    const response = await fetch(source, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => null)
    if (!response?.ok) throw new Error('No se pudo abrir la foto para recortarla. Descárgala y selecciónala desde el PC.')
    if (Number(response.headers.get('content-length')) > maxPhotoBytes) throw new Error('La foto debe pesar como máximo 10 MB.')
    file = await response.blob()
  }
  if (!photoTypes.split(',').includes(file.type)) throw new Error('Elige una foto JPG, PNG, WebP o AVIF.')
  if (file.size > maxPhotoBytes) throw new Error('La foto debe pesar como máximo 10 MB.')
  const image = await createImageBitmap(file).catch(() => null)
  if (!image) throw new Error('No se pudo abrir la foto. Prueba con otra imagen.')
  return image
}

export function encodePhoto(canvas) {
  const src = canvas.toDataURL('image/webp', 0.84)
  if (!src.startsWith(prefix) || src.length > 174760) throw new Error('No se pudo optimizar la foto. Prueba con otra imagen.')
  return src
}

async function uploadPhoto(userId, src) {
  if (!src.startsWith(prefix)) throw new Error('La foto seleccionada no es válida.')
  const file = await (await fetch(src)).blob()
  const { error } = await photos().upload(photoPath(userId), file, { upsert: true, cacheControl: '0' })
  if (error) throw new Error(photoError)
}

// Confirmation may open in another tab. Match a pending photo only to its own signup.
function clearExpiredPhotos() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(pendingPrefix)) continue
      const expires = Number(key.slice(pendingPrefix.length).split(':')[0])
      if (!expires || expires <= Date.now()) localStorage.removeItem(key)
    }
  } catch { /* Browser storage can be disabled. */ }
}

export async function signUpWithPhoto(email, password, username, avatar) {
  const version = avatar.startsWith(prefix) ? `${Date.now() + 86400000}:${crypto.randomUUID()}` : ''
  if (!version && avatar && !photoLink(avatar)) throw new Error('Usa un enlace HTTPS directo de tu foto.')
  const key = pendingPrefix + version
  if (version) {
    try { localStorage.setItem(key, avatar) }
    catch { throw new Error('Habilita el almacenamiento del navegador o añade la foto desde tu perfil después de registrarte.') }
  }
  try {
    const response = await supabase.auth.signUp({
      email, password, options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: { username, avatar_url: photoLink(avatar), avatar_file: version },
      },
    })
    if (response.error) throw response.error
    return { ...response, photoPending: Boolean(version && !response.data.session) }
  } catch (error) {
    if (version) localStorage.removeItem(key)
    throw error
  }
}

export function useProfilePhoto(user) {
  const [photo, setPhoto] = useState(null)
  const version = user?.user_metadata?.avatar_file
  const id = user?.id
  const key = id && version ? `${id}:${version}` : ''
  useEffect(() => {
    clearExpiredPhotos()
    if (!key) { setPhoto(null); return }
    let active = true
    let url
    async function load() {
      const pendingKey = pendingPrefix + version
      let pending
      try { pending = localStorage.getItem(pendingKey) } catch { /* Read the stored avatar instead. */ }
      if (pending) {
        await uploadPhoto(id, pending)
        localStorage.removeItem(pendingKey)
        if (active) setPhoto({ key, src: pending })
        return
      }
      // The private file is replaced in place. Each saved crop needs its own cache key.
      const { data, error } = await photos().download(photoPath(id), { cacheNonce: version })
      if (!active) return
      if (error) throw new Error('No se pudo cargar tu foto. Si acabas de registrarte, inicia sesión en el navegador donde elegiste la foto o vuelve a subirla aquí.')
      url = URL.createObjectURL(data)
      setPhoto({ key, src: url })
    }
    load().catch(error => {
      if (active) setPhoto({ key, src: '', error: error.message || photoError })
    })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, version, key])
  if (!key) return { src: photoLink(user?.user_metadata?.avatar_url) }
  return photo?.key === key ? photo : { src: '', loading: true }
}

export async function saveProfile(user, username, selection) {
  const data = { username }
  if (selection !== null) {
    const file = selection.startsWith(prefix)
    if (file) await uploadPhoto(user.id, selection)
    else if (selection && !photoLink(selection)) throw new Error('Usa un enlace HTTPS directo de tu foto.')
    data.avatar_url = photoLink(selection)
    data.avatar_file = file ? crypto.randomUUID() : ''
  }
  const { error } = await supabase.auth.updateUser({ data })
  if (error) throw error
  if (selection !== null && user.user_metadata?.avatar_file) {
    try { localStorage.removeItem(pendingPrefix + user.user_metadata.avatar_file) } catch { /* Storage disabled */ }
    if (!data.avatar_file) {
      const result = await photos().remove([photoPath(user.id)])
      if (result.error) throw new Error('Perfil actualizado. No se pudo retirar el archivo anterior del almacenamiento.')
    }
  }
}
