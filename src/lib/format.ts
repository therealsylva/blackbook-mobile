let locale='en-GB',timeZone='UTC';
export function configureDisplay(nextLocale:string,nextTimeZone:string){locale=nextLocale;timeZone=nextTimeZone;}
export function formatTimestamp(timestamp:number){return new Intl.DateTimeFormat(locale,{timeZone,month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(timestamp));}
export function formatPrice(value: number, maximumFractionDigits = 4) {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString(locale, { minimumFractionDigits: 4, maximumFractionDigits });
}

export function formatMoney(value: number, currency = 'USD') {
  if (!Number.isFinite(value)) return '—';
  if (currency === 'USD') return `${value < 0 ? '-' : ''}$${new Intl.NumberFormat(locale, {minimumFractionDigits:2,maximumFractionDigits:2}).format(Math.abs(value))}`;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value: number) {
  if (!Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export function formatBand(value: number, reference: number, display: 'Index' | 'Percentage') {
  if (display === 'Index') return formatPrice(value);
  if (!Number.isFinite(value) || !Number.isFinite(reference) || reference <= 0) return '—';
  return formatPercent((value / reference - 1) * 100);
}

export function formatCompact(value: number) {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 }).format(value);
}


export function formatLeverage(value: number) {
  if (!Number.isFinite(value) || value <= 0) return '—';
  return `${new Intl.NumberFormat(locale, {maximumFractionDigits: 2}).format(value)}x`;
}

export function formatMarketChange(value:number, basis:'Index update'|'24h market') { if(!Number.isFinite(value))return basis==='Index update'?'Index —':'24h —';return `${formatPercent(value)} · ${basis==='Index update'?'Index':'24h'}`; }
