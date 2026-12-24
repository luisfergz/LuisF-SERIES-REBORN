import { useState } from 'react'
import { ClipboardPaste, ExternalLink, Search } from 'lucide-react'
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

export function GoogleImagePaste({ onUpload }) {
  const [pasteError, setPasteError] = useState('')
  function pasteImage(event) {
    event.preventDefault()
    const file = Array.from(event.clipboardData.files).find(entry => artworkTypes.split(',').includes(entry.type))
    if (file) {
      setPasteError('')
      onUpload(file)
    } else setPasteError('Copia el archivo de imagen o selecciónalo con Subir imagen.')
  }
  return <>
    <div className="google-image-paste" tabIndex={0} role="group" aria-label="Pegar imagen copiada" onPaste={pasteImage}>
      <ClipboardPaste size={18}/><span>Copia la imagen, haz clic aquí y presiona Ctrl + V.</span>
    </div>
    {pasteError && <p className="editor-error" role="alert">{pasteError}</p>}
  </>
}
