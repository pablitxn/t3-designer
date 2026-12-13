import { useId, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../i18n/useLocale'
import { backendEnabled } from '../lib/build-mode'
import { PRIVACY_PATH } from '../lib/privacy-route'
import { privacyCopy } from '../lib/privacy-copy'
import { setThemePreference, useThemePreference } from '../lib/theme'
import { iconFamilies, resetIconFamily, setIconFamily, useIconFamily } from '../lib/icon-family'
import { resetTimelineDesign, setTimelineDesign, timelineDesigns, useTimelineDesign, type TimelineDesign } from '../lib/timeline-design'
import { ApplicationSettings, PrivacyIcon } from './ApplicationSettings'
import { FamilyIcon } from './FamilyIcon'
import { AvatarSettings, ProfileAvatar } from './ProfileAvatar'
import { StudioIcon } from './StudioIcon'

// /app checks the session before showing projects or redirecting to login.
// Only the local Vite demo links to the companion Compose service.
const accountPath = backendEnabled ? '/app'
  : import.meta.env.DEV && window.location.origin === 'http://127.0.0.1:5173' ? 'http://127.0.0.1:8080/app' : null

const familyNames = {
  gelato: 'Gelato', fiesta: 'Fiesta', prisma: 'Prisma',
  original: 'Original', trazo: 'Trazo', orbita: 'Órbita', bloque: 'Bloque', volumen: 'Volumen', modulo: 'Módulo',
}

function TimelineSymbol({ design }: { design: TimelineDesign }) {
  return <svg width="30" height="18" viewBox="0 0 30 18" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    {design === 'original' && <path d="M2 10h26M4 7v6M9 8v4m5-6v8m5-6v4m6-5v6" />}
    {design === 'compact' && <><rect x="1.5" y="4" width="27" height="10" rx="5" /><path d="m6 7 3 2-3 2zM13 9h11" /></>}
    {design === 'arc' && <><path d="M1 15h28M4 15Q14-7 26 15" /><circle cx="18" cy="5" r="2.4" fill="currentColor" /></>}
    {design === 'moments' && [2, 12, 22].map(x => <rect key={x} x={x} y="4" width="6" height="10" rx="1.5" />)}
  </svg>
}

export function UserOptions({ triggerRef, onOpenPrivacy, onResetViews }: {
  triggerRef: RefObject<HTMLButtonElement | null>
  onOpenPrivacy: (event: MouseEvent<HTMLAnchorElement>) => void
  onResetViews: () => boolean
}) {
  const { t } = useTranslation('common')
  const { locale } = useLocale()
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  const theme = useThemePreference()
  const design = useTimelineDesign()
  const icons = useIconFamily()
  const [showArt, setShowArt] = useState(false)
  const [unsaved, setUnsaved] = useState({ theme: false, timeline: false, icons: false })
  function persistence(key: keyof typeof unsaved, saved: boolean) {
    setUnsaved(previous => ({ ...previous, [key]: !saved }))
  }
  function dismiss() {
    menu.current?.hidePopover()
    triggerRef.current?.focus({ preventScroll: true })
  }
  function resetViews() {
    const theme = setThemePreference('system')
    const timeline = resetTimelineDesign()
    const icons = resetIconFamily()
    const viewers = onResetViews()
    setUnsaved({ theme: !theme, timeline: !timeline, icons: !icons })
    return theme && timeline && icons && viewers
  }

  return <div className="header-actions">
    {accountPath && <a href={accountPath} className="account-login" aria-label={t('app.signIn')} title={t('app.signIn')}>
      <StudioIcon name="login" size={21} />
    </a>}
    <button ref={triggerRef} type="button" className="user-options-trigger" popoverTarget={id}
      aria-label={t('app.userOptions')} title={t('app.userOptions')}>
      <ProfileAvatar />
    </button>
    <div ref={menu} id={id} className="user-options" popover="auto" role="group" aria-label={t('app.userOptions')}
      onBeforeToggle={event => { if (event.newState === 'open') setShowArt(true) }}>
      <AvatarSettings onBeforeOpen={dismiss} />
      <div className="user-appearance" role="group" aria-label={t('settings.appearance')}>
        <span>{t('settings.appearance')}</span>
        <div>
          {(['system', 'light', 'dark'] as const).map(value => <button key={value} type="button"
            aria-label={t(`settings.${value}`)} title={t(`settings.${value}`)} aria-pressed={theme === value}
            onClick={() => persistence('theme', setThemePreference(value))}>
            <StudioIcon name={value === 'light' ? 'sun' : value} size={17} />
          </button>)}
        </div>
      </div>
      <fieldset className="user-designs">
        <legend>{t('settings.timeline.title')}</legend>
        <div>
          {timelineDesigns.map(value => <label key={value}>
            <input type="radio" name={`${id}-timeline`} value={value} checked={design === value}
              onChange={() => persistence('timeline', setTimelineDesign(value))} />
            <TimelineSymbol design={value} />{t(`settings.timeline.${value}`)}
          </label>)}
        </div>
      </fieldset>
      <fieldset className="user-designs user-icons">
        <legend>{t('settings.icons')}</legend>
        <div>
          {iconFamilies.map(value => <label key={value}>
            <input type="radio" name={`${id}-icons`} value={value} checked={icons === value}
              onChange={() => persistence('icons', setIconFamily(value))} />
            <span aria-hidden="true">{showArt && <>
              <StudioIcon name="apartment" size={19} family={value} />
              <StudioIcon name="building" size={19} family={value} />
              <StudioIcon name="assets" size={19} family={value} />
            </>}</span>
            {familyNames[value]}
          </label>)}
        </div>
      </fieldset>
      {Object.values(unsaved).some(Boolean) && <p role="status">{t('settings.sessionOnly')}</p>}
      <ApplicationSettings onBeforeOpen={dismiss} onOpenPrivacy={onOpenPrivacy} onResetViews={resetViews} />
      <a href={PRIVACY_PATH} onClick={event => { dismiss(); onOpenPrivacy(event) }}>
        <FamilyIcon name="privacy" size={18}><PrivacyIcon /></FamilyIcon>{privacyCopy[locale].policy}
      </a>
    </div>
  </div>
}
