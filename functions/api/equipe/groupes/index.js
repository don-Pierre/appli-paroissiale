// /api/equipe/groupes — GET liste complète (toute l'équipe), POST création (secrétariat et prêtres).
import { json, erreur, exigeEquipe, exigeGestion, lireJSON, texte, nouvelId, verifierKV, listeEmails } from '../../../../lib/outils.js';
import { listerGroupes, enregistrerGroupe } from '../../../../lib/groupes.js';

export function nettoyerGroupe(corps) {
  const g = {
    type: ['evenement', 'prepa', 'confirmation', 'catechumenat'].includes(corps.type) ? corps.type : 'groupe',
    nom: texte(corps.nom, 100),
    public: texte(corps.public, 100),
    description: texte(corps.description, 1500),
    lieu: texte(corps.lieu, 200),
    lienInscription: texte(corps.lienInscription, 500),
    message: texte(corps.message, 300),
    // Groupe WhatsApp éventuel : lien d'invitation, sans ce qui suit « ? » (ex. ?mode=…).
    whatsapp: texte(corps.whatsapp, 300).replace(/[?#].*$/, '').replace(/\/+$/, ''),
    ordre: Number.isFinite(Number(corps.ordre)) ? Number(corps.ordre) : 99,
    // Animateurs : adresses e-mail de leur compte Enoria (ils gèrent ce groupe et reçoivent les messages des parents).
    animateurs: [...new Set(listeEmails(Array.isArray(corps.animateurs) ? corps.animateurs.join(' ') : corps.animateurs))].slice(0, 20),
  };
  // Événement : groupes concernés (leurs familles peuvent être prévenues ; l'événement s'affiche sur leur page).
  g.groupesLies = g.type === 'evenement' && Array.isArray(corps.groupesLies) ? [...new Set(corps.groupesLies.filter((x) => /^[0-9a-f]{12}$/.test(x)))].slice(0, 40) : [];
  if (g.lienInscription && !/^https:\/\//.test(g.lienInscription)) throw new Error('Le lien d\'inscription doit commencer par https://');
  if (g.whatsapp && !/^https:\/\/(chat\.whatsapp\.com\/[A-Za-z0-9]+|(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]+)$/.test(g.whatsapp)) throw new Error('Le lien WhatsApp doit être un lien d\'invitation au groupe (https://chat.whatsapp.com/…) ou d\'une chaîne (https://whatsapp.com/channel/…).');
  if (typeof corps.majeurs === 'boolean') g.majeurs = corps.majeurs;
  if (!g.nom) throw new Error('Le nom du groupe est obligatoire.');
  return g;
}

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeEquipe(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  return json({ groupes: await listerGroupes(env) });
}

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  let g;
  try { g = nettoyerGroupe(await lireJSON(request)); } catch (e) { return erreur(e.message); }
  g.id = nouvelId();
  g.seances = [];
  g.annonces = [];
  g.maj = { par: s.nom, le: new Date().toISOString() };
  await enregistrerGroupe(env, g);
  return json({ groupe: g });
}
