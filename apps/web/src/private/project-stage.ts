const stages = {
  en: { setup: 'Preparing the project', ready: 'Model available' },
  es: { setup: 'Proyecto en preparación', ready: 'Modelo disponible' },
  fr: { setup: 'Projet en préparation', ready: 'Modèle disponible' },
}

export function getProjectStageCopy(language: string) {
  return stages[language.startsWith('es') ? 'es' : language.startsWith('fr') ? 'fr' : 'en']
}
