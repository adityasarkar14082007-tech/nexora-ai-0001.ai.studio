export type LogoConceptId = 'fold' | 'link' | 'axis';
export type LogoVariant = 'color' | 'mono' | 'inverse';

export interface LogoConceptMeta {
  id: LogoConceptId;
  name: string;
  tagline: string;
  description: string;
  geometry: string;
  recommended?: boolean;
}

/**
 * Restrained palette pulled directly from the existing NEXORA AI theme:
 * - Light canvas / surface: #F6F7F5 / #FFFFFF
 * - Light primary accent:   #28665F (muted teal)
 * - Light supporting ink:   #202B30 (deep slate)
 * - Dark canvas / surface:  #111516 / #1C2224
 * - Dark primary accent:    #6CB4AB (calm muted teal)
 * - Dark supporting ink:    #EEF2F1 (soft off-white)
 */
export const LOGO_PALETTE = {
  light: {
    canvas: '#F6F7F5',
    surface: '#FFFFFF',
    border: '#D9E0DD',
    primary: '#28665F',
    ink: '#202B30',
    muted: '#59676C',
    onPrimary: '#FFFFFF',
    iconBg: '#28665F',
    iconInk: '#FFFFFF',
  },
  dark: {
    canvas: '#111516',
    surface: '#1C2224',
    border: '#2C3639',
    primary: '#6CB4AB',
    ink: '#EEF2F1',
    muted: '#B3BFBE',
    onPrimary: '#0E1A18',
    iconBg: '#1C2224',
    iconInk: '#6CB4AB',
  },
} as const;

export const LOGO_CONCEPTS: LogoConceptMeta[] = [
  {
    id: 'fold',
    name: 'Nexora Fold',
    tagline: 'Primary concept · Architectural N with one clean diagonal cut',
    description:
      'Constructed from two strong parallel verticals joined by a matched-width diagonal ribbon. A single 45° negative-space cut through the center splits the monogram with exact 180° rotational symmetry.',
    geometry: '64 × 64 grid · 10u stems · 10.4u diagonal · 4.5u center fold cut',
    recommended: true,
  },
  {
    id: 'link',
    name: 'Nexora Link',
    tagline: 'Interlocking N · Two twin shapes joined by negative space',
    description:
      'Formed by two identical 180°-rotated geometric ribbons that nest into one another without overlapping. A continuous diagonal channel separates the pair so the letter N emerges crisply at any size.',
    geometry: '64 × 64 grid · 9.5u stems · 9.1u parallel diagonals · 4.6u channel',
  },
  {
    id: 'axis',
    name: 'Nexora Axis',
    tagline: 'Directional N · Compact angular form with subtle forward lean',
    description:
      'A disciplined 5.7° forward-leaning monogram with a decisive right pillar detached by a clean wedge gap along the baseline. Conveys calm momentum for research and execution without futuristic distortion.',
    geometry: '64 × 64 grid · 5.7° lean · 9.5u stems · 4.5u axial notch',
  },
];

function resolveMarkColors(surface: 'light' | 'dark', variant: LogoVariant) {
  if (variant === 'mono') {
    const solid = surface === 'light' ? LOGO_PALETTE.light.ink : LOGO_PALETTE.dark.ink;
    return { a: solid, b: solid };
  }
  if (variant === 'inverse') {
    const solid = '#FFFFFF';
    return { a: solid, b: solid };
  }
  const p = surface === 'light' ? LOGO_PALETTE.light : LOGO_PALETTE.dark;
  return { a: p.primary, b: p.ink };
}

export function LogoMarkSvg({
  concept,
  surface = 'light',
  variant = 'color',
  className = 'h-8 w-8',
  title,
}: {
  concept: LogoConceptId;
  surface?: 'light' | 'dark';
  variant?: LogoVariant;
  className?: string;
  title?: string;
}) {
  const { a, b } = resolveMarkColors(surface, variant);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={className}
    >
      {concept === 'fold' && (
        <>
          {/* Upper-left stem + descending fold (exact 180° twin of lower half) */}
          <path d="M10 10H20L34.2 26.6L26.8 34L20 26V54H10Z" fill={a} />
          {/* Right stem + ascending fold separated by a 4.5u diagonal cut */}
          <path d="M54 54H44L29.8 37.4L37.2 30L44 38V10H54Z" fill={b} />
        </>
      )}

      {concept === 'link' && (
        <>
          {/* Left interlocking ribbon (exact 180° twin of right ribbon) */}
          <path d="M9 54V10H19.5L39.5 54H29.5L18.5 29.8V54Z" fill={a} />
          {/* Right interlocking ribbon separated by a 4.6u parallel channel */}
          <path d="M55 10V54H44.5L24.5 10H34.5L45.5 34.2V10Z" fill={b} />
        </>
      )}

      {concept === 'axis' && (
        <>
          {/* Forward-leaning left stem + diagonal arm (5.7° calm slant) */}
          <path d="M7 52L11 12H20.5L39.5 52H29.5L18.3 28.4L16 52Z" fill={b} />
          {/* Forward axial right pillar separated by a 4.5u baseline notch */}
          <path d="M44 52L48 12H57L53 52Z" fill={a} />
        </>
      )}
    </svg>
  );
}

