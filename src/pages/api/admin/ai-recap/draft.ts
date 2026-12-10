import type { APIRoute } from 'astro';
import { RecapRequestSchema } from '../../../../lib/ai-recap';
import { eventById, writeRecapPost } from '../../../../lib/ai-recap-run';

// Admin only (middleware). Writes a recap post of a past event with Workers AI and saves it as a
// draft. Answers with one JSON object per line: {step} while working (also every 15 s, so the
// connection stays open during the minute or two the model writes), then {done, postId, slides}
// or {error}.
export const POST: APIRoute = async ({ request, locals }) => {
  const parsed = RecapRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Pick a past event.' }, { status: 400 });
  const event = await eventById(parsed.data.eventId);
  if (!event || event.startsAt > new Date())
    return Response.json({ error: 'This event has not happened yet.' }, { status: 400 });

  const enc = new TextEncoder();
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const send = (o: unknown) => writer.write(enc.encode(`${JSON.stringify(o)}\n`)).catch(() => {});
  let last = '';
  const step = (text: string) => {
    last = text;
    void send({ step: text });
  };
  const keepAlive = setInterval(() => void send({ step: last, wait: true }), 15_000);
  const job = writeRecapPost(event, parsed.data, locals.adminEmail ?? 'admin', step)
    .then((r) => send({ done: true, ...r }))
    .catch((e: unknown) => {
      console.error('[ai-recap] failed', e);
      return send({
        error: `The AI could not write the post (${e instanceof Error ? e.message : 'unknown error'}). Try again in a minute.`,
      });
    })
    .finally(() => {
      clearInterval(keepAlive);
      return writer.close().catch(() => {});
    });
  locals.cfContext.waitUntil(job);
  return new Response(readable, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' },
  });
};
