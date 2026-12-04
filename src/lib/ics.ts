const fmt = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const escText = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/[,;]/g, (c) => `\\${c}`);
/** A parameter value (a name in CN=…): quoted, without the characters a quote can't hold. */
const param = (s: string) => `"${s.replace(/["\r\n]/g, '').trim()}"`;
/** Fold lines at 75 octets as RFC 5545 requires. */
const fold = (line: string) => line.replace(/(.{74})/g, '$1\r\n ').replace(/\r\n $/, '');

export function eventIcs(e: {
  slug: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  venue: string | null;
  address: string | null;
  summary: string | null;
  url: string;
  /** Online only: the webinar link is the location. */
  online?: boolean;
  /** The webinar link (online) or the live stream (at a venue). */
  onlineUrl?: string | null;
  cancelled?: boolean;
  /**
   * A calendar invitation (METHOD:REQUEST) instead of a plain calendar file: Outlook and Gmail
   * show it as a meeting invite (with Yes / No / Maybe) and put it in the calendar.
   */
  invite?: {
    /** Who the invite is from (replies to Yes / No go there). */
    organizer: { name: string; email: string };
    attendee: { name: string; email: string };
    /** Goes up with each invitation sent for the event, so a new one updates the old entry. */
    sequence: number;
    /** The words of the invitation (shown in the calendar entry); default: the event summary. */
    text?: string;
  };
}) {
  const end = e.endsAt ?? new Date(e.startsAt.getTime() + 2 * 3600 * 1000);
  const location =
    e.online && e.onlineUrl ? e.onlineUrl : [e.venue, e.address].filter(Boolean).join(', ');
  const online = e.onlineUrl
    ? `${e.online ? 'Join online' : 'Watch the live stream'}: ${e.onlineUrl}`
    : '';
  const inv = e.invite;
  const description = [inv?.text ?? e.summary ?? '', online, e.url].filter(Boolean).join('\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//La French Tech Bangkok//Events//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${e.cancelled ? 'CANCEL' : inv ? 'REQUEST' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${e.slug}@french-tech-bangkok.com`,
    ...(inv
      ? [
          `SEQUENCE:${inv.sequence}`,
          `ORGANIZER;CN=${param(inv.organizer.name)}:mailto:${inv.organizer.email}`,
          `ATTENDEE;CN=${param(inv.attendee.name)};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE:mailto:${inv.attendee.email}`,
          'TRANSP:OPAQUE',
        ]
      : []),
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(e.startsAt)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${escText(e.title)}`,
    `LOCATION:${escText(location)}`,
    `DESCRIPTION:${escText(description)}`,
    `URL:${e.url}`,
    `STATUS:${e.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
