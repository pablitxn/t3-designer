import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Health } from '@t3-designer/asset-schema'
import { generationAvailable } from '../lib/workshop-health'
import type { CreditSummary } from './account-api'
import { getAccountCopy } from './account-copy'
import { request } from './api'
import { button } from './ui'
import { WorkspaceIcon } from './WorkspaceIcon'

export function WorkshopSettings({ credits }: { credits?: CreditSummary | null }) {
  const { t, i18n } = useTranslation('assets')
  const a = getAccountCopy(i18n.resolvedLanguage)
  const [health, setHealth] = useState<Health | null>()
  const [attempt, setAttempt] = useState(0)
  // The dialog also opens outside the workshop. Only check health on a visit or a manual refresh.
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void request<Health>('/api/health', { signal }).then(result => {
      if (!signal.aborted) setHealth(result)
    }).catch(() => { if (!signal.aborted) setHealth(null) })
    return () => controller.abort()
  }, [attempt])
  const state = health === undefined ? 'checking' : !health ? 'offline' : generationAvailable(health) ? 'online' : 'unavailable'
  return <div className="workshop-settings">
    <div role="status" className="workshop-service" data-state={state}>
      <strong>{t(`connection.${state}`)}</strong>
      {health === null && <p>{t('connection.offlineHelp')}</p>}
      {health?.codex?.model && <p>{health.codex.model} · {health.codex.reasoning === 'persistent' ? 'Persistent' : 'Max'}</p>}
      {health && (health.generationEnabled !== false || health.codex?.authMode !== 'unavailable') && (health.codex?.issue
        ? <p>{t(`provider.${health.codex.issue}`)}</p>
        : !health.codex?.authenticated && <p>{t('connection.login')}</p>)}
      {health && !health.blender?.available && <p>{t('connection.blender')}</p>}
      {health?.generationEnabled === false && <p>{t('connection.generationDisabled')}</p>}
    </div>
    <p>{t('form.footnote')}</p>
    {credits ? <>
      <dl>
        <div><dt>{a.balance}</dt><dd>{credits.balance.toLocaleString(i18n.resolvedLanguage)}</dd></div>
        <div><dt>{a.reserved}</dt><dd>{credits.reserved.toLocaleString(i18n.resolvedLanguage)}</dd></div>
        <div><dt>{a.createCost}</dt><dd>{credits.costs.asset} {a.creditUnit}</dd></div>
        <div><dt>{a.revisionCost}</dt><dd>{credits.costs.revision} {a.creditUnit}</dd></div>
      </dl>
      <p>{a.jobHold} {a.retryCost}</p>
    </> : credits === null && <p role="status">{a.creditUnavailable}</p>}
    <button className={button} type="button" disabled={health === undefined} onClick={() => {
      setHealth(undefined)
      setAttempt(previous => previous + 1)
      window.dispatchEvent(new Event('t3:credits-changed'))
    }}><WorkspaceIcon name="restore" />{t('workshop.refresh')}</button>
  </div>
}
