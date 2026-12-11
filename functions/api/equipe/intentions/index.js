// GET /api/equipe/intentions : les semaines (lundi → dimanche) qui ont des intentions, avec leur nombre.
import { json, exigeDemandes, maintenantParis } from '../../../../lib/outils.js';
import { listerIntentions, lundiDe, plusJours } from '../../../../lib/intentions.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeDemandes(request, env);
  if (err) return err;
  const cetteSemaine = lundiDe(maintenantParis().slice(0, 10));
  const parSemaine = new Map();
  for (const i of await listerIntentions(env)) parSemaine.set(i.lundi, (parSemaine.get(i.lundi) || 0) + 1);
  if (!parSemaine.has(cetteSemaine)) parSemaine.set(cetteSemaine, 0);
  const semaines = [...parSemaine].sort((a, b) => b[0].localeCompare(a[0]))
    .map(([lundi, nombre]) => ({ lundi, dimanche: plusJours(lundi, 6), nombre, terminee: lundi < cetteSemaine }));
  return json({ semaines });
}
