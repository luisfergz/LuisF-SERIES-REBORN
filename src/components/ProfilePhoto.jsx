import { useRef, useState } from 'react'
import { Camera, Crop, UserRound, X } from 'lucide-react'
import { photoLink, photoTypes } from '../profilePhoto'
import ProfilePhotoCrop from './ProfilePhotoCrop'

export function UserAvatar({ src, small = false }) {
  const [failed, setFailed] = useState('')
  if (src && failed !== src) return <img src={src} className={small ? 'account-avatar' : 'profile-avatar'}
    alt="Foto de perfil" referrerPolicy="no-referrer" onError={() => setFailed(src)}/>
  return small ? <UserRound size={18}/> : <span className="profile-avatar-fallback"><UserRound size={34}/></span>
}

export default function ProfilePhoto({ value, onChange, processing, onProcessing, disabled }) {
  const input = useRef(null)
  const [editor, setEditor] = useState(null)
  const [lastCrop, setLastCrop] = useState(null)
  const external = !value.startsWith('data:') && !value.startsWith('blob:')
  const src = external ? photoLink(value) : value

  function editPhoto(source, initialView) {
    setEditor({ source, initialView })
    onProcessing(true)
  }

  function closeEditor() {
    setEditor(null)
    onProcessing(false)
  }

  function selectFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) editPhoto(file)
  }

  function changeValue(next) {
    setLastCrop(null)
    onChange(next)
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
        {value && <div className="photo-picker-actions">
          {src && <button type="button" onClick={() => lastCrop?.result === value
            ? editPhoto(lastCrop.source, lastCrop.view) : editPhoto(src)}><Crop size={14}/> Ajustar foto</button>}
          <button type="button" className="remove-photo" onClick={() => changeValue('')}><X size={14}/> Quitar foto</button>
        </div>}
        <p>JPG, PNG, WebP o AVIF · Hasta 10 MB</p>
      </div>
    </div>
    <details open={Boolean(external && value)}>
      <summary>Usar un enlace de imagen</summary>
      <label>Enlace HTTPS de la foto<input type="url" value={external ? value : ''} placeholder="https://..."
        onChange={event => changeValue(event.target.value)}/></label>
    </details>
    {editor && <ProfilePhotoCrop source={editor.source} initialView={editor.initialView} onCancel={closeEditor}
      onApply={(result, view) => {
        setLastCrop({ source: editor.source, view, result })
        onChange(result)
        closeEditor()
      }}/>}
  </fieldset>
}
