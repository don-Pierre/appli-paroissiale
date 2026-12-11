// Lecture d'un agenda iCal (format exporté par Google Agenda) et calcul des occurrences.
// Toutes les heures sont ramenées à l'heure de Paris, au format "AAAA-MM-JJTHH:MM".

const PARIS = 'Europe/Paris';
const fmt = new Map();
function format(tz) {
  if (!fmt.has(tz)) {
    fmt.set(tz, new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  }
  return fmt.get(tz);
}
// Instant UTC (ms) → heure murale dans un fuseau, "AAAA-MM-JJTHH:MM"
function mural(ms, tz) { return format(tz).format(new Date(ms)).replace(' ', 'T'); }
// Heure murale dans un fuseau → instant UTC (ms)
function instant(local, tz) {
  const [d, h = '00:00'] = local.split('T');
  const [Y, M, D] = d.split('-').map(Number), [hh, mm] = h.split(':').map(Number);
  const brut = Date.UTC(Y, M - 1, D, hh, mm);
  let decalage = 0;
  try { decalage = Date.parse(mural(brut, tz) + ':00Z') - brut; } catch { /* fuseau inconnu : UTC */ }
  const essai = brut - decalage;
  try { decalage = Date.parse(mural(essai, tz) + ':00Z') - essai; } catch { /* idem */ }
  return brut - decalage;
}
const versParis = (local, tz) => (!tz || tz === PARIS ? local : mural(instant(local, tz), PARIS));

// Valeur de date iCal → { local, journee }
function lireDate(valeur, params) {
  const v = (valeur || '').trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}(Z?))?$/);
  if (!m) return null;
  const jour = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4] || params.VALUE === 'DATE') return { local: jour + 'T00:00', journee: true };
  const local = `${jour}T${m[4]}:${m[5]}`;
  if (m[6] === 'Z') return { local: mural(Date.parse(local + ':00Z'), PARIS), journee: false };
  return { local: versParis(local, params.TZID), journee: false };
}

