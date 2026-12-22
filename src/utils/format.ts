import { localizeRuntimeText } from '../i18n/translator';

export function formatCurrency(amount: number, compact = false): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (compact) {
    if (abs >= 1_000_000) {
      return `${sign}€${(abs / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 1_000) {
      return `${sign}€${Math.round(abs / 1_000)}k`;
    }
  }
  return `${sign}€${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return localizeRuntimeText('Ready');
  const totalSec = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatStars(starRating: number): string {
  const full = Math.floor(starRating);
  const half = starRating % 1 >= 0.5 ? 1 : 0;
  const empty = 5 - full - half;
  return `${'★'.repeat(full)}${half ? '⯪' : ''}${'☆'.repeat(Math.max(0, empty))}`;
}
