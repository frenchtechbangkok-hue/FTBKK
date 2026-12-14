import { describe, expect, it } from 'vitest';
import { SubmitSchema, fullName } from '../src/lib/orgs';
import { isSharedMailbox } from '../src/lib/forms';
import { CATEGORY_KEYS } from '../src/lib/directory';

const base = {
  name: 'Acme',
  category: 'thai_startup',
  pitch: 'We make useful things.',
  ownerFirstName: 'Somchai',
  ownerLastName: 'Jaidee',
  ownerEmail: 'Somchai@acme.co.th',
  consentPublish: true,
  consentReconfirm: true,
};

describe('Get listed: named owner', () => {
  it('accepts a person with first and family name and their own email', () => {
    const r = SubmitSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.data?.ownerEmail).toBe('somchai@acme.co.th');
  });

  it('requires both names', () => {
    const r = SubmitSchema.safeParse({ ...base, ownerFirstName: ' ', ownerLastName: '' });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toContain('ownerFirstName');
    expect(paths).toContain('ownerLastName');
  });

  it('refuses shared mailboxes', () => {
    for (const e of [
      'info@acme.com',
      'contact@acme.com',
      'Contact.TH@acme.com',
      'sales-asia@acme.com',
    ]) {
      expect(isSharedMailbox(e)).toBe(true);
      expect(SubmitSchema.safeParse({ ...base, ownerEmail: e }).success).toBe(false);
    }
    expect(isSharedMailbox('information.officer@acme.com')).toBe(false);
    expect(isSharedMailbox('eric.contact@acme.com')).toBe(false);
  });

  it('joins the names', () => {
    expect(fullName(' Somchai ', 'Jaidee ')).toBe('Somchai Jaidee');
  });
});

describe('Thai categories', () => {
  it('are offered', () => {
    expect(CATEGORY_KEYS).toEqual(
      expect.arrayContaining(['thai_startup', 'thai_company', 'thai_service_provider']),
    );
  });
});
