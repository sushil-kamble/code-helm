import { useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type CodeProps = {
  className?: string;
  children?: ReactNode;
};

const getCodeLanguage = (className?: string): string => {
  if (!className) return 'text';
  const match = /language-([a-zA-Z0-9_-]+)/.exec(className);
  return match?.[1] ?? 'text';
};

const toCodeString = (children: ReactNode): string => {
  return String(children ?? '').replace(/\n$/, '');
};

export const MarkdownMessage = ({ content }: { content: string }) => {
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const copyToClipboard = async (value: string, codeId: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedCodeId(codeId);
    window.setTimeout(() => setCopiedCodeId(null), 1200);
  };

  return (
    <div className="markdown-message">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          code: ({ className, children, ...props }: CodeProps & { inline?: boolean }) => {
            const rawCode = toCodeString(children);
            const language = getCodeLanguage(className);
            const codeId = `${language}-${rawCode.length}-${rawCode.slice(0, 24)}`;
            const isInline = Boolean(props.inline) || (!className && !rawCode.includes('\n'));

            if (isInline) {
              return <code className="inline-code">{children}</code>;
            }

            return (
              <div className="message-code-block">
                <div className="message-code-header">
                  <span>{language}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void copyToClipboard(rawCode, codeId);
                    }}
                  >
                    {copiedCodeId === codeId ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre>
                  <code>{rawCode}</code>
                </pre>
              </div>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
