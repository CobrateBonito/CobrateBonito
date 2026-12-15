// Los dos documentos legales van siempre juntos: donde se ofrece uno, se ofrece el otro.
import { PrivacyView } from './PrivacyView';
import { TermsView } from './TermsView';

export type LegalDoc = 'terms' | 'privacy';

export function LegalLinks({ onOpen }: { onOpen: (doc: LegalDoc) => void }) {
  return (
    <p className="legal-links">
      <button type="button" className="link-btn" onClick={() => onOpen('terms')}>Términos y condiciones</button>
      <button type="button" className="link-btn" onClick={() => onOpen('privacy')}>Aviso de privacidad</button>
    </p>
  );
}

export function LegalView({ doc }: { doc: LegalDoc }) {
  return doc === 'terms' ? <TermsView /> : <PrivacyView />;
}
