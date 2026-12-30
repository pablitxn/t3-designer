import { StudioIcon } from '../components/StudioIcon'

const paths = {
  security: 'M12 2.5 4 5.7v5.1c0 5 3.3 8.5 8 10.7 4.7-2.2 8-5.7 8-10.7V5.7L12 2.5ZM8.5 11.6l2.4 2.4 4.9-5',
  projects: 'M3 19V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18',
  usage: 'M4 3v17h17M8 16v-5m5 5V6m5 10V9',
  credits: 'M4 5h16a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 4 5ZM3 10h18M6 15h4',
  users: 'M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7-7a3.5 3.5 0 0 1 0 7m2 4a5 5 0 0 1 4 5v1',
  signOut: 'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5m5-4 5-5-5-5m5 5H8',
  demo: 'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M10 14 21 3m-7 0h7v7',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  moreVertical: 'M12 4.25a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Zm0 7a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Zm0 7a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Z',
  archive: 'M3 4h18v5H3zM5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4',
  restore: 'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM16 16l5 5',
  link: 'M10.5 6.5 13 4a5 5 0 0 1 7 7l-3 3a5 5 0 0 1-7 0m3.5 3.5L11 20a5 5 0 0 1-7-7l3-3a5 5 0 0 1 7 0',
  ruler: 'm2.5 15 12.5-12.5a1 1 0 0 1 1.4 0l5.1 5.1a1 1 0 0 1 0 1.4L9 21.5a1 1 0 0 1-1.4 0l-5.1-5.1a1 1 0 0 1 0-1.4ZM6 12l2 2m1-5 3 3m0-6 2 2',
  photo: 'M4 3.5h16a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2ZM2 17l5-5 4 4 5-6 6 6M9.5 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  coins: 'M2 13c0-3.5 11-3.5 11 0s-11 3.5-11 0Zm0 0v6c0 3.5 11 3.5 11 0v-6M2 16c0 3.5 11 3.5 11 0M11 5c0-3.5 11-3.5 11 0s-11 3.5-11 0Zm0 0v3m11-3v10c0 1.6-3 2.8-6 2.6M22 8.5c0 1.6-3 2.8-6 2.6M22 12c0 1.6-3 2.8-6 2.6',
  history: 'M3 5v5h5m-5 0a9.25 9.25 0 1 1 .8 6M12 7v5l3.5 2',
  check: 'm4 12 5 5L20 6',
  pencil: 'm4 15.5 12-12a2.12 2.12 0 0 1 3 0L20.5 5a2.12 2.12 0 0 1 0 3l-12 12L3 21l1-5.5ZM14 5.5l4.5 4.5',
  close: 'M6 6l12 12M6 18 18 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  rotate: 'M21 10a9 9 0 1 0-2.1 8M21 4v6h-6',
  sparkle: 'M12 2c1.4 7.3 2.7 8.6 10 10-7.3 1.4-8.6 2.7-10 10-1.4-7.3-2.7-8.6-10-10 7.3-1.4 8.6-2.7 10-10Z',
  show: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 1 0 0-6Z',
  hide: 'M3 3l18 18M6 6.5A17 17 0 0 0 2 12s3 7 10 7c1.6 0 3-.36 4.2-.9M10 5.2c.62-.1 1.3-.2 2-.2 7 0 10 7 10 7s-.65 1.45-2 3M10 10a3 3 0 0 0 4 4',
  copy: 'M11 9h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2',
  save: 'M4 3h12l5 5v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm3 0v6h9V3M7 21v-7h10v7',
} as const

export function WorkspaceIcon({ name, size = 16 }: { name: keyof typeof paths | 'assets'; size?: number }) {
  if (name === 'assets') return <StudioIcon name={name} size={size} />
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
