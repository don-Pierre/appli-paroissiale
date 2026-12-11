// Réglages d'installation de l'appli (remplis par publier.sh ; à relire avant la première publication).
// Presque tout le reste se règle ensuite dans l'espace équipe (Réglages), sans toucher au code.
window.PAROISSE = {
  // Adresse publique de l'appli (ex. https://paroisse-maville.pages.dev, ou le domaine de la paroisse).
  adresse: '',
  // Ancienne adresse technique à renvoyer vers l'adresse publique (vide = aucune).
  ancienneAdresse: '',
  // Adresse technique d'où s'ouvrent les documents dans l'appli installée (vide = l'adresse publique).
  adresseDocuments: '',
  // Anti-robot Cloudflare Turnstile : clé PUBLIQUE du widget (« Site Key »). Vide = protection inactive.
  turnstile: '',
  // Identité par défaut, avant les Réglages de l'espace équipe (Réglages › Identité de la paroisse).
  nom: 'Paroisse',
  ville: '',
  commune: '',
  diocese: '',
  email: '',
  pretres: [],
  // Demandes de rendez-vous pré-orientées depuis la fiche Baptême (#/demande/rdv?p=…) : ce que lit le secrétariat.
  orientations: {
    cure: { pour: 'Baptême d\'un adulte' },
    lycee: { pour: 'Baptême d\'un lycéen (rencontre avec le jeune et ses parents)' },
    primaire: { pour: 'Baptême d\'un enfant en primaire (caté)' },
  },
  // Liens des formulaires publics Enoria de la paroisse : ils se règlent aussi dans Réglages › Liens Enoria et WhatsApp.
  liens: {
    don: '', messe: '', bapteme: '', mariage: '', sacrementAdulte: '', cate: '', college: '', lycee: '', monFoyer: '',
    whatsappConfirmation: '', whatsappCatechumenat: '', acteBapteme: '',
  },
};
