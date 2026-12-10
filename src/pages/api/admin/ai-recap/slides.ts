import type { APIRoute } from 'astro';
import { SlideImagesSchema, fillSlideMarkers } from '../../../../lib/ai-recap';
import { setPostBody } from '../../../../lib/ai-recap-run';

// Admin only (middleware). After the draft is written, the browser renders the slide pages the AI
// picked, uploads them (/api/admin/upload) and sends their addresses here: they replace the
// markers in the draft, and markers left without a picture are removed.
export const POST: APIRoute = async ({ request }) => {
  const parsed = SlideImagesSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Bad request.' }, { status: 400 });
  const { postId, images } = parsed.data;
  const ok = await setPostBody(postId, (body) => fillSlideMarkers(body, images));
  return ok
    ? Response.json({ ok: true })
    : Response.json({ error: 'No such post.' }, { status: 404 });
};
