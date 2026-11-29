import type { AutomationSchedule } from '../contract';

export function nextOccurrence(schedule: AutomationSchedule, after: number): number | null {
  if (schedule.kind === 'once') {
    const at = Date.parse(schedule.at);
    return at > after ? at : null;
  }

  const day = new Date(after);
  const offset = schedule.kind === 'weekly' ? (schedule.weekday - day.getDay() + 7) % 7 : 0;
  const at = (days: number) =>
    new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate() + days,
      schedule.hour,
      schedule.minute,
    ).getTime();
  const candidate = at(offset);
  return candidate > after ? candidate : at(offset + (schedule.kind === 'weekly' ? 7 : 1));
}
