import { startupResources } from './startup-resources.ts'
import esDossier from './locales/es/dossier.ts'
import enDossier from './locales/en/dossier.ts'
import frDossier from './locales/fr/dossier.ts'

export const resources = {
  es: { ...startupResources.es, dossier: esDossier },
  en: { ...startupResources.en, dossier: enDossier },
  fr: { ...startupResources.fr, dossier: frDossier },
} as const

/** Preserve keys/structure, while allowing each locale to supply its own words. */
export type TranslationShape<T> = { [K in keyof T]: T[K] extends string ? string : TranslationShape<T[K]> }

// Adding/removing a source key makes incomplete translations fail typecheck.
const checkedResources: Record<'es' | 'en' | 'fr', TranslationShape<typeof resources.es>> = resources
void checkedResources
