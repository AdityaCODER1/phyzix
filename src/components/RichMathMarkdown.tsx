import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import 'katex/dist/katex.min.css';

/**
 * Converts standard LaTeX delimiters (\[...\] -> $$...$$ and \(...\) -> $...$)
 * while preserving fenced code blocks and inline backtick code spans untouched.
 */
export function normalizeLatexDelimiters(input: string): string {
  if (!input) return '';

  // Split by fenced code blocks (```...```) and inline code spans (`...`)
  const codeSegments = input.split(/(```[\s\S]*?```|`[^`\n]+`)/g);

  return codeSegments
    .map((segment, idx) => {
      // Odd indices are captured code segments; leave untouched
      if (idx % 2 === 1) {
        return segment;
      }

      // Normalize display math \[ ... \] -> $$...$$
      let transformed = segment.replace(
        /\\\[([\s\S]*?)\\\]/g,
        (_match, inner: string) => `\n$$\n${inner.trim()}\n$$\n`,
      );

      // Normalize inline math \( ... \) -> $...$
      transformed = transformed.replace(
        /\\\(([\s\S]*?)\\\)/g,
        (_match, inner: string) => `$${inner.trim()}$`,
      );

      return transformed;
    })
    .join('');
}

export interface RichMathMarkdownProps {
  content: string;
  className?: string;
}

export function RichMathMarkdown({
  content,
  className,
}: RichMathMarkdownProps) {
  const normalized = normalizeLatexDelimiters(content);
  const wrapperClass = className
    ? `rich-markdown ${className}`
    : 'rich-markdown';

  return (
    <div className={wrapperClass}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
