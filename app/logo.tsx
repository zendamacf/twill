// The wordmark on a sewn-in label, like the size labels in the catalog.
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 132 64" role="img" aria-label="Twill">
      <rect className="logo-label" width="132" height="64" rx="4" />
      <rect className="logo-stitch" x="5" y="5" width="122" height="54" rx="2" />
      <g transform="translate(19 9)">
        <path
          className="logo-word"
          d="M9 8V33Q9 39 17 39M2 19H18M24 18L30 39L37 22L44 39L50 18M59 18V42M70 6V40M84 6V40"
        />
        <rect className="logo-dot" x="56" y="6" width="6" height="6" />
      </g>
    </svg>
  );
}
