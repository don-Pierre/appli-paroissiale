// Résumé court d'une demande, affiché dans la liste de l'espace équipe (le même à la création et après une réponse).
export function resumeDemande(type, c) {
  return (type === 'salle' ? `${c.date} ${c.debut}-${c.fin} · ${c.evenement}` : (c.motif || c.objet || c.intention || c.idee || c.personne || c.adresse || '')).slice(0, 80);
}

// Toutes les demandes (d'après les métadonnées de la liste), gardées en cache (voir lib/cache.js) :
// l'espace équipe les relit chaque minute. À oublier après chaque création, modification ou suppression (« demandes »).
import { enCache } from './cache.js';
export function listerDemandes(env) {
  return enCache(env, 'demandes', async () => {
    const demandes = [];
    let cursor;
    do {
      const r = await env.DB.list({ prefix: 'demande:', cursor });
      for (const k of r.keys) demandes.push({ id: k.name.slice('demande:'.length), ...(k.metadata || {}) });
      cursor = r.list_complete ? null : r.cursor;
    } while (cursor && demandes.length < 1000);
    return demandes;
  });
}

// Échange entre le secrétariat et la personne : d.echanges [{ de: 'secretariat' | 'personne', texte, le, par? }].
// Une demande plus ancienne n'a que d.reponse (dernière réponse du secrétariat) : elle devient le premier message.
export const echangesDemande = (d) => (d.echanges && d.echanges.length ? d.echanges
  : d.reponse ? [{ de: 'secretariat', texte: d.reponse, le: (d.suivi && d.suivi.le) || d.date }] : []);
