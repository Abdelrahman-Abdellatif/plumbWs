/** PlumbWS logo: a plum with a leaf. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <radialGradient id="plum-body" cx="38%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="55%" stopColor="#8b3fd9" />
          <stop offset="100%" stopColor="#4c1d95" />
        </radialGradient>
        <linearGradient id="plum-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#86efac" />
          <stop offset="100%" stopColor="#16a34a" />
        </linearGradient>
      </defs>
      <path d="M32 14c-13 0-22 9.5-22 22.5C10 49 19.5 58 32 58s22-9 22-21.5C54 23.5 45 14 32 14z" fill="url(#plum-body)" />
      <path d="M32 18c-2 6-2 22 0 38" stroke="#3b0d6e" strokeOpacity=".35" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="22" cy="28" rx="4.5" ry="7" fill="#fff" opacity=".28" transform="rotate(-25 22 28)" />
      <path d="M32 16c0-4 1-7 3-9" stroke="#7c4a1e" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M35 11c5-6 14-6 19-2-5 6-13 7-19 2z" fill="url(#plum-leaf)" />
    </svg>
  );
}
