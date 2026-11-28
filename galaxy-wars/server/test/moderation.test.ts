import { describe, expect, it } from 'vitest';
import { cleanChat, isOffensive } from '../src/moderation';

describe('moderation', () => {
  it('flags offensive names and masks chat', () => {
    expect(isOffensive('Sh1tLord')).toBe(true);
    expect(isOffensive('f.u.c.k')).toBe(true);
    expect(isOffensive('StarPilot')).toBe(false);
    expect(cleanChat('gg you shit pilot')).toBe('gg you **** pilot');
    expect(cleanChat('nice shot!')).toBe('nice shot!');
  });
});
