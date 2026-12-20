/**
 * An icon on a soft square of its own colour: the tile is a pale wash of
 * `tone` (any CSS colour, usually a --tone-* or --color-* token) and the icon
 * sits on it at full strength. The tokens change with the theme, so the tile
 * follows light and dark by itself.
 */
export default function IconTile({ icon: Icon, tone = 'var(--tone-blue)', size = 'md', className = '' }) {
  const sizes = {
    sm: ['size-7 rounded-[8px]', 'size-4'],
    md: ['size-8 rounded-[9px]', 'size-[18px]'],
  };
  const [tile, glyph] = sizes[size] || sizes.md;

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center ${tile} ${className}`}
      style={{ color: tone, backgroundColor: `color-mix(in oklab, ${tone} 15%, transparent)` }}
    >
      <Icon className={glyph} />
    </span>
  );
}
