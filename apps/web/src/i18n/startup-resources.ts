import esCommon from './locales/es/common.ts'
import enCommon from './locales/en/common.ts'
import frCommon from './locales/fr/common.ts'
import esWorkspace from './locales/es/workspace.ts'
import enWorkspace from './locales/en/workspace.ts'
import frWorkspace from './locales/fr/workspace.ts'
import esAssets from './locales/es/assets.ts'
import enAssets from './locales/en/assets.ts'
import frAssets from './locales/fr/assets.ts'

// Keep synchronous language switching without loading the property dossier on every route.
export const startupResources = {
  es: { common: esCommon, workspace: esWorkspace, assets: esAssets },
  en: { common: enCommon, workspace: enWorkspace, assets: enAssets },
  fr: { common: frCommon, workspace: frWorkspace, assets: frAssets },
} as const
