// Only the test account the judges use gets this: load (or complete) the made-up projects of sampleData.ts.
import type { StageProps } from './screens';
import { ready } from './model';
import { Choice } from './ui';

export function SampleButton({ accounts, busy, vista, onLoadSample, onView }: StageProps) {
  if (!onLoadSample || vista === 'simplificada') return null;
  // The example charges need an account that already works, or the code and the bank request would fail.
  return accounts.some(ready)
    ? <Choice mark="🧪" label={busy ? 'Un momento…' : 'Cargar datos de ejemplo'} hint="Proyectos inventados para probar la app" onClick={onLoadSample} />
    : <Choice mark="🧪" label="Datos de ejemplo" hint="Primero hace falta una cuenta lista para cobrar" onClick={() => onView({ id: 'accounts', page: 0 })} />;
}
