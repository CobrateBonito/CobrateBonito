/** The 6 digits the authenticator app shows, with the spaces and dashes people copy along removed. */
export const cleanCode = (s: string) => s.replace(/\D/g, '');
