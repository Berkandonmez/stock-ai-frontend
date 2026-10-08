const turkeyDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Istanbul",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function calendarParts(date: Date) {
  const parts = turkeyDateTime.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  const year = part("year"), month = part("month"), day = part("day");
  return {
    dayNumber: Date.UTC(Number(year), Number(month) - 1, Number(day)) / 86400000,
    date: `${day}.${month}.${year}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

/** KAP's offset-free publication times are Turkey-local, not device-local. */
export function formatRelativeDate(
  value: string | null | undefined, now: Date = new Date()
): string {
  if (!value) return "Tarih bilgisi yok";
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value)
    ? `${value}+03:00` : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "Tarih okunamadı";
  const target = calendarParts(date);
  const daysAgo = calendarParts(now).dayNumber - target.dayNumber;
  const label = daysAgo === 0 ? "Bugün" : daysAgo === 1 ? "Dün" : target.date;
  return `${label} ${target.time}`;
}
