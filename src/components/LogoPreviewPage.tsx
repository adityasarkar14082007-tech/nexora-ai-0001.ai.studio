import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import {
  LOGO_CONCEPTS,
  LOGO_PALETTE,
  LogoAppIconSvg,
  LogoHorizontalLockup,
  LogoMarkSvg,
  type LogoConceptId,
} from './LogoConcepts.tsx';
import { BrandMark } from './BrandMark.tsx';

export function LogoPreviewPage({ onBack }: { onBack: () => void }) {
  const [selected, setSelected] = useState<LogoConceptId | null>(null);

  const selectedMeta = LOGO_CONCEPTS.find((c) => c.id === selected);

  return (
    <div
      className="min-h-full w-full overflow-y-auto"
      style={{ backgroundColor: LOGO_PALETTE.light.canvas, color: LOGO_PALETTE.light.ink }}
    >
      {/* Top bar */}
      <header
        className="sticky top-0 z-20 flex h-14 items-center justify-between border-b px-5 sm:px-8"
        style={{
          backgroundColor: 'rgba(246, 247, 245, 0.94)',
          borderColor: LOGO_PALETTE.light.border,
          backdropFilter: 'blur(8px)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 hover:opacity-80"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: LOGO_PALETTE.light.border,
              color: LOGO_PALETTE.light.ink,
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to app</span>
          </button>
          <span className="truncate text-sm font-semibold tracking-tight">
            Temporary Logo Preview
          </span>
        </div>
        <span
          className="hidden sm:inline text-xs whitespace-nowrap"
          style={{ color: LOGO_PALETTE.light.muted }}
        >
          Production logo unchanged until you select one
        </span>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-12 space-y-12">
        {/* Intro & Current baseline */}
        <section className="flex flex-col gap-6 border-b pb-8 md:flex-row md:items-end md:justify-between" style={{ borderColor: LOGO_PALETTE.light.border }}>
          <div className="max-w-2xl space-y-2.5">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              NEXORA AI — Identity Concepts
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: LOGO_PALETTE.light.muted }}>
              Three original geometric monograms built on a strict 64 × 64 grid using the current
              muted teal and deep slate palette. All samples are shown at matched scale on plain
              light and plain dark surfaces with zero gradients, shadows, or decorative effects.
            </p>
          </div>

          {/* Current production baseline for honest side-by-side reference */}
          <div
            className="flex shrink-0 items-center gap-4 rounded-xl border px-4 py-3"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: LOGO_PALETTE.light.border,
            }}
          >
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-7 w-7 shrink-0" />
              <div className="text-xs leading-snug">
                <div className="font-semibold" style={{ color: LOGO_PALETTE.light.ink }}>
                  Current production mark
                </div>
                <div style={{ color: LOGO_PALETTE.light.muted }}>Unchanged until selection</div>
              </div>
            </div>
          </div>
        </section>

        {/* Selection status note */}
        {selectedMeta && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-sm"
            style={{
              backgroundColor: '#E7EFEB',
              borderColor: '#28665F',
              color: '#202B30',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Check className="h-4 w-4 shrink-0" style={{ color: '#28665F' }} />
              <span>
                Noted preference: <strong>{selectedMeta.name}</strong>. Reply in chat with{' '}
                <strong>“Use {selectedMeta.name}”</strong> and I will apply it to the header,
                sidebar, login screen, loading screen, favicon, and app icons.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs font-medium underline underline-offset-2 shrink-0"
              style={{ color: '#28665F' }}
            >
              Clear
            </button>
          </div>
        )}

        {/* Palette strip */}
        <section className="flex flex-wrap items-center gap-6 text-xs">
          {[
            { label: 'Primary (Light)', hex: '#28665F' },
            { label: 'Primary (Dark)', hex: '#6CB4AB' },
            { label: 'Deep Slate', hex: '#202B30' },
            { label: 'Light Canvas', hex: '#F6F7F5', border: true },
            { label: 'Dark Canvas', hex: '#111516' },
          ].map((sw) => (
            <div key={sw.hex} className="flex items-center gap-2">
              <span
                className="h-4 w-4 rounded-sm shrink-0"
                style={{
                  backgroundColor: sw.hex,
                  border: sw.border ? '1px solid #D9E0DD' : 'none',
                }}
              />
              <span className="font-medium">{sw.label}</span>
              <span className="font-mono" style={{ color: LOGO_PALETTE.light.muted }}>
                {sw.hex}
              </span>
            </div>
          ))}
        </section>

        {/* Three concept boards */}
        <div className="space-y-12">
          {LOGO_CONCEPTS.map((concept, index) => {
            const isSelected = selected === concept.id;
            return (
              <section
                key={concept.id}
                aria-labelledby={`concept-${concept.id}`}
                className="rounded-2xl border overflow-hidden"
                style={{
                  backgroundColor: '#FFFFFF',
                  borderColor: isSelected ? '#28665F' : LOGO_PALETTE.light.border,
                  borderWidth: isSelected ? '2px' : '1px',
                }}
              >
                {/* Concept header */}
                <div
                  className="flex flex-col gap-4 border-b px-6 py-5 sm:flex-row sm:items-center sm:justify-between"
                  style={{ borderColor: LOGO_PALETTE.light.border }}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className="font-mono text-xs tabular-nums"
                        style={{ color: LOGO_PALETTE.light.muted }}
                      >
                        0{index + 1}
                      </span>
                      <h2
                        id={`concept-${concept.id}`}
                        className="text-lg font-semibold tracking-tight"
                      >
                        {concept.name}
                      </h2>
                      {concept.recommended && (
                        <span
                          className="text-[11px] font-medium"
                          style={{ color: '#28665F' }}
                        >
                          · Primary concept
                        </span>
                      )}
                    </div>
                    <p className="max-w-2xl text-xs leading-relaxed" style={{ color: LOGO_PALETTE.light.muted }}>
                      {concept.description}
                    </p>
                    <p className="font-mono text-[11px]" style={{ color: LOGO_PALETTE.light.muted }}>
                      {concept.geometry}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelected(concept.id)}
                    aria-pressed={isSelected}
                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap"
                    style={
                      isSelected
                        ? { backgroundColor: '#28665F', color: '#FFFFFF' }
                        : {
                            backgroundColor: '#F6F7F5',
                            color: '#202B30',
                            border: '1px solid #D9E0DD',
                          }
                    }
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                    <span>{isSelected ? 'Selected' : `Prefer ${concept.name}`}</span>
                  </button>
                </div>

                {/* Primary Light vs Dark Horizontal Lockup comparison (consistent height) */}
                <div className="grid grid-cols-1 md:grid-cols-2">
                  <div
                    className="flex min-h-[168px] flex-col items-center justify-center gap-4 border-b px-6 py-10 md:border-r md:border-b"
                    style={{
                      backgroundColor: LOGO_PALETTE.light.canvas,
                      borderColor: LOGO_PALETTE.light.border,
                    }}
                  >
                    <LogoHorizontalLockup concept={concept.id} surface="light" size="lg" />
                    <span className="text-[11px]" style={{ color: LOGO_PALETTE.light.muted }}>
                      Horizontal lockup · Light background
                    </span>
                  </div>

                  <div
                    className="flex min-h-[168px] flex-col items-center justify-center gap-4 border-b px-6 py-10"
                    style={{
                      backgroundColor: LOGO_PALETTE.dark.canvas,
                      borderColor: LOGO_PALETTE.light.border,
                    }}
                  >
                    <LogoHorizontalLockup concept={concept.id} surface="dark" size="lg" />
                    <span className="text-[11px]" style={{ color: LOGO_PALETTE.dark.muted }}>
                      Horizontal lockup · Dark background
                    </span>
                  </div>
                </div>

                {/* Symbol-only & Single-color monochrome row */}
                <div className="grid grid-cols-2 md:grid-cols-4 border-b" style={{ borderColor: LOGO_PALETTE.light.border }}>
                  <div
                    className="flex min-h-[136px] flex-col items-center justify-center gap-3 border-r border-b md:border-b-0 p-5"
                    style={{ backgroundColor: '#FFFFFF', borderColor: LOGO_PALETTE.light.border }}
                  >
                    <LogoMarkSvg concept={concept.id} surface="light" variant="color" className="h-12 w-12" />
                    <span className="text-[11px]" style={{ color: LOGO_PALETTE.light.muted }}>
                      Symbol · Light
                    </span>
                  </div>

                  <div
                    className="flex min-h-[136px] flex-col items-center justify-center gap-3 border-b md:border-r md:border-b-0 p-5"
                    style={{ backgroundColor: LOGO_PALETTE.dark.surface, borderColor: LOGO_PALETTE.light.border }}
                  >
                    <LogoMarkSvg concept={concept.id} surface="dark" variant="color" className="h-12 w-12" />
                    <span className="text-[11px]" style={{ color: LOGO_PALETTE.dark.muted }}>
                      Symbol · Dark
                    </span>
                  </div>

                  <div
                    className="flex min-h-[136px] flex-col items-center justify-center gap-3 border-r p-5"
                    style={{ backgroundColor: '#FFFFFF', borderColor: LOGO_PALETTE.light.border }}
                  >
                    <LogoMarkSvg concept={concept.id} surface="light" variant="mono" className="h-12 w-12" />
                    <span className="text-[11px]" style={{ color: LOGO_PALETTE.light.muted }}>
                      Single-color · Light
                    </span>
                  </div>

                  <div
                    className="flex min-h-[136px] flex-col items-center justify-center gap-3 p-5"
                    style={{ backgroundColor: '#111516' }}
                  >
                    <LogoMarkSvg concept={concept.id} surface="dark" variant="inverse" className="h-12 w-12" />
                    <span className="text-[11px]" style={{ color: LOGO_PALETTE.dark.muted }}>
                      Single-color · Dark
                    </span>
                  </div>
                </div>

                {/* App icons + Monochrome Lockup + Small-size legibility strip */}
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {/* Square App Icons */}
                  <div
                    className="flex flex-wrap items-center justify-center gap-6 border-b px-6 py-6 lg:col-span-5 lg:border-r lg:border-b-0"
                    style={{ borderColor: LOGO_PALETTE.light.border }}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <LogoAppIconSvg concept={concept.id} style="teal" className="h-14 w-14" />
                      <span className="text-[11px]" style={{ color: LOGO_PALETTE.light.muted }}>
                        App icon
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-2">
                      <LogoAppIconSvg concept={concept.id} style="slate" className="h-14 w-14" />
                      <span className="text-[11px]" style={{ color: LOGO_PALETTE.light.muted }}>
                        Dark icon
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-2">
                      <LogoAppIconSvg concept={concept.id} style="light" className="h-14 w-14" />
                      <span className="text-[11px]" style={{ color: LOGO_PALETTE.light.muted }}>
                        Light icon
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-2">
                      <LogoAppIconSvg concept={concept.id} style="mono" rounded={false} className="h-14 w-14" />
                      <span className="text-[11px]" style={{ color: LOGO_PALETTE.light.muted }}>
                        Square mono
                      </span>
                    </div>
                  </div>

                  {/* Legibility test at 16px, 24px, 32px, 48px + realistic browser tab */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-6 px-6 py-6 lg:col-span-7"
                    style={{ backgroundColor: LOGO_PALETTE.light.canvas }}
                  >
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-medium" style={{ color: LOGO_PALETTE.light.muted }}>
                        Small-size legibility check (symbol & favicon)
                      </div>
                      <div className="flex flex-wrap items-end gap-5">
                        {[
                          { px: 16, cls: 'h-4 w-4' },
                          { px: 24, cls: 'h-6 w-6' },
                          { px: 32, cls: 'h-8 w-8' },
                          { px: 48, cls: 'h-12 w-12' },
                        ].map(({ px, cls }) => (
                          <div key={px} className="flex flex-col items-center gap-2">
                            <div className="flex items-center gap-1.5">
                              <LogoMarkSvg
                                concept={concept.id}
                                surface="light"
                                variant="color"
                                className={`${cls} shrink-0`}
                                title={`${concept.name} symbol ${px}px`}
                              />
                              <LogoAppIconSvg
                                concept={concept.id}
                                style="teal"
                                className={`${cls} shrink-0`}
                                title={`${concept.name} icon ${px}px`}
                              />
                            </div>
                            <span
                              className="font-mono text-[10px] tabular-nums"
                              style={{ color: LOGO_PALETTE.light.muted }}
                            >
                              {px}px
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Monochrome horizontal + simulated browser tab */}
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 rounded-t-lg border border-b-0 bg-white px-3 py-1.5 text-xs" style={{ borderColor: LOGO_PALETTE.light.border }}>
                        <LogoAppIconSvg concept={concept.id} style="teal" className="h-4 w-4 shrink-0" />
                        <span className="font-medium truncate max-w-[120px]">NEXORA AI</span>
                      </div>
                      <div className="pt-1">
                        <LogoHorizontalLockup
                          concept={concept.id}
                          surface="light"
                          variant="mono"
                          size="sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
