// GET /api/besoins : besoins de service à venir (bourse aux services), avec places restantes.
import { json, erreur, verifierKV, maintenantParis } from '../../../lib/outils.js';
import { besoinsAvecOffres } from '../../../lib/besoins.js';

export async function onRequestGet({ env }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  const aujourdhui = maintenantParis().slice(0, 10);
  const besoins = (await besoinsAvecOffres(env))
    .filter((b) => (!b.date || b.date.slice(0, 10) >= aujourdhui) && (b.genre !== 'appel' || b.fin >= aujourdhui))
    // Par date ; sans date (services à pourvoir), le plus récemment publié ou relancé en premier.
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (b.relance || b.cree || '').localeCompare(a.relance || a.cree || ''));
  const sortie = [];
  for (const b of besoins) {
    const pris = (b.offres || []).length;
    sortie.push({
      id: b.id, genre: b.genre || 'ponctuel', titre: b.titre, description: b.description, date: b.date, lieu: b.lieu,
      duree: b.duree || '', mission: b.mission || '',
      cree: b.relance || b.cree || '', fin: b.fin || '',
      places: b.places || 0, restantes: b.places ? Math.max(0, b.places - pris) : null,
    });
  }
  return json({ besoins: sortie });
}
