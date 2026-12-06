// Wordmark and characters for the app chrome. All drawings are original (src/characters.ts).
import { characterSvg, type CharacterName } from './characters';

export function BrandMark({ className = 'brandmark' }: { className?: string }) {
  return <img className={className} src="/logo.webp" alt="" width="420" height="256" />;
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <BrandMark />
      <span className="wordmark-name">Cóbrate bonito</span>
    </span>
  );
}

export function Character({ name }: { name: CharacterName }) {
  // The markup is a constant of ours; nothing typed by a person goes into it.
  return <div className="character-box" dangerouslySetInnerHTML={{ __html: characterSvg(name) }} />;
}
