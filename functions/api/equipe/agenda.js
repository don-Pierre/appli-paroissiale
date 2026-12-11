// /api/equipe/agenda — GET : ce que l'appli affiche (relu à la demande) ; PUT { id, masque } : masquer ou réafficher un événement.
import { json, erreur, exigeGestion, lireJSON, verifierKV } from '../../../lib/outils.js';
import { agendaComplet, lireMasques } from '../../../lib/agenda.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  const forcer = new URL(request.url).searchParams.has('relire');
  const a = await agendaComplet(env, forcer);
  return json({ ...a, masques: await lireMasques(env) });
}

export async function onRequestPut({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }
  const id = String(corps.id || '').replace(/[^\w]/g, '').slice(0, 40);
  if (!id) return erreur('Événement inconnu');
  let m = await lireMasques(env);
  m = corps.masque ? [...new Set([id, ...m])].slice(0, 500) : m.filter((x) => x !== id);
  await env.DB.put('agenda:masques', JSON.stringify(m));
  return json({ ok: true, masques: m });
}
