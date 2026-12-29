import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, ExternalLink, FileText, RotateCcw } from 'lucide-react';
import type { ChatMessage } from '../types';
import { ViquisLogo } from './ViquisLogo';

interface ChatFeedProps {
  messages: ChatMessage[];
  onRetry: (messageText: string) => void;
}

export function ChatFeed({ messages, onRetry }: ChatFeedProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="w-full max-w-[740px] mx-auto px-4 pt-4 pb-6 space-y-6">
      {messages.map((msg, index) => {
        if (msg.role === 'user') {
          return (
            <div key={msg.id} className="flex flex-col items-end gap-2 animate-viquis-in">
              {msg.attachmentPreviews && msg.attachmentPreviews.length > 0 && (
                <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
                  {msg.attachmentPreviews.map((att, i) =>
                    att.isImage ? (
                      <img
                        key={i}
                        src={att.previewUrl}
                        alt={att.name}
                        referrerPolicy="no-referrer"
                        className="w-28 h-28 object-cover rounded-2xl border border-[#2C2C30]"
                      />
                    ) : (
                      <div
                        key={i}
                        className="flex items-center gap-2 rounded-xl bg-[#18181B] border border-[#2C2C30] px-3 py-2 text-xs text-[#D1D1D6]"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                        <span className="truncate max-w-[160px]">{att.name}</span>
                      </div>
                    ),
                  )}
                </div>
              )}
              {(!msg.attachmentPreviews || msg.attachmentPreviews.length === 0) &&
                msg.attachmentNames &&
                msg.attachmentNames.length > 0 && (
                  <div className="flex flex-wrap justify-end gap-1.5 max-w-[85%]">
                    {msg.attachmentNames.map((name, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-1.5 rounded-xl bg-[#18181B] border border-[#2C2C30] px-2.5 py-1.5 text-xs text-[#A1A1AA]"
                      >
                        <FileText className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[160px]">{name}</span>
                      </div>
                    ))}
                  </div>
                )}
              {msg.text && (
                <div className="max-w-[85%] rounded-3xl rounded-tr-lg bg-[#1C1C1F] border border-[#2D2D32] px-4 py-3 text-[15px] leading-relaxed text-white whitespace-pre-wrap break-words">
                  {msg.text}
                </div>
              )}
            </div>
          );
        }

        const prevUserText = messages
          .slice(0, index)
          .reverse()
          .find((m) => m.role === 'user')?.text;

        return (
          <div key={msg.id} className="flex items-start gap-3 animate-viquis-in">
            <div className="w-8 h-8 rounded-full bg-[#141416] border border-[#2A2A2D] flex items-center justify-center shrink-0 mt-0.5">
              <ViquisLogo size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-semibold text-[#D1D1D6]">Viquis</span>
              </div>

              {msg.error ? (
                <div className="rounded-2xl bg-[#2A1414] border border-[#6E2C2C] px-4 py-3 text-sm text-[#FCA5A5] space-y-2.5">
                  <p>{msg.text}</p>
                  {prevUserText && (
                    <button
                      type="button"
                      onClick={() => onRetry(prevUserText)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#3A1C1C] border border-[#7F3636] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4A2424] transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reintentar
                    </button>
                  )}
                </div>
              ) : msg.text ? (
                <div className="viquis-prose">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 py-2" aria-label="Viquis está respondiendo">
                  <span className="w-2 h-2 rounded-full bg-[#8E8E93] animate-bounce [animation-delay:-0.25s]" />
                  <span className="w-2 h-2 rounded-full bg-[#8E8E93] animate-bounce [animation-delay:-0.12s]" />
                  <span className="w-2 h-2 rounded-full bg-[#8E8E93] animate-bounce" />
                </div>
              )}

              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-[#1E1E22] flex flex-wrap gap-2">
                  {msg.sources.map((src, i) => {
                    let hostname = src.url;
                    try {
                      hostname = new URL(src.url).hostname.replace(/^www\./, '');
                    } catch {
                      // keep raw url
                    }
                    return (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[#93C5FD] hover:text-[#BFDBFE] bg-[#141418] border border-[#26262E] rounded-full px-3 py-1 transition-colors max-w-[240px]"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title || hostname}</span>
                      </a>
                    );
                  })}
                </div>
              )}

              {!msg.streaming && !msg.error && msg.text && (
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.text)}
                    className="inline-flex items-center gap-1 text-xs text-[#8E8E93] hover:text-white px-2 py-1 rounded-lg hover:bg-[#1A1A1D] transition-colors"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
