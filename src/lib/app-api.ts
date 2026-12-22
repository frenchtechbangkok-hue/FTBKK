/**
 * /api/app/*: the JSON API of the board's phone app (mobile/). Not behind Cloudflare Access (a
 * native app can't do its login); every call but sign-in carries the phone's token instead
 * (lib/app-auth.ts), checked against Settings > Mobile app on each request.
 */
import { z } from 'zod';
import { appDevice, finishSignIn, signOutDevice, startSignIn } from './app-auth';
import {
  APP_MESSAGE_FOLDERS,
  appAgenda,
  appAgendaEvent,
  appEmails,
  appMessage,
  appMessages,
  appEvent,
  appEvents,
  appHome,
  appListings,
  appMembers,
  appPost,
  appPosts,
  setPostStatus,
} from './app-data';
import { getDb } from '../db';
import { appDevices } from '../db/schema';
import { eq } from 'drizzle-orm';
import { applyMemberAction, MemberAdminAction } from './members';
import { DecisionForm, decide } from './moderation';
import { toggleCheckIn } from './checkin';
import { isExpoToken } from './app-push';
import { rateLimit } from './ratelimit';
import { sendEmail } from './email';
import { CODE_MINUTES } from './app-auth';
import { ALERTS, cleanPrefs, prefsFor, savePrefs, type StoredPrefs } from './alerts';
import { audit } from './orgs';
import { MessageAction, MessageReply, applyMessageAction, replyToMessage } from './messages';
import { EventAction, applyEventAction, eventById } from './agenda-admin';
import { adminFirstName } from './dashboard';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  });
const fail = (error: string, status = 400) => json({ error }, status);

const SignIn = z.object({ email: z.string().trim().toLowerCase().max(200).pipe(z.email()) });
const Verify = SignIn.extend({
  code: z.string().trim().min(6).max(12),
  device: z.string().trim().max(80).default('Phone'),
});
const DeviceUpdate = z.object({
  pushToken: z
    .string()
    .max(200)
    .refine(isExpoToken, 'Not an Expo push token.')
    .nullable()
    .optional(),
  notifyWaiting: z.boolean().optional(),
  notifyEvents: z.boolean().optional(),
});
const CheckIn = z.object({
  id: z.number().int(),
  eventId: z.number().int(),
  undo: z.boolean().default(false),
});
const PostAction = z.object({ action: z.enum(['publish', 'unpublish']) });
/** A message's buttons in the app: answer by email, add a note, or file it (Spam also blocks the sender's address, as on the web). */
const MessageAppAction = z.discriminatedUnion('action', [
  MessageReply.extend({ action: z.literal('reply') }),
  z.object({ action: z.literal('note'), body: z.string() }),
  z.object({ action: z.enum(['new', 'answered', 'handled', 'spam', 'deleted']) }),
]);
const AgendaAppAction = EventAction.pick({ action: true });

async function body(request: Request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Sign-in calls are limited per email and per connection, so codes can't be guessed or spammed. */
async function limited(request: Request, key: string, limit: number) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  return (
    !(await rateLimit(`app:${key}`, limit, 3600)) || !(await rateLimit(`app-ip:${ip}`, 40, 3600))
  );
}