export function LogoAppIconSvg({
  concept,
  style = 'teal',
  rounded = true,
  className = 'h-16 w-16',
  title,
}: {
  concept: LogoConceptId;
  style?: 'teal' | 'slate' | 'light' | 'mono';
  rounded?: boolean;
  className?: string;
  title?: string;
}) {
  const bg =
    style === 'teal'
      ? '#28665F'
      : style === 'slate'
        ? '#202B30'
        : style === 'light'
          ? '#FFFFFF'
          : '#111516';
  const primary =
    style === 'teal'
      ? '#FFFFFF'
      : style === 'slate'
        ? '#6CB4AB'
        : style === 'light'
          ? '#28665F'
          : '#FFFFFF';
  const secondary =
    style === 'teal'
      ? '#FFFFFF'
      : style === 'slate'
        ? '#EEF2F1'
        : style === 'light'
          ? '#202B30'
          : '#FFFFFF';
  const border = style === 'light' ? '#D9E0DD' : undefined;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={className}
    >
      <rect
        x={border ? 0.75 : 0}
        y={border ? 0.75 : 0}
        width={border ? 62.5 : 64}
        height={border ? 62.5 : 64}
        rx={rounded ? 15 : 0}
        fill={bg}
        stroke={border}
        strokeWidth={border ? 1.5 : 0}
      />
      <g transform="translate(10.24 10.24) scale(0.68)">
        {concept === 'fold' && (
          <>
            <path d="M10 10H20L34.2 26.6L26.8 34L20 26V54H10Z" fill={primary} />
            <path d="M54 54H44L29.8 37.4L37.2 30L44 38V10H54Z" fill={secondary} />
          </>
        )}
        {concept === 'link' && (
          <>
            <path d="M9 54V10H19.5L39.5 54H29.5L18.5 29.8V54Z" fill={primary} />
            <path d="M55 10V54H44.5L24.5 10H34.5L45.5 34.2V10Z" fill={secondary} />
          </>
        )}
        {concept === 'axis' && (
          <>
            <path d="M7 52L11 12H20.5L39.5 52H29.5L18.3 28.4L16 52Z" fill={secondary} />
            <path d="M44 52L48 12H57L53 52Z" fill={primary} />
          </>
        )}
      </g>
    </svg>
  );
}

export function LogoHorizontalLockup({
  concept,
  surface = 'light',
  variant = 'color',
  size = 'md',
}: {
  concept: LogoConceptId;
  surface?: 'light' | 'dark';
  variant?: LogoVariant;
  size?: 'sm' | 'md' | 'lg';
}) {
  const textColor = surface === 'light' ? LOGO_PALETTE.light.ink : LOGO_PALETTE.dark.ink;
  const subColor =
    variant === 'mono'
      ? textColor
      : surface === 'light'
        ? LOGO_PALETTE.light.primary
        : LOGO_PALETTE.dark.primary;

  const markClass =
    size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const gapClass =
    size === 'sm' ? 'gap-2' : size === 'lg' ? 'gap-3.5' : 'gap-2.5';
  const textClass =
    size === 'sm'
      ? 'text-[14px] tracking-[0.06em]'
      : size === 'lg'
        ? 'text-[22px] tracking-[0.07em]'
        : 'text-[17px] tracking-[0.065em]';

  return (
    <span className={`inline-flex items-center ${gapClass} select-none`}>
      <LogoMarkSvg
        concept={concept}
        surface={surface}
        variant={variant}
        className={`${markClass} shrink-0`}
      />
      <span
        className={`font-sans font-semibold leading-none whitespace-nowrap ${textClass}`}
        style={{ color: textColor }}
      >
        <span>NEXORA</span>
        <span className="ml-[0.3em] font-medium" style={{ color: subColor }}>
          AI
        </span>
      </span>
    </span>
  );
}
