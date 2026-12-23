import optimizedArtwork from './data/optimized-artwork.json'

export function artworkUrl(src) {
  return optimizedArtwork[src] || src || '/canal.jpg'
}
