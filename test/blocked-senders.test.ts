import { describe, expect, it } from 'vitest';
import {
  BlockPattern,
  canBlockDomain,
  matchesPattern,
  senderPattern,
} from '../src/lib/blocked-senders';

describe('blocked senders', () => {
  it('blocks a whole company domain, but webmail only address by address', () => {
    expect(senderPattern('Bot@TheReIsNoMoat.fyi', 'domain')).toBe('@thereisnomoat.fyi');
    expect(senderPattern('bot@thereisnomoat.fyi', 'address')).toBe('bot@thereisnomoat.fyi');
    expect(senderPattern('someone@gmail.com', 'domain')).toBe('someone@gmail.com');
    expect(canBlockDomain('a@gmail.com')).toBe(false);
    expect(senderPattern('not-an-email', 'address')).toBeNull();
  });

  it('matches addresses against address and domain patterns', () => {
    expect(matchesPattern('x@thereisnomoat.fyi', '@thereisnomoat.fyi')).toBe(true);
    expect(matchesPattern('x@notthereisnomoat.fyi', '@thereisnomoat.fyi')).toBe(false);
    expect(matchesPattern('X@Acme.com', 'x@acme.com')).toBe(true);
    expect(matchesPattern('y@acme.com', 'x@acme.com')).toBe(false);
  });

  it('accepts a typed domain with or without @, refuses webmail domains', () => {
    expect(BlockPattern.parse('thereisnomoat.fyi')).toBe('@thereisnomoat.fyi');
    expect(BlockPattern.parse(' @Spam.io ')).toBe('@spam.io');
    expect(BlockPattern.parse('a@b.co')).toBe('a@b.co');
    expect(BlockPattern.safeParse('@gmail.com').success).toBe(false);
    expect(BlockPattern.safeParse('nodot').success).toBe(false);
  });
});
