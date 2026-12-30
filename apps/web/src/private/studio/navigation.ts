import { useCallback, useEffect, useRef, useState } from 'react'
import type { PlanItem } from '@t3-designer/scene-schema'
import { goTo } from '../api'

export const sections = ['editor', 'renovations', 'planning', 'info', 'info/energy', 'info/records', 'info/pending', 'walkthrough', 'library', 'projects'] as const
export type Section = typeof sections[number]
export type StudioControls = {
  section: Section
  projectName: string
  canViewBudget: boolean
  role: 'owner' | 'editor' | 'viewer'
  go: (section: Section) => void
  layouts: boolean
  showLayouts: (open: boolean) => void
  showTools: () => void
  showPermissions?: () => void
  save?: () => void
  previewName: (name: string) => void
  addToBudget?: (items: PlanItem[]) => boolean
  onProposalChange: (dirty: boolean) => void
}

function currentSection(): Section {
  const hash = window.location.hash.slice(1)
  if (hash === 'renovate') return 'renovations'
  if (hash === 'energy') return 'info/energy'
  if (hash === 'survey') return 'info/records'
  return sections.find(key => key === hash) ?? 'editor'
}

// Keep Back available in tours and the library. Switching project tabs reuses
// the current entry without discarding the shared project draft.
export function useProjectNavigation(blocked: boolean, planningDraft: boolean) {
  const [section, setSection] = useState(currentSection)
  const [designVisited, setDesignVisited] = useState(section !== 'planning')
  const [targetId, setTargetId] = useState<string>()
  const sectionNav = useRef<HTMLDivElement>(null)
  const visit = useCallback((next: Section, target?: string) => {
    if (next !== 'planning') setDesignVisited(true)
    setSection(next)
    setTargetId(target)
    const nav = sectionNav.current
    if (nav && nav.getBoundingClientRect().top < 80) nav.scrollIntoView({ block: 'start' })
  }, [])
  const go = useCallback((next: Section, target?: string) => {
    if (blocked) return
    visit(next, target)
    const from = currentSection()
    const separate = (section: Section) => section === 'walkthrough' || section === 'renovations' || section === 'library' || section === 'projects'
    const keepEntry = next !== from && (separate(next) || separate(from))
    goTo('#' + next, !keepEntry, true)
  }, [blocked, visit])
  const showPlanning = useCallback((id?: string) => go('planning', id), [go])
  const showDesign = useCallback(() => go('editor'), [go])
  useEffect(() => {
    const navigate = () => {
      // A model trial commits and navigates through go() in the same event.
      // Browser history has no such commit step. Keep the form and its draft.
      if (blocked || planningDraft) {
        window.history.replaceState(null, '', '#' + section)
        return
      }
      visit(currentSection())
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [visit, blocked, planningDraft, section])
  return { section, go, designVisited, targetId, sectionNav, showPlanning, showDesign }
}
