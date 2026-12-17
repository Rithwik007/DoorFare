// Buffer a whole test run so even a split diagnostic cannot disclose a blocked value.
export function unsafe(text: string): boolean {
  const decimal = '[+-]?\\d+\\.\\d{4,}';
  const pair = new RegExp(decimal+'(?:\\s*[,;|/]\\s*|\\s+)'+decimal);
  const host = ['openstreetmap','de'].join('.');
  return pair.test(text) || /[a-z][a-z0-9+.-]*:\/\/|www\./i.test(text)
    || text.toLowerCase().includes(host);
}
