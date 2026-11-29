import type { PDFTextItem } from './pdfExtractor';

export type FreeSlot = {
  day: string;
  start: string;
  end: string;
};

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function normalize(text: string) {
  return text.toLowerCase().trim();
}

function parseDay(text: string): string | null {
  const value = normalize(text).replace(/[^a-z]/g, '');
  return DAYS.find((day) => normalize(day) === value) ?? null;
}

function parseTime(text: string): { start: number; end: number } | null {
  const normalized = text
    .replace(/[.]/g, ':')
    .replace(/\s*([-–—])\s*/g, '$1')
    .replace(/\s*:\s*/g, ':');
  const match = normalized.match(/(\d{1,2}):?(\d{2})[-–—](\d{1,2}):?(\d{2})/);
  if (!match) return null;

  const startHour = Number(match[1]);
  const startMinute = Number(match[2]);
  const endHour = Number(match[3]);
  const endMinute = Number(match[4]);
  const start = startHour * 100 + startMinute;
  const end = endHour * 100 + endMinute;

  if (startHour > 23 || endHour > 23 || startMinute > 59 || endMinute > 59 || end <= start) return null;
  return { start, end };
}

function formatTime(value: number): string {
  const hour = Math.floor(value / 100);
  const minute = value % 100;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

type PositionedDay = { day: string; x: number; y: number };
type PositionedTime = { start: number; end: number; x: number; y: number };

function collectTimeItems(items: PDFTextItem[]): PositionedTime[] {
  const times: PositionedTime[] = [];
  const consumed = new Set<number>();

  items.forEach((item, index) => {
    if (consumed.has(index)) return;
    const centerX = item.x + item.width / 2;
    const centerY = item.y + item.height / 2;
    const complete = parseTime(item.text);
    if (complete) {
      times.push({ ...complete, x: centerX, y: centerY });
      consumed.add(index);
      return;
    }

    // OCR often sees narrow timetable headings on two lines, for example
    // "08:00-" above "09:00". Rejoin those fragments in the same column.
    const start = item.text.trim().match(/^(\d{1,2}):?(\d{2})\s*[-–—]$/);
    if (!start) return;
    let bestIndex = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    items.forEach((candidate, candidateIndex) => {
      if (candidateIndex === index || consumed.has(candidateIndex)) return;
      const end = candidate.text.trim().match(/^(\d{1,2}):?(\d{2})$/);
      if (!end) return;
      const candidateX = candidate.x + candidate.width / 2;
      const candidateY = candidate.y + candidate.height / 2;
      const xDistance = Math.abs(centerX - candidateX);
      const yDistance = Math.abs(centerY - candidateY);
      if (xDistance > Math.max(12, item.width, candidate.width) || yDistance > 36) return;
      const distance = xDistance + yDistance;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = candidateIndex;
      }
    });
    if (bestIndex < 0) return;
    const end = items[bestIndex].text.trim().match(/^(\d{1,2}):?(\d{2})$/)!;
    const parsed = parseTime(`${start[1]}:${start[2]}-${end[1]}:${end[2]}`);
    if (!parsed) return;
    const endItem = items[bestIndex];
    times.push({ ...parsed, x: (centerX + endItem.x + endItem.width / 2) / 2, y: (centerY + endItem.y + endItem.height / 2) / 2 });
    consumed.add(index);
    consumed.add(bestIndex);
  });

  return times;
}

function boundaries(centers: number[], fallbackGap: number) {
  return centers.map((center, index) => {
    const previous = centers[index - 1];
    const next = centers[index + 1];
    return {
      start: previous === undefined ? center - (next === undefined ? fallbackGap : next - center) / 2 : (previous + center) / 2,
      end: next === undefined ? center + (previous === undefined ? fallbackGap : center - previous) / 2 : (center + next) / 2,
    };
  });
}

