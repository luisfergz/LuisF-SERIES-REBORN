import { useId, useState } from 'react'
import { ClipboardPaste, ExternalLink, Link2, Search } from 'lucide-react'
import { artworkTypes } from '../imgbb'

export function requestedSeason(label = '') {
  if (/^especiales?\b/i.test(label.trim())) return '0'
  const match = /^(?:temporada|season)\s+0*(\d+)(?:\s*\([^)]*\))?$/i.exec(label.trim())
  return match ? String(Number(match[1])) : ''
}

export const seasonLabel = number => Number(number) === 0 ? 'Especiales (temporada 0)' : `Temporada ${number}`

export function googleImageSearch(title, kind, type, seasonName = '', season = requestedSeason(seasonName)) {
  const detail = kind === 'backdrop' ? 'wallpaper fondo' : kind === 'season' && type === 'serie' ?
    `${season === '' ? seasonName || 'temporada' : seasonLabel(season)} carátula DVD` : 'portada poster'
  const url = new URL('https://www.google.com/search')
  url.searchParams.set('tbm', 'isch')
  url.searchParams.set('q', `${title.trim()} ${detail}`)
  return url.href
}

export function GoogleImageLink({ href, onClick }) {
  if (!href) return <button type="button" className="editor-upload-button" disabled><Search size={16}/> Buscar en Google Imágenes</button>
  return <a className="editor-upload-button" href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}><Search size={16}/> Buscar en Google Imágenes <ExternalLink size={13}/></a>
}

export function GoogleImagePaste({ onUpload, onImportUrl, disabled = false }) {
  const [pasteError, setPasteError] = useState('')
  const [url, setUrl] = useState('')
  const inputId = useId()
  function pasteImage(event) {
    event.preventDefault()
    const file = Array.from(event.clipboardData.files).find(entry => artworkTypes.split(',').includes(entry.type))
    const text = event.clipboardData.getData('text/plain') || event.clipboardData.getData('text/uri-list')
    if (file) {
      setPasteError('')
      onUpload(file)
    } else if (text.trim()) {
      setUrl(text.trim())
      setPasteError('')
    } else {
      setPasteError('Copia la imagen o su dirección directa, o selecciónala con Subir imagen.')
    }
  }
  function importUrl() {
    if (!url.trim() || disabled) return
    setPasteError('')
    onImportUrl(url.trim())
  }
  return <div className="google-image-paste" role="group" aria-label="Pegar imagen copiada">
    <label htmlFor={inputId} className="google-image-paste-label"><ClipboardPaste size={18}/> Pegar imagen o enlace de imagen</label>
    <div className="google-image-url-row">
      <input id={inputId} type="text" inputMode="url" aria-label="Enlace directo de la imagen" placeholder="https://..." value={url} disabled={disabled}
        onChange={event => { setUrl(event.target.value); setPasteError('') }} onPaste={pasteImage} onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); importUrl() }
        }}/>
      <button type="button" className="editor-upload-button" disabled={disabled || !url.trim()} onClick={importUrl}><Link2 size={16}/> Importar enlace</button>
    </div>
    <p className="editor-hint">Copia la dirección de la imagen y pégala aquí, o pega directamente la imagen con Ctrl + V.</p>
    {pasteError && <p className="editor-error" role="alert">{pasteError}</p>}
  </div>
}
