/** An ISO currency code offered by the API (/meta currencies), e.g. "NGN", "USD", "GHS". */
export type Currency = string;

const locales: Record<string, string> = { NGN: "en-NG", GHS: "en-GH", KES: "en-KE", ZAR: "en-ZA", GBP: "en-GB", EUR: "en-IE", CAD: "en-CA", USD: "en-US" };

/** Always with two decimals (₦6,000,004.00) unless compact. Formats an amount already in `currency` (e.g. a budget exactly as the sender typed it). */
export function moneyIn(amount: number | null | undefined, currency: Currency = "USD", opts?: { compact?: boolean }) {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat(locales[currency] ?? "en-US", {
    style: "currency",
    currency,
    notation: opts?.compact ? "compact" : "standard",
    maximumFractionDigits: opts?.compact ? 1 : 2,
    minimumFractionDigits: opts?.compact ? 0 : 2,
  }).format(amount);
}

/** Prices are stored in USD (platform base currency) and shown in another currency at its rate per US dollar. */
export function money(usd: number | null | undefined, currency: Currency = "USD", perUsd = 1, opts?: { compact?: boolean }) {
  if (usd === null || usd === undefined || Number.isNaN(usd)) return "—";
  return moneyIn(usd * (currency === "USD" ? 1 : perUsd), currency, opts);
}

/** A wish's estimate or cash amount exactly as its owner typed it, and the USD amount it stands for. Null on older wishes. */
export type TypedAmount = { amount: number; currency: Currency; usd: number } | null | undefined;

/** A wish's amount in `currency`: as typed when it was typed in that currency, otherwise converted. Part of it (raised so far, still to
 * go) is worked out in proportion so the parts add up, unless the exchange rate has moved since. */
export function wishAmount(usd: number, typed: TypedAmount, currency: Currency, perUsd = 1) {
  const rate = currency === "USD" ? 1 : perUsd;
  if (!typed || typed.currency !== currency || !typed.usd) return usd * rate;
  if (usd === typed.usd) return typed.amount;
  return Math.abs(typed.amount / rate - typed.usd) <= 0.01 ? (usd / typed.usd) * typed.amount : usd * rate;
}

/** The symbol for a currency, e.g. "₦" or "GH₵", for labelling amount inputs. */
export function currencySymbol(currency: Currency) {
  return new Intl.NumberFormat(locales[currency] ?? "en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
}

/** A sensible default currency from where the browser says it is (time zone first, then language region), among the currencies
 * VeilWish offers. It knows more currencies than the defaults, so a currency staff add later becomes the default where it's used. */
export function guessCurrency(available: string[]): Currency {
  const byZone: Record<string, string> = {
    "Africa/Lagos": "NGN", "Africa/Accra": "GHS", "Africa/Nairobi": "KES", "Africa/Johannesburg": "ZAR", "Africa/Cairo": "EGP",
    "Africa/Casablanca": "MAD", "Africa/Kampala": "UGX", "Africa/Dar_es_Salaam": "TZS", "Africa/Kigali": "RWF", "Africa/Addis_Ababa": "ETB",
    "Africa/Lusaka": "ZMW", "Africa/Harare": "USD", "Africa/Douala": "XAF", "Africa/Libreville": "XAF", "Africa/Dakar": "XOF",
    "Africa/Abidjan": "XOF", "Africa/Lome": "XOF", "Africa/Porto-Novo": "XOF", "Africa/Bamako": "XOF", "Africa/Ouagadougou": "XOF",
    "Africa/Monrovia": "LRD", "Africa/Freetown": "SLE", "Africa/Banjul": "GMD",
    "Europe/London": "GBP", "Europe/Zurich": "CHF", "Asia/Dubai": "AED", "Asia/Riyadh": "SAR", "Asia/Kolkata": "INR",
    "America/Toronto": "CAD", "America/Vancouver": "CAD", "Australia/Sydney": "AUD", "Australia/Melbourne": "AUD",
  };
  const byRegion: Record<string, string> = {
    NG: "NGN", GH: "GHS", KE: "KES", ZA: "ZAR", EG: "EGP", MA: "MAD", UG: "UGX", TZ: "TZS", RW: "RWF", ET: "ETB", ZM: "ZMW",
    CM: "XAF", GA: "XAF", SN: "XOF", CI: "XOF", TG: "XOF", BJ: "XOF", ML: "XOF", BF: "XOF", LR: "LRD", SL: "SLE", GM: "GMD",
    GB: "GBP", CA: "CAD", US: "USD", AU: "AUD", AE: "AED", SA: "SAR", IN: "INR", CH: "CHF",
    IE: "EUR", DE: "EUR", FR: "EUR", NL: "EUR", ES: "EUR", IT: "EUR", BE: "EUR", PT: "EUR",
  };
  // Most specific first; the first one VeilWish offers wins.
  const candidates: (string | undefined)[] = [];
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    candidates.push(byZone[zone]);
    const region = new Intl.Locale(navigator.language).maximize().region;
    candidates.push(region ? byRegion[region] : undefined);
    if (zone.startsWith("Europe/")) candidates.push("EUR");
  } catch {
    /* fall through to the default */
  }
  return candidates.find((c): c is string => !!c && available.includes(c)) ?? (available.includes("NGN") ? "NGN" : "USD");
}

export function number(n: number | null | undefined) {
  return n === null || n === undefined ? "—" : new Intl.NumberFormat("en-US").format(n);
}

export function pct(n: number | null | undefined, digits = 1) {
  return n === null || n === undefined ? "—" : `${n.toFixed(digits)}%`;
}

export function date(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function shortDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function dateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "—";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 0) {
    const f = -s;
    if (f < 3600) return `in ${Math.max(1, Math.round(f / 60))}m`;
    if (f < 86400) return `in ${Math.round(f / 3600)}h`;
    return `in ${Math.round(f / 86400)}d`;
  }
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`;
  return date(iso);
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function humanize(s: string) {
  return s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
