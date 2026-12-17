// Scan complete strings, including quoted pairs and common encoded separators.
export function unsafe(text: string): boolean {
  const decimal = '[+-]?\\d+\\.\\d{4,}';
  const pair = new RegExp(decimal+'(?:\\s*[,;|/]\\s*|\\s+)'+decimal);
  const normal = text.toLowerCase().replace(/%2c/g,',').replace(/%20/g,' ').replace(/["']/g,'');
  return pair.test(normal) || /[a-z][a-z0-9+.-]*:\/\/|www\./i.test(text)
    || normal.includes(['openstreetmap','de'].join('.'))
    || normal.includes(['routing','openstreetmap'].join('.'));
}
