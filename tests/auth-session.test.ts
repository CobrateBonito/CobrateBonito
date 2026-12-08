import test from 'node:test';
import assert from 'node:assert/strict';

// Auth-04 — sesión (doc §12, suite Auth-04 del §13) y política de
// contraseña (§5).
//
// Los tests unitarios CORREN: los helpers viven en el módulo `.ts` puro
// `src/passwordPolicy.ts` (el `node --test` del repo no puede importar
// `.tsx`, por eso no están en `src/Security.tsx`, que es quien los usa en
// pantalla).
//
// LOS TESTS DE ACEPTACIÓN ESTÁN SKIPEADOS PORQUE NECESITAN BACKEND: cierre
// de sesión, refresco tras cierre, expiración y sesiones concurrentes solo
// se comprueban contra Cognito desplegado con dos sesiones reales.

import { passwordMeetsPolicy, passwordRequirements } from '../src/passwordPolicy.ts';

test('la contraseña válida cumple la política del §5', () => {
  assert.equal(passwordMeetsPolicy('Abcdef1!'), true);
  assert.equal(passwordMeetsPolicy('C0bra-bonito'), true);
});

test('cada requisito se comprueba por separado', () => {
  // Demasiado corta: solo falla la longitud.
  assert.deepEqual(
    passwordRequirements('Ab1!').map((r) => [r.id, r.met]),
    [['length', false], ['upper', true], ['lower', true], ['number', true], ['symbol', true]],
  );
  // Sin mayúscula.
  assert.equal(passwordMeetsPolicy('abcdef1!'), false);
  // Sin minúscula.
  assert.equal(passwordMeetsPolicy('ABCDEF1!'), false);
  // Sin número.
  assert.equal(passwordMeetsPolicy('Abcdefg!'), false);
  // Sin símbolo.
  assert.equal(passwordMeetsPolicy('Abcdef12'), false);
  // Vacía: no cumple nada.
  assert.equal(passwordMeetsPolicy(''), false);
  assert.deepEqual(passwordRequirements('').map((r) => r.met), [false, false, false, false, false]);
});

test('la lista de requisitos lleva los textos del §5, en orden', () => {
  assert.deepEqual(
    passwordRequirements('Abcdef1!').map((r) => r.label),
    ['Al menos 8 caracteres', 'Una mayúscula', 'Una minúscula', 'Un número', 'Un símbolo'],
  );
});

// Los casos que necesitan backend desplegado están en docs/PRUEBAS-MANUALES-AUTH.md.
