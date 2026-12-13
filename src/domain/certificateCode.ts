/** Alphabet du suffixe, sans caractères ambigus (ni 0/O, ni 1/I/L), comme l'API. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Code de certificat de la démo, au format de l'API : LH-AAAA-NNNNN-XXXXXX. */
export function certificateCode(year: number, number: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const suffix = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `LH-${year}-${String(number).padStart(5, "0")}-${suffix}`;
}
