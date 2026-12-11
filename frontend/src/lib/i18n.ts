export function pickLocalizedText(
  _locale: string,
  english: string | null | undefined
): string {
  return english ?? "";
}

export function formatPaiseToInr(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "Price on request";
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

export function formatEventDateAsiaKolkata(
  isoDate: string | null | undefined,
  confirmed: boolean,
  dateNote?: string | null
): string {
  if (!confirmed || !isoDate) {
    return dateNote || "Dates to be announced";
  }
  const parsed = new Date(`${isoDate}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) {
    return dateNote || isoDate;
  }
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}
