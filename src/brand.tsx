// Wordmark and characters for the app chrome. All drawings are original (src/characters.ts).
import { characterSvg, type CharacterName } from './characters';

export function BrandMark({ className = 'brandmark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="#F5F04E" stroke="#171717" strokeWidth="4" />
      <ellipse cx="23" cy="26" rx="6" ry="9" fill="#FFFDF5" stroke="#171717" strokeWidth="3" />
      <ellipse cx="41" cy="26" rx="6" ry="9" fill="#FFFDF5" stroke="#171717" strokeWidth="3" />
      <circle cx="24" cy="29" r="3.5" fill="#171717" />
      <circle cx="42" cy="29" r="3.5" fill="#171717" />
      <path d="M18 41q14 16 28 0z" fill="#171717" stroke="#171717" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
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
