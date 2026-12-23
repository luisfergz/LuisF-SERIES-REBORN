import { lazy, Suspense } from 'react'

const MarkdownRenderer = lazy(() => import('./MarkdownRenderer'))

export default function MarkdownContent({ text, className = '' }) {
  return <div className={`markdown-content ${className}`}>
    <Suspense fallback={<p>{text || ''}</p>}><MarkdownRenderer text={text}/></Suspense>
  </div>
}
