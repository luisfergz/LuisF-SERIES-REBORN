import { useRef, useState } from 'react'
import { Camera, UserRound, X } from 'lucide-react'
import { photoLink, photoTypes, preparePhoto } from '../profilePhoto'

export function UserAvatar({ src, small = false }) {
  const [failed, setFailed] = useState('')
  if (src && failed !== src) return <img src={src} className={small ? 'account-avatar' : 'profile-avatar'}
    alt="Foto de perfil" referrerPolicy="no-referrer" onError={() => setFailed(src)}/>
  return small ? <UserRound size={18}/> : <span className="profile-avatar-fallback"><UserRound size={34}/></span>
}

export default function ProfilePhoto({ value, onChange, processing, onProcessing, disabled }) {
  const input = useRef(null)
  const [error, setError] = useState('')
  const external = !value.startsWith('data:') && !value.startsWith('blob:')
  const src = external ? photoLink(value) : value

  async function selectFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    onProcessing(true)
    setError('')
    try { onChange(await preparePhoto(file)) }
    catch (failure) { setError(failure.message || 'No se pudo preparar la imagen.') }
    finally { onProcessing(false) }
  }

  return <fieldset className="photo-picker" disabled={disabled || processing}>
    <legend>Foto de perfil <span>(opcional)</span></legend>
    <div className="photo-picker-row">
      <UserAvatar src={src}/>
      <div>
        <input type="file" hidden ref={input} accept={photoTypes} aria-label="Archivo de foto de perfil" onChange={selectFile}/>
        <button className="secondary-button" type="button" onClick={() => input.current?.click()}>
          <Camera size={17}/>{processing ? 'Preparando foto…' : src ? 'Cambiar foto' : 'Subir foto desde el PC'}
        </button>
        {value && <button type="button" className="remove-photo" onClick={() => { setError(''); onChange('') }}><X size={14}/> Quitar foto</button>}
        <p>JPG, PNG, WebP o AVIF · Hasta 10 MB</p>
      </div>
    </div>
    <details open={Boolean(external && value)}>
      <summary>Usar un enlace de imagen</summary>
      <label>Enlace HTTPS de la foto<input type="url" value={external ? value : ''} placeholder="https://..."
        onChange={event => { setError(''); onChange(event.target.value) }}/></label>
    </details>
    {error && <p role="alert" className="notice">{error}</p>}
  </fieldset>
}
