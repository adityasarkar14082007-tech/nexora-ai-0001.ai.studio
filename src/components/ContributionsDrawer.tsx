import { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import type { ModelContribution, SynthesisMeta } from '../types.ts';
import { MarkdownContent } from './MarkdownContent.tsx';

function statusLabel(status: ModelContribution['status']): string {
  switch (status) {
    case 'ok':
      return 'Responded';
    case 'rate_limited':
      return 'Quota limit';
    case 'timeout':
      return 'Timed out';
    case 'unconfigured':
      return 'Not connected';
    default:
      return 'Failed';
  }
}

function isSafeUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

interface ContributionsDrawerProps {
  contributions?: ModelContribution[] | null;
  synthesisMeta?: SynthesisMeta | null;
}

export function ContributionsDrawer({
  contributions,
  synthesisMeta,
}: ContributionsDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeSlot, setActiveSlot] = useState<string | null>(null);

  if (!contributions || contributions.length === 0) return null;

  const succeeded = contributions.filter((c) => c.status === 'ok').length;
  const selected =
    contributions.find((c) => c.slotId === activeSlot) ??
    contributions.find((c) => c.status === 'ok') ??
    contributions[0];

  return (
    <div className="mt-4 border-t border-neutral-200 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-950 transition-colors whitespace-nowrap shrink-0"
          aria-expanded={expanded}
        >
          <span>View AI Contributions</span>
          <span className="text-neutral-400 tabular-nums">
            ({succeeded}/{contributions.length})
          </span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {synthesisMeta && synthesisMeta.managerProvider !== 'none' && (
          <span className="text-xs text-neutral-500">
            Combined by {synthesisMeta.managerProvider === 'gemini' ? 'Gemini' : 'Groq'} ·{' '}
            <span className="font-mono text-[11px]">{synthesisMeta.managerModel}</span>
          </span>
        )}
      </div>

      {synthesisMeta &&
        (synthesisMeta.disagreements.length > 0 ||
          synthesisMeta.uncertainties.length > 0 ||
          synthesisMeta.unsupportedClaims.length > 0) && (
          <div className="mt-3 space-y-2.5 rounded-lg border border-neutral-200 bg-neutral-50 p-3.5 text-xs leading-relaxed text-neutral-700">
            {synthesisMeta.disagreements.length > 0 && (
              <div>
                <div className="font-semibold text-neutral-900">Disagreements noticed</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {synthesisMeta.disagreements.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {synthesisMeta.uncertainties.length > 0 && (
              <div>
                <div className="font-semibold text-neutral-900">Uncertainty notes</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {synthesisMeta.uncertainties.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {synthesisMeta.unsupportedClaims.length > 0 && (
              <div>
                <div className="font-semibold text-neutral-900">Claims to verify</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {synthesisMeta.unsupportedClaims.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

      {synthesisMeta && synthesisMeta.sources.length > 0 && (
        <div className="mt-3 text-xs text-neutral-600">
          <div className="font-medium text-neutral-900 mb-1">Sources</div>
          <ul className="space-y-1">
            {synthesisMeta.sources.filter(isSafeUrl).map((url) => (
              <li key={url} className="truncate">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-950 hover:decoration-neutral-900"
                >
                  <span className="truncate max-w-[340px] sm:max-w-[520px]">{url}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {expanded && (
        <div className="mt-3 rounded-lg border border-neutral-200 bg-white overflow-hidden">
          <div
            role="tablist"
            aria-label="Individual AI model responses"
            className="flex overflow-x-auto border-b border-neutral-200 bg-neutral-50"
          >
            {contributions.map((c) => {
              const isSelected = selected?.slotId === c.slotId;
              return (
                <button
                  key={c.slotId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveSlot(c.slotId)}
                  className={`flex min-h-[44px] flex-col items-start justify-center border-r border-neutral-200 px-3.5 py-2 text-left transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-white text-neutral-950 font-medium'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                  }`}
                >
                  <span className="text-xs">{c.label}</span>
                  <span className="text-[11px] font-normal text-neutral-500 tabular-nums">
                    {statusLabel(c.status)}
                    {c.latencyMs > 0 ? ` · ${(c.latencyMs / 1000).toFixed(1)}s` : ''}
                  </span>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="p-4">
              <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
                <span className="font-medium text-neutral-900">{selected.label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] break-all">{selected.modelId}</span>
                <span aria-hidden="true">·</span>
                <span>{statusLabel(selected.status)}</span>
                {selected.latencyMs > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{selected.latencyMs} ms</span>
                  </>
                )}
              </div>

              {selected.status === 'ok' && selected.text ? (
                <div className="text-sm text-neutral-800">
                  <MarkdownContent content={selected.text} />
                </div>
              ) : (
                <p className="text-sm text-neutral-600">
                  {selected.error || 'No response was returned by this model.'}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
