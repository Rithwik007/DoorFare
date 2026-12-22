// RFC 4180 CSV reader for GTFS text. Pure: works on a string, yields rows as records.
export function* rows(text:string):Generator<Record<string,string>> {
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let header:string[]|null = null;
  const n = text.length;
  while (i < n) {
    const cells:string[] = [];
    for (;;) {
      let cell = '';
      if (text[i] === '"') {
        i++;
        for (;;) {
          const q = text.indexOf('"',i);
          if (q < 0) { cell += text.slice(i); i = n; break; }
          cell += text.slice(i,q);
          i = q+1;
          if (text[i] === '"') { cell += '"'; i++; } else break;
        }
      } else {
        let j = i;
        while (j < n && text[j] !== ',' && text[j] !== '\n' && text[j] !== '\r') j++;
        cell = text.slice(i,j);
        i = j;
      }
      cells.push(cell);
      if (text[i] === ',') { i++; continue; }
      if (text[i] === '\r') i++;
      if (text[i] === '\n') i++;
      break;
    }
    if (cells.length === 1 && cells[0] === '') continue;
    if (!header) { header = cells.map(c => c.trim()); continue; }
    const rec:Record<string,string> = {};
    header.forEach((h,k) => { rec[h] = (cells[k] ?? '').trim(); });
    yield rec;
  }
}

// GTFS time HH:MM:SS, hours may exceed 23 (28:37 is 04:37 the next day). Seconds since service-day midnight.
export function gtfsSeconds(t:string):number|null {
  const m = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(t);
  if (!m) return null;
  return Number(m[1])*3600 + Number(m[2])*60 + Number(m[3]);
}
