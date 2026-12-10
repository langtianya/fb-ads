/** Interpret a wall-clock input in the selected zone, never the host zone. */
export function apiScheduleTime(value: string, timezone: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) throw new Error('开始时间格式无效');
  const parts = match.slice(1).map((part) => Number(part ?? 0));
  const [year, month, day, hour, minute, second] = parts;
  const wall = Date.UTC(year!, month! - 1, day!, hour!, minute!, second!);
  if (new Date(wall).toISOString().slice(0, 19) !== `${value.slice(0, 16)}:${String(second).padStart(2, '0')}`) {
    throw new Error('开始时间格式无效');
  }
  let formatter: Intl.DateTimeFormat;
  try {
    if (!timezone.trim()) throw new Error();
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });
  } catch { throw new Error('排期时区无效，请检查时区配置'); }
  const localTimestamp = (instant: number) => {
    const fields = Object.fromEntries(formatter.formatToParts(instant).map((part) => [part.type, part.value]));
    return Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day), Number(fields.hour), Number(fields.minute), Number(fields.second));
  };
  // Sample both sides of a timezone transition to detect gaps and overlaps.
  const offsets = new Set<number>();
  for (let hours = -48; hours <= 48; hours += 6) {
    const instant = wall + hours * 3_600_000;
    offsets.add(localTimestamp(instant) - instant);
  }
  const matches = [...offsets].map((offset) => wall - offset).filter((instant) => localTimestamp(instant) === wall);
  if (!matches.length) throw new Error('开始时间在所选时区不存在（夏令时切换），请选择其他时间');
  if (matches.length > 1) throw new Error('开始时间在所选时区存在歧义（冬令时切换），请选择其他时间');
  return new Date(matches[0]!).toISOString();
}
