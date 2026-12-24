import { Check } from 'lucide-react'

function artworkLanguage(language) {
  if (!language || language === '00') return 'Sin idioma'
  try { return new Intl.DisplayNames(['es'], { type: 'language' }).of(language === 'cz' ? 'cs' : language) }
  catch { return language }
}

export default function ArtworkVariantGrid({ images, label, kind, selectedUrl, onSelect }) {
  return <div className={`metadata-variant-grid ${kind === 'backdrop' ? 'landscape' : ''}`}>
    {images.map((image, index) => {
      const active = image.url === selectedUrl
      const language = image.credit?.provider === 'Fanart.tv' ? artworkLanguage(image.language) : image.credit?.provider || artworkLanguage(image.language)
      return <button type="button" key={image.url} className={`metadata-variant-card ${active ? 'selected' : ''}`}
        aria-label={`Opción ${index + 1}, ${language}`} aria-pressed={active} onClick={() => onSelect(image.url)}>
        <img src={image.preview} alt={`Opción ${index + 1} de ${label.toLowerCase()}`} loading="lazy" decoding="async"
          onError={event => { if (!event.currentTarget.src.endsWith('/canal.jpg')) event.currentTarget.src = '/canal.jpg' }}/>
        <span>{language}{active && <Check size={16} aria-hidden="true"/>}</span>
      </button>
    })}
  </div>
}
