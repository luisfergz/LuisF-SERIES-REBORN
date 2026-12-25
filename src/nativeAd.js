import { frameOrigin, hasFrameOrigin, nativeKey, nativeScript, publisherOrigin } from './adsterra'

if (hasFrameOrigin && location.origin === frameOrigin && window.parent !== window && nativeScript) {
  const container = document.getElementById('native-unit')
  container.id = 'container-' + nativeKey
  new ResizeObserver(() => {
    const height = Math.ceil(container.getBoundingClientRect().height)
    parent.postMessage({ type: 'native-ad-height', height }, publisherOrigin)
  }).observe(container)
  const script = document.createElement('script')
  script.async = true
  script.fetchPriority = 'high'
  script.dataset.cfasync = 'false'
  script.onerror = () => parent.postMessage({ type: 'ad-script-error' }, publisherOrigin)
  script.src = nativeScript
  container.before(script)
}
