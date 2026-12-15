import ReactMarkdown from 'react-markdown'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'

/**
 * 요소별 스타일
 * @tailwindcss/typography 플러그인이 없어 `prose` 클래스가 동작하지 않고,
 * Tailwind 기본 초기화(preflight) 때문에 제목 크기·목록 기호·단락 간격이 모두 사라진다.
 * 그래서 마크다운 요소마다 스타일을 직접 지정한다.
 */
const elementStyles = {
  h1: 'text-xl font-bold text-gray-900 mt-5 mb-3 first:mt-0',
  h2: 'text-lg font-bold text-gray-800 mt-5 mb-2 pb-1 border-b border-gray-100 first:mt-0',
  h3: 'text-base font-semibold text-gray-800 mt-4 mb-2 first:mt-0',
  h4: 'font-semibold text-gray-700 mt-3 mb-1 first:mt-0',
  p: 'my-2 leading-relaxed',
  ul: 'list-disc pl-5 my-2 space-y-1.5',
  ol: 'list-decimal pl-5 my-2 space-y-1.5',
  // 항목 사이에 빈 줄이 있으면 li 안에 p 가 생기므로 그 여백은 줄인다
  li: 'leading-relaxed [&>p]:my-0',
  blockquote: 'border-l-4 border-gray-200 pl-3 my-3 text-gray-600',
  hr: 'my-4 border-gray-200',
  a: 'text-sky-600 hover:underline',
  table: 'my-3 border-collapse text-sm',
  th: 'border border-gray-200 bg-gray-50 px-2 py-1 text-left font-semibold',
  td: 'border border-gray-200 px-2 py-1',
}

/** 요소 이름과 스타일로 react-markdown 용 컴포넌트를 만든다 */
const styled = (Tag, className) =>
  // eslint-disable-next-line no-unused-vars
  function StyledElement({ node, ...props }) {
    return <Tag {...props} className={className} />
  }

const styledComponents = Object.fromEntries(
  Object.entries(elementStyles).map(([tag, className]) => [tag, styled(tag, className)])
)

/**
 * Markdown 뷰어 컴포넌트
 * @param {string} content - Markdown 콘텐츠
 */
export default function MarkdownViewer({ content = '' }) {
  return (
    <div className="prose prose-base max-w-none">
      <ReactMarkdown
        components={{
          ...styledComponents,
          code({ node, inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '')
            return !inline && match ? (
              <SyntaxHighlighter
                style={oneDark}
                language={match[1]}
                PreTag="div"
                {...props}
              >
                {String(children).replace(/\n$/, '')}
              </SyntaxHighlighter>
            ) : (
              <code className={className} {...props}>
                {children}
              </code>
            )
          },
          img({ node, ...props }) {
            return (
              <img
                {...props}
                className="max-w-full h-auto rounded-lg shadow-md my-4"
                alt={props.alt || '이미지'}
              />
            )
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
