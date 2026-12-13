// La vista guardada: cargar, guardar y validar, sin navegador.
// Run with: npm test  (Node 24 runs TypeScript directly; no extra dependency).
import test from 'node:test';
import assert from 'node:assert/strict';
import { VISTA_KEY, applyVista, loadVista, parseVista, saveVista, sirveEnGuiada } from '../src/vista.ts';

// Un localStorage de juguete: lo que se guarda se vuelve a leer.
const store = (saved: Record<string, string> = {}) => {
  const data = new Map(Object.entries(saved));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    data,
  };
};

test('sin nada guardado, la vista es completa', () => {
  assert.equal(loadVista(store()), 'completa');
  assert.equal(loadVista(null), 'completa');
});

test('sin navegador (sin localStorage), la vista es completa', () => {
  assert.equal(loadVista(), 'completa');
});

test('la vista guardada se lee tal cual', () => {
  assert.equal(loadVista(store({ [VISTA_KEY]: 'simplificada' })), 'simplificada');
  assert.equal(loadVista(store({ [VISTA_KEY]: 'completa' })), 'completa');
});

test('un valor guardado que no se conoce es completa', () => {
  for (const bad of ['grande', 'SIMPLIFICADA', 'simple', '', 'null']) {
    assert.equal(parseVista(bad), 'completa', bad);
    assert.equal(loadVista(store({ [VISTA_KEY]: bad })), 'completa', bad);
  }
  assert.equal(parseVista(null), 'completa');
  assert.equal(parseVista(undefined), 'completa');
  assert.equal(parseVista('simplificada'), 'simplificada');
  assert.equal(parseVista('completa'), 'completa');
});

test('guardar escribe la vista en la clave cb-vista y se vuelve a leer', () => {
  const s = store();
  saveVista('simplificada', s);
  assert.equal(s.data.get(VISTA_KEY), 'simplificada');
  assert.equal(loadVista(s), 'simplificada');
  saveVista('completa', s);
  assert.equal(s.data.get(VISTA_KEY), 'completa');
  assert.equal(loadVista(s), 'completa');
});

test('si leer el almacenamiento falla, la vista es completa y no rompe', () => {
  const broken = {
    getItem: (_key: string): string => { throw new Error('denied'); },
    setItem: (_key: string, _value: string) => {},
  };
  assert.equal(loadVista(broken), 'completa');
});

test('si guardar falla, no rompe nada', () => {
  const broken = {
    getItem: (_key: string) => null,
    setItem: (_key: string, _value: string) => { throw new Error('denied'); },
  };
  assert.doesNotThrow(() => saveVista('simplificada', broken));
});

test('la vista se escribe en la raíz del documento', () => {
  let attr = '';
  const doc = { documentElement: { setAttribute: (_name: string, value: string) => { attr = value; } } };
  const real = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = doc;
  try {
    applyVista('simplificada');
    assert.equal(attr, 'simplificada');
    applyVista('completa');
    assert.equal(attr, 'completa');
  } finally {
    if (real === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = real;
  }
});

test('al activar la vista guiada se sigue en el recorrido de cobro y se sale de la configuración', () => {
  for (const id of ['home', 'projects', 'who', 'charge', 'qr', 'paid', 'report']) assert.equal(sirveEnGuiada(id), true, id);
  for (const id of ['more', 'accounts', 'add-account', 'new-project', 'security', 'danger', 'vaquita']) assert.equal(sirveEnGuiada(id), false, id);
});
