// Lightweight chat/name moderation (App Store guideline 1.2: filter + report + block).
// Patterns are intentionally broad; extend the list as the community grows.
const PATTERNS = [
  /f+u+c+k+/i, /sh[i1!]+t/i, /b[i1!]tch/i, /c+u+n+t/i, /d[i1]ck/i, /pussy/i, /a+s+s+h+o+l+e/i, /wh[o0]re/i, /slut/i,
  /n[i1!]gg/i, /f[a@]gg?[o0]t/i, /retard/i, /k[i1]ke/i, /sp[i1]c\b/i, /ch[i1]nk/i,
  /hurensohn/i, /fotze/i, /wichser/i, /schlampe/i, /arschloch/i, /missgeburt/i, /spast/i,
  /heil\s*hitler/i, /nazi/i, /kys\b/i, /kill\s*your\s*self/i,
];

export function isOffensive(text: string): boolean {
  const flat = text.replace(/[\s._\-*]+/g, '');
  return PATTERNS.some((p) => p.test(text) || p.test(flat));
}

/** Masks offensive words with asterisks. */
export function cleanChat(text: string): string {
  return text
    .split(/(\s+)/)
    .map((w) => (isOffensive(w) ? '*'.repeat(Math.min(8, w.length)) : w))
    .join('');
}
