import type { APIRoute } from 'astro';
import { TranscribeSchema } from '../../../../lib/ai-recap';
import { transcribe } from '../../../../lib/ai-recap-run';

// Admin only (middleware). One piece (about a minute) of a recording to text with Whisper. The
// admin's browser takes the sound out of the video or audio file and cuts it, so the Worker only
// passes the piece on.
export const POST: APIRoute = async ({ request }) => {
  const parsed = TranscribeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'No audio received.' }, { status: 400 });
  try {
    const { audio, language, prompt } = parsed.data;
    return Response.json({ text: await transcribe(audio, language, prompt) });
  } catch (e) {
    console.error('[ai-recap] transcribe failed', e);
    return Response.json({ error: 'Whisper could not read this piece.' }, { status: 502 });
  }
};
