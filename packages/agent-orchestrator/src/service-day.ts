const DAY = 86_400, IST = 19_800;
// Midnight in India on a service day, as seconds since 1970. Calendar arithmetic only.
export function serviceMidnight(date:string):number {
  const [y,m,d] = date.split('-').map(Number) as [number,number,number];
  const yy = m <= 2 ? y-1 : y, era = Math.floor(yy/400), yoe = yy-era*400, doy = Math.floor((153*(m+(m > 2 ? -3 : 9))+2)/5)+d-1;
  return (era*146_097+yoe*365+Math.floor(yoe/4)-Math.floor(yoe/100)+doy-719_468)*DAY-IST;
}
