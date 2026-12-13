import type { IconFamily } from '../lib/icon-family'
import { FamilyIcon } from './FamilyIcon'

const paths = {
  apartment: 'M2 10.5 10.8 3a1.85 1.85 0 0 1 2.4 0l8.8 7.5M4 9v10a2 2 0 0 0 2 2h3.5v-7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v7H18a2 2 0 0 0 2-2V9',
  building: 'M3 21.5h18M5 21.5v-17a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v17M9 7h1m4 0h1M9 11.5h1m4 0h1M10 21.5V16h4v5.5',
  walkthrough: 'M15.5 3.8a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 1 1 3.6 0ZM4.5 13 6 9.5 11.5 7l4 5H20M11.5 7 10 13.5l5 3 1.5 5M10 13.5 8 18l-4 3',
  documentation: 'M14 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-11ZM14 2.5v5a1 1 0 0 0 1 1h5M8 12.5h8M8 16.5h5',
  assets: 'M11 2.5a2 2 0 0 1 2 0l7 4a2 2 0 0 1 1 1.73v7.54a2 2 0 0 1-1 1.73l-7 4a2 2 0 0 1-2 0l-7-4a2 2 0 0 1-1-1.73V8.23a2 2 0 0 1 1-1.73ZM3.3 7.2 12 12l8.7-4.8M12 12v9.6',
  neighborhood: 'M2 21h20M3.5 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4.4M7.5 7h.1m3.9 0h.1M7.5 11h.1M7.5 15h.1M11 21v-8l5-4 5 4v8M16 21v-4',
  system: 'M4 3.5h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM12 16.5v4M8 20.5h8',
  sun: 'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.5 4.5l1.8 1.8m11.4 11.4 1.8 1.8M4.5 19.5l1.8-1.8M17.7 6.3l1.8-1.8',
  dark: 'M21.5 13.8A9.7 9.7 0 0 1 10.2 2.5a9.7 9.7 0 1 0 11.3 11.3Z',
  login: 'M11 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-8M2.5 12h12M10 7.5l4.5 4.5-4.5 4.5',
  user: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM15.25 9.5a3.25 3.25 0 1 1-6.5 0 3.25 3.25 0 1 1 6.5 0ZM5.2 19.2a7.6 7.6 0 0 1 13.6 0',
  layers: 'M12 2 1.5 7.5 12 13l10.5-5.5ZM2 12l10 5 10-5M2 16.5l10 5 10-5',
  labels: 'M3 11 12 2h9v9l-9 9a2 2 0 0 1-3 0l-6-6a2 2 0 0 1 0-3Zm14-4a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  panels: 'M5 4 2 17h20L19 4ZM4 8h16M3 12.5h18M10 4 9 17m5-13 1 13m-3 0v3m-5 0h10',
  river: 'M2 5q2.5 3 5 0t5 0 5 0 5 0M2 12q2.5 3 5 0t5 0 5 0 5 0M2 19q2.5 3 5 0t5 0 5 0 5 0',
  map: 'm2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3Zm7-3v15M15 6v15',
  plan: 'M3 3h18v18H3Zm0 10h6V3m0 10h3m5 0h4m-7 8v-4',
  down: 'm6 9 6 6 6-6',
  help: 'M8 8a4 4 0 1 1 6 3.46c-1.6.92-2 1.54-2 3.04M12 19h.01',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4',
  mouse: 'M4.5 9a7.5 7.5 0 0 1 15 0v6a7.5 7.5 0 0 1-15 0ZM12 2v9H4.5m7.5 0h7.5',
  sunrise: 'M2 18h20M5 21h14M6 15a6 6 0 1 1 12 0M4 7l2 2m12 0 2-2M12 2v4M2 13h1m18 0h1',
  sunset: 'M2 18h20M5 21h14M6 15a6 6 0 1 1 12 0M9 3l3 3 3-3M4 8l2 2m12 0 2-2',
}

export function StudioIcon({ name, size = 16, family }: { name: keyof typeof paths | 'perspective'; size?: number; family?: IconFamily }) {
  return <FamilyIcon name={name} size={size} family={family}>
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
      <path d={paths[name === 'perspective' ? 'assets' : name]} />
    </svg>
  </FamilyIcon>
}
