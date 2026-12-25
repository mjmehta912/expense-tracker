export interface Pin { salt: string; hash: string }
/** The PIN itself is never stored. Four digits can still be guessed from the hash, so this guards the screen, not the login. */
export async function hashPin(pin: string, salt: string) {
  const e = new TextEncoder(), key = await crypto.subtle.importKey('raw', e.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode(salt), iterations: 200_000 }, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
}
