/**
 * Talks to the site's /api/app/* (src/lib/app-api.ts in the website). The phone's token, given
 * once at sign-in, lives in the secure storage (Keychain on iPhone, Keystore on Android).
 */
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** The website; EXPO_PUBLIC_SITE_URL overrides app.json (a local copy of the site, a preview). */
export const SITE_URL: string =
  process.env.EXPO_PUBLIC_SITE_URL ??
  (Constants.expoConfig?.extra?.siteUrl as string | undefined) ??
  'https://french-tech-bangkok.com';

const TOKEN_KEY = 'ftbkk-admin-token';

let token: string | null = null;
let onSignedOut: (() => void) | null = null;

// In a browser (`npx expo start --web`, for trying the screens) there is no secure storage.
const web = Platform.OS === 'web';

export async function loadToken() {
  token = web ? localStorage.getItem(TOKEN_KEY) : await SecureStore.getItemAsync(TOKEN_KEY);
  return token;
}

export async function saveToken(value: string | null) {
  token = value;
  if (web) {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } else if (value) await SecureStore.setItemAsync(TOKEN_KEY, value);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

/** Called when the site answers 401 (signed out from Settings, or removed from the list). */
export function whenSignedOut(fn: () => void) {
  onSignedOut = fn;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SITE_URL}/api/app/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('No connection. Check your internet and try again.', 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('verify')) {
      await saveToken(null);
      onSignedOut?.();
    }
    throw new ApiError(data.error ?? `The site answered ${res.status}.`, res.status);
  }
  return data;
}

// ---------- what the site sends (dates are ISO strings) ----------

export interface Figures {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  complained: number;
}

export interface Home {
  greeting: string;
  waiting: {
    count: number;
    label: string;
    note: string | null;
    alert: boolean;
    screen: string | null;
    url: string;
  }[];
  week: {
    registrations: { total: number; previous: number; series: number[] };
    members: { total: number; previous: number; series: number[] };
  };
  events: (EventRow & { when: string })[];
  activity: { at: string; kind: string; text: string }[];
}

export interface Member {
  id: number;
  name: string;
  email: string;
  company: string | null;
  jobTitle: string | null;
  linkedin: string | null;
  profile: string;
  interests: string[];
  howHeard: string | null;
  status: string;
  joinedAt: string;
  reviewedBy: string | null;
  notes: string | null;
}

export interface ReviewItem {
  kind: 'listing' | 'change' | 'claim' | 'membership';
  kindLabel: string;
  id: number;
  title: string;
  at: string;
  org: { id: number; name: string; website: string | null; logo: string | null };
  details: { label: string; value: string }[];
  diff: { field: string; before: string; after: string }[];
  url: string;
}

export interface EventRow {
  id: number;
  title: string;
  startsAt: string;
  endsAt?: string | null;
  venue: string | null;
  online: boolean;
  status?: string;
  capacity: number | null;
  noCheckIn: boolean;
  noRegistration: boolean;
  registered: number;
  attended: number;
  waitlist: number;
}

export interface Person {
  id: number;
  name: string;
  email: string | null;
  company: string | null;
  phone: string | null;
  status: 'registered' | 'attended' | 'waitlist';
  guests: number;
  note: string | null;
  walkIn: boolean;
  checkedInAt: string | null;
  code: string;
}

export interface EventDetail {
  event: EventRow & { url: string };
  people: Person[];
  webCheckIn: string;
}

export interface PostRow {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  status: 'draft' | 'published';
  publishedAt: string | null;
  updatedAt: string;
  authors: string[];
  cover: string | null;
  url: string;
}

export interface PostDetail extends PostRow {
  bodyMd: string;
  /** The text as the blog shows it (safe HTML, absolute links and pictures); older sites: none. */
  html?: string;
  editUrl: string;
}

export type MessageFolder = 'new' | 'answered' | 'handled';

export interface MessageRow {
  id: number;
  name: string;
  email: string;
  company: string | null;
  topic: string;
  preview: string;
  status: MessageFolder | 'spam' | 'deleted';
  createdAt: string;
}

export interface Messages {
  folder: MessageFolder;
  counts: Record<MessageFolder, number>;
  messages: MessageRow[];
}

export interface MessageDetail extends MessageRow {
  message: string;
  folderLabel: string;
  details: { label: string; value: string }[];
  notes: { id: number; kind: 'note' | 'status'; body: string; author: string; at: string }[];
  url: string;
}

export interface AgendaRow {
  id: number;
  title: string;
  status: 'pending' | 'review' | 'published' | 'hidden' | 'rejected';
  when: string;
  startsAt: string | null;
  region: string;
  city: string | null;
  organiser: string | null;
  price: string | null;
  big: boolean;
  image: string | null;
  warnings: number;
  maybeDuplicate: boolean;
}

export interface Agenda {
  review: AgendaRow[];
  upcoming: AgendaRow[];
  upcomingTotal: number;
  url: string;
}

export interface AgendaDetail extends AgendaRow {
  summary: string | null;
  description: string | null;
  venue: string | null;
  address: string | null;
  language: string | null;
  topics: string[];
  lineup: string[];
  notes: string[];
  foundVia: string;
  suggestedBy: string | null;
  duplicateOf: { id: number; title: string; status: string } | null;
  link: string;
  publicUrl: string | null;
  editUrl: string;
}

export interface Emails {
  last30Days: Figures | null;
  scheduled: { id: number; subject: string; scheduledAt: string | null; url: string }[];
  newsletters: {
    id: number;
    subject: string;
    status: string;
    sentAt: string | null;
    recipients: number | null;
    sentCount: number | null;
    figures: Figures | null;
    url: string;
  }[];
  community: {
    id: number;
    subject: string;
    audience: string;
    recipients: number;
    sentBy: string;
    at: string;
    figures: Figures | null;
  }[];
}

export interface Me {
  email: string;
  device: {
    id: number;
    name: string;
    push: boolean;
  };
}

/** One team alert and how this person gets it (the site's lib/alerts.ts). */
export interface AlertChoice {
  key: string;
  label: string;
  hint: string;
  push: boolean;
  email: boolean;
}

export interface Alerts {
  alerts: AlertChoice[];
  /** Notifications allowed on this phone. */
  push: boolean;
}
