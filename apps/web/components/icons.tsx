// Small stroke icon set (24px grid, 1.8 stroke). Inline SVG keeps the bundle tiny and avoids emoji.
type P = { className?: string };
const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const IconGrid = (p: P) => (<svg {...base} {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>);
export const IconRadar = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12l5.5-5.5" /></svg>);
export const IconUsers = (p: P) => (<svg {...base} {...p}><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 19.5c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" /><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.8c1.8.7 3 2.3 3.5 4.7" /></svg>);
export const IconList = (p: P) => (<svg {...base} {...p}><path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12" /><circle cx="4.2" cy="6.5" r="1" /><circle cx="4.2" cy="12" r="1" /><circle cx="4.2" cy="17.5" r="1" /></svg>);
export const IconTable = (p: P) => (<svg {...base} {...p}><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M9.5 9.5v10" /></svg>);
export const IconCard = (p: P) => (<svg {...base} {...p}><rect x="2.5" y="5.5" width="19" height="13" rx="2" /><path d="M2.5 10h19M6.5 15h4" /></svg>);
export const IconLogout = (p: P) => (<svg {...base} {...p}><path d="M14.5 4.5h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3" /><path d="M10 16.5L5.5 12 10 7.5M5.5 12h10" /></svg>);
export const IconExternal = (p: P) => (<svg {...base} {...p}><path d="M14 4.5h5.5V10M19.5 4.5L11 13" /><path d="M18.5 14v4a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></svg>);
export const IconDownload = (p: P) => (<svg {...base} {...p}><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M4.5 18.5v1h15v-1" /></svg>);
export const IconPlay = (p: P) => (<svg {...base} {...p}><path d="M8 5.5v13l10-6.5-10-6.5z" /></svg>);
export const IconRefresh = (p: P) => (<svg {...base} {...p}><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" /></svg>);
export const IconCheck = (p: P) => (<svg {...base} {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>);
export const IconSearch = (p: P) => (<svg {...base} {...p}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>);
export const IconMail = (p: P) => (<svg {...base} {...p}><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></svg>);
export const IconStore = (p: P) => (<svg {...base} {...p}><path d="M4 9.5l1.5-5h13L20 9.5" /><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" /><path d="M5.5 12v7.5h13V12" /></svg>);
export const IconMegaphone = (p: P) => (<svg {...base} {...p}><path d="M4 10v4h3l7 4V6L7 10H4z" /><path d="M17.5 9a4 4 0 0 1 0 6" /></svg>);
export const IconGap = (p: P) => (<svg {...base} {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" strokeDasharray="2.5 2.5" /></svg>);
export const IconPen = (p: P) => (<svg {...base} {...p}><path d="M4.5 19.5l4-1 10-10-3-3-10 10-1 4z" /><path d="M13.5 7.5l3 3" /></svg>);
export const IconCoins = (p: P) => (<svg {...base} {...p}><ellipse cx="9" cy="7" rx="5.5" ry="2.5" /><path d="M3.5 7v5c0 1.4 2.5 2.5 5.5 2.5M3.5 12v5c0 1.4 2.5 2.5 5.5 2.5" /><ellipse cx="15.5" cy="13" rx="5" ry="2.3" /><path d="M10.5 13v4.5c0 1.3 2.2 2.3 5 2.3s5-1 5-2.3V13" /></svg>);
export const IconClock = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>);
export const IconAlert = (p: P) => (<svg {...base} {...p}><path d="M12 4l9 16H3l9-16z" /><path d="M12 10v4M12 17v.5" /></svg>);
