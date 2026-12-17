export function toCents(dollars) {
  const cents = Math.round(Number((Math.abs(dollars) * 100).toPrecision(12)));
  return dollars < 0 ? -cents : cents;
}

export function format(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
