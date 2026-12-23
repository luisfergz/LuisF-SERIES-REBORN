const idPattern = /^[A-Za-z0-9]{2,32}$/

export function imgbbAlbumUrl(value) {
  try {
    const url = new URL(value)
    const host = url.hostname
    const id = url.pathname.match(/^\/album\/([A-Za-z0-9]+)\/?$/)?.[1]
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        (host === 'ibb.co' || host === 'imgbb.com' || host.endsWith('.imgbb.com')) && idPattern.test(id || '')) {
      return `https://ibb.co/album/${id}`
    }
  } catch { /* Invalid link */ }
  return ''
}

export function imgbbViewerUrl(value) {
  try {
    const url = new URL(value)
    const id = url.pathname.match(/^\/([A-Za-z0-9]+)\/?$/)?.[1]
    if (url.protocol === 'https:' && url.hostname === 'ibb.co' && !url.username && !url.password && !url.port && idPattern.test(id || '')) {
      return `https://ibb.co/${id}`
    }
  } catch { /* Invalid link */ }
  return ''
}
