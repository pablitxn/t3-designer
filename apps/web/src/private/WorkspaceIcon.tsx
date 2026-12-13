import { StudioIcon } from '../components/StudioIcon'

const paths = {
  projects: 'M3 19V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18',
  usage: 'M4 3v17h17M8 16v-5m5 5V6m5 10V9',
  credits: 'M4 5h16a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 4 5ZM3 10h18M6 15h4',
  users: 'M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7-7a3.5 3.5 0 0 1 0 7m2 4a5 5 0 0 1 4 5v1',
  signOut: 'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5m5-4 5-5-5-5m5 5H8',
  demo: 'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M10 14 21 3m-7 0h7v7',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM16 16l5 5',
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
