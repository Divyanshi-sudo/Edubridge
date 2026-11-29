import { supabase } from './supabase';

export type TimetableAvailability = {
  user_id?: string;
  day: string;
  start_time: string;
  end_time: string;
};

export type TimetableSlot = {
  day: string;
  start: string;
  end: string;
};

function toDatabaseTime(value: string): string {
  const match = value.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) throw new Error(`Could not understand timetable time: ${value}`);
  let hours = Number(match[1]) % 12;
  if (match[3].toUpperCase() === 'PM') hours += 12;
  return `${String(hours).padStart(2, '0')}:${match[2]}:00`;
}

export async function getAuthenticatedUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in before loading or saving a timetable.');
  return data.user.id;
}

export async function loadTimetableAvailability(userId: string): Promise<TimetableAvailability[]> {
  const { data, error } = await supabase
    .from('student_availability')
    .select('user_id, day, start_time, end_time')
    .eq('user_id', userId)
    .order('day')
    .order('start_time');
  if (error) throw error;
  console.info('Timetable availability fetch', {
    requestedUserId: userId,
    slotCount: data?.length ?? 0,
    fetchedUserIds: [...new Set((data ?? []).map((slot) => slot.user_id))],
  });
  return (data ?? []) as TimetableAvailability[];
}

export async function saveTimetableAvailability(
  expectedUserId: string,
  slots: TimetableSlot[],
): Promise<number> {
  const userId = await getAuthenticatedUserId();
  if (userId !== expectedUserId) {
    throw new Error('The signed-in account changed. Reload the page and try again.');
  }
  if (!slots.length) throw new Error('No free periods were detected in the timetable.');

  const availability = slots.map((slot) => ({
    day: slot.day,
    start_time: toDatabaseTime(slot.start),
    end_time: toDatabaseTime(slot.end),
  }));
  console.info('Saving extracted timetable availability', { userId, extractedSlotCount: availability.length });

  const { data, error } = await supabase.rpc('save_timetable_availability', {
    p_availability: availability,
  });
  if (error) throw error;

  const savedCount = typeof data === 'number' ? data : Number(data);
  console.info('Timetable availability RPC result', { userId, savedSlotCount: savedCount, result: data });
  const saved = await loadTimetableAvailability(userId);
  const requestedKeys = new Set(availability.map((slot) => `${slot.day}|${slot.start_time.slice(0, 5)}|${slot.end_time.slice(0, 5)}`));
  const matchingCount = saved.filter((slot) => requestedKeys.has(`${slot.day}|${slot.start_time.slice(0, 5)}|${slot.end_time.slice(0, 5)}`)).length;
  console.info('Timetable availability round-trip verification', {
    authenticatedUserId: userId,
    extractedSlotCount: availability.length,
    rpcSavedCount: savedCount,
    fetchedSlotCount: saved.length,
    matchingSlotCount: matchingCount,
  });
  if (!Number.isFinite(savedCount) || matchingCount === 0) {
    throw new Error(`Supabase returned ${String(data)} from the save RPC, but no uploaded periods were readable for the signed-in account. Check the RPC write and student_availability RLS policy.`);
  }
  return matchingCount;
}

export function databaseSlotsToDisplay(slots: TimetableAvailability[]): TimetableSlot[] {
  return slots.map((slot) => {
    const [hourPart, minutePart] = slot.start_time.split(':');
    const [endHourPart, endMinutePart] = slot.end_time.split(':');
    const format = (hourText: string, minuteText: string) => {
      const hour = Number(hourText);
      const period = hour >= 12 ? 'PM' : 'AM';
      return `${hour % 12 || 12}:${minuteText} ${period}`;
    };
    return { day: slot.day, start: format(hourPart, minutePart), end: format(endHourPart, endMinutePart) };
  });
}
