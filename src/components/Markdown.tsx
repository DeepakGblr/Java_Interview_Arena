import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'

/** Renders AI/curated Markdown safely: no raw HTML is allowed (react-markdown escapes it by default). */
export function Markdown({ children, className = '' }: { children: string; className?: string }) {
  return (
    <div className={`prose-arena ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        components={{ a: ({ href, children: c }) => <a href={href} target="_blank" rel="noreferrer noopener">{c}</a> }}>
        {children}
      </ReactMarkdown>
    </div>
  )
}

export function CodeBlock({ code, lang = 'java' }: { code: string; lang?: string }) {
  return <Markdown>{'```' + lang + '\n' + code + '\n```'}</Markdown>
}
