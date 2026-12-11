// GET /api/equipe/messages : les conversations des parents avec les animateurs, pour les groupes de la personne connectée.
import { json, exigeEquipe } from '../../../lib/outils.js';
import { listerFils } from '../../../lib/messages.js';
import { listerGroupes } from '../../../lib/groupes.js';

export async function onRequestGet({ request, env }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  const mesGroupes = (await listerGroupes(env)).filter((g) => (s.groupes || []).includes(g.id));
  const fils = [];
  for (const g of mesGroupes) for (const f of await listerFils(env, g.id)) fils.push({ ...f, groupeNom: g.nom });
  fils.sort((a, b) => (b.attente - a.attente) || (b.maj || '').localeCompare(a.maj || ''));
  return json({ groupes: mesGroupes.map((g) => ({ id: g.id, nom: g.nom })), fils });
}
