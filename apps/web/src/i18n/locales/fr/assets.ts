import publicDemo from './public-assets.ts'

export default {
  publicDemo,
  edit: {
    name: 'Nom de l’objet', rename: 'Modifier le nom', saveName: 'Enregistrer le nom', cancel: 'Annuler', save: 'Enregistrer',
    editDetails: 'Modifier les détails', description: 'Description', comments: 'Commentaires', private: 'Vous seul pouvez voir ces commentaires.',
    addComment: 'Ajouter un commentaire', emptyDescription: 'Ajouter une description', export: 'Exporter',
    required: 'Saisissez un nom pour l’objet.', failed: 'Impossible d’enregistrer les modifications. Réessayez.', saved: 'Modifications enregistrées.',
    conflict: 'Cet objet a changé dans une autre fenêtre. Annulez pour voir les modifications avant de reprendre.',
    orientation: 'Orientation', defaultOrientation: 'Orientation par défaut', resetOrientation: 'Réinitialiser l’orientation',
    upright: 'Debout', flat: 'À plat', side: 'Sur le côté', inverted: 'À l’envers', angle: 'Rotation autour de {{axis}} (degrés)',
    configurations: '{{count}} modes',
    mode: 'Mode', cycle: 'Pendant la visite, visez le canapé et appuyez sur E pour changer de mode.',
    switchMode: 'Passer au mode {{mode}}',
    modes: { vertical: 'Verticale', horizontal: 'Horizontale', sofa: 'Canapé', lounge: 'Face à face', double: 'Lit double', single: 'Lit simple' },
  },
  selection: { jobLoading: 'Chargement du travail demandé…', assetLoading: 'Chargement de l’objet demandé…', jobMissing: 'Le travail demandé est introuvable ou vous n’y avez pas accès.', assetMissing: 'L’objet demandé est introuvable ou vous n’y avez pas accès.', unavailable: 'Impossible d’ouvrir l’élément demandé. Réessayez.', recent: 'Afficher les éléments les plus récents' },
  workshop: {
    generation: 'Génération 3D', refresh: 'Actualiser l’état',
    blocked: 'Consultez la disponibilité dans Configuration.', details: 'Détails', dimensions: 'Dimensions', photos: 'Photos',
    library: 'Bibliothèque', activity: 'Activité', search: 'Rechercher des objets', clear: 'Effacer la recherche',
    closeSearch: 'Fermer la recherche', noResults: 'Aucun objet ne correspond à ce nom.', back: 'Retour à la bibliothèque',
    history: 'Historique des créations', showAll: 'Voir tous les objets', incomplete: 'Indiquez les trois dimensions ou laissez-les vides.',
    upload: 'Choisissez des photos ou déposez-les ici', fileTypes: 'Jusqu’à 4 images PNG, JPEG ou WebP de 5 Mo chacune.',
  },
  views: { label: 'Vues du modèle', compare: 'Vue à comparer', overview: 'Ensemble', front: 'Face', side: 'Profil', top: 'Dessus', detail: 'Détail' },
  provider: {
    authentication: 'L’atelier n’a pas pu vérifier la clé OpenAI. Demandez à l’administrateur de vérifier ses autorisations.',
    expired: 'La clé OpenAI de l’atelier a expiré. Demandez à l’administrateur de la renouveler.',
    model: 'Le modèle sélectionné est indisponible pour ce projet OpenAI. Contactez l’administrateur.',
    billing: 'Le projet OpenAI a épuisé son solde ou atteint son plafond de dépenses. Vos crédits T3 sont indépendants.',
    rate_limit: 'OpenAI a atteint sa limite temporaire de requêtes. Réessayez dans une minute.',
    connection: 'L’atelier ne parvient pas à joindre OpenAI. Réessayez dans un instant.',
  },
  connection: { unavailable: 'Génération indisponible', generationDisabled: 'La génération est désactivée pour ce compte. Vous pouvez consulter votre bibliothèque et utiliser ses objets dans vos projets.', checking: 'Connexion à l’atelier…', online: 'Atelier connecté', offline: 'Atelier déconnecté', reconnect: 'Reconnecter', offlineHelp: 'Le service de l’atelier ne répond pas. Réessayez plus tard ; si le problème persiste, contactez l’administrateur.', login: 'Le service IA est indisponible. Demandez à l’administrateur de vérifier sa configuration.', blender: 'Le service de modélisation 3D est indisponible. Contactez l’administrateur pour vérifier l’atelier.' },
  form: {
    sourcePlaceholder: 'Lien ou photo', clearLink: 'Retirer le lien', invalidLinkWithPhotos: 'Utilisez un lien public ou retirez-le pour créer l’objet avec les photos seules.',
    missingSource: 'Collez le lien du produit ou ajoutez au moins une photo.', measured: 'Dimensions de l’objet jointes.',
    title: 'Créer un objet', url: 'Lien du produit', urlPlaceholder: 'Lien (facultatif)', invalidUrl: 'Utilisez un lien public http ou https sans identifiants ni port personnalisé.', notes: 'Détails et préférences', notesPlaceholder: 'Couleur, matériau, variante du produit ou détails à conserver…', dimensions: 'Dimensions connues (facultatif)', width: 'Largeur', height: 'Hauteur', depth: 'Profondeur', submit: 'Créer l’objet 3D', sending: 'Envoi…', footnote: 'La génération utilise OpenAI et consomme les crédits de votre compte. Les fichiers sont générés sur le serveur et conservés dans votre bibliothèque privée.', invalidDimensions: 'Indiquez largeur, hauteur et profondeur entre {{min}} et {{max}}.', created: 'Demande reçue. Suivez la génération dans le panneau d’activité.', requestFailed: 'La demande n’a pas abouti. Veuillez réessayer.',
  },
  jobs: {
    title: 'Activité de l’atelier', empty: 'Vos prochaines créations apparaîtront ici.', cancel: 'Annuler', retry: 'Réessayer', answer: 'Compléter les informations', answerLabel: 'Votre réponse', answerPlaceholder: 'Précisions, dimensions ou détails du produit…', continue: 'Continuer la génération', view: 'Voir l’objet', queued: 'En attente', analyzing: 'Analyse du produit', needs_input: 'Votre réponse est attendue', generating: 'Modélisation dans Blender', completed: 'Objet généré', failed: 'Échec de la génération', cancelled: 'Annulé', busy: 'Mise à jour…', questions: 'Avant de continuer', untitled: 'Nouvel objet',
  },
  activity: {
    title: 'Génération en direct', history: 'Création sélectionnée', newObject: 'Nouvel objet', view: 'Voir l’activité', intro: 'Suivez chaque étape : les sources consultées, le modèle préparé et la génération dans Blender. Créez un objet pour commencer.', phases: 'Étapes de génération', elapsed: 'Temps depuis la demande', events: 'Journal d’activité', attempt_one: 'Tentative {{count}}', attempt_other: 'Tentative {{count}}', details: 'Voir les détails', loading: 'Chargement de l’activité…', waiting: 'En attente de la première activité enregistrée…', noHistory: 'Cette création précède l’enregistrement de l’activité. Son historique détaillé est indisponible.', unavailable: 'Impossible de charger l’activité. Reconnexion en cours.', reconnecting: 'Activité déconnectée. Nouvelle tentative…', observed: 'Actions et résultats enregistrés pendant la génération.', follow: 'Suivre la suite',
    connection: { connecting: 'Connexion…', live: 'En direct', polling: 'Vérification des mises à jour', offline: 'Déconnecté', history: 'Historique enregistré' },
    steps: { product: 'Produit', model: 'Modèle', render: 'Rendu', validate: 'Validation', ready: 'Prêt' },
    kinds: { queued: 'En attente', analysis: 'Analyse du produit', search: 'Recherche', source: 'Source consultée', reference: 'Référence visuelle', review: 'Évaluation visuelle', revision: 'Correction du modèle', plan: 'Plan de l’objet', question: 'Votre réponse est attendue', answer: 'Réponse reçue', modeling: 'Modélisation', render: 'Rendu', validation: 'Validation', complete: 'Objet enregistré', error: 'Erreur', cancelled: 'Annulé', retry: 'Nouvelle tentative' },
  },
  references: {
    attached: 'Photos de référence jointes.',
    title: 'Photos de référence (facultatif)', help: 'Jusqu’à 4 photos PNG, JPEG ou WebP, de 5 Mo maximum chacune. Montrez la face, le côté et les détails à préserver.', tooMany: 'Vous pouvez joindre jusqu’à 4 photos par demande.', invalid: 'Choisissez des photos PNG, JPEG ou WebP de 5 Mo maximum chacune.', failed: 'Impossible d’envoyer la photo. Veuillez réessayer.', uploading: 'Envoi des photos…', remove: 'Retirer {{name}}', compare: 'Référence et résultat', original: 'Photo de référence', generated: 'Rendu généré', photo_one: 'Photo {{count}}', photo_other: 'Photo {{count}}', none: 'Aucune photo de référence enregistrée. Ajoutez-en ci-dessous pour guider la prochaine version.', unavailable: 'Impossible de charger les photos de référence.', someUnavailable: 'Certaines photos de référence sont indisponibles.', loading: 'Chargement des photos de référence…',
  },
  revision: {
    title: 'Améliorer la ressemblance', help: 'Décrivez les différences avec le produit. Nous créerons une nouvelle version à partir de ce modèle, de vos remarques et des photos disponibles.', feedback: 'Que faut-il corriger ?', placeholder: 'Le dossier devrait être plus arrondi ; l’assise est trop haute ; la texture du tissu manque…', submit: 'Créer une version améliorée', created: 'Correction reçue. Suivez la nouvelle version dans le panneau d’activité.', version_one: 'Version {{count}}', version_other: 'Version {{count}}', versions_one: '{{count}} version', versions_other: '{{count}} versions', history: 'Historique des versions', previous: 'Voir la version précédente', review: 'Évaluation visuelle automatique', iterations_one: '{{count}} itération enregistrée', iterations_other: '{{count}} itérations enregistrées', reviewLimit: 'L’évaluation automatique guide les corrections ; le résultat reste une ébauche à examiner.', verdict: { accept: 'Comparaison visuelle acceptée', revise: 'Des différences restent à corriger', needs_input: 'Informations visuelles manquantes' },
  },
  library: {
    openStorage: 'Ouvrir le coffre', closeStorage: 'Fermer le coffre',
    openDrawers: 'Ouvrir les tiroirs', closeDrawers: 'Fermer les tiroirs',
    bedView: 'Vue du lit', dressedBed: 'Lit fait', mattress: 'Matelas', slats: 'Sommier',
    openDrawer: 'Ouvrir le tiroir', closeDrawer: 'Fermer le tiroir',
    closeUp: 'Voir de près', overview: 'Vue générale',
    exitPreview: 'Quitter l’aperçu',
    title: 'Votre bibliothèque', count_one: '{{count}} objet', count_other: '{{count}} objets', emptyTitle: 'Commencez par un lien ou une photo', emptyDescription: 'Les modèles générés, leurs dimensions et leurs fichiers sources seront conservés dans la bibliothèque privée de votre compte.', select: 'Examiner {{label}}', draft: 'Ébauche visuelle', draftHelp: 'Vérifiez la forme et les matériaux avant utilisation. Les dimensions extérieures sont validées lors de la génération du modèle.', dimensions: 'Largeur × hauteur × profondeur', measurements: 'Origine des dimensions', estimated: 'Estimées', 'user-supplied': 'Fournies par vous', 'manufacturer-specified': 'Fiche du fabricant', source: 'Voir le produit d’origine', evidence: 'Informations du produit', warnings: 'Détails à vérifier', preview: 'Image', model: 'Explorer en 3D', loading: 'Chargement du modèle…', noWebGL: 'La vue 3D nécessite WebGL 2. Vous pouvez consulter l’image ou télécharger le modèle.', modelFailed: 'Impossible d’ouvrir la vue 3D. L’image et les téléchargements restent disponibles.', drag: 'Glisser pour tourner · Défiler pour zoomer', downloads: 'Télécharger les fichiers', glb: 'Modèle GLB', blend: 'Source Blender', manifest: 'Fiche technique', selected: 'Objet sélectionné',
  },
} as const
