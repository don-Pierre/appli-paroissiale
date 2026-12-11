/* Appli paroissiale — partie publique (aucun compte nécessaire). */
(() => {
  'use strict';
  const P0 = window.PAROISSE || {};
  const NOUVELLE_ADRESSE = P0.adresse || location.origin;
  const versNouvelleAdresse = () => location.replace(NOUVELLE_ADRESSE + location.pathname + location.search + location.hash);
  // Ancienne adresse technique, ouverte dans le navigateur : on renvoie vers l'adresse de la paroisse.
  // Ouverte depuis une icône installée avant le changement d'adresse : la renvoyer ailleurs la ferait sortir de l'appli
  // installée (sur iPhone, plus de notifications possibles) ; on explique plutôt comment remplacer l'icône (plus bas).
  const ancienneAdresse = !!P0.ancienneAdresse && location.hostname === P0.ancienneAdresse;
  const ouverteDepuisIcone = ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia('(display-mode: ' + m + ')').matches) || navigator.standalone === true;
  if (ancienneAdresse && !ouverteDepuisIcone) { versNouvelleAdresse(); return; }
  const P = window.PAROISSE || { nom: 'Paroisse', liens: {} };
  const L = P.liens || {};
  const app = document.getElementById('app');

  // ---------- Petits outils ----------
  const garder = (e) => e !== null && e !== undefined && e !== false && e !== '';
  function h(tag, attrs, ...enfants) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v; // réservé aux icônes constantes
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const e of enfants.flat(Infinity)) if (garder(e)) el.append(e.nodeType ? e : String(e));
    return el;
  }
  const ajouter = (el, ...e) => el.append(...e.flat(Infinity).filter(garder));
  const remplir = (el, ...e) => el.replaceChildren(...e.flat(Infinity).filter(garder));
  const vider = () => { app.replaceChildren(); window.scrollTo(0, 0); };

  const stock = {
    lire(cle, defaut) { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } },
    ecrire(cle, val) { try { localStorage.setItem(cle, JSON.stringify(val)); } catch { /* stockage indisponible */ } },
  };

  // ---------- Langue ----------
  const LANGUES = [['fr', 'FR'], ['pt', 'PT'], ['en', 'EN'], ['ta', 'தமிழ்']];
  const nav = (navigator.language || 'fr').slice(0, 2);
  let langue = stock.lire('langue', null) || (['ta', 'en', 'pt'].includes(nav) ? nav : 'fr');
  if (!window.TEXTES[langue]) langue = 'fr';
  // Identité de la paroisse (Réglages › Identité ; sinon config.js) : repères {nom}, {ville}, {commune}, {diocese} des textes.
  const identite = () => { const p = window.PAROISSE_REGLEE || {}; return { nom: p.nom || P.nom || '', ville: p.ville || P.ville || '', commune: p.commune || P.commune || '', diocese: p.diocese || P.diocese || '', email: p.email || P.email || '' }; };
  const reperesIdentite = (v) => (typeof v === 'string' && v.includes('{') ? v.replace(/\{(nom|ville|commune|diocese)\}/g, (m, k) => identite()[k] || '') : v);
  const t = (cle, vars) => {
    let v = reperesIdentite(window.TEXTES[langue][cle] ?? window.TEXTES.fr[cle] ?? cle);
    if (vars && typeof v === 'string') for (const [k, x] of Object.entries(vars)) v = v.replace('{' + k + '}', x);
    return v;
  };
  const FR = (cle) => window.TEXTES.fr[cle];
  // Textes d'un groupe : « prêtre référent » au lieu d'« animateurs » quand le groupe n'a pas encore d'animateur inscrit.
  // « tous » : animateurs et prêtre référent (clés _tous).
  // Choix de Pierre (3 déc. 2026) : les parents lisent toujours « les animateurs du groupe et le prêtre référent » (clés _tous).
  // Groupe de jeunes majeurs ou d'adultes : « votre prénom », « Je serai absent » (clés _maj, prioritaires).
  const tg = (g, cle, vars) => t(g && g.majeurs && window.TEXTES.fr[cle + '_maj'] ? cle + '_maj' : g && g.interlocuteur && window.TEXTES.fr[cle + '_tous'] ? cle + '_tous' : cle, vars);
  const locale = () => ({ fr: 'fr-FR', en: 'en-GB', ta: 'ta-IN', pt: 'pt-PT' })[langue];
  const choixLangue = () => h('div', { class: 'langues', role: 'group', 'aria-label': t('choisirLangue') },
    LANGUES.map(([code, lib]) => h('button', {
      type: 'button', lang: code, 'aria-pressed': String(code === langue),
      onclick: () => { langue = code; stock.ecrire('langue', code); document.documentElement.lang = code; router(); },
    }, lib)));
  document.documentElement.lang = langue;

  if (ancienneAdresse) {
    const etat = h('span', { class: 'discret', 'aria-live': 'polite' });
    app.replaceChildren(h('main', { class: 'page-migration' },
      h('img', { src: '/logo.webp', alt: '', width: 148, height: 114 }),
      h('h1', {}, t('mig_titre')), h('p', {}, t('mig_texte')),
      h('ol', {}, t('mig_etapes').map((e) => h('li', {}, e.replace('{adresse}', new URL(NOUVELLE_ADRESSE).host)))),
      h('p', { class: 'adresse-migration' }, new URL(NOUVELLE_ADRESSE).host),
      h('div', { class: 'rangee' },
        h('button', { class: 'bouton', type: 'button', onclick: async () => {
          try { await navigator.clipboard.writeText(NOUVELLE_ADRESSE); etat.textContent = t('mig_copie'); } catch { etat.textContent = NOUVELLE_ADRESSE; }
        } }, t('mig_copier')), etat),
      h('p', {}, h('button', { class: 'lien-discret', type: 'button', onclick: versNouvelleAdresse }, t('mig_continuer')))));
    return;
  }

  // Pages principales (atteintes par la barre du bas) : barre(null), sans « Retour ».
  let pagesVues = 0; // pages ouvertes dans l'appli depuis son lancement (pour « Retour »)
  window.addEventListener('hashchange', () => { pagesVues++; });
  const barre = (cible = '#/') => h('div', { class: 'barre' + (cible ? '' : ' sans-retour') },
    cible ? h('a', { class: 'retour', href: cible, onclick: (e) => { if (pagesVues > 0) { e.preventDefault(); history.back(); } } }, t('retour')) : null,
    h('a', { href: '#/', 'aria-label': t('accueil') }, h('img', { src: '/logo.webp', alt: '', width: 64, height: 49 })));

  async function api(url, options) {
    let r;
    try { r = await fetch(url, options); } catch { throw new Error(t('erreurReseau')); }
    let d = {};
    try { d = await r.json(); } catch { /* réponse vide */ }
    if (r.status === 429) throw new Error(url.includes('/vote') ? t('sd_trop') : url.includes('/push/essai') ? (langue === 'fr' && d.erreur ? d.erreur : t('nt_essai_attendre')) : t('int_limite'));
    if (!r.ok) throw new Error(langue === 'fr' ? (d.erreur || t('erreurReseau')) : (r.status >= 500 ? t('erreurReseau') : r.status === 404 ? t('err_introuvable') : r.status === 409 ? t('err_impossible') : t('verifierFormulaire')));
    return d;
  }
  const lienExterne = (url, contenu, classe) => h('a', { class: classe, href: url, target: '_blank', rel: 'noopener' }, contenu);

  // ---------- Dates (stockées en heure de Paris : "2026-12-09T14:00") ----------
  const enDate = (s) => { const [a, m, j] = s.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(a, m - 1, j, 12)); };
  const fmt = (o) => new Intl.DateTimeFormat(locale(), { ...o, timeZone: 'UTC' });
  const jourCourt = (s) => fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(enDate(s));
  const jourLong = (s) => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(enDate(s));
  const mois = (s) => fmt({ month: 'short' }).format(enDate(s)).replace('.', '');
  const heure = (s) => { const hh = Number(s.slice(11, 13)), mm = s.slice(14, 16); return langue === 'en' ? `${hh}:${mm}` : hh + 'h' + (mm === '00' ? '' : mm); };
  const journee = (debut, fin) => debut.slice(11, 16) === '00:00' && !fin;
  const horaire = (debut, fin) => journee(debut, fin) ? '' : heure(debut) + (fin && fin.slice(0, 10) === debut.slice(0, 10) ? '–' + heure(fin) : '');
  // jusquau : dernier jour d'un événement sur plusieurs jours (« Du samedi 3 avril au jeudi 8 avril »).
  const quandLong = (debut, fin, jusquau) => jusquau ? t('du_au', { x: jourLong(debut), y: jourLong(jusquau) }) + (journee(debut, fin) ? '' : ', ' + heure(debut))
    : jourLong(debut) + (journee(debut, fin) ? '' : ', ' + horaire(debut, fin));
  const quandCourt = (debut, fin, jusquau) => jusquau ? t('du_au', { x: jourCourt(debut), y: jourCourt(jusquau) })
    : jourCourt(debut) + (journee(debut, fin) ? '' : ', ' + horaire(debut, fin));

  const ICONES = {
    pretre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="7" r="3.5"/><path d="M5 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/><path d="M12 14.5v3"/></svg>',
    maison: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M12 12v6M9.5 14.5h5"/></svg>',
    priere: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3c-2 3-2 6 0 8 2-2 2-5 0-8Z"/><path d="M8 21v-6a4 4 0 0 1 8 0v6"/></svg>',
    cloche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
    lettre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    main: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 12V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.5 15a1.5 1.5 0 0 1 2.4-1.8L7 14.5"/></svg>',
    groupe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M2.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M14 15c3.3-.6 7 .9 7 5"/></svg>',
    don: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z"/></svg>',
    calice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12c0 5-2.7 8-6 8s-6-3-6-8Z"/><path d="M12 11v7M8 21h8M9 18h6"/></svg>',
    colombe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13c3 0 5-1 7-4 1.5-2.2 3.5-4 6-4 2 0 3 1.2 3 2.5L22 9l-3 .5c0 5-4 9.5-10 9.5H5l3-3c-2.4 0-4-1.2-5-3Z"/></svg>',
    etoile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7Z"/></svg>',
    tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
    demarches: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 13.5v7M13.5 17h7"/></svg>',
    suivi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h10M4 18h7"/><path d="m15 17 2 2 4-4"/></svg>',
    cle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/></svg>',
    ampoule: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z"/></svg>',
    calendrier: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    repere: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    accueil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1.1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>',
    livre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M12 7v6M9 10h6"/></svg>',
    croix: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M7 8h10"/></svg>',
    eau: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s-6 6.5-6 11a6 6 0 0 0 12 0c0-4.5-6-11-6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/></svg>',
    hostie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
    alliances: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="13" r="5"/><circle cx="15" cy="11" r="5"/></svg>',
    pardon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4V5Z"/><path d="M12 7.5v6M9.5 10h5"/></svg>',
    huile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3h4M11 3v4l-4 6a5 5 0 0 0 4 8h2a5 5 0 0 0 4-8l-4-6V3"/><path d="M9 15h6"/></svg>',
    document: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>',
    aide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16v10H4z"/><path d="m4 10 2-5h12l2 5M10 14h4"/></svg>',
    eglise: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M10 4h4"/><path d="M6 21V11l6-5 6 5v10"/><path d="M10 21v-5h4v5M3 21h18"/></svg>',
    journal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="14" height="16" rx="1"/><path d="M18 8h2v10a2 2 0 0 1-2 2M7 8h8M7 12h8M7 16h5"/></svg>',
    coche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  };
  const action = (href, icone, titre, detail, externe) => h('li', {},
    h('a', { href, target: externe ? '_blank' : null, rel: externe ? 'noopener' : null },
      h('span', { class: 'ico', html: ICONES[icone] }),
      h('span', {}, h('strong', {}, titre), detail ? h('small', {}, detail) : null),
      h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›')));

  // Réglages (horaires de confession, accueil) : chargés une fois.
  let reglages = null;
  const chargerReglages = async () => reglages || (reglages = (await api('/api/reglages')).reglages);
  const JOURS_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const JOURS_L = {
    en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    pt: ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'],
    ta: ['திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி', 'ஞாயிறு'],
  };
  const MOTS_L = { en: [' to ', ' and '], pt: [' a ', ' e '], ta: [' – ', ' & '] };
  // Ex. « Mardi au vendredi : 8h30 » → « Tuesday to Friday: 8h30 » (horaires des messes, confessions, accueil).
  const traduireHoraire = (x) => {
    const j = JOURS_L[langue];
    if (!j) return x;
    let r = x.replace(new RegExp('\\b(' + JOURS_FR.join('|') + ')s?\\b', 'gi'), (m, jour) => {
      const t = j[JOURS_FR.indexOf(jour.toLowerCase())];
      return m[0] === m[0].toUpperCase() ? t.charAt(0).toUpperCase() + t.slice(1) : t;
    });
    // « au » et « et » seulement entre deux jours (pas « au presbytère »).
    const [au, et] = MOTS_L[langue];
    const jl = j.join('|');
    return r.replace(new RegExp('(' + jl + ') au (' + jl + ')', 'gi'), '$1' + au + '$2').replace(new RegExp('(' + jl + ') et (' + jl + ')', 'gi'), '$1' + et + '$2').replace(/(\d+h\d*) et (\d)/g, '$1' + et + '$2');
  };
  const lignes = (texte) => (texte || '').split('\n').map((x) => traduireHoraire(x.trim())).filter(Boolean);

  function pied() {
    const accueilBloc = h('div');
    chargerReglages().then((r) => remplir(accueilBloc, lignes(r.accueil).length ? [h('p', { style: 'font-weight:600;margin-bottom:.2rem' }, t('secretariat')),
      lignes(r.accueil).map((l) => h('p', { style: 'margin:.1rem 0' }, l.split(/(0\d(?:[ .]?\d\d){4})/).map((m, i) => i % 2 ? h('a', { href: 'tel:' + m.replace(/\D/g, '') }, m) : m)))] : null)).catch(() => {});
    return h('footer', { class: 'pied' }, accueilBloc,
      h('p', { style: 'margin-top:1rem' }, mesDemandes().length ? [h('a', { href: '#/mes-demandes' }, t('mesDemandes')), ' '] : null, h('a', { href: '#/notifications' }, t('nt_titre')), ' ', h('a', { href: '#/donnees' }, t('vosDonnees')), ' ', h('a', { href: '/equipe' }, t('espaceEquipe'))));
  }

  const disqueJour = (s) => h('div', { class: 'jour' + (s.annulee ? ' annule' : ''), 'aria-hidden': 'true' },
    h('b', {}, String(enDate(s.debut).getUTCDate())), h('span', {}, mois(s.debut)));

  const installee = () => ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia('(display-mode: ' + m + ')').matches) || navigator.standalone === true
    || (estIOS() && 'PushManager' in window && 'Notification' in window);
  const estIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // ---------- Partage ----------
  async function partager(titre, url) {
    if (navigator.share) { try { await navigator.share({ title: titre, url }); return; } catch { return; } }
    window.open('https://wa.me/?text=' + encodeURIComponent(titre + ' ' + url), '_blank', 'noopener');
  }

  // ---------- Mes demandes ----------
  const mesDemandes = () => stock.lire('mesDemandes', []);
  // Suivi des demandes envoyées depuis ce téléphone (gardées sur le téléphone, avec la clé reçue à l'envoi).
  // Une demande que le serveur ne trouve pas n'est oubliée qu'au bout d'une heure : juste après l'envoi, la base
  // peut ne pas encore la montrer partout (bogue corrigé le 3 déc. 2026, la demande disparaissait du téléphone).
  async function suiviDemandes() {
    const liste = mesDemandes();
    if (!liste.length) return [];
    const { demandes } = await api('/api/suivi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ demandes: liste.map(({ id, cle }) => ({ id, cle })) }) });
    const parId = Object.fromEntries(demandes.map((d) => [d.id, d]));
    const recente = (d) => Date.now() - Date.parse(d.date || 0) < 3600000;
    // Demande traitée : reste sur l'accueil jusqu'à « J'ai lu », puis gardée 7 jours dans « Mes demandes » (l'heure d'un
    // rendez-vous y figure souvent), puis oubliée par le téléphone (demandes de Pierre, 3 déc. 2026).
    const vues = stock.lire('traiteesVues', {});
    const dernierSecretariat = (x) => Math.max(0, ...((x && x.echanges) || []).filter((m) => m.de === 'secretariat').map((m) => Date.parse(m.le) || 0));
    const perimee = (d) => (d.type === 'intention' && Date.now() - Date.parse(d.date || 0) > 3 * 86400000)
      || (parId[d.id]?.statut === 'traitee' && vues[d.id] && Date.now() - vues[d.id] > 7 * 86400000 && dernierSecretariat(parId[d.id]) <= vues[d.id]);
    const gardees = liste.filter((d) => (parId[d.id]?.existe || recente(d)) && !perimee(d));
    stock.ecrire('mesDemandes', gardees);
    stock.ecrire('traiteesVues', Object.fromEntries(Object.entries(vues).filter(([id]) => gardees.some((d) => d.id === id))));
    return gardees.filter((d) => parId[d.id]?.existe).map((d) => ({ d, s: parId[d.id], dejaVue: !!vues[d.id] && dernierSecretariat(parId[d.id]) <= vues[d.id] }));
  }
  // Retient le moment où la personne a touché « J'ai lu » (toute demande, demande de Pierre du 3 déc. 2026).
  const marquerDemandeLue = (id) => {
    const vues = stock.lire('traiteesVues', {});
    vues[id] = Date.now();
    stock.ecrire('traiteesVues', vues);
  };
  const badgeStatut = (s) => h('span', { class: { nouvelle: 'badge', en_cours: 'badge gris', traitee: 'badge ok' }[s.statut] || 'badge' }, t('st_' + s.statut));
  // Accueil : carte courte, en haut de la page (sous la prochaine messe), qui mène à la page « Mes demandes ».
  async function blocMesDemandes() {
    let suivies;
    try { suivies = await suiviDemandes(); } catch { return null; }
    // Sur l'accueil, chaque demande reste affichée, avec le dernier message du secrétariat en entier, jusqu'à « J'ai lu ».
    suivies = suivies.filter((x) => !x.dejaVue);
    if (!suivies.length) return null;
    const carte = h('section', { class: 'carte-demandes', 'aria-label': t('mesDemandes') },
      h('span', { class: 'etiquette-maj' }, t('mesDemandes')),
      suivies.slice(0, 3).map(({ d, s }) => {
        const dernier = (s.echanges || []).slice(-1)[0];
        return h('div', { class: 'ligne-suivi traitee' },
          h('div', { class: 'haut' }, h('b', {}, t('t_' + s.type)), badgeStatut(s)),
          s.reponse ? h('p', { class: 'reponse-accueil' }, h('small', {}, t('md_reponse')), s.reponse) : null,
          h('div', { class: 'pied-carte' },
            s.peutRepondre && dernier && dernier.de === 'secretariat' ? h('a', { class: 'lien-repondre', href: '#/mes-demandes' }, t('md_repondre_lien')) : null,
            h('button', { class: 'bouton-lu', type: 'button', 'aria-label': t('an_lu_d'), onclick: (e) => {
              marquerDemandeLue(d.id);
              e.currentTarget.closest('.ligne-suivi').remove();
              if (!carte.querySelector('.ligne-suivi')) carte.remove();
            } }, t('an_lu'))));
      }),
      h('a', { class: 'lien-carte', href: '#/mes-demandes' }, t('md_voir') + ' ›'));
    return carte;
  }
  // Répondre au secrétariat (demande de Pierre, 3 déc. 2026) : le message rejoint l'échange, le secrétariat est prévenu.
  function formulaireReponseDemande(d) {
    const zone = h('div', { 'aria-live': 'polite' });
    const champ = h('textarea', { maxlength: 800, required: true, style: 'min-height:4rem', placeholder: t('md_repondre_ph'), 'aria-label': t('md_repondre') });
    const form = h('form', { class: 'repondre-demande', novalidate: true },
      h('p', { class: 'etiquette', style: 'margin:.7rem 0 .2rem' }, t('md_repondre')), champ, zone,
      h('button', { class: 'bouton petit', type: 'submit' }, t('md_envoyer')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      remplir(zone);
      if (!champ.value.trim()) { champ.focus(); return; }
      const b = form.querySelector('button[type=submit]'); b.disabled = true;
      try {
        await api('/api/suivi', enJSON({ repondre: { id: d.id, cle: d.cle, texte: champ.value, abonnement: await abonnementTelephone() } }));
        remplir(zone, h('div', { class: 'message ok' }, t('md_envoye')));
        setTimeout(() => { if (location.hash === '#/mes-demandes') pageMesDemandes(); }, 1500);
      } catch (err) { remplir(zone, h('div', { class: 'message erreur' }, err.message)); b.disabled = false; }
    });
    return form;
  }

  // Page « Mes demandes » : chaque demande avec son état, l'échange avec le secrétariat, et « Retirer » une fois traitée.
  async function pageMesDemandes() {
    vider();
    const zone = h('div', {}, h('p', { class: 'discret' }, t('chargement')));
    ajouter(app, barre(), h('h1', {}, t('mesDemandes')), zone, h('p', { class: 'discret', style: 'margin-top:1.5rem' }, t('md_note')), pied());
    let suivies = [];
    try { suivies = await suiviDemandes(); } catch { remplir(zone, h('div', { class: 'message erreur' }, t('erreurReseau'))); return; }
    remplir(zone, suivies.length ? suivies.map(({ d, s }) => h('div', { class: 'bloc' },
      h('div', { class: 'rangee', style: 'justify-content:space-between;flex-wrap:nowrap' }, h('h3', {}, t('t_' + s.type)), badgeStatut(s)),
      h('p', { class: 'discret', style: 'margin:.15rem 0 0' }, jourLong(new Date(s.date).toISOString().slice(0, 10))),
      (s.echanges || []).length ? h('div', { class: 'echanges' }, s.echanges.map((m) => h('div', { class: 'echange ' + (m.de === 'personne' ? 'de-vous' : 'de-secretariat') },
        h('small', {}, (m.de === 'personne' ? t('md_vous') : t('md_secretariat')) + ' · ' + jourCourt(m.le.slice(0, 10))), h('p', {}, m.texte)))) : null,
      s.peutRepondre ? formulaireReponseDemande(d) : null,
      s.statut === 'traitee' ? h('button', { class: 'lien-discret', type: 'button', onclick: () => { stock.ecrire('mesDemandes', mesDemandes().filter((x) => x.id !== d.id)); router(); } }, t('retirer')) : null))
      : h('p', { class: 'vide' }, t('md_vide')));
  }

  // ---------- Temps liturgique (calculé à partir de la date, sans rien à saisir) ----------
  const JOUR_MS = 86400000;
  const jourNum = (a, m, j) => Date.UTC(a, m - 1, j) / JOUR_MS; // numéro de jour (UTC)
  const versISO = (n) => new Date(n * JOUR_MS).toISOString().slice(0, 10);
  const maintenantParis = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).replace(' ', 'T');
  function paques(a) { // algorithme grégorien (Meeus)
    const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((c + 8) / 25), i = Math.floor((c - g + 1) / 3);
    const k = (19 * b + c - e - i + 15) % 30, l = Math.floor(d / 4), m = d % 4, n = (32 + 2 * f + 2 * l - k - m) % 7, p = Math.floor((b + 11 * k + 22 * n) / 451);
    const mois = Math.floor((k + n - 7 * p + 114) / 31), jour = ((k + n - 7 * p + 114) % 31) + 1;
    return jourNum(a, mois, jour);
  }
  const jourSemaine = (n) => new Date(n * JOUR_MS).getUTCDay();
  const debutAvent = (a) => { const noel = jourNum(a, 12, 25), w = jourSemaine(noel); return noel - (w === 0 ? 7 : w) - 21; };
  const baptemeSeigneur = (a) => { // l'Épiphanie est fêtée le dimanche entre le 2 et le 8 janvier (France)
    const j2 = jourNum(a, 1, 2), epi = j2 + ((7 - jourSemaine(j2)) % 7);
    return epi - j2 >= 5 ? epi + 1 : epi + 7;
  };
  const COULEURS_LIT = { violet: ['#5b2a86', '#efe6f7'], or: ['#9a6b00', '#fbf1d6'], vert: ['#2f6b3a', '#e6f1e7'] };
  function liturgie(iso) {
    const tj = (cle, n) => t(cle, { n, j: n === 1 ? t('mot_jour') : t('mot_jours') });
    const [a, m, j] = iso.split('-').map(Number), d = jourNum(a, m, j);
    const pq = paques(a), cendres = pq - 46, pentecote = pq + 49, avent = debutAvent(a), noel = jourNum(a, 12, 25);
    const sem = (debut) => Math.floor((d - debut) / 7) + 1;
    if (d >= avent && d < noel) {
      const n = noel - d, k = Math.min(4, sem(avent));
      return { temps: 'avent', couleur: 'violet', nom: t('lit_avent', { n: k }), titre: n === 1 ? t('ch_noel1') : tj('ch_noel', n), texte: t('ch_avent_d'), avance: (d - avent) / (noel - avent), bougies: k };
    }
    if (d >= noel || d <= baptemeSeigneur(a)) return { temps: 'noel', couleur: 'or', nom: t('lit_noel'), titre: t('ch_joyeuxNoel'), texte: t('ch_noel_d'), avance: 1 };
    if (d >= cendres && d < pq) {
      const nom = d >= pq - 7 ? t('lit_semaineSainte') : d < cendres + 4 ? t('lit_careme0') : t('lit_careme', { n: sem(cendres + 4) });
      return { temps: 'careme', couleur: 'violet', nom, titre: tj('ch_paquesDans', pq - d), texte: t('ch_careme_d'), avance: (d - cendres) / 46 };
    }
    if (d >= pq && d <= pentecote) {
      const n = pentecote - d;
      return { temps: n === 0 ? 'pentecote' : 'paques', couleur: 'or', nom: t('lit_paques', { n: Math.min(7, sem(pq)) }), titre: n === 0 ? t('ch_pentecote') : d < pq + 7 ? t('ch_ressuscite') : tj('ch_pentecoteDans', n),
        texte: d < pq + 7 && n ? tj('ch_pentecoteDans', n) : t('ch_ressuscite'), avance: (d - pq) / 49 };
    }
    const base = { temps: 'ordinaire', couleur: 'vert', nom: t('lit_ordinaire') };
    if (d < cendres && cendres - d <= 21) return { ...base, titre: tj('ch_caremeDans', cendres - d), texte: t('ch_cendres', { x: jourLong(versISO(cendres)) }), avance: 1 - (cendres - d) / 21 };
    if (d < avent && avent - d <= 21) return { ...base, titre: tj('ch_aventDans', avent - d), texte: t('ch_aventProche_d'), avance: 1 - (avent - d) / 21 };
    return base;
  }
  // Emblème du temps liturgique, dessiné au trait dans le soleil de l'en-tête (pas de photos : décision de Pierre).
  const EMBLEMES = {
    avent: '<rect x="26" y="28" width="12" height="28" rx="2"/><path d="M32 28v-6"/><path d="M32 8c-4 5-4 9 0 12 4-3 4-7 0-12Z"/><path d="M18 56h28"/>',
    noel: '<path d="M32 6l6.5 18H57L42 35l5.5 19L32 43 16.5 54 22 35 7 24h18.5Z"/>',
    careme: '<path d="M32 8v44M21 21h22"/><path d="M14 56c6-3 12-3 18 0s12 3 18 0"/>',
    paques: '<path d="M8 48h48"/><path d="M17 48a15 15 0 0 1 30 0"/><path d="M32 10v20M25 17h14"/><path d="M10 30l4 2M54 30l-4 2M20 18l2 3M44 18l-2 3"/>',
    pentecote: '<path d="M32 6c-10 14-16 22-16 32a16 16 0 0 0 32 0c0-10-6-18-16-32Z"/><path d="M32 30c-5 6-6 10-6 14a6 6 0 0 0 12 0c0-4-1-8-6-14Z"/>',
    ordinaire: '<path d="M32 58V12"/><path d="M32 20c-6-2-9-6-9-10 6 1 9 5 9 10Zm0 0c6-2 9-6 9-10-6 1-9 5-9 10Zm0 12c-6-2-9-6-9-10 6 1 9 5 9 10Zm0 0c6-2 9-6 9-10-6 1-9 5-9 10Zm0 12c-6-2-9-6-9-10 6 1 9 5 9 10Zm0 0c6-2 9-6 9-10-6 1-9 5-9 10Z"/>',
  };
  const embleme = (lit) => EMBLEMES[lit.temps] ? h('span', { class: 'embleme', 'aria-hidden': 'true', html: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + EMBLEMES[lit.temps] + '</svg>' }) : null;

  function appliquerCouleurLit(lit) {
    const [c, v] = COULEURS_LIT[lit.couleur];
    document.documentElement.style.setProperty('--lit', c);
    document.documentElement.style.setProperty('--lit-voile', v);
  }
  function blocChemin(lit) {
    if (!lit.titre) return null;
    const couronne = lit.bougies ? h('div', { class: 'couronne', 'aria-hidden': 'true' }, h('span', { class: 'branche' }),
      [[12, 26], [27, 32], [42, 32], [57, 26]].map(([x, haut], i) => h('span', { class: 'bougie' + (i === 2 ? ' rose' : '') + (i < lit.bougies ? ' allumee' : ''), style: `left:${x}px;height:${haut}px` }))) : null;
    return h('section', { class: 'chemin apparait' }, couronne,
      h('div', { style: 'flex:1;min-width:0' }, h('strong', {}, lit.titre), h('small', {}, lit.texte),
        h('div', { class: 'barre-chemin', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.round(Math.max(.04, Math.min(1, lit.avance)) * 100)}%` }))));
  }

  // ---------- Inscriptions au caté et à l'aumônerie ----------
  // Réglées par le secrétariat (espace équipe › Réglages) : automatique (juin à octobre), ouvertes (jusqu'à une date) ou fermées.
  // Les liens Enoria saisis là remplacent ceux de config.js. Sans réseau : règle de juin à octobre.
  const LIENS_SAISON = ['cate', 'college', 'lycee'];
  let contenus = null;
  // Couleur principale de la paroisse (Réglages › Identité) : remplace la brique ; une teinte plus foncée en est tirée.
  function appliquerCouleur(c) {
    // Brique d'origine : rien à changer (le mode sombre garde sa propre teinte).
    if (!/^#[0-9a-f]{6}$/i.test(c || '') || c.toLowerCase() === '#9f2013') return;
    const n = parseInt(c.slice(1), 16), rgb = [n >> 16, (n >> 8) & 255, n & 255];
    const hex = (l) => '#' + l.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
    const fonce = hex(rgb.map((x) => x * 0.78)), clair = hex(rgb.map((x) => x + (255 - x) * 0.4)), plusClair = hex(rgb.map((x) => x + (255 - x) * 0.55));
    let st = document.getElementById('couleur-paroisse');
    if (!st) { st = document.createElement('style'); st.id = 'couleur-paroisse'; document.head.append(st); }
    st.textContent = ':root{--brique:' + c + ';--brique-fonce:' + fonce + '}@media (prefers-color-scheme: dark){:root{--brique:' + clair + ';--brique-fonce:' + plusClair + '}}';
  }
  async function chargerContenus() {
    try {
      contenus = await api('/api/contenus');
      for (const k of LIENS_SAISON) if (contenus.inscriptions?.liens?.[k]) L[k] = contenus.inscriptions.liens[k];
      // Liens des formulaires (don, messe, baptême, mariage…) réglés dans l'espace équipe : ils remplacent ceux de config.js.
      for (const [k, u] of Object.entries(contenus.liens || {})) if (u) L[k] = u;
      window.PAROISSE_REGLEE = contenus.paroisse || {};
      appliquerCouleur(contenus.paroisse?.couleur);
      // Paroisse installée avec l'assistant : le titre et le nom proposé à l'installation sur iPhone suivent son nom court.
      if (contenus.paroisse?.manifeste && (contenus.paroisse.nomCourt || contenus.paroisse.nom)) {
        const nomAppli = contenus.paroisse.nomCourt || contenus.paroisse.nom;
        document.title = nomAppli;
        document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', nomAppli.slice(0, 20));
      }
    } catch { /* on garde les valeurs de config.js */ }
  }
  const inscriptionsOuvertes = () => {
    if (contenus?.inscriptions) return contenus.inscriptions.ouvert;
    const m = Number(maintenantParis().slice(5, 7)); return m >= 6 && m <= 10;
  };
  const modeAuto = () => !contenus?.inscriptions || contenus.inscriptions.mode === 'auto';
  // Message quand c'est fermé : celui du secrétariat s'il y en a un, sinon le texte traduit.
  const texteFerme = () => contenus?.inscriptions?.message || t('insc_ferme');
  const sousTitreInscriptions = () => !inscriptionsOuvertes() ? (modeAuto() ? t('a_inscriptions_ferme') : t('a_inscriptions_fermees'))
    : modeAuto() ? t('a_inscriptions_d') : contenus.inscriptions.fin ? t('a_inscriptions_jusqua', { x: jourLong(contenus.inscriptions.fin) }) : t('a_inscriptions_ouvertes');
  const lienSaisonFerme = (lien) => LIENS_SAISON.includes(lien) && !inscriptionsOuvertes();

  // ---------- Réglages des fiches (espace équipe › Réglages, 4 déc. 2026) ----------
  // Montants : « 50 € » (« €50 » en anglais) ; vide = rien d'affiché.
  const montant = (v) => (langue === 'en' ? '€' + String(v).replace(',', '.') : String(v).replace('.', ',') + ' €');
  const casuel = (cle) => contenus?.casuel?.[cle] || '';
  // Offrande d'une messe : réglée avec le lien du formulaire Enoria (ce n'est pas un casuel).
  const offrandeMesse = () => (contenus ? (contenus.offrandeMesse ? t('messe_offrande', { x: montant(contenus.offrandeMesse) }) : null) : t('messe_offrande', { x: montant(18) }));
  // Nom d'un prêtre saisi en français (« don Jean Martin ») : titre traduit dans les autres langues.
  const TITRE_PRETRE = { en: 'Fr', pt: 'padre', ta: 'அருட்தந்தை' };
  const nomPretre = (n) => (TITRE_PRETRE[langue] ? n.replace(/^(don|dom|père|pere|abbé|l'abbé|p\.)\s+/i, TITRE_PRETRE[langue] + ' ') : n);
  const pretreLycee = () => (contenus?.pretres?.lycee ? (langue === 'pt' ? 'o ' : '') + nomPretre(contenus.pretres.lycee) : t('sac_un_pretre')); // « com o padre … » en portugais
  const cureNomme = () => (contenus?.pretres?.cure ? t('sac_cure_nom', { x: nomPretre(contenus.pretres.cure) }) : t('sac_cure'));
  // Dates de l'année : celles qui sont passées ne s'affichent plus.
  const dateAnnee = (cle) => { const d = contenus?.dates?.[cle]; return d && d >= maintenantParis().slice(0, 10) ? jourLong(d + 'T12:00') : ''; };
  // Sans le jour de la semaine (« 10 janvier »), et avec l'année pour la date des baptêmes (« 28 mars 2027 »), comme le texte d'origine.
  const dateCourte = (cle, annee) => (dateAnnee(cle) ? fmt(annee ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' }).format(enDate(contenus.dates[cle])) : '');
  const estPaques = (d) => !!d && versISO(paques(Number(d.slice(0, 4)))) === d;
  // Repères des fiches : {lycee}, {cure}, et paragraphes {bapteme_cate}, {communion_date} construits d'après les dates.
  function paragraphesFiche(paras) {
    return (paras || []).flatMap((p) => {
      if (p === '{communion_date}') return dateAnnee('communion') ? [t('com_date', { x: dateAnnee('communion') })] : [];
      if (p === '{bapteme_cate}') {
        const avant = [dateAnnee('catechumenat') && t('bc_entree', { x: dateCourte('catechumenat') }), dateAnnee('reunionParents') && t('bc_parents', { x: dateCourte('reunionParents') }), dateAnnee('baptemeCate') && t('bc_scrutins')].filter(Boolean);
        const bc = contenus?.dates?.baptemeCate;
        return [[dateAnnee('baptemeCate') ? t(estPaques(bc) ? 'bc_paques' : 'bc_date', { x: dateCourte('baptemeCate', true) }) : t('bc_sans_date'),
          avant.length ? t('bc_avant', { x: avant.join(', ') }) : '', dateAnnee('dossier') ? t('bc_dossier', { x: dateCourte('dossier') }) : ''].filter(Boolean).join(' ')];
      }
      return [remplirFiche(p)];
    });
  }
  const remplirFiche = (x) => (typeof x === 'string' ? reperesIdentite(x.replace('{lycee}', pretreLycee()).replace('{cure}', cureNomme())) : x);
  function ficheParametree(f) {
    const g = { ...f, paras: paragraphesFiche(f.paras), etapes: f.etapes && f.etapes.map(remplirFiche), notes: f.notes && f.notes.map(remplirFiche),
      actions: (f.actions || []).map((a) => ({ ...a, t: remplirFiche(a.t) })) };
    if (f.ages) g.ages = f.ages.map(ficheParametree);
    return g;
  }
  // Salles (Réglages › Salles) : libellé dans la langue du téléphone, et en français pour le secrétariat.
  // Le nom de l'église s'ajoute entre parenthèses s'il n'est pas déjà dans le nom (« Grande salle du presbytère (Saint-Martin) »).
  const salles = () => (window.PAROISSE_REGLEE?.salles || []);
  const salleFR = (s) => { const e = eglises().find((x) => x.id === s.eglise); return s.nom + (e && !sansAccents(s.nom).includes(sansAccents(e.nom)) ? ' (' + e.nom + ')' : ''); };
  const salleL = (s) => s.traductions?.[langue] || salleFR(s);
  const peuImporte = () => [t('sal_salles').slice(-1)[0], FR('sal_salles').slice(-1)[0]];
  // Salle : offrande et horaires réglés dans l'espace équipe.
  const heuresSalle = () => ({ d: Number(contenus?.salle?.debut ?? 9), f: Number(contenus?.salle?.fin ?? 21) });
  const heureL = (n) => (langue === 'en' ? (n < 12 ? n + ' am' : n === 12 ? '12 pm' : n === 24 ? 'midnight' : (n - 12) + ' pm') : langue === 'ta' ? n + ' மணி' : n + 'h');
  const offrandeSalle = () => (contenus ? contenus.salle?.offrande || '' : '300');
  const conditionsSalle = () => {
    const { d, f } = heuresSalle();
    return [offrandeSalle() ? t('sal_cond_offrande', { x: montant(offrandeSalle()) }) : null, t('sal_conditions')[1], t('sal_cond_heures', { d: heureL(d), f: heureL(f) })].filter(Boolean);
  };
  const accepteSalle = () => {
    const { d, f } = heuresSalle();
    return offrandeSalle() ? t('sal_accepte_x', { x: montant(offrandeSalle()), d: heureL(d), f: heureL(f) }) : t('sal_accepte_sans', { d: heureL(d), f: heureL(f) });
  };

  // ---------- Lectures de la messe du jour : lien vers l'AELF (traduction officielle ; pas les textes eux-mêmes, protégés) ----------
  const lienLectures = () => 'https://www.aelf.org/' + maintenantParis().slice(0, 10) + '/romain/messe';
  // La carte ouvre la page de l'AELF directement à l'évangile (ancre trouvée par /api/evangile, sa place change selon le jour).
  let ancreEvangile = null;
  const carteLectures = () => {
    const carte = h('a', { class: 'carte-feuille carte-lectures', href: lienLectures() + (ancreEvangile ? '#' + ancreEvangile : ''), target: '_blank', rel: 'noopener' },
      h('span', { class: 'ico', html: ICONES.livre }), h('span', {}, h('b', {}, t('lec_titre')), h('small', {}, t('lec_texte'))), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'));
    if (ancreEvangile === null) api('/api/evangile?date=' + maintenantParis().slice(0, 10)).then(({ ancre }) => { ancreEvangile = ancre || ''; if (ancre) carte.href = lienLectures() + '#' + ancre; }).catch(() => {});
    return carte;
  };

  // ---------- Prochaine messe (agendas Google, déjà filtrés par le serveur) ----------
  const minutesEntre = (a, b) => (Date.parse(b + ':00Z') - Date.parse(a + ':00Z')) / 60000;
  function carteMesse(messes, maintenant, surPageMesses) {
    const suivantes = messes.filter((i) => !i.annulee && minutesEntre(i.debut, maintenant) < 45); // une messe commencée il y a moins de 45 min compte encore
    const m = suivantes[0];
    if (!m) {
      return h('a', { class: 'carte-messe apparait', href: '#/messes' }, h('div', { class: 'etiquette-maj' }, t('a_messes')),
        h('p', { style: 'margin:.2rem 0 0' }, t('a_messes_d')), h('span', { class: 'btn clair', style: 'margin-top:.8rem' }, t('pm_toutes')));
    }
    const aujourdhui = maintenant.slice(0, 10), jour = m.debut.slice(0, 10);
    const demain = versISO(Date.parse(aujourdhui) / JOUR_MS + 1);
    const quand = jour === aujourdhui ? (Number(m.debut.slice(11, 13)) >= 17 ? t('pm_ceSoir') : t('pm_aujourdhui')) : jour === demain ? t('pm_demain') : jourLong(m.debut);
    const ecart = minutesEntre(maintenant, m.debut);
    const compte = ecart <= 0 ? t('pm_enCours') : ecart < 12 * 60 ? t('pm_dans', { x: ecart >= 60 ? `${Math.floor(ecart / 60)} ${t('pm_h')} ${String(ecart % 60).padStart(2, '0')}` : `${ecart} ${t('pm_min')}` }) : null;
    const lieu = m.lieu || '';
    // Plusieurs messes à la même heure (ex. 11h dans deux églises) : toutes sont montrées, chacune avec son itinéraire.
    const ensemble = suivantes.filter((i) => i.debut === m.debut);
    const itineraire = (l, texte) => h('a', { class: 'btn plein', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(l + (identite().commune ? ', ' + identite().commune : '')), target: '_blank', rel: 'noopener' },
      h('span', { html: ICONES.repere }), texte);
    const nomDuLieu = (l) => egliseDuLieu(l)?.nom || (l || '').split(',')[0];
    const annuleeAvant = messes.find((i) => i.annulee && i.debut.slice(0, 10) === jour && i.debut < m.debut);
    return h('section', { class: 'carte-messe apparait', 'aria-label': t('pm_titre') },
      h('div', { class: 'etiquette-maj' }, t('pm_titre')),
      h('div', { class: 'quand' }, h('span', { class: 'grande-heure' }, heure(m.debut)), h('span', { class: 'jour-messe' }, quand)),
      ensemble.length > 1 ? h('ul', { class: 'messes-meme-heure' }, ensemble.map((i) => h('li', {}, h('b', {}, nomDuLieu(i.lieu) || i.titre), i.titre !== 'Messe' && nomDuLieu(i.lieu) ? h('span', {}, ' · ' + i.titre) : null))) : [
        m.titre !== 'Messe' ? h('p', { style: 'margin:0;font-weight:600' }, m.titre) : null,
        lieu ? h('p', { class: 'discret', style: 'margin:.1rem 0 0' }, lieu) : null],
      compte ? h('span', { class: 'compte' }, compte) : null,
      annuleeAvant ? h('p', { style: 'margin:.6rem 0 0' }, h('span', { class: 'badge plein' }, t('annule')), ' ', h('s', {}, heure(annuleeAvant.debut))) : null,
      h('div', { class: 'liens' },
        ensemble.length > 1 ? ensemble.filter((i) => i.lieu).map((i) => itineraire(i.lieu, nomDuLieu(i.lieu))) : lieu ? itineraire(lieu, t('pm_itineraire')) : null,
        surPageMesses || ensemble.length > 1 ? null : h('a', { class: 'btn clair', href: '#/messes' }, t('pm_toutes'))),
      // Plusieurs églises à la même heure : « Toutes les messes » passe sur sa propre ligne.
      ensemble.length > 1 && !surPageMesses ? h('div', { class: 'liens' }, h('a', { class: 'btn clair', href: '#/messes' }, t('pm_toutes'))) : null);
  }

  // ---------- Événements à venir : agendas Google (#appli) + événements de l'espace équipe ----------
  function evenementsAVenir(ag, gr) {
    return [
      ...(ag ? ag.items.filter((i) => i.type === 'evenement') : []),
      ...(gr ? gr.groupes.filter((g) => g.type === 'evenement').flatMap((g) => g.seances.map((s) => ({
        type: 'evenement', titre: g.nom, debut: s.debut, fin: s.fin, jusquau: s.jusquau || '', journee: journee(s.debut, s.fin), lieu: s.lieu || g.lieu,
        description: g.description, inscription: g.lienInscription, annulee: s.annulee, groupe: g.id }))) : []),
    ].sort((a, b) => a.debut.localeCompare(b.debut));
  }
  const TEINTES = ['linear-gradient(135deg,#2c3e72,#5b2a86)', 'linear-gradient(135deg,#9f2013,#e08a3c)', 'linear-gradient(135deg,#2f6b3a,#7a9c4f)', 'linear-gradient(135deg,#7c180e,#c2361f)'];
  const carteEvenement = (i, n) => h('a', { class: 'carte-evt' + (i.annulee ? ' annule' : ''), href: i.groupe ? '#/groupe/' + i.groupe : '#/agenda' },
    h('div', { class: 'visuel', style: 'background:' + TEINTES[n % TEINTES.length] },
      h('span', { class: 'pastille-date' }, h('b', {}, String(enDate(i.debut).getUTCDate())), h('span', {}, mois(i.debut)))),
    h('div', { class: 'texte' },
      h('b', {}, i.annulee ? [h('span', { class: 'badge plein' }, t('annule')), ' ', h('s', {}, i.titre)] : i.titre),
      h('small', {}, [jourCourt(i.debut) + (i.jusquau ? ' – ' + jourCourt(i.jusquau + 'T00:00') : '') + (i.journee ? '' : ' · ' + horaire(i.debut, '').replace(/–.*/, '')), (i.lieu || '').split(',')[0]].filter(Boolean).join(' · ')),
      i.inscription && !i.annulee ? h('span', { class: 'inscr' }, t('ag_inscrire')) : null));

  // ---------- Tuiles des démarches ----------
  // Tuile qui ouvre un formulaire Enoria (nouvel onglet).
  const tuileExterne = (url, icone, titre, detail) => h('a', { class: 'tuile', href: url, target: '_blank', rel: 'noopener' },
    h('span', { class: 'ico', html: ICONES[icone] }), h('span', {}, h('b', {}, titre), detail ? h('small', {}, detail) : null));
  const tuile = (href, icone, titre, detail, classe = '') => h('a', { class: 'tuile ' + classe, href },
    h('span', { class: 'ico', html: ICONES[icone] }), h('span', {}, h('b', {}, titre), detail ? h('small', {}, detail) : null));

  // ---------- Raccourcis de l'accueil et onglet « Démarches » (maquette validée par Pierre, 4 déc. 2026) ----------
  // Les démarches les plus demandées, visibles dès le premier écran ; toutes les autres dans l'onglet Démarches.
  // « Faire célébrer une messe » plutôt que « Inscrire mon enfant » (Pierre) : l'inscription passe par « Caté de mon enfant ».
  function blocRaccourcis(rondTout) {
    const raccourci = (href, icone, texte, externe) => h('a', externe ? { href, target: '_blank', rel: 'noopener' } : { href },
      h('span', { class: 'rond', html: ICONES[icone] }), h('span', { class: 'texte' }, texte));
    return h('section', { class: 'raccourcis', 'aria-label': t('rc_titre') },
      h('p', { class: 'etiquette-maj' }, t('rc_titre')),
      h('div', { class: 'liste' },
        raccourci('#/demande/rdv', 'pretre', t('rc_pretre')),
        raccourci('#/sacrements', 'croix', t('rc_sacrements')),
        raccourci('#/demande/intention', 'priere', t('rc_intention')),
        L.messe ? raccourci(L.messe, 'calice', t('rc_messe'), true) : null,
        raccourci('#/mon-enfant', 'groupe', t('rc_enfant')),
        salles().length ? raccourci('#/demande/salle', 'cle', t('a_salle')) : null,
        raccourci('#/demande/contact', 'lettre', t('gm_pas_encore_bouton')),
        h('a', { class: 'tout', href: '#/demarches' }, rondTout, h('span', { class: 'texte' }, t('rc_tout')))));
  }
  // Coups de main publiés depuis la dernière visite de la page (la première fois : ceux des 14 derniers jours).
  const servicesNouveaux = (besoins) => {
    const vu = stock.lire('vuServices', '') || new Date(Date.now() - 14 * 86400000).toISOString();
    return besoins.filter((b) => b.genre !== 'appel' && b.cree && b.cree > vu).sort((a, b) => b.cree.localeCompare(a.cree));
  };
  const nouveauxServices = (besoins) => servicesNouveaux(besoins).length > 0;
  // Carte de l'accueil « La paroisse a besoin de vous » : les coups de main et services publiés depuis la dernière visite
  // de la page Coups de main (remarque de Pierre, 11 déc. 2026 : le point sur « Toutes les démarches » ne se voyait pas).
  // Elle disparaît quand la personne ouvre cette page ou touche « J'ai lu » ; un nouveau service la fait revenir.
  const carteServicesNouveaux = (liste, rond) => h('section', { class: 'carte-appel carte-services' },
    marqueNouveau(),
    h('span', { class: 'etiquette-maj' }, t('sn_titre')),
    h('div', { class: 'lignes-services' }, liste.slice(0, 3).map((b) => h('a', { class: 'ligne-service', href: '#/service/' + b.id },
      h('span', {}, h('strong', {}, b.titre), h('small', {}, b.genre === 'poste' ? t('sn_poste') : b.date ? jourCourt(b.date) + (journee(b.date) ? '' : ', ' + heure(b.date)) : t('sn_coup'))),
      h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›')))),
    liste.length > 3 ? h('p', { class: 'discret' }, t('sn_autres', { n: liste.length - 3 })) : null,
    h('div', { class: 'actions-services' },
      h('a', { class: 'btn plein', href: '#/services' }, t('sn_voir')),
      boutonLu(() => { stock.ecrire('vuServices', new Date().toISOString()); rond?.querySelector('.point')?.remove(); })));

  function demarches() {
    vider();
    const tuileServices = tuile('#/services', 'aide', t('a_services'), t('a_services_d'));
    // Une rubrique : un titre et ses tuiles ; une tuile restée seule sur sa ligne prend toute la largeur.
    const rubrique = (titre, ...tuiles) => {
      const tu = tuiles.filter(Boolean);
      const petites = tu.filter((x) => !x.classList.contains('large'));
      if (petites.length % 2) petites[petites.length - 1].classList.add('large');
      return [h('h2', {}, titre), h('div', { class: 'tuiles' }, tu)];
    };
    ajouter(app, barre(null), h('h1', {}, t('dem_titre')), h('p', { class: 'discret' }, t('dem_intro')),
      mesDemandes().length ? h('a', { class: 'suivi-demandes', href: '#/mes-demandes' }, h('span', { class: 'ico', html: ICONES.suivi }),
        h('span', {}, t('dem_suivi')), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›')) : null,
      rubrique(t('sec_demander'),
        tuile('#/demande/rdv', 'pretre', t('a_rdv'), t('a_rdv_d'), 'large mise-en-avant'),
        tuile('#/sacrements', 'croix', t('a_sacrements'), t('a_sacrements_d')),
        L.messe ? tuileExterne(L.messe, 'calice', t('a_messe'), offrandeMesse()) : null,
        tuile('#/demande/intention', 'priere', t('a_intention')),
        tuile('#/demande/malades', 'huile', t('a_malades'), t('a_malades_d')),
        tuile('#/demande/benediction', 'maison', t('a_benediction'))),
      rubrique(t('dem_enfants'),
        // Toujours visible ; hors saison (novembre à mai), la page explique que les inscriptions ouvrent en juin.
        LIENS_SAISON.some((l) => L[l]) ? tuile('#/inscriptions', 'etoile', t('inscrireEnfant'), sousTitreInscriptions(), inscriptionsOuvertes() ? 'large mise-en-avant' : 'large') : null,
        tuile('#/mon-enfant', 'groupe', t('a_suivre_enfant'), t('a_suivre_enfant_d'), 'large'),
        tuile('#/groupes', 'groupe', t('a_groupes'), t('a_groupes_d'), 'large')),
      rubrique(t('sec_participer'),
        tuileServices,
        salles().length ? tuile('#/demande/salle', 'cle', t('a_salle'), t('a_salle_d')) : null,
        tuile('#/demande/idee', 'ampoule', t('a_idee'), t('a_idee_d'))),
      rubrique(t('dem_contacter'),
        tuile('#/demande/contact', 'lettre', t('a_contact'), null, 'large'),
        installee() ? null : tuile('#/installer', 'tel', t('a_installer'), null, 'large')),
      pied());
    api('/api/besoins').then(({ besoins }) => { if (nouveauxServices(besoins)) tuileServices.prepend(marqueNouveau()); }).catch(() => {});
  }

  // ---------- Annonces de la paroisse : annonce urgente (24 h) et feuille de la semaine ----------
  // « J'ai lu » : l'annonce urgente et les résultats d'un sondage peuvent être retirés de l'accueil de ce téléphone
  // (demande de Pierre, 3 déc. 2026). Retenu sur le téléphone seulement.
  const boutonLu = (quandLu) => h('button', { class: 'bouton-lu', type: 'button', 'aria-label': t('an_lu_d'), onclick: (e) => {
    quandLu();
    const carte = e.currentTarget.closest('section');
    if (carte) carte.remove();
  } }, t('an_lu'));
  const annonceLue = (a) => vus('annoncesLues').includes(a.le);
  const carteAnnonce = (a) => h('section', { class: 'annonce-urgente apparait', role: 'status' },
    h('span', { class: 'etiquette-maj' }, t('an_titre')), h('p', {}, a.texte),
    h('div', { class: 'pied-carte' }, boutonLu(() => marquerVuListe('annoncesLues', a.le))));
  // Documents (feuille, pièces jointes) ouverts depuis une autre adresse de la paroisse : dans l'appli installée, le
  // téléphone les montre alors dans une fenêtre de navigateur avec un bouton pour la fermer (sinon, pas de retour possible).
  const ADRESSE_DOCUMENTS = P.adresseDocuments && P.adresse && location.origin === new URL(P.adresse).origin ? P.adresseDocuments : '';
  const lienFeuille = (f) => ADRESSE_DOCUMENTS + '/api/feuille/pdf?v=' + encodeURIComponent(f.id);
  // Point « Nouveau » : sur une nouveauté pas encore ouverte sur ce téléphone (feuille, coups de main, sondage, appel).
  const marqueNouveau = () => h('span', { class: 'nouveau' }, t('nouveau'));
  const carteFeuille = (f) => h('a', { class: 'carte-feuille', href: lienFeuille(f), target: '_blank', rel: 'noopener', onclick: (e) => { stock.ecrire('vuFeuille', f.id); e.currentTarget.querySelector('.nouveau')?.remove(); } },
    stock.lire('vuFeuille', '') !== f.id ? marqueNouveau() : null,
    h('span', { class: 'ico', html: ICONES.journal }),
    h('span', {}, h('b', {}, t('fe_titre')), h('small', {}, f.titre + ' · ' + t('fe_publiee', { x: jourLong(f.le.slice(0, 10)) }))),
    h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'));

  // Affiches temporaires (ex. horaires de Noël) : en grand sous la prochaine messe ; un toucher ouvre l'image entière.
  const carteAffiche = (a) => {
    const lien = ADRESSE_DOCUMENTS + '/api/affiches/' + a.id;
    if (!a.type.startsWith('image/')) {
      return h('a', { class: 'carte-feuille carte-affiche-pdf', href: lien, target: '_blank', rel: 'noopener' },
        h('span', { class: 'ico', html: ICONES.journal }),
        h('span', {}, h('b', {}, a.titre), h('small', {}, t('af_voir'))),
        h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'));
    }
    // Réduite à une ligne sur l'accueil (4 déc. 2026) : un toucher ouvre l'image entière.
    return h('a', { class: 'carte-affiche compacte', href: lien, target: '_blank', rel: 'noopener' },
      h('img', { src: '/api/affiches/' + a.id, alt: '', loading: 'lazy', decoding: 'async' }),
      h('span', { class: 'corps' }, h('span', { class: 'etiquette-maj' }, t('af_titre')), h('b', {}, a.titre), h('small', {}, t('af_voir') + ' ›')));
  };
  const blocDesAffiches = (liste) => liste.length ? h('section', { class: 'affiches' + (liste.length > 1 ? ' plusieurs' : ''), 'aria-label': t('af_titre') }, liste.map(carteAffiche)) : null;

  // Choix « recevoir les annonces de la paroisse » (une notification pour tout le téléphone).
  function blocAnnoncesParoisse() {
    const zone = h('section', { class: 'bloc notif-annonces' });
    const dessiner = (msg) => {
      if (!pushPossible() || (!installee() && estIOS())) {
        remplir(zone, h('h3', {}, t('notif_titre')), h('p', { class: 'discret' },
          !installee() && estIOS() ? [t('alertes_ios'), ' ', h('a', { href: '#/installer' }, t('ins_titre') + ' ›')] : t('alertes_indispo')));
        return;
      }
      const actif = annoncesParoisse() && Notification.permission === 'granted';
      zone.classList.toggle('actif', actif);
      if (actif) {
        remplir(zone, h('p', { class: 'ok-texte', style: 'margin:0' }, t('notif_actives'), ' ',
          h('button', { class: 'lien-discret', type: 'button', onclick: async () => { try { await majAbonnement(alertes(), false); } catch { /* rien */ } dessiner(); } }, t('notif_couper'))));
        return;
      }
      remplir(zone, h('h3', {}, t('notif_titre')), h('p', { class: 'discret' }, t('notif_texte')),
        actif ? h('p', { class: 'ok-texte' }, t('notif_actives')) : null,
        h('button', {
          class: 'bouton petit' + (actif ? ' second' : ''), type: 'button',
          onclick: async (e) => {
            e.currentTarget.disabled = true;
            try {
              if (actif) { await majAbonnement(alertes(), false); return dessiner(); }
              const perm = await Notification.requestPermission();
              if (perm !== 'granted') return dessiner(t('alertes_refus'));
              await majAbonnement(alertes(), true);
              dessiner();
            } catch (err) { dessiner(err.message); }
          },
        }, actif ? t('notif_couper') : t('notif_activer')),
        msg ? h('div', { class: 'message erreur' }, msg) : null);
    };
    dessiner();
    return zone;
  }

  // ---------- Notifications : activation simple (cloche de l'en-tête, invitation sur l'accueil, page dédiée) ----------
  // Actives : autorisées et abonnées (annonces, groupes, ou abonnement déjà présent sur ce téléphone).
  let abonnementPresent = false;
  const notifsActives = () => pushPossible() && Notification.permission === 'granted' && (annoncesParoisse() || alertes().length > 0 || abonnementPresent);
  // Abonnement déjà présent sur ce téléphone ? (lu une fois ; l'invitation attend cette réponse, une seconde au plus)
  const abonnementVerifie = (async () => {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) { abonnementPresent = true; if (Notification.permission === 'granted') majCloche(); }
    } catch { /* rien */ }
  })();
  const iosAInstaller = () => !installee() && estIOS();
  // Un geste : autorisation du téléphone, puis annonces de la paroisse + tous les groupes suivis.
  async function activerNotifs() {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error(t('nt_refus'));
    await majAbonnement([...new Set([...alertes(), ...mesGroupes()])], true);
  }
  // Message compréhensible pour le paroissien ; le détail technique reste dans la console.
  const msgNotif = (err) => { if (err.message === t('nt_refus')) return err.message; console.warn(err); return t('nt_erreur'); };
  const boutonCloche = () => h('a', { class: 'cloche' + (notifsActives() ? ' active' : ''), href: '#/notifications', 'aria-label': t('nt_titre'), html: ICONES.cloche });

  // Invitation sur l'accueil, tant que les notifications ne sont pas activées (« Plus tard » la cache 30 jours).
  function blocInvitationNotifs() {
    if (notifsActives() || (!pushPossible() && !iosAInstaller())) return null;
    if (pushPossible() && Notification.permission === 'denied') return null;
    if (Date.now() - stock.lire('notifPlusTard', 0) < 30 * 86400000) return null;
    const zone = h('section', { class: 'invitation-notifs', hidden: true });
    const dessiner = (msg) => remplir(zone,
      h('span', { class: 'ico', html: ICONES.cloche }),
      h('div', {}, h('b', {}, t('inv_titre')), h('p', {}, iosAInstaller() ? t('inv_ios_texte') : t('inv_texte')),
        h('div', { class: 'rangee' },
          iosAInstaller() ? h('a', { class: 'bouton petit', href: '#/installer' }, t('nt_ios_bouton'))
            : h('button', { class: 'bouton petit', type: 'button', onclick: async (e) => {
              e.currentTarget.disabled = true;
              try { await activerNotifs(); remplir(zone, h('p', { class: 'ok-texte', style: 'margin:0' }, t('nt_ok'))); majCloche(); } catch (err) { dessiner(msgNotif(err)); }
            } }, t('inv_activer')),
          h('button', { class: 'lien-discret', type: 'button', onclick: () => { stock.ecrire('notifPlusTard', Date.now()); zone.remove(); } }, t('inv_plustard'))),
        msg ? h('div', { class: 'message erreur' }, msg) : null));
    dessiner();
    // Montrée seulement si, après vérification, ce téléphone n'est toujours pas abonné.
    Promise.race([abonnementVerifie, new Promise((r) => setTimeout(r, 1000))]).then(() => { if (!notifsActives()) zone.hidden = false; else zone.remove(); });
    return zone;
  }
  const majCloche = () => document.querySelectorAll('.cloche').forEach((c) => c.classList.toggle('active', notifsActives()));

  // Page « Notifications » : un interrupteur pour les annonces de la paroisse, un par groupe suivi.
  async function pageNotifications() {
    vider();
    const zone = h('div');
    ajouter(app, barre(), h('h1', {}, t('nt_titre')), h('p', {}, t('nt_intro')), zone, pied());
    if (iosAInstaller()) {
      return remplir(zone, h('div', { class: 'bloc chaud' }, h('h3', {}, t('nt_ios_titre')), h('p', {}, t('nt_ios')),
        h('a', { class: 'bouton', href: '#/installer' }, t('nt_ios_bouton')), h('p', { class: 'discret', style: 'margin-bottom:0' }, t('nt_ios_deja'))));
    }
    if (!pushPossible()) return remplir(zone, h('p', { class: 'message info' }, t('alertes_indispo')));
    let noms = {};
    try { const { groupes } = await api('/api/groupes'); noms = Object.fromEntries(groupes.map((g) => [g.id, g.nom])); } catch { /* sans réseau : noms inconnus */ }
    const dessiner = (msg) => {
      const bloque = Notification.permission === 'denied';
      const autorise = Notification.permission === 'granted';
      const inter = (actif, titre, detail, basculer) => h('button', { class: 'interrupteur', type: 'button', role: 'switch', 'aria-checked': String(actif), disabled: bloque,
        onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { if (!actif && !autorise) { const p = await Notification.requestPermission(); if (p !== 'granted') throw new Error(t('nt_refus')); } await basculer(!actif); dessiner(); majCloche(); }
          catch (err) { dessiner(msgNotif(err)); }
        } }, h('span', {}, h('b', {}, titre), h('small', {}, detail)), h('i', { 'aria-hidden': 'true' }));
      const suivis = mesGroupes().filter((id) => noms[id]);
      remplir(zone,
        bloque ? h('div', { class: 'message erreur' }, t('nt_refus')) : null,
        msg && !bloque ? h('div', { class: 'message erreur' }, msg) : null,
        h('div', { class: 'bloc liste-interrupteurs' },
          inter(autorise && annoncesParoisse(), t('nt_annonces'), t('nt_annonces_d'), (oui) => majAbonnement(alertes(), oui)),
          suivis.map((id) => inter(autorise && alertes().includes(id), noms[id], t('nt_groupe_d'), (oui) => majAbonnement(oui ? [...new Set([...alertes(), id])] : alertes().filter((x) => x !== id)))),
          // Rappel la veille : seulement utile si au moins un groupe envoie ses notifications sur ce téléphone.
          suivis.length ? inter(autorise && alertes().length > 0 && rappelsVeille(), t('nt_rappel'), t('nt_rappel_d'), async (oui) => {
            stock.ecrire('rappelsVeille', oui);
            if (alertes().length || annoncesParoisse()) await majAbonnement(alertes());
          }) : null),
        suivis.length ? null : h('p', { class: 'discret' }, t('nt_aucun_groupe'), ' ', h('a', { href: '#/mon-enfant' }, t('nt_choisir'))),
        // Essai : seulement ce téléphone, s'il est abonné (annonces ou un groupe).
        autorise && (annoncesParoisse() || alertes().length) ? boutonEssai() : null);
    };
    const boutonEssai = () => {
      const retour = h('div');
      return h('div', { style: 'margin-top:1rem' },
        h('button', { class: 'bouton second', type: 'button', onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try {
            const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
            if (!sub) throw new Error(t('nt_erreur'));
            await api('/api/push/essai', enJSON({ endpoint: sub.endpoint, langue }));
            remplir(retour, h('div', { class: 'message ok' }, t('nt_essai_ok')));
          } catch (err) { remplir(retour, h('div', { class: 'message erreur' }, t('nt_essai_err', { x: err.message }))); }
          setTimeout(() => { b.disabled = false; }, 60000);
        } }, t('nt_essai')), retour);
    };
    dessiner();
  }

  // ---------- Appels (campagnes) et sondages ----------
  const vus = (cle) => stock.lire(cle, []);
  const marquerVuListe = (cle, id) => { const l = vus(cle); if (!l.includes(id)) stock.ecrire(cle, [...l, id].slice(-50)); };
  const carteAppel = (b) => h('a', { class: 'carte-appel', href: '#/service/' + b.id, onclick: () => marquerVuListe('vuAppels', b.id) },
    vus('vuAppels').includes(b.id) ? null : marqueNouveau(),
    h('span', { class: 'etiquette-maj' }, t('ap_titre')),
    h('b', {}, b.titre),
    h('p', {}, b.description.length > 150 ? b.description.slice(0, 150).replace(/\s+\S*$/, '') + '…' : b.description),
    h('span', { class: 'btn plein' }, t('sv_interesse')));
  // Sondages : un téléphone répond une fois (réponses gardées sur le téléphone) ; il voit ensuite les résultats.
  // Une seule question : on vote dans la carte de l'accueil. Plusieurs : la carte ouvre la page du sondage.
  const monVote = (id) => vus('votes').find((v) => v.id === id);
  // A répondu : d'après le téléphone, ou d'après le serveur (cookie « votant ») si le téléphone l'a oublié.
  const aRepondu = (s) => !!monVote(s.id) || !!s.dejaRepondu;
  const reponsesDe = (v) => (v ? (Array.isArray(v.reponses) ? v.reponses : [v.choix]) : null);
  const resultats = (s, miennes) => s.questions.map((q, n) => {
    const tq = q.totaux.reduce((a, b) => a + b, 0);
    return h('div', { class: 'resultats' }, s.questions.length > 1 ? h('b', { class: 'question-res' }, q.question) : null,
      q.choix.map((c, i) => { const p = tq ? Math.round((100 * q.totaux[i]) / tq) : 0;
        return h('div', { class: 'resultat' + (miennes && miennes[n] === i ? ' mien' : '') }, h('span', { class: 'ligne-res' }, h('span', {}, c), h('b', {}, p + ' %')), h('span', { class: 'barre-resultat' }, h('i', { style: `width:${p}%` }))); }));
  });
  const piedSondage = (s, mien) => h('p', { class: 'discret' }, mien ? t('sd_merci') + ' ' : '', t('sd_fin', { x: jourLong(s.fin) }), s.votes ? ' · ' + t(s.votes > 1 ? 'sd_votes' : 'sd_vote1', { n: s.votes }) : '');
  async function voter(s, reponses) {
    let r;
    try { r = await fetch('/api/sondages/' + s.id + '/vote', enJSON({ reponses })); } catch { throw new Error(t('erreurReseau')); }
    const d = await r.json().catch(() => ({}));
    // Déjà répondu depuis ce téléphone : on montre les résultats, sans compter une deuxième fois.
    if (r.status === 409 && d.dejaRepondu) { stock.ecrire('votes', [...vus('votes'), { id: s.id, reponses: null }].slice(-50)); return { ...d.sondage, dejaRepondu: true }; }
    if (r.status === 429) throw new Error(t('sd_trop'));
    if (!r.ok) throw new Error(langue === 'fr' ? (d.erreur || t('erreurReseau')) : t('erreurReseau'));
    stock.ecrire('votes', [...vus('votes'), { id: s.id, reponses }].slice(-50));
    return d.sondage;
  }
  function carteSondage(sd) {
    const zone = h('section', { class: 'carte-sondage', 'aria-label': t('sd_titre') });
    const dessiner = (s, msgErreur) => {
      const miennes = reponsesDe(monVote(s.id));
      const plusieurs = s.questions.length > 1;
      if (s.resultats) {
        remplir(zone,
          vus('vuResultats').includes(s.id) ? null : marqueNouveau(),
          h('span', { class: 'etiquette-maj' }, t('sd_resultats')),
          plusieurs ? null : h('b', { class: 'question' }, s.questions[0].question),
          resultats(s, miennes),
          h('p', { class: 'discret' }, s.votes ? [t(s.votes > 1 ? 'sd_votes' : 'sd_vote1', { n: s.votes }), ' · ', t('sd_merci_tous')] : t('sd_aucune')),
          h('div', { class: 'pied-carte' }, boutonLu(() => marquerVuListe('resultatsLus', s.id))));
        marquerVuListe('vuResultats', s.id);
        return;
      }
      remplir(zone,
        aRepondu(s) ? null : marqueNouveau(),
        h('span', { class: 'etiquette-maj' }, t('sd_titre')),
        h('b', { class: 'question' }, s.questions[0].question),
        plusieurs ? h('p', { class: 'discret', style: 'margin:0 0 .5rem' }, t('sd_nbquestions', { n: s.questions.length })) : null,
        plusieurs ? h('a', { class: 'btn plein', href: '#/sondage/' + s.id }, aRepondu(s) ? t('sd_voir') : t('sd_repondre'))
          : aRepondu(s) ? resultats(s, miennes)
          : h('div', { class: 'choix-sondage' }, s.questions[0].choix.map((c, i) => h('button', { type: 'button', onclick: async () => {
            for (const b of zone.querySelectorAll('button')) b.disabled = true;
            try { dessiner(await voter(s, [i])); } catch (err) { dessiner(s, err.message); }
          } }, c))),
        piedSondage(s, aRepondu(s)),
        msgErreur ? h('div', { class: 'message erreur' }, msgErreur) : null);
    };
    dessiner(sd);
    return zone;
  }
  // Page d'un sondage : toutes les questions, puis « Envoyer mes réponses » (ouverte aussi depuis une notification).
  async function pageSondage(id) {
    vider();
    const zone = h('div', {}, h('p', { class: 'discret' }, t('chargement')));
    ajouter(app, barre(), h('h1', {}, t('sd_titre')), zone, pied());
    let s;
    try { s = (await api('/api/sondages')).sondages.find((x) => x.id === id); } catch (err) { remplir(zone, h('div', { class: 'message erreur' }, err.message)); return; }
    if (!s) { remplir(zone, h('p', { class: 'vide' }, t('sd_termine'))); return; }
    if (s.resultats) { remplir(zone, carteSondage(s)); return; }
    const dessiner = (s, msgErreur) => {
      const miennes = reponsesDe(monVote(s.id));
      if (aRepondu(s)) { remplir(zone, h('div', { class: 'carte-sondage' }, resultats(s, miennes), piedSondage(s, true))); return; }
      const choisies = s.questions.map(() => null);
      const bouton = h('button', { class: 'bouton', type: 'button', disabled: true, onclick: async () => {
        bouton.disabled = true;
        try { dessiner(await voter(s, choisies)); window.scrollTo(0, 0); } catch (err) { dessiner(s, err.message); }
      } }, t('sd_envoyer'));
      remplir(zone,
        s.questions.map((q, n) => h('div', { class: 'carte-sondage' },
          h('span', { class: 'etiquette-maj' }, t('sd_question', { n: n + 1, t: s.questions.length })),
          h('b', { class: 'question' }, q.question),
          h('div', { class: 'choix-sondage', role: 'radiogroup', 'aria-label': q.question }, q.choix.map((c, i) => h('button', { type: 'button', role: 'radio', 'aria-checked': 'false', onclick: (e) => {
            choisies[n] = i;
            for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
            bouton.disabled = choisies.some((x) => x === null);
          } }, c))))),
        msgErreur ? h('div', { class: 'message erreur' }, msgErreur) : null,
        bouton, piedSondage(s, false));
    };
    dessiner(s);
  }

  async function pageFeuille() {
    vider();
    const zone = h('div', {}, h('p', { class: 'discret' }, t('chargement')));
    ajouter(app, barre(), h('h1', {}, t('fe_titre')), zone, blocAnnoncesParoisse(), pied());
    try {
      const { feuille: f, annonce } = await api('/api/feuille');
      remplir(zone, annonce ? carteAnnonce(annonce) : null,
        f ? [h('p', { style: 'font-weight:600;margin-bottom:0' }, f.titre), h('p', { class: 'discret', style: 'margin-top:.1rem' }, t('fe_publiee', { x: jourLong(f.le.slice(0, 10)) })),
          lienExterne(lienFeuille(f), t('fe_ouvrir'), 'bouton')] : h('p', { class: 'vide' }, t('fe_vide')));
    } catch { remplir(zone, h('p', { class: 'vide' }, t('fe_vide'))); }
  }

  // ---------- Accueil ----------
  async function accueil() {
    vider();
    const maintenant = maintenantParis();
    const lit = liturgie(maintenant.slice(0, 10));
    appliquerCouleurLit(lit);
    const blocAnnonce = h('div');
    const blocFeuille = h('div');
    const blocParticiper = h('div');
    const blocAffiches = h('div');
    const rondTout = h('span', { class: 'rond', html: ICONES.demarches });
    const blocReponses = h('div');
    const blocRappels = h('div');
    const blocMesse = h('div', {}, h('section', { class: 'carte-messe', 'aria-busy': 'true' }, h('div', { class: 'etiquette-maj' }, t('pm_titre')), h('p', { class: 'discret' }, t('chargement'))));
    const blocDemandes = h('div');
    const blocServicesSuivis = h('div');
    const blocGroupes = h('section', { 'aria-label': t('mesGroupes') });
    const blocEvenements = h('section');
    ajouter(app,
      h('header', { class: 'entete' },
        h('div', { class: 'haut' }, h('span', { class: 'logo-pastille' }, h('img', { src: '/logo.webp', alt: identite().nom, width: 148, height: 114 })), h('div', { class: 'haut-droite' }, choixLangue(), pushPossible() || iosAInstaller() ? boutonCloche() : null)),
        embleme(lit),
        h('h1', { class: 'salut' }, identite().ville ? t('bienvenue') : t('bienvenue_seul')),
        h('span', { class: 'temps' }, h('i', { 'aria-hidden': 'true' }), lit.nom)),
      // Ordre décidé au lot 1 du design : ce qui change chaque jour et ce qui est personnel d'abord.
      // Ordre (revu le 3 déc. 2026) : ce qui change chaque jour et chaque semaine d'abord — messe, mes demandes,
      // évangile et feuille du dimanche —, puis les affiches (souvent grandes), sondages et appels.
      h('div', { class: 'sous-entete' }, blocAnnonce, blocReponses, blocRappels, blocMesse, blocRaccourcis(rondTout), blocDemandes, blocServicesSuivis,
        h('div', { class: 'rangee-cartes' }, carteLectures(), blocFeuille),
        blocAffiches, blocParticiper, blocInvitationNotifs(), blocChemin(lit)),
      blocGroupes,
      blocEvenements,
      // Les démarches sont dans les raccourcis (en haut) et l'onglet Démarches ; installer l'appli reste proposé ici.
      installee() ? null : h('div', { class: 'tuiles', style: 'margin-top:1.2rem' }, tuile('#/installer', 'tel', t('a_installer'), null, 'large')),
      // Le don : une seule invitation, discrète et chaleureuse, en fin de page (décision de Pierre, déc. 2026).
      L.don ? h('a', { class: 'bandeau-don', href: L.don, target: '_blank', rel: 'noopener' },
        h('span', { class: 'ico', html: ICONES.don }), h('span', {}, h('b', {}, t('donb_titre')), h('small', {}, t('donb_texte'))), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›')) : null,
      pied());

    const [ag, gr, demandes, fe, bs] = await Promise.allSettled([api('/api/agenda'), api('/api/groupes'), blocMesDemandes(), api('/api/feuille'), api('/api/besoins')]);
    // Coups de main publiés depuis la dernière visite de la page (la première fois : ceux des 14 derniers jours).
    // Appels et sondages en cours, mis en avant sous la prochaine messe.
    api('/api/affiches').then(({ affiches }) => remplir(blocAffiches, blocDesAffiches(affiches))).catch(() => {});
    const appels = bs.status === 'fulfilled' ? bs.value.besoins.filter((b) => b.genre === 'appel') : [];
    const nouveaux = bs.status === 'fulfilled' ? servicesNouveaux(bs.value.besoins) : [];
    const carteNouveaux = nouveaux.length ? carteServicesNouveaux(nouveaux, rondTout) : null;
    api('/api/sondages').then(({ sondages }) => remplir(blocParticiper, carteNouveaux, appels.map(carteAppel),
      // Un sondage auquel ce téléphone a déjà répondu ne revient plus sur l'accueil ; des résultats publiés, si.
      sondages.filter((x) => (x.resultats ? !vus('resultatsLus').includes(x.id) : !monVote(x.id) && !x.dejaRepondu)).map(carteSondage))).catch(() => remplir(blocParticiper, carteNouveaux, appels.map(carteAppel)));
    // Nouveaux coups de main : un point sur « Toutes les démarches » (la tuile est dans l'onglet Démarches).
    if (bs.status === 'fulfilled' && nouveauxServices(bs.value.besoins)) rondTout.append(h('i', { class: 'point', 'aria-label': t('nouveau') }));
    if (fe.status === 'fulfilled') {
      if (fe.value.annonce && !annonceLue(fe.value.annonce)) remplir(blocAnnonce, carteAnnonce(fe.value.annonce));
      if (fe.value.feuille) remplir(blocFeuille, carteFeuille(fe.value.feuille));
    }
    const agenda = ag.status === 'fulfilled' && ag.value.configure ? ag.value : null;
    remplir(blocMesse, carteMesse(agenda ? agenda.items.filter((i) => i.type === 'messe') : [], maintenant));
    if (demandes.status === 'fulfilled' && demandes.value) remplir(blocDemandes, demandes.value);
    blocMesServices().then((b) => { if (b) remplir(blocServicesSuivis, b); }).catch(() => {});

    const evts = evenementsAVenir(agenda, gr.status === 'fulfilled' ? gr.value : null).slice(0, 6);
    if (evts.length) {
      remplir(blocEvenements, h('h2', { class: 'titre-lien' }, t('aVenir'), h('a', { href: '#/agenda' }, t('toutVoir'))),
        h('div', { class: 'defile' }, evts.map(carteEvenement)));
    }

    if (mesFils().length && gr.status === 'fulfilled') {
      api('/api/messages/suivi', enJSON({ fils: mesFils() })).then(({ fils }) => {
        const vus = filsVus();
        const nouveaux = fils.filter((f) => f.existe && f.messages.length > (vus[f.id] || 0) && f.messages[f.messages.length - 1].de !== 'parent');
        remplir(blocReponses, nouveaux.map((f) => {
          const g = gr.value.groupes.find((x) => x.id === f.groupe);
          return h('a', { class: 'annonce-urgente reponse-animateurs apparait', href: '#/groupe/' + f.groupe + '/ecrire' }, h('span', { class: 'etiquette-maj' }, t('gm_reponseTitre')), h('p', {}, t('gm_reponse', { x: g ? g.nom : '' })), h('span', { class: 'action' }, t('gm_lire') + ' ›'));
        }));
      }).catch(() => {});
    }

    const suivis = mesGroupes();
    if (gr.status === 'rejected') { remplir(blocGroupes, suivis.length ? h('p', { class: 'discret' }, t('groupesErreur')) : null); return; }
    const { groupes } = gr.value;
    // Rappels envoyés par les animateurs pour une séance à venir d'un groupe suivi : sur l'accueil jusqu'à « J'ai lu ».
    const rappelsLus = stock.lire('rappelsLus', {});
    const rappels = groupes.filter((g) => suivis.includes(g.id)).flatMap((g) => (g.seances || [])
      .filter((x) => x.rappelLe && !x.annulee && rappelsLus[x.id] !== x.rappelLe).map((x) => ({ g, x })));
    stock.ecrire('rappelsLus', Object.fromEntries(Object.entries(rappelsLus).filter(([id]) => groupes.some((g) => (g.seances || []).some((x) => x.id === id)))));
    remplir(blocRappels, rappels.map(({ g, x }) => h('section', { class: 'annonce-urgente rappel-groupe apparait', role: 'status' },
      h('span', { class: 'etiquette-maj' }, t('rap_titre', { x: g.nom })),
      h('p', { style: 'font-weight:700' }, quandLong(x.debut, x.fin, x.jusquau) + ((x.lieu || g.lieu) ? ' · ' + (x.lieu || g.lieu) : '')),
      x.rappelMessage ? h('p', { style: 'white-space:pre-line' }, x.rappelMessage) : null,
      h('div', { class: 'pied-carte' }, h('a', { class: 'lien-repondre', href: '#/groupe/' + g.id }, t('rap_voir')),
        boutonLu(() => { const l = stock.lire('rappelsLus', {}); l[x.id] = x.rappelLe; stock.ecrire('rappelsLus', l); })))));
    const miens = groupes.filter((g) => suivis.includes(g.id) && ['groupe', 'confirmation', 'catechumenat', 'prepa'].includes(g.type || 'groupe'));
    const enfants = mesEnfants();
    const cartes = [
      ...enfants.map((e) => ({ e, g: groupes.find((x) => x.id === e.groupe) })).filter((x) => x.g),
      ...miens.filter((g) => !enfants.some((e) => e.groupe === g.id)).map((g) => ({ e: null, g })),
    ].sort((a, b) => (a.g.seances[0]?.debut || '9').localeCompare(b.g.seances[0]?.debut || '9'));
    if (!cartes.length) {
      remplir(blocGroupes, h('a', { class: 'bloc chaud', href: '#/mon-enfant' },
        h('h3', {}, t('cate_titre')), h('p', { class: 'discret' }, t('cate_texte')),
        h('p', { style: 'font-weight:600;color:var(--brique);margin-bottom:0' }, t('cate_bouton'))));
      return;
    }
    remplir(blocGroupes, h('h2', { class: 'titre-lien' }, enfants.length ? t('mesEnfants') : miens.length > 1 ? t('mesGroupes') : t('monGroupe'),
      h('a', { href: '#/groupes' }, t('enf_ajouterAutre'))),
      h('div', { class: cartes.length > 1 ? 'defile cartes-groupes' : '' }, cartes.map(({ e, g }) => carteDate(g, g.seances[0], true, e && e.prenom))));
  }

  // ---------- Barre du bas (toutes les pages) ----------
  const barreBas = h('nav', { class: 'barre-bas' });
  document.body.append(barreBas);
  function majBarreBas(page) {
    const lien = (href, icone, texte, actif) => h('a', { href, class: actif ? 'actif' : null, 'aria-current': actif ? 'page' : null }, h('span', { html: ICONES[icone] }), texte);
    remplir(barreBas,
      lien('#/', 'accueil', t('accueil'), !page),
      lien('#/messes', 'eglise', t('nav_messes'), page === 'messes'),
      lien('#/demarches', 'demarches', t('nav_demarches'), ['demarches', 'demande', 'merci', 'mes-demandes', 'sacrements', 'sacrement', 'services', 'service', 'inscriptions'].includes(page)),
      lien('#/agenda', 'calendrier', t('aVenir'), page === 'agenda' || page === 'evenements'),
      lien('#/groupes', 'groupe', t('nav_groupes'), page === 'groupes' || page === 'groupe'));
  }

  function carteDate(g, s, avecMessage, prenom) {
    return h('a', { class: 'bloc', href: '#/groupe/' + g.id },
      h('div', { class: 'prochaine' },
        s ? disqueJour(s) : null,
        h('div', {},
          h('h3', {}, prenom || g.nom),
          prenom ? h('p', { class: 'discret', style: 'margin:0' }, g.nom) : null,
          s ? h('p', { style: 'margin:.15rem 0 0' }, s.annulee ? [h('span', { class: 'badge plein' }, t('annule')), ' '] : null, s.parents ? [h('span', { class: 'badge reunion' }, t('reunion_parents')), ' '] : null, quandLong(s.debut, s.fin, s.jusquau))
            : h('p', { class: 'discret', style: 'margin:.15rem 0 0' }, t('pasDeDate')),
          s && (s.lieu || g.lieu) ? h('p', { class: 'discret', style: 'margin:0' }, s.lieu || g.lieu) : null)),
      avecMessage && g.message ? h('p', { style: 'margin:.7rem 0 0' }, h('span', { class: 'badge' }, t('aNoter')), ' ', g.message) : null,
      prenom && g.aAnimateurs ? h('p', { class: 'lien-animateurs' }, tg(g, 'gm_carte')) : null);
  }

  // ---------- Champs spéciaux ----------
  // Pastilles : un seul choix. La valeur envoyée est le libellé français (lu par le secrétariat).
  function pastilles(c) {
    const cache = h('input', { type: 'hidden', name: c.nom, 'data-requis': c.requis ? '1' : null, 'data-libelle': c.label });
    const boutons = c.options.map((o, i) => h('button', {
      type: 'button', 'aria-pressed': 'false',
      onclick: (e) => {
        for (const b of boutons) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        cache.value = c.valeurs[i];
        if (c.surChoix) c.surChoix(i);
      },
    }, o));
    return h('div', {}, h('div', { class: 'pastilles', role: 'group', 'aria-label': c.label }, boutons), cache);
  }

  // Disponibilités : jours × moments. Résumé affiché dans la langue choisie, envoyé en français.
  function grilleDispos(c) {
    const cache = h('input', { type: 'hidden', name: c.nom, 'data-requis': c.requis ? '1' : null, 'data-libelle': c.label });
    const resume = h('p', { class: 'resume-dispos', 'aria-live': 'polite' });
    const J = t('jours'), JC = t('joursCourts'), M = t('moments');
    const JF = FR('jours'), MF = FR('moments');
    const cases = [];
    const resumer = (jours, moments, toute) => cases.map((ligne, j) => {
      const m = ligne.map((b, k) => (b.getAttribute('aria-pressed') === 'true' ? moments[k].toLowerCase() : null)).filter(Boolean);
      if (!m.length) return null;
      return jours[j] + (m.length === moments.length ? ` (${toute})` : ' ' + m.join(', '));
    }).filter(Boolean).join(' ; ');
    const maj = () => { cache.value = resumer(JF, MF, FR('touteLaJournee')); resume.textContent = resumer(J, M, t('touteLaJournee')); };
    const basculer = (liste) => {
      const tout = liste.every((b) => b.getAttribute('aria-pressed') === 'true');
      for (const b of liste) b.setAttribute('aria-pressed', String(!tout));
      maj();
    };
    for (let j = 0; j < 7; j++) {
      cases.push(M.map((nomM, k) => h('button', {
        type: 'button', class: 'case-dispo', 'aria-pressed': 'false', 'aria-label': `${J[j]} ${nomM}`,
        onclick: (e) => { const b = e.currentTarget; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); maj(); },
      })));
    }
    const grille = h('div', { class: 'dispos', role: 'group', 'aria-label': c.label }, h('span'),
      JC.map((jc, j) => h('button', { type: 'button', class: 'tete', 'aria-label': J[j], onclick: () => basculer(cases[j]) }, jc)),
      M.map((nomM, k) => [h('button', { type: 'button', class: 'moment', onclick: () => basculer(cases.map((l) => l[k])) }, nomM), cases.map((l) => l[k])]));
    const precision = h('input', { name: c.nom + '_precision', 'aria-label': t('dispos_precision'), placeholder: t('dispos_precision') });
    return h('div', {}, grille, resume, h('div', { style: 'margin-top:.6rem' }, precision), cache);
  }

  function champ(c) {
    const id = 'c_' + c.nom;
    let input;
    if (c.type === 'textarea') input = h('textarea', { id, name: c.nom, required: !!c.requis, style: c.petit ? 'min-height:4.5rem' : null });
    else if (c.type === 'pastilles') input = pastilles(c);
    else if (c.type === 'dispos') input = grilleDispos(c);
    else input = h('input', {
      id, name: c.nom, type: c.type || 'text', required: !!c.requis, autocomplete: c.auto || null, inputmode: c.type === 'tel' ? 'tel' : null,
      min: c.type === 'date' ? new Date().toISOString().slice(0, 10) : c.min || null, max: c.max || null,
    });
    const opt = c.requis ? null : h('span', { class: 'opt' }, ' ' + t('facultatif'));
    const etiquette = (c.type === 'pastilles' || c.type === 'dispos') ? h('p', { class: 'etiquette' }, c.label, opt) : h('label', { for: id }, c.label, opt);
    return [etiquette, c.aide ? h('p', { class: 'aide' }, c.aide) : null, input];
  }

  // ---------- Formulaires de demande ----------
  const FORMULAIRES = {
    rdv: () => ({
      titre: t('rdv_titre'), intro: t('rdv_intro'),
      champs: [
        { nom: 'motif', label: t('motif'), type: 'pastilles', requis: true, options: t('motifs'), valeurs: FR('motifs'), confession: 1 },
        { nom: 'dispos', label: t('dispos'), type: 'dispos', requis: true, aide: t('dispos_aide') },
        { nom: 'nom', label: t('nom'), requis: true, auto: 'name' },
        { nom: 'telephone', label: t('telephone'), type: 'tel', requis: true, auto: 'tel' },
        { nom: 'email', label: t('email'), type: 'email', auto: 'email' },
        { nom: 'message', label: t('message'), type: 'textarea' },
      ],
    }),
    benediction: () => ({
      titre: t('ben_titre'), intro: t('ben_intro'),
      champs: [
        { nom: 'dispos', label: t('ben_dispos'), type: 'dispos', aide: t('ben_dispos_aide') },
        { nom: 'nom', label: t('nom'), requis: true, auto: 'name' },
        { nom: 'telephone', label: t('telephone'), type: 'tel', requis: true, auto: 'tel' },
        { nom: 'adresse', label: t('adresse'), requis: true, auto: 'street-address', aide: t('aideAdresse') },
        { nom: 'email', label: t('email'), type: 'email', auto: 'email' },
        { nom: 'message', label: t('message'), type: 'textarea' },
      ],
    }),
    intention: () => ({
      titre: t('int_titre'), intro: t('int_intro'), apres: t('int_apres'), consentement: t('consentementIntention'),
      champs: [
        { nom: 'intention', label: t('votreIntention'), type: 'textarea', requis: true },
        { nom: 'prenom', label: t('prenom') },
      ],
    }),
    malades: () => ({
      titre: t('mal_titre'), intro: t('mal_intro'), alerte: t('mal_urgence'),
      champs: [
        { nom: 'personne', label: t('mal_personne'), requis: true, aide: t('mal_personne_aide') },
        { nom: 'lieu', label: t('mal_lieu'), requis: true, aide: t('mal_lieu_aide') },
        { nom: 'dispos', label: t('mal_dispos'), type: 'dispos', requis: true, aide: t('mal_dispos_aide') },
        { nom: 'nom', label: t('nom'), requis: true, auto: 'name' },
        { nom: 'telephone', label: t('telephone'), type: 'tel', requis: true, auto: 'tel' },
        { nom: 'email', label: t('email'), type: 'email', auto: 'email' },
        { nom: 'message', label: t('message'), type: 'textarea' },
      ],
    }),
    salle: () => ({
      titre: t('sal_titre'), intro: t('sal_intro'), conditions: true,
      champs: [
        { nom: 'prenom', label: t('prenom'), requis: true, auto: 'given-name' },
        { nom: 'nom', label: t('nomFamille'), requis: true, auto: 'family-name' },
        { nom: 'email', label: t('email'), type: 'email', requis: true, auto: 'email' },
        { nom: 'telephone', label: t('telephone'), type: 'tel', requis: true, auto: 'tel' },
        { nom: 'adresse', label: t('sal_adresse'), requis: true, auto: 'street-address' },
        { nom: 'evenement', label: t('sal_evenement'), requis: true, aide: t('sal_evenement_aide') },
        // Deux salles (précision de Pierre, 3 déc. 2026) ; choisir revérifie si la date est déjà prise dans cette salle.
        { nom: 'salle', label: t('sal_salle'), type: 'pastilles', requis: true, options: [...salles().map(salleL), ...(salles().length > 1 ? [peuImporte()[0]] : [])], valeurs: [...salles().map(salleFR), ...(salles().length > 1 ? [peuImporte()[1]] : [])],
          surChoix: () => document.querySelector('form [name=date]')?.dispatchEvent(new Event('change')) },
        { nom: 'date', label: t('sal_date'), type: 'date', requis: true },
        { nom: 'date2', label: t('sal_date2'), type: 'date', requis: true },
        { nom: 'debut', label: t('sal_debut'), type: 'time', requis: true, min: String(heuresSalle().d).padStart(2, '0') + ':00', max: String(heuresSalle().f).padStart(2, '0') + ':00' },
        { nom: 'fin', label: t('sal_fin'), type: 'time', requis: true, min: String(heuresSalle().d).padStart(2, '0') + ':00', max: String(heuresSalle().f).padStart(2, '0') + ':00' },
        { nom: 'personnes', label: t('sal_personnes'), type: 'number', requis: true, min: '1', max: '500' },
        { nom: 'message', label: t('sal_infos'), type: 'textarea', requis: true, aide: t('sal_infos_aide') },
      ],
    }),
    idee: () => ({
      titre: t('idee_titre'), intro: t('idee_intro'), consentement: t('idee_consentement'),
      champs: [
        { nom: 'theme', label: t('idee_theme'), type: 'pastilles', options: t('idee_themes'), valeurs: FR('idee_themes') },
        { nom: 'idee', label: t('idee_label'), type: 'textarea', requis: true, aide: t('idee_aide') },
        { nom: 'prenom', label: t('prenom'), requis: true, auto: 'given-name' },
        { nom: 'nom', label: t('nomFamille'), requis: true, auto: 'family-name' },
        { nom: 'email', label: t('email'), type: 'email', requis: true, auto: 'email' },
      ],
    }),
    contact: () => ({
      titre: t('con_titre'), intro: t('con_intro'),
      champs: [
        { nom: 'objet', label: t('objet'), requis: true },
        { nom: 'message', label: t('votreMessage'), type: 'textarea', requis: true },
        { nom: 'nom', label: t('nom'), requis: true, auto: 'name' },
        { nom: 'telephone', label: t('telephone'), type: 'tel', auto: 'tel' },
        { nom: 'email', label: t('email'), type: 'email', auto: 'email', aide: t('aideContact') },
      ],
    }),
  };

  function blocConfessions(r) {
    return h('div', { class: 'bloc chaud' },
      h('h3', {}, t('conf_titre')),
      h('p', {}, t('conf_texte')),
      h('ul', { class: 'horaires' }, lignes(r.confessions).map((l) => h('li', {}, l))),
      r.confessionsLieux ? h('p', { class: 'discret' }, r.confessionsLieux) : null);
  }

  // Prêtres réglés dans l'espace équipe (curé, prêtre qui reçoit les lycéens) ; sans réseau, ceux de config.js.
  function orienter(p) {
    const o = (P.orientations || {})[p];
    if (!o || !contenus) return o || null;
    if (p === 'cure') return { ...o, pretre: contenus.pretres?.cure ? cureNomme() : undefined };
    if (p === 'lycee') return { ...o, pretre: contenus.pretres?.lycee ? pretreLycee() : undefined };
    return o;
  }
  function formulaireDemande(type, params) {
    const fabrique = FORMULAIRES[type];
    if (!fabrique) return accueil();
    const def = fabrique();
    // Demande pré-orientée (ex. baptême d'un adulte → le curé) : voir PAROISSE.orientations dans config.js
    const orientation = type === 'rdv' && params ? orienter(params.get('p')) : null;
    vider();
    // Une intention de prière par jour et par téléphone (contre les envois en rafale).
    if (type === 'intention' && stock.lire('derniereIntention', '') === maintenantParis().slice(0, 10)) {
      ajouter(app, barre(), h('h1', {}, def.titre), h('div', { class: 'bloc chaud' }, h('p', { style: 'margin:0' }, t('int_limite'))), pied());
      return;
    }
    const zoneMsg = h('div', { role: 'alert' });
    const bouton = h('button', { class: 'bouton', type: 'submit' }, t('envoyerDemande'));

    // Le motif « Confession » rappelle d'abord les horaires et masque la suite du formulaire.
    const premier = def.champs[0];
    const zoneConfession = h('div');
    const suite = h('div');
    if (premier.confession !== undefined) {
      premier.surChoix = async (i) => {
        if (i !== premier.confession) { remplir(zoneConfession); suite.hidden = false; return; }
        suite.hidden = true;
        let r; try { r = await chargerReglages(); } catch { suite.hidden = false; return; }
        remplir(zoneConfession, blocConfessions(r), h('p', {}, t('conf_suite')),
          h('button', { class: 'bouton second', type: 'button', onclick: () => { suite.hidden = false; remplir(zoneConfession, h('div', { class: 'bloc chaud' }, h('h3', {}, t('conf_titre')), h('ul', { class: 'horaires' }, lignes(r.confessions).map((l) => h('li', {}, l))))); suite.querySelector('.case-dispo')?.focus(); } }, t('conf_bouton')));
        zoneConfession.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    }
    const champs = premier.confession !== undefined ? [champ(premier), zoneConfession] : [champ(premier)];
    ajouter(suite,
      orientation ? h('input', { type: 'hidden', name: 'pour', value: orientation.pour }) : null,
      def.champs.slice(1).map(champ),
      h('div', { class: 'piege', 'aria-hidden': 'true' }, h('label', {}, 'Site', h('input', { name: 'site', tabindex: '-1', autocomplete: 'off' }))),
      def.conditions ? h('label', { class: 'case' }, h('input', { type: 'checkbox', name: 'conditions', required: true }), accepteSalle()) : null,
      h('label', { class: 'case' }, h('input', { type: 'checkbox', name: 'consentement', required: true }), def.consentement || t('consentement')),
      zoneMsg, bouton);
    const form = h('form', { novalidate: true }, champs, suite);
    zoneAntiRobot(form);
    // Salle : prévenir tout de suite si la date choisie est déjà réservée (heures seulement, jamais pour qui).
    if (type === 'salle' && form.date) {
      const avis = h('div', { class: 'message info', hidden: true, 'aria-live': 'polite' });
      form.date.insertAdjacentElement('afterend', avis);
      form.date.addEventListener('change', async () => {
        avis.hidden = true;
        if (!form.date.value) return;
        try {
          const salle = salles().find((s) => salleFR(s) === form.salle?.value)?.id || '';
          const { pris } = await api('/api/salle?date=' + form.date.value + (salle ? '&salle=' + salle : ''));
          if (!pris.length) return;
          const creneaux = pris.map((p) => p.debut ? heure(form.date.value + 'T' + p.debut) + (p.fin ? '–' + heure(form.date.value + 'T' + p.fin) : '') : t('sal_journee')).join(', ');
          remplir(avis, t('sal_pris', { x: creneaux })); avis.hidden = false;
        } catch { /* sans réseau : le secrétariat vérifiera */ }
      });
    }

    const objetPrerempli = params && params.get('objet');
    if (objetPrerempli && form.querySelector('[name=objet]')) form.querySelector('[name=objet]').value = objetPrerempli.slice(0, 160);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      remplir(zoneMsg);
      const manquant = [...form.querySelectorAll('input[type=hidden][data-requis]')].find((i) => !i.value
        && !form.querySelector('[name="' + i.name + '_precision"]')?.value.trim());
      if (manquant) {
        ajouter(zoneMsg, h('div', { class: 'message erreur' }, t('repondreA', { x: manquant.dataset.libelle })));
        manquant.parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (!form.reportValidity()) return;
      if (type === 'salle' && (form.debut.value < '09:00' || form.fin.value > '21:00' || form.fin.value <= form.debut.value)) {
        ajouter(zoneMsg, h('div', { class: 'message erreur' }, t('sal_horaires_err')));
        return;
      }
      const donnees = { type, antirobot: jetonAntiRobot(), langue, abonnement: await abonnementTelephone() };
      for (const el of form.elements) if (el.name) donnees[el.name] = el.type === 'checkbox' ? el.checked : el.value;
      if ('dispos_precision' in donnees) {
        donnees.dispos = [donnees.dispos, donnees.dispos_precision].filter(Boolean).join(' — ');
        delete donnees.dispos_precision;
      }
      if (langue !== 'fr' && donnees.message !== undefined) donnees.message = [donnees.message, `(langue : ${t('langue')})`].filter(Boolean).join('\n');
      bouton.disabled = true; bouton.textContent = t('envoi');
      try {
        const r = await api('/api/demande', enJSON(donnees));
        if (type === 'intention') stock.ecrire('derniereIntention', maintenantParis().slice(0, 10));
        if (r.id && r.cle) stock.ecrire('mesDemandes', [{ id: r.id, cle: r.cle, type, date: new Date().toISOString() }, ...mesDemandes()].slice(0, 20));
        location.hash = '#/merci/' + type;
      } catch (err) {
        ajouter(zoneMsg, h('div', { class: 'message erreur' }, err.message));
        bouton.disabled = false; bouton.textContent = t('envoyerDemande');
        relancerAntiRobot();
      }
    });

    if (orientation) {
      if (orientation.pretre && form.pretre) {
        // Le prêtre visé est choisi d'avance dans les pastilles (ou écrit dans le champ s'il n'y a pas de liste).
        const pastille = [...form.querySelectorAll('.pastilles button')].find((b) => b.textContent === orientation.pretre);
        if (pastille) pastille.click(); else form.pretre.value = orientation.pretre;
      }
      form.querySelectorAll('.pastilles button')[orientation.motif ?? 0]?.click(); // « Rencontre personnelle » ; le champ « pour » précise le baptême
    }
    ajouter(app, barre(), h('h1', {}, def.titre), h('p', {}, def.intro),
      orientation ? h('div', { class: 'message ok' }, orientation.pretre ? t('rdv_oriente', { x: orientation.pretre }) : t('rdv_oriente_bapteme')) : null,
      def.alerte ? h('div', { class: 'message erreur' }, def.alerte) : null,
      def.conditions ? h('div', { class: 'bloc chaud' }, h('h3', {}, t('sal_cond_titre')), h('ul', { class: 'horaires' }, conditionsSalle().map((x) => h('li', {}, x)))) : null,
      def.apres ? h('p', { class: 'discret' }, def.apres, L.messe ? [' ', lienExterne(L.messe, t('a_messe'))] : null) : null,
      form, pied());
  }

  function merci(type) {
    vider();
    const [titre, texte] = t({ intention: 'merci_intention', contact: 'merci_contact', service: 'merci_service', salle: 'merci_salle', idee: 'merci_idee' }[type] || 'merci_demande');
    ajouter(app, h('div', { class: 'merci' },
      h('div', { class: 'disque', html: ICONES.coche }),
      h('h1', {}, titre), h('p', {}, texte),
      ['intention', 'service', 'idee'].includes(type) ? null : h('a', { class: 'bouton', href: '#/mes-demandes' }, t('md_suivre')),
      h('a', { class: 'bouton second', href: '#/' }, t('revenirAccueil'))), pied());
  }

  // ---------- Groupes et événements ----------
  const mesGroupes = () => stock.lire('mesGroupes', []);
  // Enfants inscrits par le parent (prénom + groupe), gardés seulement sur ce téléphone.
  const mesEnfants = () => stock.lire('enfants', []);
  const suivre = (id, oui) => {
    const s = new Set(mesGroupes());
    oui ? s.add(id) : s.delete(id);
    stock.ecrire('mesGroupes', [...s]);
  };

  // Un téléphone déjà abonné aux notifications reçoit aussi celles du groupe qu'il se met à suivre (audit du 3 déc. 2026).
  const abonnerAuGroupe = (id) => {
    if (!pushPossible() || Notification.permission !== 'granted' || alertes().includes(id)) return Promise.resolve();
    if (!alertes().length && !annoncesParoisse()) return Promise.resolve();
    return majAbonnement([...new Set([...alertes(), id])]).catch(() => {});
  };

  // Groupe d'adultes (nom contenant « adulte ») : on suit le groupe pour soi, sans prénom d'enfant.
  function blocSuivre(g, suivi, rafraichir) {
    return h('div', { class: 'bloc chaud' },
      suivi ? h('p', { class: 'ok-texte', style: 'margin-top:0' }, t('suiviAdulte')) : h('p', { style: 'margin-top:0' }, t('suivreAide')),
      h('button', { class: 'bouton' + (suivi ? ' second' : ''), type: 'button', onclick: async () => {
        suivre(g.id, !suivi);
        if (suivi && alertes().includes(g.id)) await majAbonnement(alertes().filter((x) => x !== g.id)).catch(() => {});
        if (!suivi) await abonnerAuGroupe(g.id);
        rafraichir();
      } }, suivi ? t('nePlusSuivre') : t('suivre')));
  }

  // « Mes enfants dans ce groupe » : le parent note le prénom de chaque enfant, l'accueil affiche qui a caté et quand.
  function blocEnfants(g, suivi, rafraichir) {
    const tous = mesEnfants();
    const ici = tous.map((e, i) => ({ ...e, i })).filter((e) => e.groupe === g.id);
    const retirer = async (i) => {
      const reste = tous.filter((_, k) => k !== i);
      stock.ecrire('enfants', reste);
      if (!reste.some((e) => e.groupe === g.id)) {
        suivre(g.id, false);
        if (alertes().includes(g.id)) await majAbonnement(alertes().filter((x) => x !== g.id)).catch(() => {});
      }
      rafraichir();
    };
    const champ = h('input', { placeholder: t('enf_prenom'), 'aria-label': t('enf_prenom'), maxlength: 40, autocomplete: 'off' });
    const form = h('form', { class: 'rangee', style: 'flex-wrap:nowrap;margin-top:.6rem' }, champ, h('button', { class: 'bouton petit', type: 'submit', style: 'width:auto;margin:0' }, t('enf_ajouter')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const prenom = champ.value.trim().slice(0, 40) || t('enf_sansNom');
      stock.ecrire('enfants', [...tous, { prenom, groupe: g.id }].slice(0, 12));
      suivre(g.id, true);
      abonnerAuGroupe(g.id).then(() => rafraichir());
      rafraichir();
    });
    return h('div', { class: 'bloc chaud' },
      h('h3', {}, t('enf_titre')),
      ici.length ? h('div', { class: 'pastilles' }, ici.map((e) => h('button', { type: 'button', 'aria-label': t('enf_retirer', { x: e.prenom }), onclick: () => retirer(e.i) }, e.prenom, ' ×'))) : null,
      form,
      h('p', { class: 'discret', style: 'margin:.5rem 0 0' }, t('enf_aide')),
      h('p', { class: 'pas-inscription' }, t('enf_pas_inscription'), ' ', h('a', { href: '#/inscriptions' }, t('inscrireEnfant') + ' ›')),
      suivi && !ici.length ? h('button', { class: 'lien', type: 'button', style: 'background:none;border:0;padding:0;color:var(--brique);font:inherit;text-decoration:underline', onclick: () => { suivre(g.id, false); rafraichir(); } }, t('nePlusSuivre')) : null);
  }

  // ---------- Églises de la paroisse (Réglages › Églises) ----------
  const COULEURS_EGLISE = { principale: 'var(--brique)', liturgique: 'var(--lit)', or: '#c9962b', gris: 'var(--pierre)', bleu: '#2f6fa8', vert: '#2e8b57' };
  const eglises = () => (window.PAROISSE_REGLEE?.eglises || []);
  const nomEglise = (e) => e.traductions?.[langue] || t('gr_eglise', { x: e.nom });
  const couleurEglise = (e) => (e ? COULEURS_EGLISE[e.couleur] || 'var(--pierre)' : 'var(--soleil)');
  const sansAccents = (x) => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const MOTS_COMMUNS = new Set(['saint', 'sainte', 'st', 'ste', 'eglise', 'notre', 'dame', 'des', 'les', 'sacre', 'coeur', 'paroisse', 'chapelle']);
  // Église d'un lieu (messes de l'agenda Google) : d'après les mots propres à son nom (« martin », « genevieve »).
  function egliseDuLieu(lieu) {
    const l = sansAccents(lieu);
    return eglises().find((e) => { const m = sansAccents(e.nom).split(/[^a-z0-9]+/).filter((x) => x.length >= 3 && !MOTS_COMMUNS.has(x)); return m.length ? m.some((x) => l.includes(x)) : l.includes(sansAccents(e.nom)); });
  }
  // Église d'un groupe : son nom finit par « — <nom de l'église> » ; sinon, il est pour toute la paroisse.
  function egliseDuGroupe(nom) {
    const m = (nom || '').match(/\s[—–-]\s*([^—–]+)$/);
    return m ? eglises().find((e) => sansAccents(e.nom) === sansAccents(m[1].trim())) : null;
  }
  // Nom d'un groupe sans « — <église> » (il est déjà rangé sous son église).
  const sansEglise = (nom) => (egliseDuGroupe(nom) ? nom.replace(/\s[—–-]\s*[^—–]+$/, '') : nom);
  function parEglise(groupes) {
    const sections = [...eglises().map((e) => [nomEglise(e), []]), [t('gr_autres'), []]];
    for (const g of groupes) { const e = egliseDuGroupe(g.nom); sections[e ? eglises().indexOf(e) : sections.length - 1][1].push(g); }
    return sections.filter(([, gs]) => gs.length);
  }

  // Parcours guidé « Suivre le groupe de mon enfant » : 1) déjà inscrit ? (sinon : vers l'inscription) ;
  // 2) quel groupe ; 3) prénom ; puis confirmation qui rappelle que ce n'est pas une inscription.
  async function suivreMonEnfant() {
    vider();
    const zone = h('div');
    ajouter(app, barre(), h('h1', {}, t('se_titre')), h('p', { class: 'discret' }, t('se_intro')), zone, pied());
    let groupes = [];
    const question = (texte) => h('h2', { class: 'question-parcours' }, texte);
    const precedent = (etape) => h('button', { class: 'lien-discret', type: 'button', onclick: etape }, t('se_precedent'));
    const etape1 = () => remplir(zone,
      question(t('se_q1')),
      h('div', { class: 'choix-parcours' },
        h('button', { class: 'bouton', type: 'button', onclick: etape2 }, t('se_oui')),
        h('button', { class: 'bouton second', type: 'button', onclick: () => remplir(zone,
          question(t('se_q1')),
          h('div', { class: 'bloc chaud' }, h('p', { style: 'margin-top:0' }, t('se_non_texte')),
            h('a', { class: 'bouton', href: '#/inscriptions' }, t('inscrireEnfant'))),
          precedent(etape1)) }, t('se_non'))));
    const etape2 = async () => {
      remplir(zone, question(t('se_q2')), h('p', { class: 'discret' }, t('chargement')));
      if (!groupes.length) {
        try { groupes = (await api('/api/groupes')).groupes.filter((g) => (g.type || 'groupe') === 'groupe' && !g.majeurs); }
        catch { remplir(zone, h('div', { class: 'message erreur' }, t('erreurReseau')), precedent(etape1)); return; }
      }
      remplir(zone, question(t('se_q2')),
        parEglise(groupes).map(([cle, gs]) => [h('h3', { class: 'titre-eglise' }, t(cle)), gs.map((g) => {
          const s = (g.seances || []).find((x) => !x.annulee);
          return h('button', { class: 'bloc choix-groupe', type: 'button', onclick: () => etape3(g) },
            h('b', {}, sansEglise(g.nom)),
            g.public ? h('small', {}, g.public) : null,
            s ? h('small', {}, t('prochaineFois'), quandCourt(s.debut, s.fin, s.jusquau)) : null);
        })]),
        precedent(etape1));
    };
    const etape3 = (g) => {
      const champ = h('input', { required: true, maxlength: 40, autocomplete: 'off', 'aria-label': t('enf_prenom') });
      const form = h('form', {}, question(t('se_q3')), h('p', { class: 'discret', style: 'margin-top:0' }, sansEglise(g.nom)),
        champ, h('p', { class: 'discret' }, t('se_prenom_aide')),
        h('button', { class: 'bouton', type: 'submit' }, t('se_valider')), precedent(etape2));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!form.reportValidity()) return;
        const prenom = champ.value.trim().slice(0, 40) || t('enf_sansNom');
        const tous = mesEnfants();
        if (!tous.some((x) => x.groupe === g.id && x.prenom === prenom)) stock.ecrire('enfants', [...tous, { prenom, groupe: g.id }].slice(0, 12));
        suivre(g.id, true);
        await abonnerAuGroupe(g.id);
        remplir(zone,
          h('div', { class: 'message ok' }, t('se_fait', { g: sansEglise(g.nom), x: prenom })),
          h('p', { class: 'discret' }, t('se_rappel')),
          pushPossible() && !alertes().includes(g.id) ? h('a', { class: 'bouton', href: '#/notifications' }, t('se_notifs')) : null,
          h('a', { class: 'bouton second', href: '#/groupe/' + g.id }, t('se_voir')),
          h('button', { class: 'lien-discret', type: 'button', onclick: etape1 }, t('se_autre')));
      });
      remplir(zone, form);
      champ.focus();
    };
    etape1();
  }

  async function listeGroupes(evenements) {
    vider();
    const liste = h('div', {}, h('p', { class: 'discret' }, t('chargement')));
    ajouter(app, barre(null),
      h('h1', {}, evenements ? t('ev_titre') : t('gr_titre')),
      h('p', {}, evenements ? t('ev_intro') : t('gr_intro')),
      evenements ? null : h('p', { class: 'discret' }, t('gr_prive')),
      evenements ? null : h('a', { class: 'bouton', href: '#/mon-enfant' }, t('a_suivre_enfant')),
      !evenements && LIENS_SAISON.some((l) => L[l]) ? h('a', { class: 'bouton second', href: '#/inscriptions' }, t('inscrireEnfant')) : null,
      liste, pied());
    try {
      const { groupes } = await api('/api/groupes');
      const choix = groupes.filter((g) => (evenements ? (g.type || 'groupe') === 'evenement' && g.seances.length : ['groupe', 'confirmation', 'catechumenat'].includes(g.type || 'groupe')));
      if (evenements) choix.sort((a, b) => a.seances[0].debut.localeCompare(b.seances[0].debut));
      const suivis = mesGroupes();
      remplir(liste,
        choix.length ? null : h('p', { class: 'vide' }, evenements ? t('ev_vide') : t('gr_vide')),
        evenements ? choix.map((g) => carteDate(g, g.seances[0])) : parEglise(choix).map(([cle, gs]) => [h('h2', { class: 'titre-eglise' }, t(cle)), gs.map((g) => {
          const s = g.seances[0];
          return h('a', { class: 'bloc', href: '#/groupe/' + g.id },
            h('div', { class: 'rangee', style: 'justify-content:space-between;flex-wrap:nowrap' }, h('h3', {}, sansEglise(g.nom)), suivis.includes(g.id) ? h('span', { class: 'badge ok' }, t('suivi')) : null),
            g.public ? h('p', { class: 'discret', style: 'margin:.1rem 0 0' }, g.public) : null,
            s ? h('p', { style: 'margin:.35rem 0 0' }, t('prochaineFois'), quandCourt(s.debut, s.fin, s.jusquau), s.annulee ? ` (${t('annule')})` : '') : null);
        })]));
    } catch (err) {
      remplir(liste, h('div', { class: 'message erreur' }, err.message));
    }
  }

  // Notifications : abonnement du téléphone, avec la liste des groupes dont il veut les alertes.
  const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const alertes = () => stock.lire('alertes', []);
  // Annonces de la paroisse (annonce urgente, feuille de la semaine), choisies une fois pour tout le téléphone.
  const annoncesParoisse = () => stock.lire('annoncesParoisse', false);
  // Rappel la veille des séances des groupes suivis (actif par défaut, réglable dans la page Notifications).
  const rappelsVeille = () => stock.lire('rappelsVeille', true);
  const versOctets = (b64) => { const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
  // Service des notifications prêt, sans attendre indéfiniment s'il ne peut pas s'installer sur ce téléphone.
  async function serviceNotifications() {
    if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register('/sw.js');
    return Promise.race([navigator.serviceWorker.ready, new Promise((_, non) => setTimeout(() => non(new Error(t('alertes_indispo'))), 10000))]);
  }

  async function majAbonnement(groupes, annonces = annoncesParoisse()) {
    const reg = await serviceNotifications();
    let sub = await reg.pushManager.getSubscription();
    if (!groupes.length && !annonces) {
      if (sub) { await api('/api/push/abonner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ abonnement: sub.toJSON(), groupes: [], annonces: false }) }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
      stock.ecrire('alertes', []);
      stock.ecrire('annoncesParoisse', false);
      return;
    }
    if (!sub) {
      const { cle } = await api('/api/push/cle');
      if (!cle) throw new Error(t('alertes_indispo'));
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versOctets(cle) });
    }
    await api('/api/push/abonner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ abonnement: sub.toJSON(), groupes, annonces, rappels: rappelsVeille(), langue }) });
    stock.ecrire('alertes', groupes);
    stock.ecrire('annoncesParoisse', annonces);
    stock.ecrire('alertesMaj', Date.now());
  }

  function blocAlertes(g) {
    const zone = h('div');
    const dessiner = (msg) => {
      if (!pushPossible()) return remplir(zone, h('p', { class: 'discret' }, !installee() && estIOS() ? [t('alertes_ios'), ' ', h('a', { href: '#/installer' }, t('ins_titre'))] : t('alertes_indispo')));
      if (!installee() && estIOS()) return remplir(zone, h('p', { class: 'discret' }, t('alertes_ios'), ' ', h('a', { href: '#/installer' }, t('ins_titre') + ' ›')));
      const actif = alertes().includes(g.id) && Notification.permission === 'granted';
      remplir(zone,
        actif ? h('p', { class: 'ok-texte' }, t('alertes_actives')) : null,
        h('button', {
          class: 'bouton' + (actif ? ' second' : ' soleil-btn'), type: 'button',
          onclick: async (e) => {
            e.currentTarget.disabled = true;
            try {
              if (actif) { await majAbonnement(alertes().filter((x) => x !== g.id)); return dessiner(); }
              const perm = await Notification.requestPermission();
              if (perm !== 'granted') return dessiner(t('alertes_refus'));
              await majAbonnement([...new Set([...alertes(), g.id])]);
              dessiner();
            } catch (err) { dessiner(err.message); }
          },
        }, actif ? t('alertes_couper') : t('alertes_activer')),
        msg ? h('div', { class: 'message erreur' }, msg) : null);
    };
    dessiner();
    return h('div', {}, h('h2', {}, t('alertes_titre')), h('p', {}, t('alertes_texte')), zone);
  }

  // ---------- Anti-robot (Cloudflare Turnstile) : actif seulement si config.js donne la clé publique ----------
  // Invisible pour un vrai paroissien ; une petite case apparaît seulement en cas de doute.
  let jetonTurnstile = '';
  let scriptTurnstile = null;
  const jetonAntiRobot = () => jetonTurnstile;
  const relancerAntiRobot = () => { jetonTurnstile = ''; try { window.turnstile?.reset(); } catch { /* rien */ } };
  function zoneAntiRobot(form) {
    if (!P.turnstile) return;
    const div = h('div', { class: 'antirobot' });
    form.insertBefore(div, form.querySelector('button[type=submit]'));
    scriptTurnstile ||= new Promise((ok) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true; s.onload = ok;
      document.head.append(s);
    });
    scriptTurnstile.then(() => window.turnstile.render(div, { sitekey: P.turnstile, appearance: 'interaction-only', language: langue === 'ta' ? 'auto' : langue, callback: (jeton) => { jetonTurnstile = jeton; } }));
  }

  // ---------- Parents ↔ animateurs : fil d'annonces, messages, absences ----------
  // Décisions de Pierre : prénom de l'enfant + groupe seulement, aucune coordonnée ; seuls les parents écrivent ;
  // réponses seulement dans l'appli ; jamais de conversation entre parents.
  const mesFils = () => stock.lire('mesFils', []);         // [{ groupe, id, cle }]
  const filsVus = () => stock.lire('filsVus', {});         // { id: nombre de messages déjà vus }
  const mesAbsences = () => stock.lire('mesAbsences', []); // [{ groupe, seance, id, cle, prenom }]
  const enJSON = (corps) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  const prenomsDuGroupe = (g) => mesEnfants().filter((e) => e.groupe === g.id).map((e) => e.prenom).filter(Boolean);

  function filAnnoncesGroupe(g) {
    if (!(g.annonces || []).length) return null;
    return h('section', {}, h('h2', {}, t('ga_titre')),
      g.annonces.map((a) => h('div', { class: 'bloc fil-annonce' },
        h('p', { class: 'quand-annonce' }, jourLong(a.le.slice(0, 10))),
        h('p', { style: 'white-space:pre-line;margin:.2rem 0 0' }, a.texte),
        a.fichier ? lienExterne(ADRESSE_DOCUMENTS + '/api/fichiers/' + a.fichier.id, a.fichier.nom, 'piece') : null)));
  }

  async function abonnementTelephone() {
    // getRegistration (et non .ready, qui attendrait sans fin si le service n'a pas pu s'installer sur ce téléphone).
    try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager?.getSubscription(); return sub ? sub.endpoint : null; } catch { return null; }
  }

  function blocMessagesAnimateurs(g) {
    const zone = h('section', {}, h('h2', {}, tg(g, 'gm_titre')), h('p', { class: 'discret' }, t('chargement')));
    const prenoms = prenomsDuGroupe(g);
    const dessiner = (fils, erreurMsg) => {
      const vus = filsVus();
      for (const f of fils) vus[f.id] = f.messages.length;
      stock.ecrire('filsVus', vus);
      const champPrenom = h('input', { name: 'prenom', required: true, maxlength: 40, value: prenoms.length === 1 ? prenoms[0] : '', autocomplete: 'off' });
      const champTexte = h('textarea', { name: 'texte', required: true, maxlength: 800, placeholder: tg(g, 'gm_exemple') });
      const accord = h('input', { type: 'checkbox', required: true });
      const piege = h('input', { name: 'site', tabindex: '-1', autocomplete: 'off' });
      const msgZone = h('div', { 'aria-live': 'polite' });
      const form = h('form', { novalidate: true },
        h('label', { for: (champPrenom.id = 'gm-prenom') }, tg(g, 'gm_prenom')), champPrenom,
        h('label', { for: (champTexte.id = 'gm-texte') }, t('gm_message')), champTexte,
        h('div', { class: 'piege', 'aria-hidden': 'true' }, piege),
        h('label', { class: 'case' }, accord, tg(g, 'gm_consentement')),
        msgZone, h('button', { class: 'bouton', type: 'submit' }, tg(g, 'gm_envoyer')));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        remplir(msgZone);
        if (!form.reportValidity()) return;
        const bouton = form.querySelector('button[type=submit]');
        bouton.disabled = true;
        try {
          const r = await api('/api/groupes/' + g.id + '/messages', enJSON({ prenom: champPrenom.value, texte: champTexte.value, consentement: accord.checked, site: piege.value, abonnement: await abonnementTelephone(), antirobot: jetonAntiRobot(), langue }));
          stock.ecrire('mesFils', [{ groupe: g.id, id: r.id, cle: r.cle }, ...mesFils()].slice(0, 30));
          charger();
        } catch (err) { remplir(msgZone, h('div', { class: 'message erreur' }, err.message)); bouton.disabled = false; relancerAntiRobot(); }
      });
      remplir(zone, h('h2', {}, tg(g, 'gm_titre')), h('p', { class: 'discret' }, tg(g, 'gm_intro')),
        erreurMsg ? h('div', { class: 'message erreur' }, erreurMsg) : null,
        fils.map((f) => {
          const rep = h('textarea', { maxlength: 800, style: 'min-height:4rem', placeholder: t('gm_repondre') });
          return h('div', { class: 'bloc' },
            h('p', { class: 'discret', style: 'margin-top:0' }, t('gm_pour', { x: f.prenom })),
            h('div', { class: 'conversation' }, f.messages.map((m) => h('div', { class: 'bulle ' + (m.de === 'parent' ? 'nous' : 'parent') },
              h('p', {}, m.texte), h('small', {}, (m.de === 'parent' ? t('gm_vous') : m.ref ? t('gm_animateurs_ref') : tg(g, 'gm_animateurs')) + ' · ' + jourCourt(m.le.slice(0, 10)))))),
            rep, h('button', { class: 'bouton petit second', type: 'button', style: 'margin-top:.5rem', onclick: async (e) => {
              if (!rep.value.trim()) return;
              e.currentTarget.disabled = true;
              const el = mesFils().find((x) => x.id === f.id);
              try { await api('/api/groupes/' + g.id + '/messages', enJSON({ fil: f.id, cle: el?.cle, texte: rep.value, abonnement: await abonnementTelephone(), langue })); charger(); } catch (err) { remplir(msgZone, h('div', { class: 'message erreur' }, err.message)); }
            } }, t('gm_envoyerReponse')));
        }),
        h('h3', { style: 'margin-top:1rem' }, fils.length ? t('gm_nouveau') : t('gm_ecrire')), form);
      zoneAntiRobot(form);
    };
    const charger = async () => {
      const miens = mesFils().filter((x) => x.groupe === g.id);
      if (!miens.length) return dessiner([]);
      try {
        const { fils } = await api('/api/messages/suivi', enJSON({ fils: miens }));
        const vivants = fils.filter((f) => f.existe);
        stock.ecrire('mesFils', mesFils().filter((x) => x.groupe !== g.id || vivants.some((f) => f.id === x.id)));
        dessiner(vivants);
      } catch (err) { dessiner([], err.message); }
    };
    charger();
    return zone;
  }

  function blocAbsences(g) {
    const zone = h('section');
    const aVenir = (g.seances || []).filter((s) => !s.annulee && !s.parents).slice(0, 5);
    if (!aVenir.length) return null;
    const dessiner = (erreurMsg) => {
      const miennes = mesAbsences().filter((a) => a.groupe === g.id && aVenir.some((s) => s.id === a.seance));
      const prenoms = prenomsDuGroupe(g);
      const choixSeance = h('select', { required: true }, aVenir.map((s) => h('option', { value: s.id }, quandCourt(s.debut, s.fin, s.jusquau))));
      // Prénoms déjà connus (« Mes enfants ») : en pastilles, le premier choisi d'avance ; sinon un champ.
      const champPrenom = h('input', { required: true, maxlength: 40, value: prenoms[0] || '', autocomplete: 'off', type: prenoms.length ? 'hidden' : 'text' });
      const pastillesPrenoms = prenoms.length ? h('div', { class: 'pastilles', role: 'group', 'aria-label': tg(g, 'gm_prenom') }, prenoms.map((p, i) => h('button', {
        type: 'button', 'aria-pressed': String(i === 0),
        onclick: (e) => { champPrenom.value = p; for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); },
      }, p))) : null;
      // Motif obligatoire (décision de Pierre, 3 déc. 2026) : un choix simple, transmis en français aux animateurs ;
      // « Santé » plutôt qu'un détail médical. Précision facultative, obligatoire pour « Autre motif ».
      const choixMotif = h('select', { required: true },
        h('option', { value: '' }, t('gab_choisir')),
        ['sante', 'famille', 'voyage', 'activite', 'autre'].map((m) => h('option', { value: m }, t('gab_m_' + m))));
      const champPrecision = h('input', { maxlength: 120, autocomplete: 'off' });
      const erreurLocale = h('div', { role: 'alert' });
      const signaler = (m) => remplir(erreurLocale, h('div', { class: 'message erreur' }, m));
      const form = h('form', { novalidate: true },
        h('label', {}, t('gab_seance')), choixSeance,
        prenoms.length ? h('p', { class: 'etiquette' }, tg(g, 'gm_prenom')) : h('label', { for: (champPrenom.id = 'gab-prenom') }, tg(g, 'gm_prenom')), pastillesPrenoms, champPrenom,
        h('label', { for: (choixMotif.id = 'gab-motif') }, t('gab_motif')), choixMotif,
        h('label', { for: (champPrecision.id = 'gab-precision') }, t('gab_precision'), ' ', h('span', { class: 'opt' }, t('gab_precision_d'))), champPrecision,
        h('button', { class: 'bouton', type: 'submit' }, t('gab_signaler')), erreurLocale);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!choixMotif.value) { signaler(t('gab_motif_requis')); choixMotif.focus(); return; }
        if (choixMotif.value === 'autre' && !champPrecision.value.trim()) { signaler(t('gab_precision_requise')); champPrecision.focus(); return; }
        if (!form.reportValidity()) return;
        try {
          const r = await api('/api/groupes/' + g.id + '/absences', enJSON({ seance: choixSeance.value, prenom: champPrenom.value, motif: choixMotif.value, precision: champPrecision.value }));
          stock.ecrire('mesAbsences', [{ groupe: g.id, seance: choixSeance.value, id: r.id, cle: r.cle, prenom: champPrenom.value.trim() }, ...mesAbsences()].slice(0, 40));
          dessiner();
        } catch (err) { dessiner(err.message); }
      });
      remplir(zone, h('h2', {}, tg(g, 'gab_titre')), h('p', { class: 'discret' }, tg(g, 'gab_intro')),
        miennes.map((a) => h('p', { class: 'absence-ok' }, t('gab_signalee', { x: a.prenom, d: quandCourt((g.seances.find((s) => s.id === a.seance) || {}).debut || '', '') }), ' ',
          h('button', { class: 'lien-discret', type: 'button', onclick: async () => {
            try { await api('/api/groupes/' + g.id + '/absences', enJSON({ annuler: a.id, cle: a.cle })); } catch { /* déjà effacée */ }
            stock.ecrire('mesAbsences', mesAbsences().filter((x) => x.id !== a.id)); dessiner();
          } }, t('gab_annuler')))),
        form, erreurMsg ? h('div', { class: 'message erreur' }, erreurMsg) : null);
    };
    dessiner();
    return zone;
  }

  // Carte « Prochaine séance » en tête de la page d'un groupe, avec « Absent » et « Écrire aux animateurs ».
  function carteProchaineSeance(g, actions) {
    const s = (g.seances || [])[0];
    if (!s) return null;
    const aller = (id) => () => { const el = document.getElementById(id); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => el?.querySelector('select, input, textarea')?.focus({ preventScroll: true }), 400); };
    return h('section', { class: 'carte-seance' },
      h('div', { class: 'prochaine' }, disqueJour(s),
        h('div', {}, h('div', { class: 'etiquette-maj' }, s.parents ? t('reunion_parents') : t('gs_prochaine')),
          h('p', { style: 'margin:.1rem 0 0;font-weight:700' }, s.annulee ? [h('span', { class: 'badge plein' }, t('annule')), ' '] : null, quandLong(s.debut, s.fin, s.jusquau)),
          (s.lieu || g.lieu) ? h('p', { class: 'discret', style: 'margin:0' }, s.lieu || g.lieu) : null,
          s.note ? h('p', { style: 'margin:.2rem 0 0' }, s.note) : null)),
      actions ? h('div', { class: 'liens' },
        s.parents ? null : h('button', { class: 'btn plein', type: 'button', onclick: aller('absence') }, t('gs_absent')),
        h('button', { class: 'btn clair', type: 'button', onclick: aller('ecrire') }, tg(g, 'gm_titre'))) : null);
  }

  // Dates d'un groupe : les 3 prochaines, puis « Voir toutes les dates ».
  function listeDates(g) {
    if (!g.seances.length) return h('p', { class: 'vide' }, t('pasDeDate'));
    const zone = h('div');
    const ligne = (s) => h('div', { class: 'seance' + (s.annulee ? ' annulee' : '') },
      h('span', { class: 'quand' }, s.parents ? [h('span', { class: 'badge reunion' }, t('reunion_parents')), ' '] : null, quandLong(s.debut, s.fin, s.jusquau)),
      s.annulee ? h('span', { class: 'badge plein' }, t('annule')) : h('span'),
      (s.lieu || s.note) ? h('span', { class: 'ou' }, [s.lieu, s.note].filter(Boolean).join(' — ')) : null);
    const dessiner = (tout) => remplir(zone, h('div', { class: 'bloc' }, (tout ? g.seances : g.seances.slice(0, 3)).map(ligne)),
      g.seances.length > 3 ? h('button', { class: 'lien-discret plus', type: 'button', 'aria-expanded': String(tout), onclick: () => dessiner(!tout) },
        tout ? t('dates_moins') : t('dates_toutes', { n: g.seances.length })) : null);
    dessiner(false);
    return zone;
  }

  async function groupe(id) {
    vider();
    const zone = h('div', {}, h('p', { class: 'discret' }, t('chargement')));
    ajouter(app, barre(), zone, pied());
    let g;
    try { ({ groupe: g } = await api('/api/groupes/' + encodeURIComponent(id))); } catch (err) {
      remplir(zone, h('div', { class: 'message erreur' }, err.message));
      return;
    }
    const evenement = g.type === 'evenement';
    const suivi = mesGroupes().includes(g.id);
    // Événements liés à ce groupe par l'équipe (ex. première communion pour le caté CM2).
    const blocEvenementsLies = h('div');
    if (!evenement) api('/api/groupes').then(({ groupes }) => {
      const liste = groupes.filter((e) => e.type === 'evenement' && (e.groupesLies || []).includes(g.id) && e.seances.length);
      if (liste.length) remplir(blocEvenementsLies, h('h2', {}, t('evts_groupe')), liste.map((e) => carteDate(e, e.seances[0])));
    }).catch(() => {});
    const actionsParents = !evenement && (g.type || 'groupe') === 'groupe' && g.aAnimateurs;
    const urlCal = location.origin + '/cal/' + g.id + '.ics';
    const urlPage = location.origin + '/#/groupe/' + g.id;
    const msgCopie = h('p', { class: 'discret', 'aria-live': 'polite' });

    remplir(zone,
      h('h1', {}, g.nom),
      g.public ? h('p', { class: 'discret' }, g.public) : null,
      // Ce que le parent vient chercher, en premier : la prochaine séance et les deux gestes utiles.
      !evenement ? carteProchaineSeance(g, actionsParents) : null,
      filAnnoncesGroupe(g),
      g.message && !(g.annonces || []).length ? h('div', { class: 'bloc chaud' }, h('span', { class: 'badge' }, t('aNoter')), ' ', g.message) : null,
      evenement ? null : g.majeurs ? blocSuivre(g, suivi, () => groupe(id)) : blocEnfants(g, suivi, () => groupe(id)),
      g.description ? h('p', { style: 'white-space:pre-wrap' }, g.description) : null,
      g.lieu ? h('p', {}, t('lieuHabituel'), h('strong', {}, g.lieu)) : null,
      g.lienInscription && (evenement || inscriptionsOuvertes()) ? lienExterne(g.lienInscription, (evenement || g.majeurs ? t('sInscrire') : t('inscrireEnfant')), 'bouton second') : null,
      g.lienInscription && !evenement && !inscriptionsOuvertes() ? h('p', { class: 'discret' }, texteFerme()) : null,
      // Groupe WhatsApp éventuel (lien saisi dans l'espace équipe) : le numéro de la personne y sera visible des autres membres.
      g.whatsapp ? [lienExterne(g.whatsapp, [h('span', { class: 'ico-wa', html: ICONES.whatsapp }), t('gr_whatsapp')], 'bouton whatsapp'), h('p', { class: 'discret' }, t('gr_whatsapp_note'))] : null,
      evenement ? null : blocEvenementsLies,
      h('h2', {}, evenement ? t('dates') : t('prochainesRencontres')),
      listeDates(g),
      actionsParents ? [h('div', { id: 'absence' }, blocAbsences(g)), h('div', { id: 'ecrire' }, blocMessagesAnimateurs(g))] : null,
      !evenement && (g.type || 'groupe') === 'groupe' && !g.aAnimateurs ? h('section', { id: 'ecrire' }, h('h2', {}, t('gm_titre')),
        h('p', { class: 'discret' }, t('gm_pas_encore')), h('a', { class: 'bouton second', href: '#/demande/contact?objet=' + encodeURIComponent(g.nom) }, t('gm_pas_encore_bouton'))) : null,
      suivi || evenement ? blocAlertes(g) : null,
      h('h2', {}, t('agenda_titre')),
      h('p', {}, t('agenda_texte')),
      h('a', { class: 'bouton soleil-btn', href: /android/i.test(navigator.userAgent) ? 'https://calendar.google.com/calendar/render?cid=' + encodeURIComponent(urlCal.replace(/^https?:/, 'webcal:')) : urlCal.replace(/^https?:/, 'webcal:'), target: /android/i.test(navigator.userAgent) ? '_blank' : null, rel: 'noopener' }, t('agenda_bouton')),
      // iPhone : au premier toucher, iOS ouvre parfois Calendrier sans proposer l'abonnement ; il faut alors revenir et toucher une seconde fois.
      estIOS() ? h('p', { class: 'discret', style: 'margin:.3rem 0 .6rem' }, t('agenda_ios')) : null,
      h('button', {
        class: 'bouton second', type: 'button',
        onclick: async () => {
          try { await navigator.clipboard.writeText(urlCal); msgCopie.textContent = t('agenda_copie'); } catch { msgCopie.textContent = urlCal; }
        },
      }, t('agenda_android')),
      msgCopie,
      h('button', { class: 'bouton second', type: 'button', onclick: () => partager(g.nom, urlPage) }, t('partager')));
  }

  // ---------- Bourse aux services ----------
  // La mission d'un service : une tâche par ligne, affichée en liste.
  const listeMission = (txt) => { const l = txt.split(/\n+/).map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean); return l.length > 1 ? h('ul', { style: 'margin-top:.2rem' }, l.map((x) => h('li', {}, x))) : h('p', { style: 'white-space:pre-wrap;margin-top:.2rem' }, txt); };
  // Deux onglets : coups de main ponctuels (avec une date) et services à pourvoir (durée, mission).
  let ongletServices = null;
  async function services() {
    vider();
    stock.ecrire('vuServices', new Date().toISOString());
    const liste = h('div', {}, h('p', { class: 'discret' }, t('chargement')));
    ajouter(app, barre(), h('h1', {}, t('sv_titre')), liste, pied());
    let besoins;
    try { ({ besoins } = await api('/api/besoins')); } catch (err) { remplir(liste, h('div', { class: 'message erreur' }, err.message)); return; }
    const ponctuels = besoins.filter((b) => !b.genre || b.genre === 'ponctuel'), postes = besoins.filter((b) => b.genre === 'poste');
    if (!ongletServices) ongletServices = !ponctuels.length && postes.length ? 'poste' : 'ponctuel';
    const carte = (b) => {
      const complet = b.restantes === 0;
      if (b.genre === 'poste') return h('div', { class: 'bloc' },
        h('h3', {}, b.titre),
        b.duree ? h('p', { class: 'discret', style: 'margin:.1rem 0 0' }, t('sv_duree'), b.duree) : null,
        b.description ? h('p', { style: 'white-space:pre-wrap' }, b.description) : null,
        b.mission ? [h('h4', { style: 'margin-bottom:.2rem' }, t('sv_mission')), listeMission(b.mission)] : null,
        b.lieu ? h('p', { class: 'discret' }, b.lieu) : null,
        h('a', { class: 'bouton', href: '#/service/' + b.id, style: 'margin-top:.8rem' }, t('sv_interesse')));
      return h('div', { class: 'bloc' },
        h('div', { class: 'prochaine' },
          b.date ? disqueJour({ debut: b.date }) : null,
          h('div', {},
            h('h3', {}, b.titre),
            (b.date || b.lieu) ? h('p', { class: 'discret', style: 'margin:.1rem 0 0' }, [b.date ? quandLong(b.date) : '', b.lieu].filter(Boolean).join(' — ')) : null)),
        b.description ? h('p', { style: 'white-space:pre-wrap' }, b.description) : null,
        // Nombre de places : ce qui reste à pourvoir, avec une barre de remplissage.
        b.restantes !== null ? h('div', { class: 'places' }, complet ? h('span', { class: 'badge ok' }, t('sv_complet')) : h('span', { class: 'badge' }, b.restantes > 1 ? t('sv_places', { n: b.restantes, t: b.places }) : t('sv_place1', { t: b.places })),
          h('span', { class: 'jauge', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round(100 * (b.places - b.restantes) / b.places)}%` }))) : null,
        complet ? null : h('a', { class: 'bouton', href: '#/service/' + b.id, style: 'margin-top:.8rem' }, t('sv_bouton')));
    };
    const dessiner = () => {
      const poste = ongletServices === 'poste';
      const ceux = poste ? postes : ponctuels;
      const onglet = (id, texte, n) => h('button', { type: 'button', class: ongletServices === id ? 'actif' : '', 'aria-pressed': String(ongletServices === id), onclick: () => { ongletServices = id; dessiner(); } }, texte + (n ? ` (${n})` : ''));
      remplir(liste,
        h('div', { class: 'onglets', role: 'group', style: 'flex-wrap:wrap' }, onglet('ponctuel', t('sv_tab_ponctuel'), ponctuels.length), onglet('poste', t('sv_tab_postes'), postes.length)),
        h('p', {}, poste ? t('sv_postes_intro') : t('sv_intro')),
        ceux.length ? ceux.map(carte) : h('p', { class: 'vide' }, poste ? t('sv_postes_vide') : t('sv_vide')));
    };
    dessiner();
  }

  // ---------- Mes coups de main : propositions gardées sur ce téléphone (id + code secret reçus à l'envoi) ----------
  const mesServices = () => stock.lire('mesServices', []); // [{ besoin, id, secret, date }]
  async function suiviServices() {
    const liste = mesServices();
    if (!liste.length) return [];
    const { offres } = await api('/api/besoins/suivi', enJSON({ offres: liste.map(({ besoin, id, secret }) => ({ besoin, id, secret })) }));
    const parId = Object.fromEntries(offres.map((o) => [o.id, o]));
    // Juste après l'envoi, la base peut ne pas encore la montrer : on ne l'oublie qu'au bout d'une heure.
    const recente = (x) => Date.now() - Date.parse(x.date || 0) < 3600000;
    stock.ecrire('mesServices', liste.filter((x) => parId[x.id]?.existe || recente(x)));
    return liste.map((x) => parId[x.id]).filter((o) => o && o.existe);
  }
  const blocMessagesEquipe = (o) => h('div', { class: 'messages-equipe' },
    h('p', { class: 'etiquette', style: 'margin:.6rem 0 .2rem' }, t('ms_messages')),
    o.messages.length ? o.messages.map((m) => h('div', { class: 'reponse' }, h('small', { class: 'discret', style: 'display:block' }, jourLong(m.le.slice(0, 10))), m.texte))
      : h('p', { class: 'discret', style: 'margin:0' }, t('ms_aucun')));
  // Accueil : carte courte « Mes coups de main » (services à venir), avec le dernier message de l'équipe.
  async function blocMesServices() {
    let suivis;
    try { suivis = await suiviServices(); } catch { return null; }
    const auj = maintenantParis().slice(0, 10);
    suivis = suivis.filter((o) => !o.date || o.date.slice(0, 10) >= auj);
    if (!suivis.length) return null;
    return h('section', { class: 'carte-demandes carte-services', 'aria-label': t('ms_titre') },
      h('span', { class: 'etiquette-maj' }, t('ms_titre')),
      suivis.slice(0, 3).map((o) => h('a', { class: 'ligne-suivi', href: '#/service/' + o.besoin },
        h('span', { class: 'quoi' }, h('b', {}, o.titre),
          o.date ? h('small', {}, quandCourt(o.date, '', '')) : null,
          o.messages[0] ? h('small', { class: 'dernier-message' }, t('ms_dernier', { x: o.messages[0].texte.length > 80 ? o.messages[0].texte.slice(0, 80) + '…' : o.messages[0].texte })) : null),
        h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'))));
  }

  async function service(id) {
    vider();
    ajouter(app, barre('#/services'));
    let b;
    const page = location.hash;
    try { b = (await api('/api/besoins')).besoins.find((x) => x.id === id); } catch { /* traité ci-dessous */ }
    if (location.hash !== page) return; // la personne est partie sur une autre page pendant le chargement
    if (!b) { ajouter(app, h('p', { class: 'vide' }, t('sv_plus')), pied()); return; }
    const moi = mesServices().find((x) => x.besoin === id);
    if (moi) {
      let o = null;
      try { o = (await suiviServices()).find((x) => x.id === moi.id); } catch { /* hors ligne */ }
      if (location.hash !== page) return;
      if (o || Date.now() - Date.parse(moi.date) < 3600000) {
        const zoneMoi = h('div');
        ajouter(app, h('h1', {}, b.titre),
          (b.date || b.lieu) ? h('p', { class: 'discret' }, [b.date ? quandLong(b.date) : '', b.lieu].filter(Boolean).join(' — ')) : null,
          b.description ? h('p', { style: 'white-space:pre-wrap' }, b.description) : null,
          h('div', { class: 'bloc chaud' },
            h('p', { class: 'ok-texte', style: 'margin-top:0' }, t('ms_envoye', { x: jourLong((o?.proposeLe || moi.date).slice(0, 10)) })),
            blocMessagesEquipe(o || { messages: [] }),
            pushPossible() && Notification.permission !== 'granted' ? h('p', { class: 'discret' }, t('ms_notifs'), ' ', h('a', { href: '#/notifications' }, t('nt_titre') + ' ›')) : null,
            zoneMoi,
            h('button', { class: 'lien-discret', type: 'button', onclick: async (e) => {
              e.currentTarget.disabled = true;
              try { await api('/api/besoins/' + encodeURIComponent(id) + '/retrait', enJSON({ id: moi.id, secret: moi.secret })); } catch { /* déjà retirée */ }
              stock.ecrire('mesServices', mesServices().filter((x) => x.id !== moi.id));
              remplir(zoneMoi, h('div', { class: 'message ok' }, t('ms_retire')));
              setTimeout(() => router(), 1500);
            } }, t('ms_retirer'))),
          pied());
        return;
      }
    }
    const zoneMsg = h('div', { role: 'alert' });
    const poste = b.genre === 'poste' || b.genre === 'appel';
    const bouton = h('button', { class: 'bouton', type: 'submit' }, poste ? t('sv_interesse') : t('sv_bouton'));
    const form = h('form', { novalidate: true },
      champ({ nom: 'nom', label: t('nom'), requis: true, auto: 'name' }),
      champ({ nom: 'telephone', label: t('telephone'), type: 'tel', requis: true, auto: 'tel' }),
      champ({ nom: 'message', label: t('sv_mot'), type: 'textarea', petit: true }),
      h('div', { class: 'piege', 'aria-hidden': 'true' }, h('input', { name: 'site', tabindex: '-1', autocomplete: 'off' })),
      h('label', { class: 'case' }, h('input', { type: 'checkbox', name: 'consentement', required: true }), t('sv_consentement')),
      zoneMsg, bouton);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      remplir(zoneMsg);
      if (!form.reportValidity()) return;
      const d = {};
      for (const el of form.elements) if (el.name) d[el.name] = el.type === 'checkbox' ? el.checked : el.value;
      bouton.disabled = true;
      try {
        const r = await api('/api/besoins/' + encodeURIComponent(id) + '/offre', enJSON({ ...d, antirobot: jetonAntiRobot(), abonnement: await abonnementTelephone() }));
        if (r.id && r.secret) {
          stock.ecrire('mesServices', [{ besoin: id, id: r.id, secret: r.secret, date: new Date().toISOString() }, ...mesServices().filter((x) => x.besoin !== id)].slice(0, 10));
          router(); // la page du service montre maintenant la proposition et les messages de l'équipe
        } else location.hash = '#/merci/service';
      } catch (err) {
        ajouter(zoneMsg, h('div', { class: 'message erreur' }, err.message));
        bouton.disabled = false;
        relancerAntiRobot();
      }
    });
    zoneAntiRobot(form);
    ajouter(app, h('h1', {}, b.titre),
      (b.date || b.lieu) ? h('p', { class: 'discret' }, [b.date ? quandLong(b.date) : '', b.lieu].filter(Boolean).join(' — ')) : null,
      poste && b.duree ? h('p', { class: 'discret' }, t('sv_duree'), b.duree) : null,
      b.description ? h('p', { style: 'white-space:pre-wrap' }, b.description) : null,
      poste && b.mission ? [h('h3', {}, t('sv_mission')), listeMission(b.mission)] : null,
      poste ? h('p', { class: 'discret' }, t('sv_poste_suite')) : null, form, pied());
  }

  // ---------- Sacrements ----------
  const SAC = () => window.SACREMENTS[langue] || window.SACREMENTS.fr;
  function sacrements() {
    vider();
    ajouter(app, barre(), h('h1', {}, t('sac_titre')), h('p', {}, t('sac_intro')),
      h('ul', { class: 'actions' }, SAC().map((s) => action('#/sacrement/' + s.id, ({ bapteme: 'eau', communion: 'hostie', confirmation: 'colombe', mariage: 'alliances', reconciliation: 'pardon', malades: 'huile', acte: 'document' })[s.id] || 'croix', s.titre))),
      pied());
  }

  // Dates saisies dans l'espace équipe : préparation au baptême (prepa), confirmation des adultes, catéchuménat.
  const TITRES_DATES = { prepa: ['bap_prepa_titre', 'bap_prepa_vide', 'bap_prepa_note'], confirmation: ['dates_confirmation', 'dates_vide', null], catechumenat: ['dates_catechumenat', 'dates_vide', null] };
  // Groupes d'adultes retrouvés par leur NOM EXACT (lib/calendrier-2026-2027.js) : ne pas les renommer dans l'espace équipe.
  const NOMS_DATES = { catechumenat: 'Catéchuménat des adultes', confirmation: 'Confirmation des adultes' };
  function blocDates(type) {
    const [titre, vide, note] = TITRES_DATES[type];
    const intro = type === 'catechumenat' ? h('p', {}, t('cat_intro')) : null;
    const bloc = h('div', { class: 'bloc chaud' }, h('h3', {}, t(titre)), h('p', { class: 'discret' }, t('chargement')));
    const nom = NOMS_DATES[type];
    // La liste des groupes ne donne que les prochaines dates : on charge la fiche complète des groupes concernés.
    api('/api/groupes').then(({ groupes }) => {
      const choisis = nom && groupes.some((g) => g.nom === nom) ? groupes.filter((g) => g.nom === nom) : groupes.filter((g) => g.type === type);
      return Promise.all(choisis.map((g) => api('/api/groupes/' + g.id).then((r) => r.groupe).catch(() => g)));
    }).then((complets) => {
      const aujourdhui = maintenantParis().slice(0, 10);
      let dates = complets.flatMap((g) => g.seances.map((x) => ({ ...x, lieu: x.lieu || g.lieu })))
        .filter((x) => x.debut.slice(0, 10) >= aujourdhui).sort((x, y) => x.debut.localeCompare(y.debut));
      // Adultes : les 4 prochaines dates, avec la note et le lieu, puis « Toutes les dates ».
      const tout = nom && complets.length === 1 ? complets[0] : null;
      if (nom) dates = dates.slice(0, 4);
      remplir(bloc, h('h3', {}, t(titre)), intro,
        dates.length ? h('ul', { class: 'horaires' }, dates.map((x) => h('li', {}, x.annulee ? [h('span', { class: 'badge plein' }, t('annule')), ' '] : null, quandLong(x.debut, x.fin, x.jusquau),
          x.lieu ? h('span', { class: 'discret' }, ' · ' + x.lieu) : null,
          x.note ? [h('br'), h('span', { class: 'discret' }, x.note)] : null)))
          : h('p', {}, t(vide)),
        tout ? h('a', { href: '#/groupe/' + tout.id }, t('toutesLesDates')) : null,
        note ? h('p', { class: 'discret' }, t(note)) : null);
    }).catch(() => remplir(bloc, h('h3', {}, t(titre)), intro, h('p', {}, t(vide))));
    return bloc;
  }
  const estWhatsApp = (lien) => /^whatsapp/.test(lien || '');

  async function sacrement(id) {
    const brute = SAC().find((x) => x.id === id);
    if (!brute) return sacrements();
    const s = ficheParametree(brute);
    vider();
    const horaires = h('div');
    const boutons = (actions) => [
      actions.map((a, i) => {
        if (a.route) return h('a', { class: 'bouton' + (i && !a.principal ? ' second' : ''), href: a.route }, a.t);
        if (!L[a.lien] || lienSaisonFerme(a.lien)) return null;
        if (estWhatsApp(a.lien)) return lienExterne(L[a.lien], [h('span', { class: 'ico-wa', html: ICONES.whatsapp }), a.t], 'bouton whatsapp');
        return lienExterne(L[a.lien], a.t, 'bouton' + (a.principal ? '' : ' second'));
      }),
      actions.some((a) => a.lien && L[a.lien] && lienSaisonFerme(a.lien)) ? h('div', { class: 'message info' }, texteFerme()) : null,
      actions.some((a) => a.lien && !estWhatsApp(a.lien) && L[a.lien] && !lienSaisonFerme(a.lien)) ? h('p', { class: 'discret', style: 'text-align:center' }, t('formEnoria')) : null];
    // Contenu d'une fiche (ou d'une tranche d'âge) : textes, démarches, notes, dates.
    const corps = (x) => [
      x.etapes ? h('h3', { style: 'margin-top:1rem' }, x.etapesTitre || '') : null,
      // L'étape « Rejoindre le groupe WhatsApp » n'apparaît que si le lien du groupe est renseigné (config.js).
      x.etapes ? h('ol', { class: 'etapes' }, x.etapes.filter((e) => !/whatsapp/i.test(e) || (x.actions || []).some((a) => estWhatsApp(a.lien) && L[a.lien])).map((e) => h('li', {}, e))) : null,
      (x.notes || []).map((n) => h('p', { class: 'discret' }, n))];
    let parAge = null;
    if (s.ages) {
      const zone = h('div');
      const montrer = (age) => remplir(zone,
        h('div', { class: 'bloc' }, age.paras.map((p) => h('p', {}, p)), corps(age)),
        age.prepa ? blocDates('prepa') : age.dates ? blocDates(age.dates) : null,
        boutons(age.actions));
      parAge = [h('p', { class: 'etiquette' }, s.choix), pastilles({ nom: 'age', label: s.choix, options: s.ages.map((a) => a.label), valeurs: s.ages.map((a) => a.id), surChoix: (i) => montrer(s.ages[i]) }), zone];
    }
    const info = contenus?.infos?.[s.id];
    ajouter(app, barre('#/sacrements'), h('h1', {}, s.titre),
      info ? h('div', { class: 'bloc chaud info-moment' }, h('span', { class: 'badge' }, t('aNoter')), ' ', info) : null,
      casuel(s.id) ? h('p', { class: 'casuel' }, t('casuel', { x: montant(casuel(s.id)) })) : null,
      horaires,
      parAge,
      (s.ages ? s.paras.map((p) => h('p', { class: 'discret' }, p)) : s.paras.map((p) => h('p', {}, p))),
      s.ages ? null : corps(s),
      s.dates ? blocDates(s.dates) : null,
      boutons(s.actions),
      pied());
    if (s.confessions) { try { remplir(horaires, blocConfessions(await chargerReglages())); } catch { /* sans réseau */ } }
  }

  // ---------- Horaires des messes ----------
  async function horairesMesses() {
    vider();
    const maintenant = maintenantParis();
    // Dans l'ordre de ce qu'on cherche : la prochaine messe, cette semaine (annulations comprises), puis les horaires habituels.
    const zoneProchaine = h('div', {}, h('section', { class: 'carte-messe', 'aria-busy': 'true' }, h('div', { class: 'etiquette-maj' }, t('pm_titre')), h('p', { class: 'discret' }, t('chargement'))));
    const semaine = h('div'), habituels = h('div');
    ajouter(app, barre(null), h('h1', {}, t('mes_titre')), zoneProchaine, semaine, habituels, carteLectures(), pied());
    const [ag, rg] = await Promise.allSettled([api('/api/agenda'), chargerReglages()]);
    const agenda = ag.status === 'fulfilled' && ag.value.configure ? ag.value : null;
    const messes = agenda ? agenda.items.filter((x) => x.type === 'messe') : [];
    remplir(zoneProchaine, carteMesse(messes, maintenant, true));

    // Église d'une messe, d'après son lieu (couleur et nom court).
    const nomCourt = (lieu) => egliseDuLieu(lieu)?.nom || (lieu || '').split(',')[0].replace(/^Église /, '');

    // Cette semaine : une carte par jour.
    if (agenda) {
      const aujourdhui = maintenant.slice(0, 10);
      const plusJours = (n) => new Date(Date.parse(aujourdhui + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
      const demain = plusJours(1), fin = plusJours(7);
      const jours = new Map();
      for (const m of messes.filter((x) => x.debut.slice(0, 10) >= aujourdhui && x.debut.slice(0, 10) <= fin)) { const d = m.debut.slice(0, 10); if (!jours.has(d)) jours.set(d, []); jours.get(d).push(m); }
      const jourSemaine = (d) => fmt({ weekday: 'short' }).format(enDate(d)).replace('.', '');
      remplir(semaine, h('h2', {}, t('mes_semaine')),
        jours.size ? h('div', { class: 'jours-messes' }, [...jours].map(([d, l]) => h('section', { class: 'jour-messes' + (d === aujourdhui ? ' aujourdhui' : '') },
          h('div', { class: 'date-jour', 'aria-hidden': 'true' }, h('small', {}, jourSemaine(d)), h('b', {}, String(Number(d.slice(8)))), h('small', {}, mois(d))),
          h('div', { class: 'messes-du-jour' },
            h('p', { class: 'nom-jour' }, d === aujourdhui ? t('pm_aujourdhui') : d === demain ? t('pm_demain') : (() => { const x = jourLong(d); return x.charAt(0).toUpperCase() + x.slice(1); })()),
            l.map((m) => h('div', { class: 'ligne-messe' + (m.annulee ? ' annulee' : ''), style: egliseDuLieu(m.lieu) ? '--c-eglise:' + couleurEglise(egliseDuLieu(m.lieu)) : null },
              h('span', { class: 'heure-messe' }, heure(m.debut)),
              h('span', { class: 'lieu-messe' }, h('b', {}, nomCourt(m.lieu)), m.titre !== 'Messe' ? h('small', {}, m.titre) : null),
              m.annulee ? h('span', { class: 'badge plein' }, t('annuleeF')) : null))))))
          : h('p', { class: 'discret' }, t('mes_vide')));
    } else remplir(semaine, h('p', { class: 'discret' }, t('mes_vide')));

    // Horaires habituels : une carte par église.
    if (rg.status !== 'fulfilled') { remplir(habituels, h('p', { class: 'vide' }, t('ag_erreur'))); return; }
    const r = rg.value;
    const lignesHoraires = (texte) => h('ul', { class: 'horaires-eglise' }, lignes(texte).map((l) => { const [jour, ...reste] = l.split(' : '); return h('li', {}, h('span', {}, jour), reste.length ? h('b', {}, reste.join(' : ')) : null); }));
    const carteEglise = (e, nom, adresse, texte) => texte ? h('section', { class: 'carte-eglise', style: 'border-top-color:' + couleurEglise(e) },
      h('div', { class: 'tete-eglise' }, h('span', { class: 'ico', html: ICONES.eglise }), h('div', {}, h('h3', {}, nom), h('p', { class: 'discret' }, adresse))),
      lignesHoraires(texte),
      h('a', { class: 'btn clair', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(nom + ', ' + adresse + (identite().commune ? ', ' + identite().commune : '')), target: '_blank', rel: 'noopener' }, h('span', { html: ICONES.repere }), t('pm_itineraire'))) : null;
    remplir(habituels,
      h('h2', {}, t('mes_hab')), h('p', { class: 'discret', style: 'margin-top:-.4rem' }, t('mes_lundi')),
      h('div', { class: 'eglises' }, eglises().map((e) => carteEglise(e, nomEglise(e), e.adresse || '', (r.messesEglises || {})[e.id]))),
      r.messesAutres ? h('section', { class: 'carte-eglise e-autre' }, h('h3', {}, t('mes_autres')), h('ul', { class: 'horaires-communautes' }, lignes(r.messesAutres).map((l) => h('li', {}, l)))) : null,
      h('a', { class: 'carte-feuille carte-confession', href: '#/sacrement/reconciliation' }, h('span', { class: 'ico', html: ICONES.pardon }),
        h('span', {}, h('b', {}, t('mes_confesser')), h('small', {}, t('mes_confesser_d'))), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›')));
  }

  // ---------- Agenda (tiré des agendas Google de la paroisse) ----------
  async function agenda() {
    vider();
    const zone = h('div', {}, h('p', { class: 'discret' }, t('chargement')));
    ajouter(app, barre(null), h('h1', {}, t('ag_titre')), h('p', {}, t('ag_intro')), zone,
      h('a', { class: 'bouton second', href: '#/messes' }, t('a_messes')), pied());
    // Deux sources : les agendas Google (#appli) et les événements saisis dans l'espace équipe.
    const [ag, gr] = await Promise.allSettled([api('/api/agenda'), api('/api/groupes')]);
    if (ag.status === 'rejected' && gr.status === 'rejected') { remplir(zone, h('p', { class: 'vide' }, t('ag_erreur'))); return; }
    const items = [
      ...(ag.status === 'fulfilled' ? ag.value.items : []),
      ...(gr.status === 'fulfilled' ? gr.value.groupes.filter((g) => g.type === 'evenement').flatMap((g) => g.seances.map((s) => ({
        type: 'evenement', titre: g.nom, debut: s.debut, fin: s.fin, jusquau: s.jusquau || '', journee: journee(s.debut, s.fin), lieu: s.lieu || g.lieu,
        description: g.description, inscription: g.lienInscription, annulee: s.annulee }))) : []),
    ].sort((a, b) => a.debut.localeCompare(b.debut));
    const dessiner = () => {
      const choix = items.filter((i) => i.type === 'evenement');
      if (!choix.length) { remplir(zone, h('p', { class: 'vide' }, t('ag_vide'))); return; }
      const jours = new Map();
      for (const i of choix) { const j = i.debut.slice(0, 10); if (!jours.has(j)) jours.set(j, []); jours.get(j).push(i); }
      remplir(zone, [...jours].map(([j, liste]) => h('section', { class: 'jour-agenda' },
        h('h2', {}, jourLong(j + 'T00:00')),
        h('ul', { class: 'lignes-agenda' }, liste.map((i) => h('li', { class: 'bloc' + (i.annulee ? ' annule' : '') },
          h('div', { class: 'heure' }, i.journee ? t('ag_journee') : horaire(i.debut, i.fin)),
          h('div', {},
            h('h3', {}, i.annulee ? [h('span', { class: 'badge plein' }, t('annule')), ' ', h('s', {}, i.titre)] : i.titre),
            i.jusquau ? h('p', { class: 'discret', style: 'margin:0' }, t('ag_jusquau', { x: jourLong(i.jusquau + 'T00:00') })) : null,
            i.lieu ? h('p', { class: 'discret', style: 'margin:0' }, i.lieu) : null,
            i.description ? h('p', { style: 'white-space:pre-line;margin:.4rem 0 0' }, i.description.replace(/https?:\/\/\S+/g, '').trim()) : null,
            i.inscription && !i.annulee ? lienExterne(i.inscription, t('ag_inscrire'), 'bouton petit') : null)))))));
    };
    dessiner();
  }

  // ---------- Inscriptions au caté et à l'aumônerie ----------
  function inscriptions() {
    vider();
    const ouvert = inscriptionsOuvertes();
    const choix = (lien, titre, detail) => L[lien] ? h('div', { class: 'bloc' }, h('h3', {}, titre), h('p', { class: 'discret', style: 'margin:.15rem 0 0' }, detail),
      ouvert ? lienExterne(L[lien], t('inscrireEnfant'), 'bouton') : null) : null;
    ajouter(app, barre('#/groupes'), h('h1', {}, t('insc_titre')),
      ouvert ? h('p', {}, modeAuto() ? t('insc_intro') : [t('insc_intro_libre'), contenus.inscriptions.fin ? ' ' + t('a_inscriptions_jusqua', { x: jourLong(contenus.inscriptions.fin) }) + '.' : '']) : h('div', { class: 'message info' }, texteFerme()),
      choix('cate', t('insc_cate'), t('insc_cate_d')), choix('college', t('insc_college'), t('insc_college_d')), choix('lycee', t('insc_lycee'), t('insc_lycee_d')),
      ouvert ? h('p', { class: 'discret', style: 'text-align:center' }, t('formEnoria')) : null,
      h('div', { class: 'bloc', style: 'margin-top:1.4rem' }, h('h3', {}, t('insc_deja')), h('a', { class: 'bouton second', href: '#/mon-enfant' }, t('a_suivre_enfant'))),
      pied());
  }

  // ---------- Installer ----------
  let invitationInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitationInstall = e; });
  function installer() {
    vider();
    const etapes = (titre, liste) => h('div', { class: 'bloc' }, h('h3', {}, titre), h('ol', { class: 'etapes' }, liste.map((x) => h('li', {}, t(x)))));
    const ios = h('div', {}, etapes(t('ins_iphone'), ['ins_i1', 'ins_i2', 'ins_i3']));
    const android = h('div', {}, etapes(t('ins_android'), ['ins_a1', 'ins_a2', 'ins_a3']));
    ajouter(app, barre(), h('h1', {}, t('ins_titre')),
      installee() ? h('div', { class: 'message ok' }, t('ins_deja')) : null,
      h('p', {}, t('ins_intro')),
      invitationInstall ? h('button', { class: 'bouton', type: 'button', onclick: async () => { invitationInstall.prompt(); await invitationInstall.userChoice; invitationInstall = null; installer(); } }, t('ins_bouton')) : null,
      estIOS() ? [ios, android] : [android, ios],
      h('a', { class: 'bouton second', href: '/affiche.html', target: '_blank' }, t('ins_affiche')),
      pied());
  }

  // ---------- Données personnelles ----------
  function donnees() {
    vider();
    ajouter(app, barre(), h('h1', {}, t('don_titre')),
      h('p', {}, t('don_p1')),
      h('h2', {}, t('don_h1')), h('p', {}, t('don_p2')), h('p', {}, t('don_p3')),
      h('h2', {}, t('don_h2')), h('p', {}, t('don_p4')),
      h('h2', {}, t('don_h3')), h('p', {}, t('don_p5')),
      h('h2', {}, t('don_h6')), h('p', {}, t('don_p8')),
      h('h2', {}, t('don_h5')), h('p', {}, t('don_p7'), ' ', t('don_p7_ref')),
      h('h2', {}, t('don_h4')), h('p', {}, t('don_p6'), identite().email ? [' ', h('a', { href: 'mailto:' + identite().email }, identite().email)] : null),
      h('p', { class: 'discret' }, t('don_formulaires')),
      pied());
  }

  // ---------- Routeur ----------
  // ---------- Mesure d'audience anonyme (statistiques de l'espace équipe, voir lib/mesures.js) ----------
  // Sans cookie ni identifiant : une ouverture par jour et par téléphone (la date est gardée sur le téléphone),
  // le nom des pages vues et les notifications touchées. Jamais rien de ce que la personne écrit ou choisit.
  const mesure = (d) => {
    try {
      const corps = JSON.stringify(d);
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/mesure', corps))) fetch('/api/mesure', { method: 'POST', body: corps, keepalive: true }).catch(() => {});
    } catch { /* jamais bloquant */ }
  };
  const appareil = () => (estIOS() ? 'iphone' : /android/i.test(navigator.userAgent) ? 'android' : /mobi/i.test(navigator.userAgent) ? 'autre' : 'ordinateur');
  const lundiDe = (j) => { const d = new Date(j + 'T12:00:00Z'); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10); };
  function mesurerJour() {
    const jour = maintenantParis().slice(0, 10);
    const dernier = stock.lire('mesureJour', '');
    if (dernier === jour) return;
    stock.ecrire('mesureJour', jour);
    mesure({ t: 'jour', m: installee() ? 'installee' : 'navigateur', p: appareil(), l: langue, s: !dernier || lundiDe(dernier) !== lundiDe(jour) });
  }
  const nomPageMesure = (page, param) => {
    const propre = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
    if (!page) return 'accueil';
    return (page === 'demande' || page === 'sacrement') && propre(param) ? propre(page) + '/' + propre(param) : propre(page) || 'accueil';
  };
  let derniereMesure = { page: '', t: 0 };
  function mesurerPage(page, param) {
    const v = nomPageMesure(page, param);
    // La même page redessinée aussitôt (contenus arrivés après coup) ne compte qu'une fois.
    if (v === derniereMesure.page && Date.now() - derniereMesure.t < 3000) return;
    derniereMesure = { page: v, t: Date.now() };
    mesure({ t: 'page', v });
  }

  function router() {
    const [chemin, requete] = (location.hash || '#/').split('?');
    const [, page, param] = chemin.split('/');
    majBarreBas(page);
    mesurerPage(page, param);
    switch (page) {
      case 'demande': return formulaireDemande(param, new URLSearchParams(requete || ''));
      case 'merci': return merci(param);
      case 'mes-demandes': return pageMesDemandes();
      case 'demarches': return demarches();
      case 'groupes': return listeGroupes(false);
      case 'mon-enfant': return suivreMonEnfant();
      case 'evenements': return agenda();
      case 'groupe': return groupe(param).then(() => { const cible = chemin.split('/')[3]; if (cible) setTimeout(() => document.getElementById(cible)?.scrollIntoView({ block: 'start' }), 800); });
      case 'services': return services();
      case 'service': return service(param);
      case 'sacrements': return sacrements();
      case 'sacrement': return sacrement(param);
      case 'agenda': return agenda();
      case 'messes': return horairesMesses();
      case 'installer': return installer();
      case 'feuille': return pageFeuille();
      case 'inscriptions': return inscriptions();
      case 'donnees': return donnees();
      case 'notifications': return pageNotifications();
      case 'sondage': return pageSondage(param);
      default: return accueil();
    }
  }
  // Après un changement de page, le lecteur d'écran (et le clavier) repart du titre de la nouvelle page.
  // La couleur du temps liturgique vaut pour toutes les pages, pas seulement l'accueil.
  try { appliquerCouleurLit(liturgie(maintenantParis().slice(0, 10))); } catch { /* couleur par défaut */ }
  window.addEventListener('hashchange', () => {
    router();
    setTimeout(() => { const titre = app.querySelector('h1'); if (titre) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); } }, 0);
  });
  // Contenus réglés par le secrétariat (inscriptions, informations) : si leur chargement dépasse 1,5 s, la page est
  // dessinée sans eux, puis redessinée dès qu'ils arrivent (audit du 3 déc. 2026).
  let contenusPrets = false;
  const premiersContenus = chargerContenus().then(() => { contenusPrets = true; });
  Promise.race([premiersContenus, new Promise((ok) => setTimeout(ok, 1500))]).then(() => {
    const avecContenus = contenusPrets;
    router();
    if (!avecContenus) premiersContenus.then(() => { if (!enTrainDeSaisir()) router(); });
  });
  // L'appli est ouverte : la pastille de l'icône (nombre de notifications non lues) repart à zéro.
  const effacerPastille = () => {
    if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(() => {});
    if ('caches' in window) caches.open('pastille').then((c) => c.put('/__pastille', new Response('0'))).catch(() => {});
  };
  effacerPastille();
  // Statistiques : ouverture du jour, et notification touchée (l'adresse porte alors ?n=…, retiré ensuite pour ne pas recompter).
  mesurerJour();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') mesurerJour(); });
  if (new URLSearchParams(location.search).has('n')) {
    const [, page, param] = (location.hash || '#/').split('?')[0].split('/');
    mesure({ t: 'notif', v: nomPageMesure(page, param) });
    try { const u = new URL(location.href); u.searchParams.delete('n'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch { /* rien */ }
  }
  // Mise à jour publiée pendant que l'appli restait ouverte en arrière-plan (fréquent sur un téléphone) :
  // au retour dans l'appli, elle se recharge d'elle-même — jamais pendant qu'on remplit un formulaire.
  let versionApp = null, rechargerDesQuePossible = false;
  const enTrainDeSaisir = () => /^#\/((demande|service|groupe|sondage)\/|mon-enfant)/.test(location.hash) || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  async function verifierVersionApp() {
    try {
      const r = await fetch('/app.js', { method: 'HEAD', cache: 'no-store' });
      const v = r.headers.get('etag') || r.headers.get('last-modified');
      if (!v) return;
      if (versionApp === null) { versionApp = v; return; }
      if (v !== versionApp) rechargerDesQuePossible = true;
    } catch { /* hors ligne */ }
    if (rechargerDesQuePossible && !enTrainDeSaisir()) location.reload();
  }
  verifierVersionApp();
  setInterval(() => { if (document.visibilityState === 'visible') verifierVersionApp(); }, 5 * 60000);
  window.addEventListener('hashchange', () => { if (rechargerDesQuePossible && !enTrainDeSaisir()) location.reload(); });
  // Une appli installée reste des jours en mémoire : au retour, après plus de 2 minutes en arrière-plan, la page
  // affichée est relue (feuille, annonces, affiches, sondages, réponses…), sauf pendant une saisie.
  let cacheeLe = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { cacheeLe = Date.now(); return; }
    effacerPastille();
    verifierVersionApp();
    if (cacheeLe && Date.now() - cacheeLe > 2 * 60000 && !enTrainDeSaisir() && !rechargerDesQuePossible) {
      reglages = null;
      chargerContenus().then(() => { if (!enTrainDeSaisir()) router(); });
    }
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then(() => {
      // Renouvelle l'abonnement aux notifications une fois par semaine.
      if (pushPossible() && (alertes().length || annoncesParoisse()) && Notification.permission === 'granted' && Date.now() - stock.lire('alertesMaj', 0) > 7 * 86400000) {
        majAbonnement(alertes()).catch(() => {});
      }
    }).catch(() => {});
  }
})();
