// Post dates carry no time: without UTC, a server west of it shows the day before.
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

export function formatPostDate(date: string) {
  return dateFormatter.format(new Date(date));
}
