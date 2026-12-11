// GET /api/contenus : inscriptions (ouvertes ou non, liens, message) et informations du moment des fiches.
import { json, maintenantParis } from '../../lib/outils.js';
import { lireContenus, inscriptionsOuvertes } from '../../lib/contenus.js';
import { vacancesEffectives } from '../../lib/vacances.js';
import { lireParoisse, pretresDesFiches, identitePublique } from '../../lib/paroisse.js';
import { listerGroupes } from '../../lib/groupes.js';

// ?vacances=1 : ajoute les vacances scolaires à éviter (calendrier officiel + corrections), pour « Ajouter des dates ».
export async function onRequestGet({ request, env }) {
  const c = await lireContenus(env);
  // Noms des prêtres dans les fiches : d'après la liste des prêtres et diacres (Réglages) dès qu'elle existe.
  const p = await lireParoisse(env);
  if (p.clerge.length) c.pretres = pretresDesFiches(p, await listerGroupes(env).catch(() => []));
  const ins = c.inscriptions;
  return json({ inscriptions: { mode: ins.mode, fin: ins.fin, liens: ins.liens, message: ins.message, ouvert: inscriptionsOuvertes(ins, maintenantParis().slice(0, 10)) }, infos: c.infos,
    paroisse: identitePublique(p), pretres: c.pretres, casuel: c.casuel, dates: c.dates, salle: c.salle, liens: c.liens, offrandeMesse: c.offrandeMesse,
    ...(new URL(request.url).searchParams.has('vacances') ? { vacances: (await vacancesEffectives(env, c)).vacances } : {}) });
}
