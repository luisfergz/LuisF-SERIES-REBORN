export function directImageUrl(value) {
  if (typeof value !== 'string' || value.length > 8192) return ''
  try {
    let url = new URL(value.trim())
    if (/^(?:www\.|images\.)?google\.(?:com|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/i.test(url.hostname) && url.pathname === '/imgres') {
      url = new URL(url.searchParams.get('imgurl') || '')
    }
    if (url.protocol === 'http:') url.protocol = 'https:'
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname.includes('.')) return ''
    url.hash = ''
    return url.href
  } catch { return '' }
}
