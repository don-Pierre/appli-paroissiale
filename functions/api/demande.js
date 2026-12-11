// POST /api/demande : un paroissien envoie une demande (sans compte).
import { json, erreur, lireJSON, texte, cleRecente, aleatoire, DUREES, verifierKV, maintenantParis } from '../../lib/outils.js';
import { notifierEquipe, cleAbonnement } from '../../lib/push.js';
import { resumeDemande } from '../../lib/demandes.js';
import { oublier } from '../../lib/cache.js';
import { verifierAntiRobot } from '../../lib/antirobot.js';
import { lireContenus } from '../../lib/contenus.js';

// Champs autorisés par type de demande : [nom, longueur max, obligatoire]
const TYPES = {
  rdv: {
    libelle: 'Rendez-vous avec un prêtre',
    champs: [['nom', 120, true], ['telephone', 40, true], ['email', 160, false], ['motif', 80, true], ['pour', 120, false], ['pretre', 120, false], ['dispos', 1000, true], ['message', 1500, false]],
  },
  benediction: {
    libelle: 'Bénédiction de maison',
    champs: [['nom', 120, true], ['telephone', 40, true], ['email', 160, false], ['adresse', 300, true], ['dispos', 1000, false], ['message', 1500, false]],
  },
  intention: {
    libelle: 'Intention de prière',
    champs: [['prenom', 80, false], ['intention', 1500, true]],
  },
  malades: {
    libelle: 'Visite à un malade',
    champs: [['nom', 120, true], ['telephone', 40, true], ['email', 160, false], ['personne', 160, true], ['lieu', 300, true], ['dispos', 1000, true], ['message', 1500, false]],
  },
  idee: {
    libelle: 'Idée pour la paroisse',
    champs: [['theme', 80, false], ['idee', 3000, true], ['prenom', 80, true], ['nom', 120, true], ['email', 160, true]],
  },
  salle: {
    libelle: 'Demande de salle',
    champs: [['nom', 120, true], ['prenom', 80, true], ['email', 160, true], ['telephone', 40, true], ['adresse', 300, true], ['evenement', 160, true], ['salle', 80, true], ['date', 10, true], ['date2', 10, true], ['debut', 5, true], ['fin', 5, true], ['personnes', 4, true], ['message', 1500, true]],
  },
  contact: {
    libelle: 'Message au secrétariat',
    champs: [['nom', 120, true], ['telephone', 40, false], ['email', 160, false], ['objet', 160, true], ['message', 3000, true]],
  },
};

export async function onRequestPost({ request, env, waitUntil }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }

  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }

  // Champ piège invisible : rempli seulement par les robots.
  if (texte(corps.site)) return json({ ok: true });

  const def = TYPES[corps.type];
  if (!def) return erreur('Type de demande inconnu');
  if (corps.consentement !== true) return erreur("Merci de cocher l'accord sur l'utilisation de vos informations.");
  const refus = await verifierAntiRobot(request, env, corps);
  if (refus) return refus;

  const champs = {};
  for (const [nom, max, requis] of def.champs) {
    const v = texte(corps[nom], max);
    if (requis && !v) return erreur(`Le champ « ${nom} » est obligatoire.`);
    if (v) champs[nom] = v;
  }
  if (corps.type === 'contact' && !champs.telephone && !champs.email) {
    return erreur('Indiquez un téléphone ou un e-mail pour qu\'on puisse vous répondre.');
  }
  if (champs.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(champs.email)) return erreur('Adresse e-mail invalide.');
  if (corps.type === 'salle') {
    // Salle : une date à venir, dans les horaires réglés dans l'espace équipe (9h-21h par défaut).
    const { salle: hs } = await lireContenus(env);
    const hh = (n) => String(n).padStart(2, '0') + ':00';
    const jour = /^\d{4}-\d{2}-\d{2}$/, heure = /^\d{2}:\d{2}$/;
    if (!jour.test(champs.date) || (champs.date2 && !jour.test(champs.date2))) return erreur('Date invalide.');
    if (!heure.test(champs.debut) || !heure.test(champs.fin)) return erreur('Heure invalide.');
    if (champs.date < maintenantParis().slice(0, 10)) return erreur('La date souhaitée est déjà passée.');
    if (champs.debut < hh(hs.debut) || champs.fin > hh(hs.fin) || champs.fin <= champs.debut) return erreur('La salle est disponible entre ' + hs.debut + 'h et ' + hs.fin + 'h : vérifiez les horaires.');
    if (corps.conditions !== true) return erreur('Merci d\'accepter les conditions de location.');
    if (champs.personnes && !/^\d{1,4}$/.test(champs.personnes)) return erreur('Nombre de personnes invalide.');
  }

  // Intentions : au plus 3 par jour depuis une même connexion internet (l'appli, elle, en limite une par jour et par téléphone).
  // L'adresse n'est jamais gardée telle quelle : seulement une empreinte qui change chaque jour, effacée au bout de 2 jours.
  if (corps.type === 'intention') {
    const ip = request.headers.get('CF-Connecting-IP') || '';
    if (ip) {
      const jour = maintenantParis().slice(0, 10);
      const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.SECRET || ''}|${jour}|${ip}`));
      const cleLimite = 'limite:intention:' + [...new Uint8Array(octets)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
      const n = Number(await env.DB.get(cleLimite)) || 0;
      if (n >= 3) return erreur('Vous avez déjà confié une intention aujourd\'hui. Vous pourrez en confier une autre demain.', 429);
      await env.DB.put(cleLimite, String(n + 1), { expirationTtl: 2 * 86400 });
    }
  }

  const id = cleRecente();
  const date = new Date().toISOString();
  // Clé de suivi : seul le téléphone qui a envoyé la demande la connaît.
  const cle = aleatoire(18);
  const demande = { id, cle, type: corps.type, libelle: def.libelle, champs, date, statut: 'nouvelle', reponse: '' };
  // Téléphone abonné aux notifications : il sera prévenu quand le secrétariat répond (sans nom ni contenu), dans sa langue.
  if (typeof corps.abonnement === 'string' && /^https:\/\//.test(corps.abonnement)) demande.abo = await cleAbonnement(corps.abonnement);
  demande.langue = ['fr', 'en', 'ta', 'pt'].includes(corps.langue) ? corps.langue : 'fr';
  const qui = [champs.prenom, champs.nom].filter(Boolean).join(' ') || 'Anonyme';
  const resume = resumeDemande(corps.type, champs);

  await env.DB.put('demande:' + id, JSON.stringify(demande), {
    expirationTtl: corps.type === 'intention' ? DUREES.intention : DUREES.demande,
    metadata: { type: corps.type, qui: qui.slice(0, 60), date, statut: 'nouvelle', resume },
  });
  await oublier(env, 'demandes');

  // Notification sans nom ni contenu : elle peut s'afficher sur un écran verrouillé.
  // Les intentions de prière sont rassemblées dans le PDF de la semaine : pas de notification une par une.
  if (corps.type !== 'intention') waitUntil(notifierEquipe(env, { titre: 'Nouvelle demande', corps: def.libelle, url: '/equipe' }));
  // Intention : prévenir aussi (demande de Pierre, 3 déc. 2026), sans le texte ; chacun peut le décocher.
  else waitUntil(notifierEquipe(env, { titre: 'Nouvelle intention de prière', corps: 'Elle rejoint les intentions de la semaine.', url: '/equipe' }, { pourUneDemandeNouvelle: false, intention: true }));
  return json({ ok: true, id, cle });
}