const texte = (v) => (v || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();

export function lireICS(source) {
  const lignes = source.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const evts = [];
  let pile = [], ev = null;
  for (const ligne of lignes) {
    if (ligne.startsWith('BEGIN:')) { pile.push(ligne.slice(6)); if (ligne === 'BEGIN:VEVENT') ev = { exdates: [] }; continue; }
    if (ligne.startsWith('END:')) { const fin = pile.pop(); if (fin === 'VEVENT' && ev) { evts.push(ev); ev = null; } continue; }
    if (!ev || pile[pile.length - 1] !== 'VEVENT') continue;
    // Premier « : » hors guillemets (un paramètre comme ALTREP="cid:…" peut en contenir).
    let deux = -1;
    for (let i = 0, q = false; i < ligne.length; i++) { if (ligne[i] === '"') q = !q; else if (ligne[i] === ':' && !q) { deux = i; break; } }
    if (deux < 0) continue;
    const [nom, ...p] = ligne.slice(0, deux).split(';');
    const params = Object.fromEntries(p.map((x) => { const i = x.indexOf('='); return [x.slice(0, i).toUpperCase(), x.slice(i + 1).replace(/^"|"$/g, '')]; }));
    const valeur = ligne.slice(deux + 1);
    switch (nom.toUpperCase()) {
      case 'UID': ev.uid = valeur; break;
      case 'SUMMARY': ev.titre = texte(valeur); break;
      case 'DESCRIPTION': ev.description = texte(valeur); break;
      case 'LOCATION': ev.lieu = texte(valeur); break;
      case 'STATUS': ev.statut = valeur.toUpperCase(); break;
      case 'DTSTART': ev.debut = lireDate(valeur, params); break;
      case 'DTEND': ev.fin = lireDate(valeur, params); break;
      case 'RRULE': ev.rrule = Object.fromEntries(valeur.split(';').map((x) => x.split('='))); break;
      case 'EXDATE': for (const v of valeur.split(',')) { const d = lireDate(v, params); if (d) ev.exdates.push(d.local); } break;
      case 'RECURRENCE-ID': ev.recurrence = lireDate(valeur, params)?.local; break;
      default:
    }
  }
  return evts.filter((e) => e.debut);
}

// ---------- Récurrences ----------
const JOURS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const jourUTC = (d) => { const [Y, M, D] = d.split('-').map(Number); return Date.UTC(Y, M - 1, D); };
const versJour = (ms) => new Date(ms).toISOString().slice(0, 10);
const minutes = (local) => Date.parse(local + ':00Z') / 60000;
const ajouterMinutes = (local, n) => new Date(Date.parse(local + ':00Z') + n * 60000).toISOString().slice(0, 16);

function correspond(jour, debut, r) {
  const t = jourUTC(jour), t0 = jourUTC(debut);
  const d = new Date(t), d0 = new Date(t0);
  const intervalle = Math.max(1, parseInt(r.INTERVAL || '1', 10));
  const byday = r.BYDAY ? r.BYDAY.split(',') : null;
  const wd = JOURS[d.getUTCDay()];
  switch (r.FREQ) {
    case 'DAILY':
      return Math.round((t - t0) / 86400000) % intervalle === 0 && (!byday || byday.some((b) => b.endsWith(wd)));
    case 'WEEKLY': {
      const lundi = (x) => x - ((new Date(x).getUTCDay() + 6) % 7) * 86400000;
      const semaines = Math.round((lundi(t) - lundi(t0)) / (7 * 86400000));
      return semaines % intervalle === 0 && (byday ? byday.includes(wd) : wd === JOURS[d0.getUTCDay()]);
    }
    case 'MONTHLY': {
      const mois = (d.getUTCFullYear() - d0.getUTCFullYear()) * 12 + d.getUTCMonth() - d0.getUTCMonth();
      if (mois % intervalle !== 0) return false;
      if (r.BYMONTHDAY) return r.BYMONTHDAY.split(',').map(Number).includes(d.getUTCDate());
      if (byday) {
        const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
        const rang = Math.ceil(d.getUTCDate() / 7), rangFin = -Math.ceil((dernier - d.getUTCDate() + 1) / 7);
        return byday.some((b) => {
          const m = b.match(/^([+-]?\d+)?([A-Z]{2})$/);
          if (!m || m[2] !== wd) return false;
          const n = m[1] ? parseInt(m[1], 10) : r.BYSETPOS ? parseInt(r.BYSETPOS, 10) : 0;
          return !n || n === rang || n === rangFin;
        });
      }
      return d.getUTCDate() === d0.getUTCDate();
    }
    case 'YEARLY':
      return (d.getUTCFullYear() - d0.getUTCFullYear()) % intervalle === 0 && d.getUTCMonth() === d0.getUTCMonth() && d.getUTCDate() === d0.getUTCDate();
    default:
      return false;
  }
}

// Occurrences entre deux jours (inclus) : [{ uid, titre, description, lieu, debut, fin, journee, annulee }]
export function occurrences(evts, du, au) {
  const remplacements = new Map();
  for (const e of evts) if (e.recurrence) remplacements.set(e.uid + '|' + e.recurrence, e);
  const sortie = [];
  const pousser = (e, debut, annulee, recurrent = true) => {
    const duree = e.fin ? minutes(e.fin.local) - minutes(e.debut.local) : 0;
    const fin = duree > 0 ? ajouterMinutes(debut, duree) : '';
    const dernierJour = e.debut.journee && fin ? ajouterMinutes(fin, -1).slice(0, 10) : debut.slice(0, 10);
    if (dernierJour < du || debut.slice(0, 10) > au) return;
    sortie.push({
      uid: e.uid, titre: e.titre || '', description: e.description || '', lieu: e.lieu || '',
      debut, fin: e.debut.journee ? '' : fin, journee: e.debut.journee,
      jusquau: e.debut.journee && dernierJour > debut.slice(0, 10) ? dernierJour : '',
      annulee: annulee || e.statut === 'CANCELLED', recurrent,
    });
  };
  for (const e of evts) {
    if (e.recurrence) continue;
    if (!e.rrule) { pousser(e, e.debut.local, false, false); continue; }
    const r = e.rrule, heure = e.debut.local.slice(10);
    const jusqua = r.UNTIL ? lireDate(r.UNTIL, {})?.local : null;
    const exclus = new Set(e.exdates);
    const max = r.COUNT ? parseInt(r.COUNT, 10) : Infinity;
    // Avec COUNT il faut compter depuis le début ; sinon on peut partir de la fenêtre.
    let jour = r.COUNT ? e.debut.local.slice(0, 10) : (e.debut.local.slice(0, 10) > du ? e.debut.local.slice(0, 10) : versJour(jourUTC(du) - 7 * 86400000));
    let n = 0, garde = 0;
    const vues = new Set(); // occurrences d'origine déjà parcourues (une occurrence déplacée ne sort qu'une fois)
    while (jour <= au && n < max && garde++ < 6000) {
      if (jour >= e.debut.local.slice(0, 10) && correspond(jour, e.debut.local.slice(0, 10), r)) {
        const debut = jour + heure;
        if (jusqua && debut > (jusqua.length === 16 && e.debut.journee ? jusqua.slice(0, 10) + 'T00:00' : jusqua)) break;
        n++;
        vues.add(debut);
        const remp = remplacements.get(e.uid + '|' + debut);
        if (remp) pousser(remp, remp.debut.local, remp.statut === 'CANCELLED');
        else pousser(e, debut, exclus.has(debut));
      }
      jour = versJour(jourUTC(jour) + 86400000);
    }
    // Occurrences déplacées vers la fenêtre depuis une autre date
    for (const [cle, remp] of remplacements) {
      if (!cle.startsWith(e.uid + '|')) continue;
      const origine = cle.slice(e.uid.length + 1);
      if (vues.has(origine) || (origine.slice(0, 10) >= du && origine.slice(0, 10) <= au)) continue; // déjà traitée
      pousser(remp, remp.debut.local, remp.statut === 'CANCELLED');
    }
  }
  return sortie.sort((a, b) => a.debut.localeCompare(b.debut));
}
