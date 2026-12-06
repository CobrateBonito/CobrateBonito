// A person's identifier picture: one of our characters on a colored badge (or, for the first drawings, an emoji).
import type { Emblem } from './emblems';

export function EmblemMark({ emblem, className = '' }: { emblem: Emblem; className?: string }) {
  if (!emblem.art) return <span className={`emblem-mark emoji ${className}`.trim()} aria-hidden="true">{emblem.glyph}</span>;
  return (
    <span className={`emblem-mark ${emblem.square ? 'sq' : ''} ${className}`.trim()} style={{ background: emblem.bg }} aria-hidden="true">
      <img src={emblem.art} alt="" loading="lazy" />
    </span>
  );
}
