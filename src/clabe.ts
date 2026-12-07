// A CLABE has 18 digits; the last one is a check digit over the first 17 (weights 3, 7, 1 repeating, each product
// reduced mod 10, then 10 minus the sum mod 10). It catches a mistyped digit before anything is sent to the bank.

export function clabeCheckDigit(first17: string): number {
  const w = [3, 7, 1];
  const sum = [...first17].reduce((n, d, i) => n + ((Number(d) * w[i % 3]) % 10), 0);
  return (10 - (sum % 10)) % 10;
}

export function isValidClabe(clabe: unknown): clabe is string {
  return typeof clabe === 'string' && /^[0-9]{18}$/.test(clabe) && clabeCheckDigit(clabe.slice(0, 17)) === Number(clabe[17]);
}