export async function handleAppApi(request: Request, path: string): Promise<Response> {
  const method = request.method;
  const parts = path.split('/').filter(Boolean);
  const [route, idPart] = parts;
  const id = idPart && /^\d+$/.test(idPart) ? Number(idPart) : null;

  // ---------- sign-in (no token yet) ----------
  if (route === 'sign-in' && method === 'POST') {
    const parsed = SignIn.safeParse(await body(request));
    if (!parsed.success) return fail('Type a valid email address.');
    const { email } = parsed.data;
    if (await limited(request, `sign-in:${email}`, 5))
      return fail('Too many codes asked. Try again in an hour.', 429);
    const code = await startSignIn(email);
    if (code) {
      await sendEmail({
        to: email,
        subject: `${code} is your French Tech Bangkok app code`,
        campaign: 'app.sign-in',
        paragraphs: [
          `Your code to sign in to the French Tech Bangkok admin app: ${code}`,
          `It works for ${CODE_MINUTES} minutes. If you didn't ask for it, ignore this email.`,
        ],
      });
    }
    // The same answer either way: the app doesn't tell who is on the list.
    return json({ ok: true });
  }
  if (route === 'verify' && method === 'POST') {
    const parsed = Verify.safeParse(await body(request));
    if (!parsed.success) return fail('Type the 6-digit code from the email.');
    const { email, code, device } = parsed.data;
    if (await limited(request, `verify:${email}`, 10))
      return fail('Too many tries. Ask for a new code in an hour.', 429);
    const res = await finishSignIn(email, code, device);
    if ('error' in res) return fail(res.error, 401);
    return json({ token: res.token, email: res.device.email, deviceId: res.device.id });
  }

  // ---------- everything else needs a signed-in phone ----------
  const device = await appDevice(request);
  if (!device) return fail('Signed out. Sign in again.', 401);
  const actor = device.email;

  switch (`${method} ${route ?? ''}${id !== null ? '/:id' : ''}`) {
    case 'GET me': {
      const { prefs } = await prefsFor(device.email);
      return json({
        email: device.email,
        device: {
          id: device.id,
          name: device.name,
          push: !!device.pushToken,
          // For app builds from before the alert choices (lib/alerts.ts).
          notifyWaiting: prefs.newMember.push,
          notifyEvents: prefs.eventToday.push,
        },
      });
    }
    case 'POST device': {
      const parsed = DeviceUpdate.safeParse(await body(request));
      if (!parsed.success) return fail('Invalid settings.');
      const { pushToken, notifyWaiting, notifyEvents } = parsed.data;
      if (pushToken !== undefined)
        await getDb().update(appDevices).set({ pushToken }).where(eq(appDevices.id, device.id));
      // The two switches of older app builds now set the person's alert choices.
      const old: StoredPrefs = {};
      if (notifyWaiting !== undefined)
        for (const k of ['newMember', 'listing', 'message']) old[k] = { push: notifyWaiting };
      if (notifyEvents !== undefined) old.eventToday = { push: notifyEvents };
      if (Object.keys(old).length) await savePrefs(device.email, old);
      return json({ ok: true });
    }
    case 'GET alerts': {
      const p = await prefsFor(device.email);
      return json({
        alerts: ALERTS.map((a) => ({
          key: a.key,
          label: a.label,
          hint: a.hint,
          ...p.prefs[a.key],
        })),
        push: !!device.pushToken,
      });
    }
    case 'POST alerts': {
      const changes = cleanPrefs((await body(request)) as unknown);
      if (!Object.keys(changes).length) return fail('Nothing to change.');
      const { before, after } = await savePrefs(device.email, changes);
      await audit(
        actor,
        'alert-prefs',
        'settings',
        null,
        { prefs: before },
        {
          prefs: after,
          email: device.email,
          from: 'app',
        },
      );
      return json({ ok: true });
    }
    case 'POST sign-out':
      await signOutDevice(device.id, actor, device.email);
      return json({ ok: true });
    case 'GET home':
      return json(await appHome(device.email));
    case 'GET members': {
      const tab = new URL(request.url).searchParams.get('tab') === 'recent' ? 'recent' : 'review';
      return json({ members: await appMembers(tab) });
    }
    case 'POST members': {
      const parsed = MemberAdminAction.safeParse(await body(request));
      if (!parsed.success || !['review', 'suspend'].includes(parsed.data.action))
        return fail(parsed.success ? 'Not allowed from the app.' : parsed.error.issues[0]!.message);
      return json({ message: await applyMemberAction(parsed.data, actor) });
    }
    case 'GET listings':
      return json({ items: await appListings() });
    case 'POST listings': {
      const parsed = DecisionForm.safeParse(await body(request));
      if (!parsed.success) return fail('Invalid decision.');
      const error = await decide(parsed.data, actor);
      return error ? fail(error) : json({ ok: true });
    }
    case 'GET events':
      return json(await appEvents());
    case 'GET events/:id': {
      const data = await appEvent(id!);
      return data ? json(data) : fail('This event no longer exists.', 404);
    }
    case 'POST checkin': {
      const parsed = CheckIn.safeParse(await body(request));
      if (!parsed.success) return fail('Invalid input.');
      const { id: regId, eventId, undo } = parsed.data;
      const row = await toggleCheckIn(regId, eventId, undo);
      return row ? json(row) : fail('Already done or not found.', 409);
    }
    case 'GET posts':
      return json({ posts: await appPosts() });
    case 'GET posts/:id': {
      const post = await appPost(id!);
      return post ? json(post) : fail('This post no longer exists.', 404);
    }
    case 'POST posts/:id': {
      const parsed = PostAction.safeParse(await body(request));
      if (!parsed.success) return fail('Invalid action.');
      const res = await setPostStatus(id!, parsed.data.action === 'publish', actor);
      return res ? json(res) : fail('This post no longer exists.', 404);
    }
    case 'GET emails':
      return json(await appEmails());
    case 'GET messages': {
      const f = new URL(request.url).searchParams.get('folder');
      return json(await appMessages(APP_MESSAGE_FOLDERS.find((x) => x === f) ?? 'new'));
    }
    case 'GET messages/:id': {
      const m = await appMessage(id!);
      return m ? json(m) : fail('This message no longer exists.', 404);
    }
    case 'POST messages/:id': {
      const parsed = MessageAppAction.safeParse(await body(request));
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid action.');
      const a = parsed.data;
      if (a.action === 'reply') {
        if (await limited(request, `reply:${actor}`, 60))
          return fail('Too many replies in an hour. Try again later.', 429);
        const res = await replyToMessage(id!, a.body, actor, await adminFirstName(actor));
        return 'error' in res ? fail(res.error) : json({ message: 'Reply sent.' });
      }
      const action = MessageAction.safeParse(
        a.action === 'note'
          ? { action: 'note', ids: [id], body: a.body }
          : { action: a.action, ids: [id], block: a.action === 'spam' ? 'address' : undefined },
      );
      if (!action.success) return fail(action.error.issues[0]?.message ?? 'Invalid action.');
      return json({ message: await applyMessageAction(action.data, actor) });
    }
    case 'GET agenda':
      return json(await appAgenda());
    case 'GET agenda/:id': {
      const e = await appAgendaEvent(id!);
      return e ? json(e) : fail('This event no longer exists.', 404);
    }
    case 'POST agenda/:id': {
      const parsed = AgendaAppAction.safeParse(await body(request));
      if (!parsed.success) return fail('Invalid action.');
      const e = await eventById(id!);
      if (!e) return fail('This event no longer exists.', 404);
      await applyEventAction(e, parsed.data.action, actor);
      return json(await appAgendaEvent(id!));
    }
  }
  return fail('Not found.', 404);
}
