// Requisitos de contraseña del doc §5, los mismos que aplica Cognito por defecto
// en el user pool (8 caracteres, mayúscula, minúscula, número y símbolo).
// La política se valida en Cognito, no solo aquí: esta lista es la guía visible
// antes de escribir y el servidor es quien decide.
//
// Módulo `.ts` puro (sin React): los tests de Auth-04 lo importan con
// `node --test`, que no puede importar `.tsx` (por eso no vive en
// `src/Security.tsx`, que es quien lo usa en pantalla).
export type PasswordRule = { id: 'length' | 'upper' | 'lower' | 'number' | 'symbol'; label: string; met: boolean };

export function passwordRequirements(password: string): PasswordRule[] {
  return [
    { id: 'length', label: 'Al menos 8 caracteres', met: password.length >= 8 },
    { id: 'upper', label: 'Una mayúscula', met: /[A-ZÀ-Þ]/.test(password) },
    { id: 'lower', label: 'Una minúscula', met: /[a-zà-þ]/.test(password) },
    { id: 'number', label: 'Un número', met: /[0-9]/.test(password) },
    // Cognito acepta un conjunto concreto de símbolos; aquí basta con que no sea
    // letra ni número, y el servidor rechaza lo que no admite.
    { id: 'symbol', label: 'Un símbolo', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function passwordMeetsPolicy(password: string): boolean {
  return passwordRequirements(password).every((r) => r.met);
}
