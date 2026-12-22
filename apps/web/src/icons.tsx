import type { SVGProps } from 'react';

// Hand-drawn inline icons. No icon font, no remote asset, no brand marks.
type P = SVGProps<SVGSVGElement> & {title?:string};
function Svg({title,children,...rest}:P & {children:React.ReactNode}) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} {...rest}>
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}
export const Walk = (p:P) => <Svg {...p}><circle cx="13" cy="4" r="1.8"/><path d="M10 21l2-6 3 3v4M9 12l2-4 3 1 2 3M11 8l-1 5 3 2"/></Svg>;
export const Metro = (p:P) => <Svg {...p}><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l1.5-4M15 21l-1.5-4"/><circle cx="9" cy="14" r=".8"/><circle cx="15" cy="14" r=".8"/></Svg>;
export const Coach = (p:P) => <Svg {...p}><rect x="3" y="5" width="18" height="11" rx="2.5"/><path d="M3 11h18M7 16v2M17 16v2M8 5v6M13 5v6"/></Svg>;
export const Bus = (p:P) => <Svg {...p}><rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M8 18v2M16 18v2"/><circle cx="8.5" cy="14" r=".8"/><circle cx="15.5" cy="14" r=".8"/></Svg>;
export const Lock = (p:P) => <Svg {...p}><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></Svg>;
export const Unlock = (p:P) => <Svg {...p}><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></Svg>;
export const Moon = (p:P) => <Svg {...p}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></Svg>;
export const Sun = (p:P) => <Svg {...p}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></Svg>;
export const Check = (p:P) => <Svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5"/></Svg>;
export const Alert = (p:P) => <Svg {...p}><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.1"/></Svg>;
export const Question = (p:P) => <Svg {...p}><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17v.1"/></Svg>;
export const Send = (p:P) => <Svg {...p}><path d="M4 12l16-8-6 16-2.5-6.5z"/></Svg>;
export const Shield = (p:P) => <Svg {...p}><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></Svg>;
export const Spark = (p:P) => <Svg {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/></Svg>;
export const Clock = (p:P) => <Svg {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></Svg>;
export const Flag = (p:P) => <Svg {...p}><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></Svg>;
export const Pin = (p:P) => <Svg {...p}><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="8"/></Svg>;

export const modeIcon = {walk:Walk, metro:Metro, intercity_bus:Coach, local_bus:Bus, personal_lift:Coach} as const;
export const modeName = {walk:'Walk', metro:'Metro', intercity_bus:'Intercity bus', local_bus:'Local bus', personal_lift:'Lift'} as const;
export const modeColor = {walk:'var(--walk)', metro:'var(--metro)', intercity_bus:'var(--intercity)', local_bus:'var(--local)', personal_lift:'var(--walk)'} as const;
