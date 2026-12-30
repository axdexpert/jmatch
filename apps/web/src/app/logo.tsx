/** The jmatch logo: solid letters in the text colour, and an a in fire colours with a flame inside. */
export function Logo({ className = "h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 -52 583 152" role="img" aria-label="jmatch" fill="currentColor" className={`w-auto shrink-0 text-ink ${className}`}>
      <circle cx="47" cy="-29" r="21" />
      <path d="M22 0H72V50A50 50 0 0 1 22 100H0V50H22Z" />
      <path transform="translate(77 0)" d="M0 34A34 34 0 0 1 60 12.1A34 34 0 0 1 120 34V100H64V66H56V100H0Z" />
      <path transform="translate(202 0)" d="M32 0H50A50 50 0 0 1 100 50V100H50A50 50 0 0 1 0 50V32H32Z" className="fill-(--logo-fire)" />
      <path transform="translate(307 0)" d="M0-30H48V0H74V100H50A50 50 0 0 1 0 50Z" />
      <path transform="translate(386 0)" d="M50 0A50 50 0 0 1 92 23V38H56V62H92V77A50 50 0 1 1 50 0Z" />
      <path transform="translate(483 0)" d="M0-46H50V0A50 50 0 0 1 100 50V100H54V60H46V100H0Z" />
      <path
        transform="translate(202 0)"
        d="M62 34C63 48 82 56 82 78C82 90 74 100 60 100H50C38 100 30 90 30 79C30 60 52 54 62 34Z"
        className="fill-(--logo-flame)"
      />
    </svg>
  );
}
