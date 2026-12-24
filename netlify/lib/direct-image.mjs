import { lookup } from 'node:dns/promises'
import { get } from 'node:https'
import { BlockList, isIP } from 'node:net'
import { directImageUrl } from '../../src/imageLink.js'

const maxBytes = 3 * 1024 * 1024
const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const blocked = new BlockList()
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
]) blocked.addSubnet(address, prefix)
for (const [address, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) {
  blocked.addSubnet(address, prefix, 'ipv6')
}
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')

export function publicAddress({ address, family }) {
  if (family === 4) return isIP(address) === 4 && !blocked.check(address)
  return family === 6 && isIP(address) === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6')
}

async function openImage(url, signal) {
  const { hostname } = new URL(url)
  if (isIP(hostname) || hostname.endsWith('.') || hostname.endsWith('.localhost')) throw new Error('Dirección no válida')
  const addresses = await lookup(hostname, { all: true })
  if (!addresses.length || !addresses.every(publicAddress)) throw new Error('Dirección no pública')
  // Pin the checked DNS answers to the actual HTTPS connection, including after redirects.
  const address = addresses.find(entry => entry.family === 4) || addresses[0]
  return new Promise((resolve, reject) => {
    const request = get(url, {
      agent: false, signal, family: address.family,
      lookup: (_host, options, callback) => options.all ? callback(null, [address]) : callback(null, address.address, address.family),
      headers: { Accept: imageTypes.join(', '), 'User-Agent': 'LuisFSeriesPlus/1.0' },
    }, resolve)
    request.on('error', reject)
  })
}

export async function downloadDirectImage(value) {
  let url = directImageUrl(value)
  const signal = AbortSignal.timeout(16000)
  for (let attempt = 0; url && attempt < 4; attempt++) {
    const response = await openImage(url, signal)
    if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
      response.destroy()
      if (!response.headers.location) return null
      url = directImageUrl(new URL(response.headers.location, url).href)
      continue
    }
    const mime = response.headers['content-type']?.split(';')[0].trim().toLowerCase()
    if (response.statusCode !== 200 || !imageTypes.includes(mime) || Number(response.headers['content-length'] || 0) > maxBytes) {
      response.destroy()
      return null
    }
    const chunks = []
    let size = 0
    for await (const chunk of response) {
      size += chunk.length
      if (size > maxBytes) { response.destroy(); return null }
      chunks.push(chunk)
    }
    if (!size) return null
    return new Response(Buffer.concat(chunks, size), { headers: { 'Content-Type': mime, 'Cache-Control': 'no-store' } })
  }
  return null
}
