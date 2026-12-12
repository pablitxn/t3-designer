const paths = {
  apartment: 'M2 21h20M6 21V5l6-3 6 3v16m0-12h3v12M6 11H3v10m7-13h.1M14 8h.1M10 12h.1m3.9 0h.1M11 21v-5h2v5',
  walkthrough: 'M14 4a1.6 1.6 0 1 0 0-.1M5 12l1-4 5-2 4 5 4 1m-8-6-2 8-5 7m6-10 5 4 2 6',
  building: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.2 2.2m11.6 11.6L20 20M4 20l2.2-2.2M17.8 6.2 20 4',
  documentation: 'M5 2h13a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm2 6h9M7 12h9m-9 4h5',
  assets: 'M12 2 2.5 7v10l9.5 5 9.5-5V7ZM2.5 7l9.5 5 9.5-5M12 12v10',
  layers: 'M12 2 1.5 7.5 12 13l10.5-5.5ZM2 12l10 5 10-5M2 16.5l10 5 10-5',
  labels: 'M3 11 12 2h9v9l-9 9a2 2 0 0 1-3 0l-6-6a2 2 0 0 1 0-3Zm14-4a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  panels: 'M5 4 2 17h20L19 4ZM4 8h16M3 12.5h18M10 4 9 17m5-13 1 13m-3 0v3m-5 0h10',
  map: 'm2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3Zm7-3v15M15 6v15',
  plan: 'M3 3h18v18H3Zm0 10h6V3m0 10h3m5 0h4m-7 8v-4',
  down: 'm6 9 6 6 6-6',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4',
  mouse: 'M4.5 9a7.5 7.5 0 0 1 15 0v6a7.5 7.5 0 0 1-15 0ZM12 2v9H4.5m7.5 0h7.5',
  sunrise: 'M2 18h20M5 21h14M6 15a6 6 0 1 1 12 0M4 7l2 2m12 0 2-2M12 2v4M2 13h1m18 0h1',
  sunset: 'M2 18h20M5 21h14M6 15a6 6 0 1 1 12 0M9 3l3 3 3-3M4 8l2 2m12 0 2-2',
}

export function StudioIcon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round">
    <path d={paths[name]} />
  </svg>
}
