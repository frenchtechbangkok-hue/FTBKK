import type { APIRoute } from 'astro';
import { z } from 'zod';
import { toggleCheckIn } from '../../../lib/checkin';

// Admin only (guarded in middleware). Toggles one attendee's check-in from the check-in screen.
export const POST: APIRoute = async ({ request }) => {
  const parsed = z
    .object({ id: z.number().int(), eventId: z.number().int(), undo: z.boolean().default(false) })
    .safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: 'Invalid input.' }, { status: 400 });
  const { id, eventId, undo } = parsed.data;
  const row = await toggleCheckIn(id, eventId, undo);
  if (!row) return Response.json({ error: 'Already done or not found.' }, { status: 409 });
  return Response.json(row);
};
