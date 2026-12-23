export function artworkSourceUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return ''
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) return ''
    url.search = ''
    if (url.hostname === 'static.tvmaze.com' &&
        /^\/uploads\/images\/(?:original_untouched|medium_portrait)\/\d+\/\d+\.(?:jpg|jpeg|png|webp)$/i.test(url.pathname)) return url.href
    if (url.hostname === 'upload.wikimedia.org' && url.pathname.startsWith('/wikipedia/commons/')) return url.href
    if (url.hostname === 'assets.fanart.tv' &&
        /^\/(?:fanart|preview|bigpreview)\/(?:[\w-]+\/\d+\/[\w-]+\/)?[\w.%+-]+\.(?:jpg|jpeg|png|webp)$/i.test(url.pathname)) return url.href
  } catch {}
  return ''
}

export function importedCredit(value, originUrl) {
  if (!value || typeof value !== 'object' || !artworkSourceUrl(originUrl)) return null
  try {
    const source = new URL(value.sourceUrl)
    const license = value.licenseUrl ? new URL(value.licenseUrl) : null
    const host = new URL(originUrl).hostname
    const provider = { 'static.tvmaze.com': 'TVmaze', 'upload.wikimedia.org': 'Wikimedia Commons', 'assets.fanart.tv': 'Fanart.tv' }[host]
    const sourceHost = { 'TVmaze': 'www.tvmaze.com', 'Wikimedia Commons': 'commons.wikimedia.org', 'Fanart.tv': 'assets.fanart.tv' }[provider]
    if (value.provider !== provider || source.protocol !== 'https:' || source.username || source.password ||
        source.hostname !== sourceHost) return null
    if (license && (license.protocol !== 'https:' || license.hostname !== 'creativecommons.org')) return null
    if (typeof value.licenseName !== 'string' || !value.licenseName.trim()) return null
    if (provider === 'TVmaze' && (value.licenseName !== 'CC BY-SA 4.0' || license?.href !== 'https://creativecommons.org/licenses/by-sa/4.0/')) return null
    if (provider === 'Fanart.tv' && (!artworkSourceUrl(originUrl).startsWith('https://assets.fanart.tv/fanart/') || artworkSourceUrl(source.href) !== artworkSourceUrl(originUrl) ||
        value.licenseName !== 'Derechos de sus titulares' || license)) return null
    return {
      provider,
      sourceUrl: source.href,
      title: String(value.title || '').slice(0, 250),
      author: String(value.author || '').slice(0, 350),
      licenseName: value.licenseName.trim().slice(0, 100),
      licenseUrl: license?.href || '',
    }
  } catch {
    return null
  }
}
