// POST /api/equipe/import-calendrier : crée les groupes et événements du guide paroissial 2026-2027.
// Un groupe qui existe déjà sous le même nom n'est pas touché. Réservé au secrétariat et aux prêtres.
import { json, erreur, exigeGestion, nouvelId, verifierKV } from '../../../lib/outils.js';
import { listerGroupes, reecrireIndex } from '../../../lib/groupes.js';
import { CALENDRIER } from '../../../lib/calendrier-2026-2027.js';

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  const tous = await listerGroupes(env);
  const existants = new Set(tous.map((g) => g.nom.toLowerCase()));
  const crees = [], ignores = [];
  for (const modele of CALENDRIER) {
    if (existants.has(modele.nom.toLowerCase())) { ignores.push(modele.nom); continue; }
    const g = {
      type: modele.type || 'groupe', nom: modele.nom, public: modele.public || '', description: modele.description || '',
      lieu: modele.lieu || '', lienInscription: modele.lienInscription || '', message: '', ordre: modele.ordre ?? 99,
      id: nouvelId(),
      seances: modele.seances.map((x) => ({ ...x, id: nouvelId() })).sort((a, b) => a.debut.localeCompare(b.debut)),
      maj: { par: s.nom + ' (import du guide)', le: new Date().toISOString() },
    };
    await env.DB.put('groupe:' + g.id, JSON.stringify(g));
    tous.push(g);
    crees.push(g.nom);
  }
  if (crees.length) await reecrireIndex(env, tous);
  return json({ crees, ignores });
}
