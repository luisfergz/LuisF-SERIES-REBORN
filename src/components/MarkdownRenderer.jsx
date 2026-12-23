import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export default function MarkdownRenderer({ text }) {
  return <ReactMarkdown
    remarkPlugins={[remarkGfm]}
    skipHtml
    components={{
      a: ({ node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
      img: ({ node, ...props }) => <img {...props} loading="lazy" decoding="async" />,
    }}
  >{text || ''}</ReactMarkdown>
}
