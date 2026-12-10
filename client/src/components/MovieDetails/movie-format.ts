import type { NamedCode } from '../../types/movie-details';

const releaseDateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
const languageNames = new Intl.DisplayNames('en-US', { type: 'language', fallback: 'none' });
const countryNames = new Intl.DisplayNames('en-US', { type: 'region', fallback: 'none' });
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export const NOT_AVAILABLE = 'Not available';

export function formatRuntime(minutes: number | null): string {
  return minutes === null ? NOT_AVAILABLE : `${minutes} min`;
}

export function formatReleaseDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? NOT_AVAILABLE : releaseDateFormat.format(parsed);
}

export function formatNamedCodes(values: NamedCode[]): string {
  return values.map(({ name, code }) => name ?? code).join(', ') || NOT_AVAILABLE;
}

export function formatOriginalLanguage(code: string | null, languages: NamedCode[]): string {
  if (!code) return NOT_AVAILABLE;
  const language = languages.find(language => language.code === code);
  return language ? language.name ?? code : displayName(code, languageNames);
}

export function formatCountry(code: string): string {
  return displayName(code, countryNames);
}

function displayName(code: string, names: Intl.DisplayNames): string {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

export function formatMoney(amount: number | null): string {
  return amount === null ? NOT_AVAILABLE : usd.format(amount);
}
