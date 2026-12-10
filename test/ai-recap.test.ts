import { describe, expect, it } from 'vitest';
import {
  RecapRequestSchema,
  answerText,
  audienceSummary,
  buildRecapPrompt,
  fillSlideMarkers,
  freeTexts,
  jobKind,
  parseRecapAnswer,
  placeVisuals,
  scrubPersonal,
  type RecapSource,
} from '../src/lib/ai-recap';
import { describeAction, emptyNames, type Part } from '../src/lib/actions-log';

const row = (o: Partial<Parameters<typeof audienceSummary>[0][number]> = {}) => ({
  status: 'attended',
  guests: 0,
  role: null,
  howHeard: null,
  walkIn: false,
  profileType: null,
  interests: null,
  ...o,
});

describe('AI recap: the audience in aggregate (PDPA)', () => {
  it('groups job titles into kinds', () => {
    expect(jobKind('Co-founder & CEO')).toBe('Founders and CEOs');
    expect(jobKind('CTO')).toBe('Other C-level and directors');
    expect(jobKind('Business Development Manager')).toBe('Sales and business development');
    expect(jobKind('Software engineer')).toBe('Engineers and developers');
    expect(jobKind('Chef')).toBe('Other roles');
    expect(jobKind('')).toBeNull();
  });

  it('counts people who came, by kind, profile and sector, never naming anyone', () => {
    const s = audienceSummary([
      row({ role: 'Founder', profileType: 'founder', interests: ['Fintech'], guests: 1 }),
      row({ role: 'CEO', interests: ['Fintech', 'AI'], howHeard: 'LinkedIn post' }),
      row({ status: 'registered', role: 'Investor' }),
      row({ status: 'cancelled' }),
    ]);
    expect(s).toContain('3 people came');
    expect(s).toContain('out of 3 registrations');
    expect(s).toContain('Founders and CEOs 2');
    expect(s).toContain('Founder or co-founder 1');
    expect(s).toContain('Fintech 2');
    expect(s).toContain('LinkedIn 1');
    expect(s).not.toContain('Investor');
  });

  it('counts registrations when nobody was checked in', () => {
    expect(
      audienceSummary([row({ status: 'registered' }), row({ status: 'registered' })]),
    ).toContain('2 people registered');
    expect(audienceSummary([row()], true)).toContain('1 people registered');
  });

  it('removes contact details from free texts', () => {
    expect(
      scrubPersonal('Mail me at anna.lee@acme.co or +66 81 234 5678, see https://x.io/a @annalee'),
    ).toBe('Mail me at [email] or [phone], see [link] [handle]');
    expect(freeTexts([' ok ', null, 'Great   talk', 'x'.repeat(400)])).toEqual([
      'Great talk',
      `${'x'.repeat(300)}…`,
    ]);
  });
});

const source = (o: Partial<RecapSource> = {}): RecapSource => ({
  event: {
    title: 'AI for founders',
    date: 'Tuesday 8 December 2026',
    venue: 'Hubba',
    online: false,
    summary: '',
    description: 'A talk.',
    url: 'https://french-tech-bangkok.com/events/ai',
  },
  speakers: [{ name: 'Jane Doe', role: '', talk: 'Agents', bio: '', organisation: 'Acme' }],
  partners: [],
  figures: ['40 attendees'],
  audience: '40 people came.',
  ratings: null,
  feedback: [],
  notes: [],
  photos: [{ n: 1, alt: 'The panel' }],
  documents: [{ n: 1, label: 'Slides', text: '### Page 1\nHello', pdf: true }],
  transcript: '',
  instructions: '',
  language: 'en',
  slidePictures: true,
  ...o,
});

describe('AI recap: prompt and answer', () => {
  it('puts the material and the format in the prompt', () => {
    const p = buildRecapPrompt(source({ language: 'fr', instructions: 'Thank Hubba' }));
    expect(p).toContain('Jane Doe');
    expect(p).toContain('Thank Hubba');
    expect(p).toContain('in French');
    expect(p).toContain('{{photo: N}}');
    expect(p).toContain('{{slide: D, page P}}');
    expect(buildRecapPrompt(source({ slidePictures: false }))).not.toContain('{{slide:');
  });

  it('reads the answer', () => {
    const d = parseRecapAnswer(
      '<think>hmm</think>TITLE: "AI agents, for real"\nEXCERPT: What we learnt.\nSEO_DESCRIPTION: Recap.\nCOVER_PROMPT: circuits\n---\n# AI agents\n\nBody, write to a@b.co',
      'X',
    );
    expect(d).toEqual({
      title: 'AI agents, for real',
      excerpt: 'What we learnt.',
      seoDescription: 'Recap.',
      coverPrompt: 'circuits',
      bodyMd: 'Body, write to [email]',
    });
    expect(parseRecapAnswer('Just a body', 'Meetup').title).toBe('Recap: Meetup');
  });

  it('places photos and slide pages, dropping unknown ones', () => {
    const { bodyMd, slides } = placeVisuals(
      'A\n\n{{photo: 1}}\n\n{{photo: 9}}\n\n{{slide: 1, page 2}}\n*Chart*\n\n{{slide: 2, page 1}}\n\nB',
      [{ n: 1, url: '/media/p.jpg', alt: 'Panel [1]' }],
      [{ n: 1, pages: 5 }],
    );
    expect(bodyMd).toBe('A\n\n![Panel 1](/media/p.jpg)\n\n{{slide-picture: 1-2}}\n*Chart*\n\nB');
    expect(slides).toEqual([{ marker: '{{slide-picture: 1-2}}', document: 1, page: 2 }]);
    expect(
      fillSlideMarkers(bodyMd, [
        { marker: '{{slide-picture: 1-2}}', url: '/media/s.jpg', alt: 'Slide' },
      ]),
    ).toContain('![Slide](/media/s.jpg)\n*Chart*');
    expect(fillSlideMarkers(bodyMd, [])).toBe('A\n\n![Panel 1](/media/p.jpg)\n\nB');
  });

  it('reads both answer shapes', () => {
    expect(answerText({ choices: [{ message: { content: 'hi' } }] })).toBe('hi');
    expect(answerText({ response: 'yo' })).toBe('yo');
  });

  it('validates the form', () => {
    expect(RecapRequestSchema.safeParse({ eventId: '3' }).data).toMatchObject({
      eventId: 3,
      language: 'en',
      slidePictures: true,
      illustration: false,
    });
    expect(RecapRequestSchema.safeParse({}).success).toBe(false);
  });

  it('has a plain sentence in the Actions log', () => {
    const { parts } = describeAction(
      {
        actor: 'eric@example.com',
        action: 'ai-recap',
        entity: 'post',
        entityId: 4,
        before: null,
        after: { title: 'AI agents' },
      },
      emptyNames(),
    );
    const text = parts.map((p: Part) => (typeof p === 'string' ? p : p.text)).join('');
    expect(text).toBe('Had AI write the draft recap post “AI agents”');
  });
});