function parsePage(items: PDFTextItem[]): FreeSlot[] {
  const dayItems: PositionedDay[] = items.flatMap((item) => {
    const day = parseDay(item.text);
    return day ? [{ day, x: item.x + item.width / 2, y: item.y + item.height / 2 }] : [];
  });
  const timeItems = collectTimeItems(items);
  if (dayItems.length < 2 || timeItems.length < 2) return [];

  const daySpreadX = Math.max(...dayItems.map((item) => item.x)) - Math.min(...dayItems.map((item) => item.x));
  const daySpreadY = Math.max(...dayItems.map((item) => item.y)) - Math.min(...dayItems.map((item) => item.y));
  const timeSpreadX = Math.max(...timeItems.map((item) => item.x)) - Math.min(...timeItems.map((item) => item.x));
  const timeSpreadY = Math.max(...timeItems.map((item) => item.y)) - Math.min(...timeItems.map((item) => item.y));
  const daysAreRows = daySpreadY > daySpreadX && timeSpreadX > timeSpreadY;

  if (daysAreRows) {
    // Rotated landscape timetables commonly have weekdays down the first
    // column and hourly periods across the top row.
    const days = dayItems.sort((a, b) => a.y - b.y);
    const sortedTimeItems = [...timeItems].sort((a, b) => a.x - b.x);
    const timesByPeriod = new Map<string, PositionedTime & { columns: number[] }>();
    sortedTimeItems.forEach((time, index) => {
      const key = `${time.start}|${time.end}`;
      const period = timesByPeriod.get(key) ?? { ...time, columns: [] };
      period.columns.push(index);
      timesByPeriod.set(key, period);
    });
    const orderedTimes = [...timesByPeriod.values()].sort((a, b) => a.x - b.x);
    const times: (PositionedTime & { columns: number[] })[] = [];
    let lastPeriodEnd = -1;
    for (const time of orderedTimes) {
      // Some timetable exports repeat morning columns at the far right after
      // the evening columns. Treat the first chronological sequence as the grid.
      if (time.start < lastPeriodEnd) continue;
      times.push(time);
      lastPeriodEnd = time.end;
    }
    const dayBands = boundaries(days.map((day) => day.y), 100);
    const timeBands = boundaries(sortedTimeItems.map((time) => time.x), 80);
    const freeSlots: FreeSlot[] = [];

    days.forEach((day, dayIndex) => {
      const freePeriods: { start: number; end: number }[] = [];
      times.forEach((time) => {
        const dayBand = dayBands[dayIndex];
        const occupied = time.columns.some((columnIndex) => {
          const timeBand = timeBands[columnIndex];
          return items.some((item) => {
            if (parseDay(item.text) || parseTime(item.text) || !item.text.trim()) return false;
            const itemRight = item.x + item.width;
            const itemBottom = item.y + item.height;
            return itemRight > timeBand.start && item.x < timeBand.end &&
              itemBottom > dayBand.start && item.y < dayBand.end;
          });
        });
        if (!occupied) freePeriods.push({ start: time.start, end: time.end });
      });

      const merged: { start: number; end: number }[] = [];
      for (const period of freePeriods.sort((a, b) => a.start - b.start)) {
        const previous = merged.at(-1);
        if (previous && previous.end === period.start) previous.end = period.end;
        else merged.push({ ...period });
      }
      merged.forEach((period) => freeSlots.push({ day: day.day, start: formatTime(period.start), end: formatTime(period.end) }));
    });
    return freeSlots;
  }

  // Traditional format: weekdays across the page, time rows down the page.
  const days = dayItems.sort((a, b) => a.x - b.x);
  const times = timeItems.sort((a, b) => a.y - b.y);
  const dayBands = boundaries(days.map((day) => day.x), 100);
  const timeBands = boundaries(times.map((time) => time.y), 40);
  const freeSlots: FreeSlot[] = [];

  days.forEach((day, dayIndex) => {
    const freePeriods: { start: number; end: number }[] = [];
    times.forEach((time, timeIndex) => {
      const dayBand = dayBands[dayIndex];
      const timeBand = timeBands[timeIndex];
      const occupied = items.some((item) => {
        if (parseDay(item.text) || parseTime(item.text) || !item.text.trim()) return false;
        const itemRight = item.x + item.width;
        const itemBottom = item.y + item.height;
        return itemRight > dayBand.start && item.x < dayBand.end &&
          itemBottom > timeBand.start && item.y < timeBand.end;
      });
      if (!occupied) freePeriods.push({ start: time.start, end: time.end });
    });

    const merged: { start: number; end: number }[] = [];
    for (const period of freePeriods.sort((a, b) => a.start - b.start)) {
      const previous = merged.at(-1);
      if (previous && previous.end === period.start) previous.end = period.end;
      else merged.push({ ...period });
    }
    merged.forEach((period) => freeSlots.push({ day: day.day, start: formatTime(period.start), end: formatTime(period.end) }));
  });

  return freeSlots;
}

export function parseTimetableItems(items: PDFTextItem[]) {
  const pageIds = [...new Set(items.map((item) => item.page))];
  const pages = pageIds.length ? pageIds : [1];
  const freeSlots = pages.flatMap((page) => parsePage(items.filter((item) => item.page === page)));
  const unique = new Map(freeSlots.map((slot) => [`${slot.day}|${slot.start}|${slot.end}`, slot]));
  return { freeSlots: [...unique.values()] };
}
