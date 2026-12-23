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

  const hasNotes =
    Boolean(synthesisMeta) &&
    (synthesisMeta!.disagreements.length > 0 ||
      synthesisMeta!.uncertainties.length > 0 ||
      synthesisMeta!.unsupportedClaims.length > 0);
  const safeSources = (synthesisMeta?.sources ?? []).filter(isSafeUrl);

  return (
    <div className="mt-3 border-t border-line pt-2">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex min-h-[34px] items-center gap-1.5 text-xs text-ink-subtle hover:text-ink transition-colors whitespace-nowrap shrink-0"
        aria-expanded={expanded}
      >
        <span>View AI Contributions</span>
        <span className="text-ink-subtle tabular-nums">
          ({succeeded}/{contributions.length})
        </span>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" />
        )}
      </button>

      {expanded && (
        <div className="mt-2 rounded-lg border border-line bg-elevated overflow-hidden">
          <div
            role="tablist"
            aria-label="Individual AI model responses"
            className="flex overflow-x-auto border-b border-line bg-subtle"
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
                  className={`flex min-h-[42px] flex-col items-start justify-center border-r border-line px-3 py-1.5 text-left transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-elevated text-ink font-medium'
                      : 'text-ink-muted hover:bg-hover hover:text-ink'
                  }`}
                >
                  <span className="text-xs">{c.label}</span>
                  <span className="text-[11px] font-normal text-ink-subtle">
                    {statusLabel(c.status)}
                  </span>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="max-h-[45vh] overflow-y-auto p-3.5">
              {selected.status === 'ok' && selected.text ? (
                <div className="text-sm text-ink">
                  <MarkdownContent content={selected.text} />
                </div>
              ) : (
                <p className="text-sm text-ink-muted">
                  {selected.error || 'No response was returned by this model.'}
                </p>
              )}
            </div>
          )}

          {(hasNotes || safeSources.length > 0 || (synthesisMeta && synthesisMeta.managerProvider !== 'none')) && (
            <div className="space-y-2 border-t border-line bg-subtle px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
              {synthesisMeta && synthesisMeta.managerProvider !== 'none' && (
                <div className="text-ink-subtle">
                  Combined by {synthesisMeta.managerProvider === 'gemini' ? 'Gemini' : 'Groq'}
                </div>
              )}

              {synthesisMeta && synthesisMeta.disagreements.length > 0 && (
                <div>
                  <div className="font-medium text-ink">Differences</div>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {synthesisMeta.disagreements.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {synthesisMeta && synthesisMeta.uncertainties.length > 0 && (
                <div>
                  <div className="font-medium text-ink">Uncertainties</div>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {synthesisMeta.uncertainties.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {synthesisMeta && synthesisMeta.unsupportedClaims.length > 0 && (
                <div>
                  <div className="font-medium text-ink">Claims to verify</div>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {synthesisMeta.unsupportedClaims.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {safeSources.length > 0 && (
                <div>
                  <div className="font-medium text-ink">Sources</div>
                  <ul className="mt-0.5 space-y-0.5">
                    {safeSources.map((url) => (
                      <li key={url} className="truncate">
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-ink"
                        >
                          <span className="truncate max-w-[260px] sm:max-w-[480px]">{url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
