// GET /cal/:id.ics : calendrier d'un groupe, à ajouter dans l'agenda du téléphone.
// Les annulations apparaissent automatiquement (STATUS:CANCELLED).
import { erreur } from '../../lib/outils.js';

const VTIMEZONE = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Paris',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

const echappe = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const dt = (s) => s.replace(/[-:]/g, '') + '00';

// Lignes de 75 octets max (RFC 5545).
function plier(ligne) {
  const out = [];
  let reste = ligne;
  const enc = new TextEncoder();
  while (enc.encode(reste).length > 75) {
    let n = 74;
    while (enc.encode(reste.slice(0, n)).length > 74) n--;
    out.push(reste.slice(0, n));
    reste = ' ' + reste.slice(n);
  }
  out.push(reste);
  return out.join('\r\n');
}

export async function onRequestGet({ env, params, request }) {
  if (!env.DB) return erreur('Base non reliée', 500);
  const id = String(params.id || '').replace(/\.ics$/, '');
  const g = await env.DB.get('groupe:' + id, 'json');
  if (!g) return new Response('Calendrier introuvable', { status: 404 });

  const hote = new URL(request.url).host;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lignes = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Appli paroissiale//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + echappe(g.nom), 'X-WR-TIMEZONE:Europe/Paris', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
    ...VTIMEZONE,
  ];
  for (const s of g.seances || []) {
    const journee = s.debut.slice(11, 16) === '00:00' && !s.fin;
    const fin = s.fin || (s.jusquau ? s.jusquau + 'T23:00' : s.debut.slice(0, 11) + String(Math.min(23, Number(s.debut.slice(11, 13)) + 1)).padStart(2, '0') + s.debut.slice(13));
    // Plusieurs jours : fin le lendemain du dernier jour (journée entière) ou au dernier jour à l'heure de fin.
    const dernier = s.jusquau || s.debut.slice(0, 10);
    const lendemain = new Date(Date.parse(dernier + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10).replace(/-/g, '');
    lignes.push(
      'BEGIN:VEVENT',
      `UID:${g.id}-${s.id}@${hote}`,
      'DTSTAMP:' + stamp,
      ...(journee
        ? ['DTSTART;VALUE=DATE:' + s.debut.slice(0, 10).replace(/-/g, ''), 'DTEND;VALUE=DATE:' + lendemain]
        : ['DTSTART;TZID=Europe/Paris:' + dt(s.debut), 'DTEND;TZID=Europe/Paris:' + dt(fin)]),
      'SUMMARY:' + echappe((s.annulee ? 'ANNULÉ – ' : '') + (s.parents ? 'Réunion de parents – ' : '') + g.nom),
      'LOCATION:' + echappe(s.lieu || g.lieu || ''),
      'DESCRIPTION:' + echappe(s.note || ''),
      'STATUS:' + (s.annulee ? 'CANCELLED' : 'CONFIRMED'),
      ...(s.annulee || journee ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + echappe(g.nom), 'TRIGGER:-PT2H', 'END:VALARM']),
      'END:VEVENT',
    );
  }
  lignes.push('END:VCALENDAR');

  return new Response(lignes.map(plier).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="${id}.ics"`,
      'Cache-Control': 'public, max-age=900',
    },
  });
}
