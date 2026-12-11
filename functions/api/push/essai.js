// POST /api/push/essai : envoie une notification d'essai à CE téléphone seulement (bouton « Recevoir une notification d'essai »).
// Seul un téléphone déjà abonné (appli ou espace équipe) peut en recevoir une ; une par minute au plus.
import { json, erreur, lireJSON, verifierKV } from '../../../lib/outils.js';
import { cleAbonnement, envoyer } from '../../../lib/push.js';

const SERVICES = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|mozaws\.net|windows\.com|notify\.windows\.com|push\.apple\.com)\//;
const TEXTES = {
  fr: ["Notification d'essai", 'Tout fonctionne : les notifications de la paroisse arrivent sur ce téléphone.'],
  pt: ['Notificação de teste', 'Está tudo a funcionar: as notificações da paróquia chegam a este telemóvel.'],
  en: ['Test notification', "Everything works: the parish's notifications reach this phone."],
  ta: ['சோதனை அறிவிப்பு', 'எல்லாம் சரியாக உள்ளது: பங்கின் அறிவிப்புகள் இந்தத் தொலைபேசிக்கு வருகின்றன.'],
};

export async function onRequestPost({ request, env }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  if (!env.VAPID_JWK) return erreur('Les notifications ne sont pas configurées sur le serveur.', 500);
  let corps;
  try { corps = await lireJSON(request, 3000); } catch (e) { return erreur(e.message); }
  if (typeof corps.endpoint !== 'string' || !SERVICES.test(corps.endpoint)) return erreur('Abonnement invalide');
  const cle = await cleAbonnement(corps.endpoint);
  const cleEq = cle.replace(/^abo:/, 'aboeq:');
  const abo = (await env.DB.get(cle, 'json')) || (await env.DB.get(cleEq, 'json'));
  if (!abo || abo.endpoint !== corps.endpoint) return erreur("Ce téléphone n'est pas abonné aux notifications.", 404);
  const limite = 'limite:essai:' + cle.slice(4);
  if (await env.DB.get(limite)) return erreur('Une notification d’essai vient de partir : attendez une minute.', 429);
  await env.DB.put(limite, '1', { expirationTtl: 60 });
  const [titre, texte] = TEXTES[corps.langue] || TEXTES.fr;
  const url = corps.equipe ? '/equipe' : '/#/notifications';
  let statut;
  try { statut = await envoyer(env, abo, { titre, corps: texte, url }); } catch { return erreur("L'envoi a échoué. Réessayez dans une minute.", 502); }
  if (statut === 404 || statut === 410) {
    await env.DB.delete(cle); await env.DB.delete(cleEq);
    return erreur("L'abonnement de ce téléphone n'est plus valable : coupez puis réactivez les notifications.", 410);
  }
  if (statut >= 300) return erreur("Le service de notifications du téléphone a refusé l'envoi (code " + statut + ').', 502);
  return json({ ok: true });
}
