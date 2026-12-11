// The marks drawn for the API & webhooks cards: solid shapes on a 24 grid,
// centred on 12,12, so they read at a small size where a thin line icon blurs.

export function KeyGlyph(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path fillRule="evenodd" d="M7.5 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Zm0 2.75a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5Z" />
      <rect x="11.5" y="10.75" width="9.5" height="2.5" rx="1.25" />
      <rect x="15.25" y="12" width="2.25" height="3.75" rx="1" />
      <rect x="18.75" y="12" width="2.25" height="2.75" rx="1" />
    </svg>
  );
}

export function HookGlyph(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="7.25" cy="16.75" r="2.75" fill="currentColor" />
      <path d="M10 14 18 6M12 6h6v6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The tile a mark sits in: the card's colour, lit along its top edge. */
export function Mark({ tone, glyph: Glyph }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white"
      style={{
        background: `linear-gradient(180deg, color-mix(in oklch, ${tone} 82%, white), ${tone})`,
        boxShadow: `inset 0 1px 0 rgb(255 255 255 / .28), inset 0 0 0 1px color-mix(in oklch, ${tone} 70%, black)`,
      }}
    >
      <Glyph className="h-5 w-5" />
    </span>
  );
}
