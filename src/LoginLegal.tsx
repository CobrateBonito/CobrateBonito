// The legal documents on the sign-in page, for someone who has no account yet. They open on top, so what was
// already typed in the form stays.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { LegalLinks, LegalView, type LegalDoc } from './LegalLinks';
import { Choice } from './ui';

export function LoginLegal() {
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  return (
    <>
      <LegalLinks onOpen={setDoc} />
      {doc ? createPortal(
        <div className="privacy-over" role="dialog" aria-modal="true" aria-label={doc === 'terms' ? 'Términos y condiciones' : 'Aviso de privacidad'}>
          <div className="stack">
            <LegalView doc={doc} />
            <Choice primary label="Volver" onClick={() => setDoc(null)} />
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
