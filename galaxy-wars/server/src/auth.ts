import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const TOKEN_TTL_MS = 30 * 24 * 3600 * 1000;

export function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, salt: string, hash: string) {
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');

export class Tokens {
  constructor(private secret: string) {}

  sign(uid: number): string {
    const payload = b64(JSON.stringify({ uid, exp: Date.now() + TOKEN_TTL_MS }));
    const sig = createHmac('sha256', this.secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  verify(token: string | null | undefined): number | null {
    if (!token) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = createHmac('sha256', this.secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
      if (typeof uid !== 'number' || typeof exp !== 'number' || exp < Date.now()) return null;
      return uid;
    } catch {
      return null;
    }
  }
}
