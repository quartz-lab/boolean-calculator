const paths = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1" fill="currentColor"/></>,
  sliders: <><path d="M4 7h6m4 0h6M4 17h10m4 0h2"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></>,
  doc: <><path d="M7 3h7l4 4v14H6a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2Z"/><path d="M13 3v5h5M8 12h7m-7 4h7"/></>,
  moon: <path d="M20.5 15.1A8.8 8.8 0 0 1 8.9 3.5a8.8 8.8 0 1 0 11.6 11.6Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
  print: <><path d="M6 8V3h12v5M6 17H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6zm12-3h1"/></>,
  shuffle: <><path d="M3 6h2c5 0 7 12 12 12h4m-4-4 4 4-4 4M3 18h2c1.6 0 2.9-1.2 4-2.8m5-6.4C15 7.2 16 6 17 6h4m-4-4 4 4-4 4"/></>,
  reset: <><path d="M4 10A8 8 0 1 1 6 18M4 5v5h5"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  book: <><path d="M12 6v15M3 4h4a5 5 0 0 1 5 3 5 5 0 0 1 5-3h4v14h-5a5 5 0 0 0-4 2 5 5 0 0 0-4-2H3Z"/></>,
  pen: <><path d="m5 15 11-11 4 4L9 19l-5 1 1-5Zm9-9 4 4"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/></>,
} as const

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}
