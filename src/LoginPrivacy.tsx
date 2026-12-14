// The privacy notice on the sign-in page, for someone who has no account yet. It opens on top, so what was
// already typed in the form stays.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { PrivacyView } from './PrivacyView';
import { Choice } from './ui';

export function LoginPrivacy() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className="login-privacy"><button type="button" className="link-btn" onClick={() => setOpen(true)}>Aviso de privacidad</button></p>
      {open ? createPortal(
        <div className="privacy-over" role="dialog" aria-modal="true" aria-label="Aviso de privacidad">
          <div className="stack">
            <PrivacyView />
            <Choice primary label="Volver" onClick={() => setOpen(false)} />
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
