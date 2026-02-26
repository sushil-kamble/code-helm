import { useState } from 'react';

type Segment =
  | {
      type: 'text';
      content: string;
    }
  | {
      type: 'code';
      language: string;
      content: string;
    };

const CODE_BLOCK_PATTERN = /```([a-zA-Z0-9_-]+)?\n([\s\S]*?)```/g;

function parseMessage(content: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;

  for (const match of content.matchAll(CODE_BLOCK_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      segments.push({
        type: 'text',
        content: content.slice(cursor, index),
      });
    }

    segments.push({
      type: 'code',
      language: (match[1] ?? 'text').trim() || 'text',
      content: (match[2] ?? '').replace(/\n$/, ''),
    });

    cursor = index + match[0].length;
  }

  if (cursor < content.length) {
    segments.push({
      type: 'text',
      content: content.slice(cursor),
    });
  }

  if (segments.length === 0) {
    return [{ type: 'text', content }];
  }

  return segments;
}

export const MarkdownMessage = ({ content }: { content: string }) => {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const segments = parseMessage(content);

  const copyToClipboard = async (value: string, index: number) => {
    await navigator.clipboard.writeText(value);
    setCopiedIndex(index);
    window.setTimeout(() => setCopiedIndex(null), 1200);
  };

  return (
    <div className="markdown-message">
      {segments.map((segment, index) => {
        if (segment.type === 'text') {
          return (
            <p key={`text-${index}`} className="message-text">
              {segment.content}
            </p>
          );
        }

        return (
          <div key={`code-${index}`} className="message-code-block">
            <div className="message-code-header">
              <span>{segment.language}</span>
              <button type="button" onClick={() => void copyToClipboard(segment.content, index)}>
                {copiedIndex === index ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre>
              <code>{segment.content}</code>
            </pre>
          </div>
        );
      })}
    </div>
  );
};
