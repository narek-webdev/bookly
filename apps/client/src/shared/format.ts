export const businessZone = "Asia/Yerevan";

const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: businessZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const date = new Intl.DateTimeFormat("en-GB", { timeZone: businessZone, dateStyle: "medium" });
const time = new Intl.DateTimeFormat("en-GB", { timeZone: businessZone, timeStyle: "short" });
const currency = new Intl.NumberFormat("en-AM", {
  style: "currency",
  currency: "AMD",
  currencyDisplay: "code",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatPrice = (value: string) => currency.format(Number(value));
export const formatDate = (value: string) => date.format(new Date(value));
export const formatTime = (value: string) => time.format(new Date(value));
export const formatInstant = (value: string) => `${formatDate(value)} · ${formatTime(value)}`;

export function businessFields(value: Date | string = new Date()) {
  const fields = Object.fromEntries(
    parts.formatToParts(new Date(value)).map(({ type, value }) => [type, value]),
  );
  return {
    date: `${fields.year}-${fields.month}-${fields.day}`,
    time: `${fields.hour}:${fields.minute}`,
    second: fields.second,
  };
}

function civilMilliseconds(date: string, time: string) {
  const stamp = `${date}T${time}Z`;
  return Date.parse(stamp);
}

// Project a civil time onto UTC, then use Intl's zone projection to solve for its instant.
export function businessInstant(date: string, time = "00:00"): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return;
  const civil = civilMilliseconds(date, time);
  if (!Number.isFinite(civil) || new Date(civil).toISOString().slice(0, 16) !== `${date}T${time}`)
    return;
  let candidate = civil;
  for (let attempt = 0; attempt < 4; attempt++) {
    const output = businessFields(new Date(candidate));
    if (output.date === date && output.time === time && output.second === "00")
      return new Date(candidate).toISOString();
    candidate += civil - civilMilliseconds(output.date, `${output.time}:${output.second}`);
  }
}

export function addDays(date: string, days: number) {
  return new Date(civilMilliseconds(date, "00:00") + days * 86_400_000).toISOString().slice(0, 10);
}

export function dateBounds(from: string, through: string) {
  return {
    from: from ? businessInstant(from) : undefined,
    to: through && businessInstant(through) ? businessInstant(addDays(through, 1)) : undefined,
  };
}
