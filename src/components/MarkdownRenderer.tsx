import React, { useState } from 'react';
import { Check, Copy, Download, Eye } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  onPreviewHtml?: (code: string) => void;
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[([^\]]+)\]\((https?:\/\/[^)]+)\)|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 font-mono text-[13px] text-emerald-700 dark:text-emerald-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[') && match[2] && match[3]) {
      nodes.push(
        <a
          key={keyIdx++}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-600 dark:text-emerald-400 underline underline-offset-2 hover:opacity-80"
        >
          {match[2]}
        </a>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={keyIdx++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

const CodeBlock: React.FC<{
  lang: string;
  code: string;
  onPreviewHtml?: (code: string) => void;
}> = ({ lang, code, onPreviewHtml }) => {
  const [copied, setCopied] = useState(false);

  const isHtml =
    lang.toLowerCase() === 'html' ||
    code.trimStart().toLowerCase().startsWith('<!doctype html') ||
    code.trimStart().toLowerCase().startsWith('<html');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([code], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ta-pro-ai-project-${Date.now()}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="my-3 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-950 text-slate-100">
      <div className="px-3.5 py-2 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono text-slate-400 lowercase">
          {lang || 'code'}
        </span>
        <div className="flex items-center gap-1.5">
          {isHtml && onPreviewHtml && (
            <>
              <button
                type="button"
                onClick={() => onPreviewHtml(code)}
                className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview HTML
              </button>
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="h-7 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="h-7 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  onPreviewHtml,
}) => {
  // Split fenced code blocks first
  const blocks: Array<{ type: 'text' | 'code'; lang?: string; body: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = fenceRegex.exec(content)) !== null) {
    if (m.index > last) {
      blocks.push({ type: 'text', body: content.slice(last, m.index) });
    }
    blocks.push({ type: 'code', lang: m[1] || 'text', body: m[2] });
    last = fenceRegex.lastIndex;
  }
  if (last < content.length) {
    blocks.push({ type: 'text', body: content.slice(last) });
  }

  return (
    <div className="space-y-2.5 text-[15px] leading-7 text-slate-800 dark:text-slate-100">
      {blocks.map((blk, idx) => {
        if (blk.type === 'code') {
          return (
            <CodeBlock
              key={idx}
              lang={blk.lang || 'code'}
              code={blk.body}
              onPreviewHtml={onPreviewHtml}
            />
          );
        }

        const lines = blk.body.split('\n');
        const elements: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i];
          const trimmed = line.trim();

          if (!trimmed) {
            i++;
            continue;
          }

          // Markdown table detection
          if (
            trimmed.startsWith('|') &&
            i + 1 < lines.length &&
            lines[i + 1].trim().startsWith('|') &&
            lines[i + 1].includes('-')
          ) {
            const parseRow = (r: string) =>
              r
                .trim()
                .replace(/^\|/, '')
                .replace(/\|$/, '')
                .split('|')
                .map((cell) => cell.trim());

            const headers = parseRow(line);
            i += 2;
            const rows: string[][] = [];
            while (i < lines.length && lines[i].trim().startsWith('|')) {
              rows.push(parseRow(lines[i]));
              i++;
            }
            elements.push(
              <div
                key={`tbl-${i}`}
                className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700"
              >
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800/80">
                    <tr>
                      {headers.map((h, hi) => (
                        <th
                          key={hi}
                          className="px-3 py-2 font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-700"
                        >
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {rows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-2 text-slate-700 dark:text-slate-300">
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            continue;
          }

          // Headings
          if (trimmed.startsWith('### ')) {
            elements.push(
              <h3 key={`h3-${i}`} className="text-base font-bold text-slate-900 dark:text-white pt-2">
                {renderInline(trimmed.slice(4))}
              </h3>
            );
            i++;
            continue;
          }
          if (trimmed.startsWith('## ')) {
            elements.push(
              <h2 key={`h2-${i}`} className="text-lg font-bold text-slate-900 dark:text-white pt-2">
                {renderInline(trimmed.slice(3))}
              </h2>
            );
            i++;
            continue;
          }
          if (trimmed.startsWith('# ')) {
            elements.push(
              <h1 key={`h1-${i}`} className="text-xl font-bold text-slate-900 dark:text-white pt-2">
                {renderInline(trimmed.slice(2))}
              </h1>
            );
            i++;
            continue;
          }

          // Bullet lists
          if (/^[-*•]\s+/.test(trimmed)) {
            const items: string[] = [];
            while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
              items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
              i++;
            }
            elements.push(
              <ul key={`ul-${i}`} className="list-disc pl-5 space-y-1">
                {items.map((it, ii) => (
                  <li key={ii}>{renderInline(it)}</li>
                ))}
              </ul>
            );
            continue;
          }

          // Numbered lists
          if (/^\d+\.\s+/.test(trimmed)) {
            const items: string[] = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
              items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
              i++;
            }
            elements.push(
              <ol key={`ol-${i}`} className="list-decimal pl-5 space-y-1">
                {items.map((it, ii) => (
                  <li key={ii}>{renderInline(it)}</li>
                ))}
              </ol>
            );
            continue;
          }

          // Math display block $$ ... $$
          if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
            elements.push(
              <div
                key={`math-${i}`}
                className="my-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 font-mono text-sm text-center overflow-x-auto"
              >
                {trimmed.slice(2, -2).trim()}
              </div>
            );
            i++;
            continue;
          }

          const hasUrdu = /[\u0600-\u06FF]/.test(trimmed);
          elements.push(
            <p
              key={`p-${i}`}
              dir={hasUrdu ? 'auto' : undefined}
              className={hasUrdu ? 'font-urdu leading-loose' : undefined}
            >
              {renderInline(trimmed)}
            </p>
          );
          i++;
        }

        return <React.Fragment key={idx}>{elements}</React.Fragment>;
      })}
    </div>
  );
};
