/**
 * Paroh's mark, the P-Dot: a round bowl and a short stem make the P, and the bowl is also a dot.
 * Brand colours are fixed (pale mint tile, deep forest letter) so the mark reads the same on every palette.
 */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="1" y="1" width="46" height="46" rx="13" fill="#eaf4ec" />
      <circle cx="26" cy="19.5" r="10.5" fill="#0f3b2d" />
      <rect x="15.5" y="19.5" width="7" height="18" rx="3.5" fill="#0f3b2d" />
    </svg>
  );
}
