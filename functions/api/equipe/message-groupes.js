// POST /api/equipe/message-groupes { groupes: [ids], texte } : un même message aux familles de plusieurs groupes
// (demande de Pierre, 3 déc. 2026 : le prêtre référent écrit à tout le caté, toute l'aumônerie, aux lycéens, à Major +…).
// Le message s'ajoute au fil d'annonces de chaque groupe (et « À noter » sur l'accueil des familles) ;
// une seule notification par téléphone, même s'il suit plusieurs de ces groupes.
// Secrétariat et prêtres : tous les groupes ; un animateur : seulement les siens.
import { json, erreur, exigeEquipe, peutGererGroupe, lireJSON, texte, nouvelId } from '../../../lib/outils.js';
import { creerDiffusion } from '../../../lib/diffusion.js';
import { nettoyerAnnonces, listerGroupes, reecrireIndex } from '../../../lib/groupes.js';
import { lireParoisse, nomCourt } from '../../../lib/paroisse.js';

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  let corps;
  try { corps = await lireJSON(request, 5000); } catch (e) { return erreur(e.message); }
  const ids = [...new Set((Array.isArray(corps.groupes) ? corps.groupes : []).filter((x) => /^[0-9a-f]{12}$/.test(x)))].slice(0, 40);
  if (!ids.length) return erreur('Cochez au moins un groupe.');
  const message = texte(corps.texte, 500);
  if (!message) return erreur('Le message est vide.');
  const refuses = ids.filter((id) => !peutGererGroupe(s, id));
  if (refuses.length) return erreur('Vous ne pouvez écrire qu\'aux familles de vos groupes.', 403);
  const le = new Date().toISOString();
  const noms = [];
  const modifies = [];
  for (const id of ids) {
    const g = await env.DB.get('groupe:' + id, 'json');
    if (!g) continue;
    const annonce = { id: nouvelId(), texte: message, le, par: s.nom, fichier: null };
    g.annonces = nettoyerAnnonces([annonce, ...(g.annonces || [])]);
    g.message = message.slice(0, 300);
    g.maj = { par: s.nom, le };
    await env.DB.put('groupe:' + g.id, JSON.stringify(g));
    modifies.push(g);
    noms.push(g.nom);
  }
  if (modifies.length) {
    const parId = new Map(modifies.map((g) => [g.id, g]));
    await reecrireIndex(env, (await listerGroupes(env)).map((g) => parId.get(g.id) || g));
  }
  if (!noms.length) return erreur('Groupes introuvables : rechargez la page.', 404);
  const choisis = new Set(ids);
  const diffusion = corps.notifier === false ? null : await creerDiffusion(env, (m) => (m.groupes || []).some((g) => choisis.has(g)),
    { titre: noms.length === 1 ? noms[0] : nomCourt(await lireParoisse(env)), corps: message.slice(0, 180), url: noms.length === 1 ? '/#/groupe/' + ids[0] : '/' });
  return json({ ok: true, groupes: noms, diffusion });
}
