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
export const Train = (p:P) => <Svg {...p}><path d="M7 3h10a3 3 0 0 1 3 3v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a3 3 0 0 1 3-3z"/><path d="M4 11h16M12 3v8M7 18l-2 3M17 18l2 3"/><circle cx="8.5" cy="14.5" r=".8"/><circle cx="15.5" cy="14.5" r=".8"/></Svg>;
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

export const Grid = (p:P) => <Svg {...p}><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></Svg>;
export const Route = (p:P) => <Svg {...p}><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/></Svg>;
export const Flask = (p:P) => <Svg {...p}><path d="M9 3h6M10 3v6L4.5 18.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3"/><path d="M7.5 15h9"/></Svg>;
export const Home = (p:P) => <Svg {...p}><path d="M4 11l8-7 8 7v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z"/><path d="M10 21v-6h4v6"/></Svg>;
export const Gauge = (p:P) => <Svg {...p}><path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/><circle cx="12" cy="16" r="1.3"/></Svg>;
export const Locate = (p:P) => <Svg {...p}><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/></Svg>;
export const Chat = (p:P) => <Svg {...p}><path d="M5 18l-1.5 3.5L8 20h9a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v9"/><path d="M8.5 10.5h7M8.5 14h4"/></Svg>;
export const Plus = (p:P) => <Svg {...p}><path d="M12 5v14M5 12h14"/></Svg>;
export const ArrowRight = (p:P) => <Svg {...p}><path d="M5 12h14M13 6l6 6-6 6"/></Svg>;
export const Swap = (p:P) => <Svg {...p}><path d="M7 4l-3 3 3 3M4 7h13M17 20l3-3-3-3M20 17H7"/></Svg>;
export const Database = (p:P) => <Svg {...p}><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/></Svg>;
export const Menu = (p:P) => <Svg {...p}><path d="M4 7h16M4 12h16M4 17h16"/></Svg>;
export const X = (p:P) => <Svg {...p}><path d="M6 6l12 12M18 6L6 18"/></Svg>;
export const Info = (p:P) => <Svg {...p}><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.1"/></Svg>;
export const Wallet = (p:P) => <Svg {...p}><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M16 14.5h2"/></Svg>;
export const Door = (p:P) => <Svg {...p}><path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M4 21h16"/><circle cx="14.5" cy="12.5" r=".9"/></Svg>;
export const Brain = (p:P) => <Svg {...p}><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/></Svg>;

export const modeIcon = {walk:Walk, metro:Metro, intercity_bus:Coach, local_bus:Bus, personal_lift:Coach} as const;
export const modeName = {walk:'Walk', metro:'Metro', intercity_bus:'Intercity bus', local_bus:'Local bus', personal_lift:'Lift'} as const;
export const modeColor = {walk:'var(--walk)', metro:'var(--metro)', intercity_bus:'var(--intercity)', local_bus:'var(--local)', personal_lift:'var(--walk)'} as const;
