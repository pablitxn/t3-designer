import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../i18n/useLocale'
import { avatarColors, backgrounds, portraits, saveAvatar, useAvatar, type Avatar } from '../lib/profile-avatar'
import { AvatarArt } from './AvatarArt'
import { FamilyIcon } from './FamilyIcon'
import { SettingsIcon } from './SettingsDialog'
import { StudioIcon } from './StudioIcon'
import './ProfileAvatar.css'

const copy = {
  en: {
    title: 'Edit avatar', local: 'Saved in this browser only.', art: 'Illustration', background: 'Background',
    portrait: 'Portrait', animal: 'Animal', close: 'Close', reset: 'Reset', save: 'Save', cancel: 'Cancel',
    descriptions: [
      'Red hair and teal sweater', 'Curls and round glasses', 'High bun and red glasses',
      'Beard and orange beanie', 'Puffs and gold hoops', 'White moustache and blue glasses',
      'Ginger cat', 'Corgi with a blue collar', 'Red panda with a lilac scarf',
    ],
    colors: { peach: 'Peach', honey: 'Honey', mint: 'Mint', sky: 'Sky', lilac: 'Lilac', rose: 'Rose' },
  },
  es: {
    title: 'Editar avatar', local: 'Se guarda solo en este navegador.', art: 'Ilustración', background: 'Fondo',
    portrait: 'Retrato', animal: 'Animal', close: 'Cerrar', reset: 'Restablecer', save: 'Guardar', cancel: 'Cancelar',
    descriptions: [
      'Pelo rojizo y suéter turquesa', 'Rulos y anteojos redondos', 'Rodete y anteojos rojos',
      'Barba y gorro naranja', 'Dos rodetes y aros dorados', 'Bigote blanco y anteojos azules',
      'Gato naranja', 'Corgi con collar azul', 'Panda rojo con bufanda lila',
    ],
    colors: { peach: 'Durazno', honey: 'Miel', mint: 'Menta', sky: 'Celeste', lilac: 'Lila', rose: 'Rosa' },
  },
  fr: {
    title: 'Modifier l’avatar', local: 'Enregistré sur ce navigateur uniquement.', art: 'Illustration', background: 'Fond',
    portrait: 'Portrait', animal: 'Animal', close: 'Fermer', reset: 'Réinitialiser', save: 'Enregistrer', cancel: 'Annuler',
    descriptions: [
      'Cheveux roux et pull turquoise', 'Boucles et lunettes rondes', 'Chignon et lunettes rouges',
      'Barbe et bonnet orange', 'Deux chignons et créoles dorées', 'Moustache blanche et lunettes bleues',
      'Chat roux', 'Corgi au collier bleu', 'Panda roux à l’écharpe lilas',
    ],
    colors: { peach: 'Pêche', honey: 'Miel', mint: 'Menthe', sky: 'Ciel', lilac: 'Lilas', rose: 'Rose' },
  },
}

function Picture({ index, background }: Avatar) {
  return <span className="profile-avatar" data-avatar={index} data-background={background}
    style={{ backgroundColor: avatarColors[background] }} aria-hidden="true">
    <AvatarArt index={index} />
  </span>
}

function DefaultAvatar({ name, size }: { name?: string; size: number }) {
  const initial = name && Array.from(name.trim())[0]
  return initial ? <span className="profile-avatar profile-initial" aria-hidden="true">{initial.toLocaleUpperCase()}</span>
    : <StudioIcon name="user" size={size} />
}

export function ProfileAvatar({ name }: { name?: string }) {
  const avatar = useAvatar()
  return avatar ? <Picture {...avatar} /> : <DefaultAvatar name={name} size={22} />
}

function AvatarDialog({ name, onCancel, onSave }: { name?: string; onCancel: () => void; onSave: (draft: Avatar | null) => void }) {
  const { locale } = useLocale()
  const c = copy[locale]
  const saved = useAvatar()
  const [draft, setDraft] = useState<Avatar | null>(saved ?? { index: 0, background: 'peach' })
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const trigger = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    return () => {
      dialog.close()
      document.body.style.overflow = overflow
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])

  return createPortal(<dialog className="avatar-dialog" ref={ref} aria-labelledby={id} aria-describedby={`${id}-local`}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onCancel() }}
    onClick={event => {
      if (event.target !== event.currentTarget) return
      const rect = event.currentTarget.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onCancel()
    }}>
    <form onSubmit={event => { event.preventDefault(); onSave(draft) }}>
      <header>
        <div><h2 id={id}>{c.title}</h2><p id={`${id}-local`}>{c.local}</p></div>
        <button type="button" className="settings-close" aria-label={c.close} onClick={onCancel}><SettingsIcon close /></button>
      </header>
      <div className="avatar-content">
        <div className="avatar-preview">
          {draft ? <Picture {...draft} /> : <DefaultAvatar name={name} size={80} />}
          <button type="button" onClick={() => setDraft(null)}>{c.reset}</button>
        </div>
        <fieldset className="avatar-choices">
          <legend className="sr-only">{c.art}</legend>
          <div>
            {portraits.map(index => {
              const label = index < 6 ? `${c.portrait} ${index + 1}` : `${c.animal} ${index - 5}`
              const background = draft?.background ?? 'peach'
              return <label key={index} title={c.descriptions[index]}>
                <input type="radio" name={`${id}-portrait`} value={index} aria-label={label} aria-description={c.descriptions[index]}
                  checked={draft?.index === index} onChange={() => setDraft({ index, background })} />
                <Picture index={index} background={background} />
              </label>
            })}
          </div>
        </fieldset>
        <fieldset className="avatar-colors">
          <legend>{c.background}</legend>
          <div>
            {backgrounds.map(background => <label key={background} title={c.colors[background]}>
              <input type="radio" name={`${id}-background`} value={background} aria-label={c.colors[background]}
                checked={draft?.background === background} onChange={() => setDraft({ index: draft?.index ?? 0, background })} />
              <span style={{ backgroundColor: avatarColors[background] }} />
            </label>)}
          </div>
        </fieldset>
      </div>
      <footer>
        <button type="button" onClick={onCancel}>{c.cancel}</button>
        <button type="submit">{c.save}</button>
      </footer>
    </form>
  </dialog>, document.body)
}

export function AvatarSettings({ name, onBeforeOpen }: { name?: string; onBeforeOpen?: () => void }) {
  const { locale } = useLocale()
  const { t } = useTranslation('common')
  const [open, setOpen] = useState(false)
  const [sessionOnly, setSessionOnly] = useState(false)
  return <>
    <button type="button" className={name ? 'account-edit-avatar' : 'avatar-settings-trigger'} aria-haspopup="dialog"
      aria-label={copy[locale].title} title={copy[locale].title} onClick={() => { onBeforeOpen?.(); setOpen(true) }}>
      {name && <ProfileAvatar name={name} />}
      <FamilyIcon name="edit" size={18}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 16 16.5 3.5a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5ZM14 6l4 4M14 21h7" />
        </svg>
      </FamilyIcon>
      {!name && copy[locale].title}
    </button>
    {sessionOnly && <p role="status">{t('settings.sessionOnly')}</p>}
    {open && <AvatarDialog name={name} onCancel={() => setOpen(false)} onSave={draft => {
      setSessionOnly(!saveAvatar(draft))
      setOpen(false)
    }} />}
  </>
}
