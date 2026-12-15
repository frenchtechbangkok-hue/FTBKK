import { and, eq, inArray } from 'drizzle-orm';
import { getDb } from '../db';
import { registrations } from '../db/schema';

/**
 * Checks one attendee in (or undoes it), from the door's check-in screen or the phone app.
 * Returns the row, or null when it was already done or belongs to another event.
 */
export async function toggleCheckIn(id: number, eventId: number, undo: boolean) {
  const [row] = await getDb()
    .update(registrations)
    .set(
      undo
        ? { status: 'registered', checkedInAt: null }
        : { status: 'attended', checkedInAt: new Date() },
    )
    .where(
      and(
        eq(registrations.id, id),
        eq(registrations.eventId, eventId),
        inArray(registrations.status, undo ? ['attended'] : ['registered', 'waitlist']),
      ),
    )
    .returning({ id: registrations.id, status: registrations.status });
  return row ?? null;
}
