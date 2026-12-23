export function BrandMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="36" height="36" rx="10" fill="var(--accent)" />
      <path
        d="M11 25.5V10.5H14.6L21.4 20.6V10.5H25V25.5H21.4L14.6 15.4V25.5H11Z"
        fill="var(--accent-ink)"
      />
    </svg>
  );
}
