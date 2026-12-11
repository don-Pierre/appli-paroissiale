/* Espace équipe : prêtres, secrétariat, catéchistes (connexion avec Enoria). */
(() => {
  'use strict';
  // Identité de la paroisse (Réglages › Identité) ; en attendant, celle de config.js.
  const IDENTITE_P = { nom: (window.PAROISSE || {}).nom || '', ville: (window.PAROISSE || {}).ville || '', commune: (window.PAROISSE || {}).commune || '' };
  IDENTITE_P.eglises = [];
  IDENTITE_P.salles = [];
  const IDENTITE_PRETE = fetch('/api/contenus').then((r) => r.json()).then((c) => { for (const [k, v] of Object.entries(c.paroisse || {})) if (v) IDENTITE_P[k] = v; IDENTITE_P.nomRegle = !!c.paroisse?.nom; document.querySelectorAll('.nom-paroisse-marque').forEach((e) => { e.textContent = IDENTITE_P.nomCourt || IDENTITE_P.nom || 'Paroisse'; }); }).catch(() => { IDENTITE_P.nomRegle = true; });
  // Église d'un groupe : son nom finit par « — <nom de l'église> » (Réglages › Églises) ; sinon « Toute la paroisse ».
  const sansAccentsEq = (x) => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const egliseDuGroupe = (nom) => { const m = (nom || '').match(/\s[—–-]\s*([^—–]+)$/); const e = m && IDENTITE_P.eglises.find((x) => sansAccentsEq(x.nom) === sansAccentsEq(m[1].trim())); return e ? e.nom : 'Toute la paroisse'; };
  const sansEglise = (nom) => (egliseDuGroupe(nom) === 'Toute la paroisse' ? nom : nom.replace(/\s[—–-]\s*[^—–]+$/, ''));
  // Ancienne adresse technique : on renvoie vers l'adresse de la paroisse.
  const P0 = window.PAROISSE || {};
  if (P0.ancienneAdresse && P0.adresse && location.hostname === P0.ancienneAdresse) { location.replace(P0.adresse + location.pathname + location.search + location.hash); return; }
  const app = document.getElementById('app');
  // Accessibilité : relie chaque étiquette au champ qui la suit (les lecteurs d'écran annoncent alors le nom du champ).
  let numeroChamp = 0;
  const relierEtiquettes = () => {
    for (const l of app.querySelectorAll('label:not([for])')) {
      if (l.querySelector('input, select, textarea')) continue;
      let n = l.nextElementSibling;
      while (n && !/^(INPUT|SELECT|TEXTAREA|LABEL)$/.test(n.tagName)) n = n.nextElementSibling;
      if (!n || n.tagName === 'LABEL') continue;
      if (!n.id) n.id = 'champ-' + (++numeroChamp);
      l.htmlFor = n.id;
    }
  };
  new MutationObserver(relierEtiquettes).observe(app, { childList: true, subtree: true });
  let moi = null;
  let onglet = null;

  function h(tag, attrs, ...enfants) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const e of enfants.flat(Infinity)) if (e !== null && e !== undefined && e !== false) el.append(e.nodeType ? e : String(e));
    return el;
  }
  const ajouter = (el, ...enfants) => el.append(...enfants.flat(Infinity).filter((e) => e !== null && e !== undefined && e !== false && e !== ''));
  const remplir = (el, ...enfants) => el.replaceChildren(...enfants.flat(Infinity).filter((e) => e !== null && e !== undefined && e !== false && e !== ''));
  async function api(url, methode = 'GET', corps) {
    const r = await fetch(url, {
      method: methode,
      headers: corps ? { 'Content-Type': 'application/json' } : {},
      body: corps ? JSON.stringify(corps) : undefined,
      credentials: 'same-origin',
    });
    let d = {};
    try { d = await r.json(); } catch { /* vide */ }
    if (r.status === 401) { location.reload(); throw new Error('Session expirée'); }
    if (!r.ok) throw new Error(d.erreur || 'Erreur ' + r.status);
    return d;
  }
  const msg = (texte, type = 'erreur') => h('div', { class: 'message ' + type }, texte);
  const fDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
  const fJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  // ---------- Lecture de dates écrites en français (collées depuis un guide, un PDF, un mail ou un tableau) ----------
  // « samedi 12 décembre 10h-11h30 », « 12 et 26 septembre, 10 et 24 octobre », « 12/12 de 14h à 15h30 »,
  // « 2027-01-09 », « du 3 au 8 avril » (un seul événement sur plusieurs jours). Une date sans année : la prochaine.
  const MOIS_FR = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
  const normaliserTexte = (x) => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const deux = (n) => String(n).padStart(2, '0');
  function moisDuMot(w) {
    if (w.length < 3) return 0;
    const i = MOIS_FR.findIndex((m) => m === w || (w.length >= 3 && m.startsWith(w.replace(/\.$/, ''))));
    return i >= 0 ? i + 1 : w === 'fev' || w === 'fevr' ? 2 : w === 'juil' ? 7 : 0;
  }
  // Date sans année : celle de l'année scolaire en cours (septembre à août) ; à partir de juin, l'année scolaire qui vient.
  function anneeProbable(m) {
    const auj = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
    const a = Number(auj.slice(0, 4)), mo = Number(auj.slice(5, 7));
    const debutAnnee = mo >= 6 ? a : a - 1;
    return m >= 9 ? debutAnnee : debutAnnee + 1;
  }
  // Une ligne → { seances: [{ debut, fin, jusquau? }] } ; seances vide si rien n'est compris.
  function lireLigneDates(ligne) {
    const heures = [];
    let l = normaliserTexte(ligne).replace(/[–—]/g, '-')
      .replace(/(\d{1,2})\s*(?:h|:)\s*(\d{2})?(?::\d{2})?/g, (m, hh, mm) => { if (Number(hh) < 24 && (!mm || Number(mm) < 60)) { heures.push(deux(hh) + ':' + (mm || '00')); return ' '; } return m; });
    const jours = [];
    l = l.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, a, mo, j) => { jours.push([+a, +mo, +j]); return ' '; });
    l = l.replace(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/g, (m, j, mo, a) => { jours.push([a ? (a.length === 2 ? 2000 + Number(a) : Number(a)) : 0, +mo, +j]); return ' '; });
    const mots = l.split(/[^a-z0-9]+/).filter(Boolean);
    let attente = [];
    for (let i = 0; i < mots.length; i++) {
      const w = mots[i];
      if (/^\d{1,2}(er)?$/.test(w)) { const n = parseInt(w, 10); if (n >= 1 && n <= 31) attente.push(n); continue; }
      const mo = moisDuMot(w);
      if (mo && attente.length) {
        let an = 0;
        if (/^\d{4}$/.test(mots[i + 1] || '')) { an = Number(mots[i + 1]); i++; }
        for (const j of attente) jours.push([an, mo, j]);
        attente = [];
      }
    }
    const valides = jours.map(([a, m, j]) => { const an = a || anneeProbable(m); const iso = `${an}-${deux(m)}-${deux(j)}`; const d = new Date(iso + 'T12:00:00Z'); return d.getUTCMonth() + 1 === m && d.getUTCDate() === j ? iso : null; }).filter(Boolean);
    const [debut, fin] = heures;
    const seance = (iso, jusquau) => ({ debut: iso + 'T' + (debut || '00:00'), fin: debut && fin ? (jusquau || iso) + 'T' + fin : '', ...(jusquau ? { jusquau } : {}) });
    // « du 3 au 8 avril » : un seul événement sur plusieurs jours.
    if (/\bdu\b.*\bau\b/.test(l) && valides.length === 2 && valides[1] > valides[0]) return { seances: [seance(valides[0], valides[1])] };
    return { seances: valides.map((iso) => seance(iso)) };
  }
  function lireDates(texte) {
    const seances = [], ignorees = [];
    for (const ligne of (texte || '').split(/\n/).map((x) => x.trim()).filter(Boolean)) {
      const r = lireLigneDates(ligne);
      if (r.seances.length) seances.push(...r.seances); else ignorees.push(ligne);
    }
    const vues = new Set();
    return { seances: seances.filter((x) => !vues.has(x.debut) && vues.add(x.debut)).sort((a, b) => a.debut.localeCompare(b.debut)), ignorees };
  }
  const libelleSeance = (x) => jourLocal(x.debut) + (x.jusquau ? ' au ' + jourLocal(x.jusquau) : '') + (x.debut.slice(11, 16) !== '00:00' ? ', ' + heure(x.debut) + (x.fin ? ' – ' + heure(x.fin) : '') : ' (journée)');

  const jourLocal = (s) => { const [a, m, j] = s.slice(0, 10).split('-').map(Number); return fJour.format(new Date(Date.UTC(a, m - 1, j))); };
  const heure = (s) => s.slice(11, 16).replace(':', 'h');

  // Bouton en deux temps (évite les fenêtres de confirmation).
  function boutonSuppr(texte, action) {
    const b = h('button', { class: 'bouton second petit', type: 'button' }, texte);
    let arme = false;
    b.addEventListener('click', async () => {
      if (!arme) { arme = true; b.textContent = 'Confirmer ?'; setTimeout(() => { arme = false; b.textContent = texte; }, 4000); return; }
      b.disabled = true;
      try { await action(); } catch (e) { alerteZone(e.message); b.disabled = false; }
    });
    return b;
  }
  let zoneAlerte;
  const alerteZone = (t, type) => { if (zoneAlerte) { remplir(zoneAlerte, msg(t, type)); zoneAlerte.scrollIntoView({ block: 'nearest' }); } };

  // Envoi d'une notification par lots (limites de l'offre gratuite de Cloudflare : voir lib/diffusion.js).
  // La page demande les lots un par un, 3 à la fois, et affiche l'avancement.
  async function diffuser(d, libelle) {
    if (!d || !d.total) return { envoyes: 0, echecs: 0, total: 0 };
    let fait = 0, envoyes = 0, echecs = 0;
    const lots = [...Array(d.lots).keys()];
    const maj = () => alerteZone(`${libelle} : envoi en cours… ${Math.round((100 * fait) / d.lots)} %. Gardez cette page ouverte.`, 'ok');
    maj();
    const travailleur = async () => {
      while (lots.length) {
        const n = lots.shift();
        try { const r = await api('/api/equipe/diffusion/' + d.id, 'POST', { lot: n }); envoyes += r.envoyes; echecs += r.echecs; } catch { echecs += 1; }
        fait++; maj();
      }
    };
    await Promise.all([travailleur(), travailleur(), travailleur()]);
    return { envoyes, echecs, total: d.total };
  }
  const bilanEnvoi = (r) => r.total ? `Notification envoyée à ${r.envoyes} téléphone(s)${r.echecs ? `, ${r.echecs} échec(s)` : ''}.` : 'Aucun téléphone n\'est abonné pour l\'instant.';

  // ---------- Démarrage ----------
  let invitationInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitationInstall = e; if (moi?.connecte) afficher(); });
  const installee = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  async function demarrer() {
    try { moi = await api('/api/equipe/moi'); } catch { moi = { connecte: false }; }
    // Demandes, intentions et planning de la salle : secrétariat et prêtres, et bénévoles de l'accueil.
    if (moi.demandes === undefined) moi.demandes = !!moi.gestion;
    if (!moi.connecte) {
      app.className = 'page';
      remplir(app,
        h('div', { class: 'barre' }, h('a', { class: 'retour', href: '/' }, '‹ Appli paroissiale'), h('img', { src: '/logo.webp', alt: '', width: 64, height: 49 })),
        h('h1', {}, 'Espace équipe'),
        h('p', {}, 'Pour les prêtres, le secrétariat, les catéchistes et les responsables de groupe.'),
        moi.refuse ? msg(`Le compte ${moi.email || ''} n'a pas (ou plus) accès à l'espace équipe. Demandez au secrétariat de vous ajouter.`) : null,
        h('p', { class: 'discret' }, 'Connectez-vous avec votre compte Enoria habituel. Seules les personnes ajoutées par le secrétariat peuvent entrer. Vous restez connecté 30 jours sur cet appareil.'),
        moi.refuse ? h('a', { class: 'bouton second', href: '/auth/logout' }, 'Changer de compte') : h('a', { class: 'bouton', href: '/auth/login' }, 'Se connecter avec Enoria'));
      return;
    }
    onglet = onglet || 'aujourdhui';
    afficher();
    chargerCompteurs().catch(() => {});
    verifierVersion();
    setInterval(() => { if (document.visibilityState === 'visible') { chargerCompteurs().catch(() => {}); verifierVersion(); } }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifierVersion(); });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    // Actualisation automatique des demandes toutes les minutes.
    setInterval(() => { if (onglet === 'demandes' && document.visibilityState === 'visible' && rafraichirDemandes) rafraichirDemandes(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && onglet === 'demandes' && rafraichirDemandes) rafraichirDemandes(); });
  }

  // ---------- Cadre : menu (ordinateur), barre du bas (téléphone), pastilles de nouveautés ----------
  const IC = {
    intentions: '<path d="M12 3c-1.5 2-1.5 3.5 0 5 1.5-1.5 1.5-3 0-5z"/><path d="M8 21h8M9 21V11h6v10"/><path d="M7 11h10"/>',
    salle: '<path d="M3 21h18"/><path d="M5 21V8l7-5 7 5v13"/><path d="M10 21v-5h4v5"/>',
    aujourdhui: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    demandes: '<path d="M4 4h16v12H8l-4 4Z"/>',
    messages: '<path d="M3 6h18v12H3z"/><path d="m3 7 9 6 9-6"/>',
    groupes: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 0 5.5 2 5.5 5"/>',
    services: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 14a1.5 1.5 0 0 1 2.5-1.7L7 13"/>',
    annonces: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7"/>',
    sondages: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    stats: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
    reglages: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z"/>',
    plus: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    aide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17h.01"/>',
    alerte: '<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17h.01"/>',
    ajout: '<path d="M12 5v14M5 12h14"/>',
    inscription: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>',
    horaires: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    vacances: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    acces: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
    agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    infos: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    sacrement: '<path d="M12 3v18M7 8h10"/>',
    maison: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
    pretre: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/><path d="M12 14.5v3"/>',
    salle: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
    lien: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  };
  const icone = (n) => { const sp = h('span', { class: 'ico', 'aria-hidden': 'true' }); sp.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>`; return sp; };
  // Pages visibles selon les droits : secrétariat et prêtres (gestion), animateurs (leurs groupes), membres.
  const PAGES = () => [
    ['aujourdhui', "Aujourd'hui", null, true],
    ['demandes', 'Demandes', 'Accueil des paroissiens', moi.demandes],
    ['intentions', 'Intentions de prière', null, moi.demandes],
    ['salle', 'Planning des salles', null, moi.demandes],
    ['messages', 'Messages des parents', moi.demandes ? null : 'Accueil des paroissiens', (moi.animeGroupes || []).length > 0],
    ['groupes', 'Groupes et événements', 'Vie de la paroisse', true],
    ['services', 'Coups de main et services', null, true],
    ['annonces', 'Annonces et affiches', null, moi.gestion],
    ['sondages', 'Sondages et appels', null, moi.gestion],
    ['stats', 'Statistiques', 'Suivi', moi.gestion],
    ['reglages', 'Réglages', null, moi.gestion],
    ['aide', 'Aide', moi.gestion ? null : 'Suivi', true],
  ].filter((p) => p[3]);
  const TITRES = { aujourdhui: "Aujourd'hui", demandes: 'Demandes', intentions: 'Intentions de prière', salle: 'Planning des salles', messages: 'Messages des parents', groupes: 'Groupes et événements', services: 'Coups de main et services', annonces: 'Annonces et affiches', sondages: 'Sondages et appels', stats: 'Statistiques', reglages: 'Réglages', aide: 'Aide', plus: 'Plus' };
  // Sur téléphone : quatre pages dans la barre du bas, les autres dans « Plus ».
  // Sans « Messages » (réservé aux animateurs), la 4e place va aux coups de main et services.
  const PAGES_BAS = () => ['aujourdhui', moi.demandes ? 'demandes' : null, (moi.animeGroupes || []).length ? 'messages' : null, 'groupes', 'services'].filter(Boolean).slice(0, 4);

  // Compteurs de nouveautés (relus chaque minute) : demandes reçues, messages en attente, nouveaux volontaires.
  let compteurs = { demandes: 0, messages: 0, services: 0, intentions: 0 };
  const lundiDeLaSemaine = () => { const d = new Date(jourParis(0) + 'T12:00:00Z'); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10); };
  const vuLe = (cle) => { try { return localStorage.getItem('vu:' + cle) || ''; } catch { return ''; } };
  const marquerVu = (cle) => { try { localStorage.setItem('vu:' + cle, new Date().toISOString()); } catch { /* */ } };
  // Une seule lecture pour les pastilles et la page Aujourd'hui quand elles arrivent ensemble (moins de 2 secondes d'écart).
  let compteursEnCours = null, compteursLe = 0;
  function chargerCompteurs() {
    if (compteursEnCours && Date.now() - compteursLe < 1500) return compteursEnCours;
    compteursLe = Date.now();
    return (compteursEnCours = lireCompteurs());
  }
  async function lireCompteurs() {
    const [d, m, b] = await Promise.allSettled([
      moi.demandes ? api('/api/equipe/demandes') : null,
      (moi.animeGroupes || []).length ? api('/api/equipe/messages') : null,
      api('/api/equipe/besoins'),
    ]);
    const vu = vuLe('services');
    // Intentions arrivées depuis la dernière visite de leur page (la première fois : celles de la semaine).
    const vuI = vuLe('intentions') || lundiDeLaSemaine() + 'T00:00:00';
    compteurs = {
      demandes: d.value ? d.value.demandes.filter((x) => (x.statut === 'nouvelle' || x.attente) && x.type !== 'intention').length : 0,
      intentions: d.value ? d.value.demandes.filter((x) => x.type === 'intention' && x.date > vuI).length : 0,
      messages: m.value ? m.value.fils.filter((f) => f.attente).length : 0,
      services: b.value ? b.value.besoins.reduce((n, x) => n + x.offres.filter((o) => !vu || o.date > vu).length, 0) : 0,
    };
    majPastilles();
    return { demandes: d.value?.demandes || [], fils: m.value?.fils || [], besoins: b.value?.besoins || [] };
  }
  function majPastilles() {
    for (const [cle, n] of Object.entries(compteurs)) {
      for (const p of app.querySelectorAll('[data-pastille="' + cle + '"]')) { p.textContent = n > 99 ? '99+' : String(n); p.hidden = !n; }
    }
    const plus = (PAGES_BAS().includes('services') ? 0 : compteurs.services) + (PAGES_BAS().includes('demandes') ? 0 : compteurs.demandes) + (PAGES_BAS().includes('messages') ? 0 : compteurs.messages) + compteurs.intentions;
    for (const p of app.querySelectorAll('[data-pastille="plus"]')) { p.textContent = String(plus); p.hidden = !plus; }
    // Compteur dans l'onglet du navigateur et sur l'icône de l'espace équipe installé.
    const total = compteurs.demandes + compteurs.messages + compteurs.services;
    document.title = (total ? `(${total}) ` : '') + 'Espace équipe – ' + (IDENTITE_P.nomCourt || IDENTITE_P.nom || 'Paroisse');
    if ('setAppBadge' in navigator) (total ? navigator.setAppBadge(total) : navigator.clearAppBadge()).catch(() => {});
  }
  const pastille = (cle, douce) => h('span', { class: 'pastille' + (douce ? ' douce' : ''), 'data-pastille': cle, hidden: true });

  // Une mise à jour a été publiée pendant que la page était ouverte : on propose de recharger.
  const bandeauVersion = h('div', { class: 'bandeau-version', hidden: true }, 'Une nouvelle version de l\'espace équipe est disponible. ',
    h('button', { class: 'bouton petit', type: 'button', onclick: () => location.reload() }, 'Recharger'));
  let versionChargee = null;
  async function verifierVersion() {
    try {
      const r = await fetch('/equipe.js', { method: 'HEAD', cache: 'no-store' });
      const v = r.headers.get('etag') || r.headers.get('last-modified');
      if (!v) return;
      if (versionChargee === null) versionChargee = v;
      else if (v !== versionChargee) bandeauVersion.hidden = false;
    } catch { /* hors ligne */ }
  }
  let rubriqueReglages = null; // rubrique ouverte dans Réglages (null = sommaire)
  function aller(page, rubrique) { onglet = page; rubriqueReglages = page === 'reglages' ? rubrique || null : null; afficher(); }
  function afficher() {
    zoneAlerte = h('div', { class: 'zone-alerte' });
    const contenu = h('div', { class: 'corps-page' });
    document.body.classList.add('equipe');
    app.className = 'equipe-app';
    const prenom = (moi.nom || '').split(/\s+/)[0];
    const pages = PAGES();
    let section = null;
    const lienMenu = ([id, titre, sec]) => {
      const sep = sec && sec !== section ? h('div', { class: 'sep' }, sec) : null;
      if (sec) section = sec;
      return [sep, h('button', { type: 'button', class: onglet === id ? 'actif' : '', 'aria-current': onglet === id ? 'page' : null, onclick: () => aller(id) },
        icone(id), h('span', { class: 'libelle' }, titre), ['demandes', 'messages', 'services', 'intentions'].includes(id) ? pastille(id, ['services', 'intentions'].includes(id)) : null)];
    };
    remplir(app,
      h('aside', { class: 'menu-equipe', 'aria-label': 'Menu' },
        h('a', { class: 'marque', href: '/', title: 'Ouvrir l\'appli paroissiale' }, h('img', { src: '/logo.webp', alt: '', width: 42, height: 42 }), h('span', {}, h('b', {}, 'Espace équipe'), h('small', { class: 'nom-paroisse-marque' }, IDENTITE_P.nomCourt || IDENTITE_P.nom || 'Paroisse'))),
        pages.map(lienMenu),
        h('div', { class: 'moi' },
          h('span', { class: 'avatar' }, (prenom[0] || '?').toUpperCase()),
          h('span', { class: 'qui' }, h('b', {}, moi.nom), h('small', {}, moi.gestion ? 'Secrétariat et prêtres' : moi.accueil ? 'Accueil' : (moi.animeGroupes || []).length ? 'Animateur' : 'Équipe')),
          h('a', { href: '/auth/logout' }, 'Quitter')),
        invitationInstall && !installee() ? h('button', { class: 'installer', type: 'button', onclick: async () => { invitationInstall.prompt(); await invitationInstall.userChoice; invitationInstall = null; afficher(); } }, 'Installer sur cet ordinateur') : null),
      h('main', { class: 'contenu-equipe' },
        h('div', { class: 'entete-tel' }, h('img', { src: '/logo.webp', alt: '', width: 32, height: 32 }), h('b', {}, 'Espace équipe'), h('a', { href: '/auth/logout' }, 'Quitter')),
        onglet === 'aujourdhui' ? null : onglet === 'reglages' && rubriqueReglages ? h('button', { class: 'retour-page', type: 'button', onclick: () => aller('reglages') }, '‹ Tous les réglages') : h('button', { class: 'retour-page', type: 'button', onclick: () => aller('aujourdhui') }, '‹ Aujourd\'hui'),
        bandeauVersion,
        onglet === 'aujourdhui' ? null : h('h1', { class: 'titre-page' }, TITRES[onglet]),
        zoneAlerte, contenu),
      h('nav', { class: 'barre-bas-equipe', 'aria-label': 'Menu' },
        [...PAGES_BAS(), 'plus'].map((id) => h('button', { type: 'button', class: onglet === id || (id === 'plus' && !PAGES_BAS().includes(onglet)) ? 'actif' : '', onclick: () => aller(id) },
          icone(id), h('span', {}, id === 'aujourdhui' ? "Aujourd'hui" : id === 'messages' ? 'Messages' : id === 'groupes' ? 'Groupes' : id === 'services' ? 'Services' : TITRES[id]),
          ['demandes', 'messages', 'plus', 'services'].includes(id) ? pastille(id, id === 'services') : null))));
    majPastilles();
    rafraichirDemandes = null;
    if (onglet === 'services') { marquerVu('services'); compteurs.services = 0; majPastilles(); }
    if (onglet === 'intentions') { marquerVu('intentions'); compteurs.intentions = 0; majPastilles(); }
    ({ aujourdhui, demandes, intentions: pageIntentions, salle: pageSalle, messages, groupes, services, annonces, sondages, stats, reglages, aide, plus })[onglet](contenu);
    window.scrollTo(0, 0);
  }

  // ---------- Contacter la personne d'une demande ----------
  // Sur un téléphone : Appeler et SMS. Sur un ordinateur, un lien « tel: » ou « mailto: » ne fait souvent rien
  // (pas de téléphone, messagerie en ligne comme Gmail) : le numéro et l'adresse s'affichent, avec « Copier »
  // et « Écrire avec Gmail » (remarque de Pierre, 3 déc. 2026).
  const surTelephone = () => window.matchMedia('(pointer: coarse)').matches;
  const telLisible = (t) => /^0\d{9}$/.test(t) ? t.replace(/(\d{2})(?=\d)/g, '$1 ') : t;
  function boutonCopier(valeur, libelle) {
    return h('button', { class: 'bouton petit second', type: 'button', onclick: async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(valeur); b.textContent = 'Copié'; setTimeout(() => { b.textContent = libelle; }, 2000); }
      catch { prompt('Copiez :', valeur); }
    } }, libelle);
  }
  function blocContact(c, tel) {
    if (!tel && !c.email) return null;
    const sujet = 'Votre demande à la paroisse' + (IDENTITE_P.ville ? ' de ' + IDENTITE_P.ville : '');
    const gmail = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(c.email || '') + '&su=' + encodeURIComponent(sujet);
    const tactile = surTelephone();
    return h('div', { class: 'contact-demande' },
      tel ? h('div', { class: 'ligne-contact' },
        h('a', { class: 'coordonnee', href: 'tel:' + tel }, telLisible(tel)),
        h('div', { class: 'rangee' },
          tactile ? h('a', { class: 'bouton petit', href: 'tel:' + tel }, 'Appeler') : null,
          tactile ? h('a', { class: 'bouton petit second', href: 'sms:' + tel }, 'SMS') : null,
          boutonCopier(tel, 'Copier le numéro'))) : null,
      c.email ? h('div', { class: 'ligne-contact' },
        h('a', { class: 'coordonnee', href: 'mailto:' + c.email + '?subject=' + encodeURIComponent(sujet) }, c.email),
        h('div', { class: 'rangee' },
          h('a', { class: 'bouton petit', href: gmail, target: '_blank', rel: 'noopener' }, 'Écrire avec Gmail'),
          h('a', { class: 'bouton petit second', href: 'mailto:' + c.email + '?subject=' + encodeURIComponent(sujet) }, 'Autre messagerie'),
          boutonCopier(c.email, 'Copier l\'adresse'))) : null,
      !tactile && tel ? h('p', { class: 'discret', style: 'margin:.3rem 0 0;font-size:.82rem' }, 'Pour appeler ou envoyer un SMS, composez le numéro sur votre téléphone (ou ouvrez cette fiche depuis l\'appli Secrétariat du téléphone).') : null);
  }

  // Absences annoncées par les parents : prénom et motif (obligatoire depuis le 3 déc. 2026).
  const absent = (a) => (typeof a === 'string' ? { prenom: a, motif: '' } : a);
  const texteAbsent = (a) => { const x = absent(a); return x.prenom + (x.motif ? ' (' + x.motif + ')' : ''); };
  const listeAbsents = (l) => h('ul', { class: 'liste-absents' }, l.map((a) => { const x = absent(a); return h('li', {}, h('b', {}, x.prenom), x.motif ? ' — ' + x.motif : ''); }));

  // ---------- Carte « Prochaine séance » des animateurs (page Aujourd'hui) ----------
  // Pour chaque groupe animé : la prochaine séance, les absences annoncées, « Message aux familles » et « Annuler la séance ».
  let groupeAOuvrir = null;
  const maintenantIci = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).replace(' ', 'T');
  function blocProchainesSeances(groupes, apres) {
    const titre = h('h2', {}, 'Mes prochaines séances');
    const zone = h('section', { class: 'panneau prochaines-seances' }, titre, h('p', { class: 'vide-pro' }, 'Chargement…'));
    const maintenant = maintenantIci();
    const items = groupes.flatMap((g) => {
      const aVenir = (g.seances || []).filter((x) => (x.fin || x.debut) >= maintenant);
      // La prochaine séance des enfants et, à part, la prochaine réunion de parents.
      return [aVenir.find((x) => !x.parents), aVenir.find((x) => x.parents && !x.annulee)].filter(Boolean).map((x) => ({ g, x }));
    }).sort((a, b) => a.x.debut.localeCompare(b.x.debut));
    if (!items.length) { remplir(zone, titre, h('p', { class: 'vide-pro' }, 'Aucune séance à venir dans vos groupes.')); return zone; }
    const fL = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    const jourL = (d) => { const [a, m, j] = d.slice(0, 10).split('-').map(Number); const t = fL.format(new Date(Date.UTC(a, m - 1, j))); return t.charAt(0).toUpperCase() + t.slice(1); };
    const relatif = (d) => d.slice(0, 10) === jourParis(0) ? 'Aujourd\'hui' : d.slice(0, 10) === jourParis(1) ? 'Demain' : '';
    const changer = async (g, x, annuler) => {
      const r = await api('/api/equipe/groupes/' + g.id + '/annuler', 'POST', { seance: x.id, annuler });
      const b = r.diffusion ? await diffuser(r.diffusion, annuler ? 'Annulation' : 'Séance rétablie') : null;
      await apres();
      alerteZone((annuler ? 'Séance annulée : les familles qui suivent le groupe sont prévenues.' : 'Séance rétablie : les familles sont prévenues.') + (b ? ' ' + bilanEnvoi(b) : ''), b && b.echecs ? 'erreur' : 'ok');
    };
    // Rappel aux familles, à l'approche de la séance : un message facultatif, puis notification à ceux qui suivent le groupe.
    const fH = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
    const blocRappel = (g, x) => {
      const zone = h('div', { class: 'rappel-familles' });
      const dessiner = (ouvert) => {
        const champ = h('input', { maxlength: 160, placeholder: 'Message (facultatif) : ex. pensez à la Bible' });
        remplir(zone,
          x.rappelLe ? h('p', { class: 'discret', style: 'margin:.3rem 0' }, 'Rappel envoyé ' + fH.format(new Date(x.rappelLe)) + '.') : null,
          ouvert ? h('form', { class: 'rangee', onsubmit: async (e) => {
            e.preventDefault();
            const b = e.currentTarget.querySelector('button[type=submit]'); b.disabled = true;
            try {
              const r = await api('/api/equipe/groupes/' + g.id + '/rappel', 'POST', { seance: x.id, message: champ.value });
              const bilan = r.diffusion ? await diffuser(r.diffusion, 'Rappel') : null;
              x.rappelLe = r.rappelLe;
              dessiner(false);
              alerteZone('Rappel envoyé aux familles qui suivent le groupe.' + (bilan ? ' ' + bilanEnvoi(bilan) : ''), bilan && bilan.echecs ? 'erreur' : 'ok');
            } catch (err) { alerteZone(err.message); b.disabled = false; }
          } }, champ, h('button', { class: 'bouton petit', type: 'submit' }, 'Envoyer le rappel'))
            : h('button', { class: 'bouton petit second', type: 'button', onclick: () => { dessiner(true); zone.querySelector('input')?.focus(); } }, 'Envoyer un rappel aux familles'));
      };
      dessiner(false);
      return zone;
    };
    const carte = ({ g, x }, prenoms) => h('div', { class: 'carte-seance-pro' + (x.annulee ? ' annulee' : '') + (x.parents ? ' reunion' : '') },
      x.parents ? h('p', { class: 'etiquette-feuille en-ligne', style: 'margin:0 0 .3rem' }, 'Réunion de parents') : null,
      h('p', { class: 'groupe' }, g.nom),
      h('p', { class: 'quand' }, relatif(x.debut) ? h('span', { class: 'etiquette-feuille' }, relatif(x.debut)) : null, ' ',
        jourL(x.debut) + (x.debut.slice(11, 16) !== '00:00' ? ' · ' + heure(x.debut) + (x.fin ? ' – ' + heure(x.fin) : '') : '')),
      x.lieu || g.lieu ? h('p', { class: 'discret', style: 'margin:0' }, x.lieu || g.lieu) : null,
      x.annulee ? h('p', { class: 'message attention', style: 'margin:.5rem 0 0' }, 'Séance annulée : les familles ont été prévenues.') : null,
      x.parents ? (x.note ? h('p', { class: 'absences-seance' }, x.note) : null)
        : prenoms.length ? h('div', { class: 'absences-seance' }, h('b', {}, 'Absences annoncées (' + prenoms.length + ')'), listeAbsents(prenoms)) : h('p', { class: 'absences-seance' }, 'Aucune absence annoncée par les parents.'),
      x.annulee ? null : blocRappel(g, x),
      h('div', { class: 'actions-feuille', style: 'margin-top:.5rem' },
        h('button', { class: 'bouton petit', type: 'button', onclick: () => { groupeAOuvrir = { id: g.id, ancre: 'message' }; aller('groupes'); } }, 'Message aux familles'),
        x.annulee
          ? h('button', { class: 'bouton petit second', type: 'button', onclick: async (e) => { e.currentTarget.disabled = true; try { await changer(g, x, false); } catch (err) { alerteZone(err.message); } } }, 'Rétablir la séance')
          : boutonSuppr(x.parents ? 'Annuler la réunion' : 'Annuler la séance', () => changer(g, x, true)),
        x.parents ? null : h('button', { class: 'bouton petit second', type: 'button', onclick: () => { groupeAOuvrir = { id: g.id, ancre: 'reunion' }; aller('groupes'); } }, 'Réunion de parents')));
    Promise.all(items.map((i) => (i.x.parents ? Promise.resolve([]) : api('/api/equipe/groupes/' + i.g.id + '/absences').then((r) => (r.absences || {})[i.x.id] || []).catch(() => []))))
      .then((abs) => remplir(zone, titre, h('div', { class: 'cartes-seances' }, items.map((i, k) => carte(i, abs[k])))));
    return zone;
  }

  // ---------- Aujourd'hui : ce qui attend, en un coup d'oeil ----------
  const fAujourdhui = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
  const jourParisIso = (iso) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date(iso));
  const jourParis = (dec = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() + dec * 86400000));
  // Premiers pas d'une paroisse qui installe l'appli : les réglages à faire, dans l'ordre (étape 3 de INVENTAIRE-MODELE.md).
  // Affiché au secrétariat et aux prêtres tant que le nom de la paroisse ou ses églises ne sont pas réglés.
  function blocPremiersPas() {
    const etapes = [
      ['identite', 'Identité de la paroisse', 'Nom, ville, couleur, logo, académie des vacances scolaires.', !!IDENTITE_P.nomRegle],
      ['eglises', 'Églises', 'Au moins une église, avec son adresse.', IDENTITE_P.eglises.length > 0],
      ['clerge', 'Prêtres et diacres', 'Le curé et les autres prêtres ou diacres ; leur affectation aux groupes.', null],
      ['horaires', 'Horaires des messes, confessions et accueil', 'Une ligne par jour pour chaque église.', null],
      ['liens', 'Liens Enoria et WhatsApp', 'Formulaires de la paroisse : don, messe, baptême, mariage…', null],
      ['inscriptions', 'Inscriptions au caté et à l\'aumônerie', 'Liens des formulaires d\'inscription.', null],
      ['salles', 'Salles', 'Facultatif : les salles que les paroissiens peuvent demander.', null],
      ['acces', 'Qui a accès à l\'espace équipe', 'Ajoutez le secrétariat et les prêtres ; chacun se connecte une fois.', null],
    ];
    return h('section', { class: 'panneau premiers-pas', style: 'margin-bottom:16px' },
      h('h2', {}, 'Bienvenue : réglons votre paroisse'),
      h('div', { style: 'padding:0 16px 16px' },
        h('p', { class: 'discret', style: 'margin-top:0' }, 'L\'appli est installée. Ces réglages se font une fois, sans toucher au code ; tout reste modifiable ensuite dans Réglages.'),
        h('ol', { class: 'liste-premiers-pas' }, etapes.map(([id, titre, detail, fait]) => h('li', {},
          h('button', { type: 'button', class: 'lien-etape', onclick: () => aller('reglages', id) }, h('b', {}, titre), fait ? h('span', { class: 'statut s-traitee', style: 'margin-left:.5rem' }, 'Fait') : null),
          h('small', { class: 'discret', style: 'display:block' }, detail))))));
  }

  // Dernières données de la page, gardées en mémoire tant que l'espace équipe reste ouvert :
  // en revenant sur « Aujourd'hui », la page s'affiche aussitôt, puis se met à jour (rien n'est gardé sur l'appareil).
  let derniereAujourdhui = null;
  async function aujourdhui(zone) {
    const anime = (moi.animeGroupes || []).length > 0;
    if (derniereAujourdhui) dessinerAujourdhui(zone, derniereAujourdhui, anime);
    else {
      const prenom = (moi.nom || '').split(/\s+/)[0];
      const date = fAujourdhui.format(new Date());
      remplir(zone, h('div', { class: 'entete-page' }, h('div', {}, h('h1', { class: 'titre-page', style: 'margin:0' }, 'Bonjour ' + prenom), h('p', {}, date.charAt(0).toUpperCase() + date.slice(1)))),
        h('p', { class: 'discret' }, 'Chargement…'));
    }
    // Tout en même temps (plus de requête par groupe) : demandes, messages, volontaires, annonces, intentions, et les groupes pour un animateur.
    const [r, fe, br, it, gr] = await Promise.allSettled([chargerCompteurs(), moi.gestion ? api('/api/feuille') : null, moi.gestion ? api('/api/equipe/feuille-brouillon') : null,
      moi.demandes ? api('/api/equipe/intentions') : null, anime ? api('/api/equipe/groupes') : null]);
    await IDENTITE_PRETE;
    derniereAujourdhui = { r: r.value || {}, feuille: fe.value?.feuille || null, brouillon: br.value?.brouillon || null, semaines: it.value?.semaines || [], groupes: gr.value?.groupes || [] };
    if (onglet !== 'aujourdhui') return;
    dessinerAujourdhui(zone, derniereAujourdhui, anime);
  }

  function dessinerAujourdhui(zone, d, anime) {
    const prenom = (moi.nom || '').split(/\s+/)[0];
    const date = fAujourdhui.format(new Date());
    const redessiner = () => aujourdhui(zone);
    const { demandes: dem = [], fils = [], besoins = [] } = d.r;
    const brouillon = d.brouillon;
    // La feuille attend un geste de cette personne : la valider (un autre l'a déposée), ou la corriger (elle l'a déposée).
    const feuilleAFaire = brouillon && (brouillon.deMoi ? brouillon.statut === 'a_corriger' : brouillon.statut === 'a_valider');
    const feuilleRecente = d.feuille && (Date.now() - Date.parse(d.feuille.le)) < 6 * 86400000;

    const nouvelles = dem.filter((x) => (x.statut === 'nouvelle' || x.attente) && x.type !== 'intention');
    const confiees = dem.filter((x) => x.confieA === moi.email && x.statut !== 'traitee' && x.type !== 'intention');
    const retard = nouvelles.filter((x) => joursAttente(x) >= 3);
    const attente = fils.filter((x) => x.attente);
    const vu = vuLe('services');
    const volontaires = besoins.flatMap((b) => b.offres.filter((o) => !vu || o.date > vu).map((o) => ({ ...o, titre: b.titre })));
    const intentionsSemaine = dem.filter((x) => x.type === 'intention' && x.date >= lundiDeLaSemaine() + 'T00:00:00');
    const vuI = vuLe('intentions'), intentionsNeuves = vuI ? intentionsSemaine.filter((x) => x.date > vuI).length : intentionsSemaine.length;
    const semainePasse = d.semaines.find((x) => x.terminee && x.nombre);

    // Compteurs : une ligne de petites cases, chacune ouvre sa page.
    const compteur = (titre, valeur, page, classe = '', detail = '') => h('button', { type: 'button', class: 'compteur-mini ' + classe, title: detail || null, onclick: () => aller(page) }, h('b', {}, String(valeur)), h('span', {}, titre));
    const compteurs_ = [
      moi.demandes ? compteur('à traiter', nouvelles.length, 'demandes', nouvelles.length ? 'alerte' : '', retard.length ? retard.length + ' en attente depuis plus de 3 jours' : '') : null,
      moi.gestion && confiees.length ? compteur('confiées à moi', confiees.length, 'demandes', 'alerte') : null,
      anime ? compteur('messages des parents', attente.length, 'messages', attente.length ? 'alerte' : '') : null,
      moi.demandes ? compteur('intentions cette semaine', intentionsSemaine.length, 'intentions', intentionsNeuves ? 'attention' : '') : null,
      compteur('nouveaux volontaires', volontaires.length, 'services', volontaires.length ? 'attention' : ''),
    ].filter(Boolean);

    // À faire : tout ce qui attend un geste, avec son action, du plus pressé au moins pressé.
    const ligne = (etiquette, classeEtiquette, titre, detail, quand, action, retardee) => h('li', {}, h('button', { type: 'button', onclick: action },
      h('span', { class: 'type-demande ' + classeEtiquette }, etiquette), h('span', { class: 'quoi' }, h('b', {}, titre), detail ? h('small', {}, detail) : null),
      quand ? h('span', { class: 'quand' + (retardee ? ' retard' : '') }, quand) : null));
    const ouvrirDemande = (x) => () => { choisie = x.id; filtre = 'a_traiter'; aller('demandes'); };
    const demandesAFaire = [...new Map([...confiees, ...nouvelles.sort((a, b) => enAttente(b) - enAttente(a) || a.date.localeCompare(b.date))].map((x) => [x.id, x])).values()];
    const aFaire = [
      ...demandesAFaire.slice(0, 8).map((x) => ligne(x.confieA === moi.email ? 'Confiée à moi' : x.attente ? 'Réponse reçue' : LIBELLES[x.type] || x.type, 't-' + x.type, x.qui, x.resume || '',
        enAttente(x) ? 'depuis ' + joursAttente(x) + ' jours' : depuis(x.date), ouvrirDemande(x), !!enAttente(x))),
      ...attente.slice(0, 4).map((x) => ligne('Message de parent', 't-contact', 'Parent de ' + (x.prenom || '?'), x.groupeNom + ' — ' + (x.extrait || ''), x.maj ? depuis(x.maj) : '', () => aller('messages'))),
      volontaires.length ? ligne('Volontaires', 't-idee', volontaires.length + ' nouveau' + (volontaires.length > 1 ? 'x' : '') + ' volontaire' + (volontaires.length > 1 ? 's' : ''), [...new Set(volontaires.map((v) => v.titre))].join(' · '), '', () => aller('services')) : null,
      moi.gestion && !brouillon && !feuilleRecente ? ligne('Annonces', 't-contact', 'Annonces de la semaine pas encore publiées', d.feuille ? 'En ligne : ' + d.feuille.titre : 'Rien en ligne pour l\'instant', '', () => { sousOngletAnnonces = 'feuille'; aller('annonces'); }) : null,
      moi.demandes && intentionsNeuves ? ligne('Intentions', 't-intention', intentionsNeuves + ' nouvelle' + (intentionsNeuves > 1 ? 's' : '') + ' intention' + (intentionsNeuves > 1 ? 's' : '') + ' de prière', 'cette semaine', '', () => aller('intentions')) : null,
    ].filter(Boolean);
    const plusDeDemandes = demandesAFaire.length > 8 ? demandesAFaire.length - 8 : 0;

    const raccourci = (texte, action, ico) => h('button', { type: 'button', onclick: action }, ico ? icone(ico) : null, h('span', {}, texte));
    verifierAbonnementEquipe();
    remplir(zone,
      h('div', { class: 'entete-page' }, h('div', {}, h('h1', { class: 'titre-page', style: 'margin:0' }, 'Bonjour ' + prenom), h('p', {}, date.charAt(0).toUpperCase() + date.slice(1)))),
      moi.gestion && (!IDENTITE_P.nomRegle || !IDENTITE_P.eglises.length) ? blocPremiersPas() : null,
      bandeauNotifications(redessiner),
      compteurs_.length ? h('div', { class: 'compteurs-mini' }, compteurs_) : null,
      anime ? blocProchainesSeances(d.groupes.filter((g) => (moi.animeGroupes || []).includes(g.id)), redessiner) : null,
      feuilleAFaire ? h('section', { class: 'panneau', style: 'margin-bottom:16px' }, h('h2', {}, brouillon.deMoi ? 'Annonces de la semaine à corriger' : 'Annonces de la semaine à valider'),
        h('div', { style: 'padding:0 16px 16px' }, blocFeuilleAValider(brouillon, redessiner))) : null,
      moi.demandes || anime ? h('section', { class: 'panneau', style: 'margin-bottom:16px' },
        h('h2', {}, 'À faire', moi.demandes ? h('button', { class: 'lien-titre', type: 'button', onclick: () => aller('demandes') }, 'Toutes les demandes ›') : null),
        aFaire.length ? h('ul', { class: 'liste-pro' }, aFaire) : h('p', { class: 'vide-pro' }, 'Rien en attente. Tout est à jour.'),
        plusDeDemandes ? h('p', { class: 'discret', style: 'margin:0 16px 12px' }, 'Et ' + plusDeDemandes + ' autre' + (plusDeDemandes > 1 ? 's' : '') + ' demande' + (plusDeDemandes > 1 ? 's' : '') + ' dans « Demandes ».') : null) : null,
      moi.demandes && semainePasse ? h('a', { class: 'ligne-pdf-intentions', href: '/api/equipe/intentions/pdf?semaine=' + semainePasse.lundi, 'data-pdf': 'Intentions de prière · semaine du ' + jourLocal(semainePasse.lundi) },
        icone('intentions'), h('span', {}, h('b', {}, 'Intentions de la semaine du ' + jourLocal(semainePasse.lundi)), h('small', {}, semainePasse.nombre + ' intention' + (semainePasse.nombre > 1 ? 's' : '') + ' · voir le PDF')), h('span', { class: 'fleche' }, '›')) : null,
      moi.gestion ? h('div', { class: 'raccourcis-mini', role: 'group', 'aria-label': 'Raccourcis' },
        raccourci('Annonces', () => { sousOngletAnnonces = 'feuille'; aller('annonces'); }, 'annonces'),
        raccourci('Affiche', () => { sousOngletAnnonces = 'affiches'; aller('annonces'); }, 'annonces'),
        raccourci('Annonce urgente', () => { sousOngletAnnonces = 'urgente'; aller('annonces'); }, 'alerte'),
        raccourci('Salles', () => aller('salle'), 'salle'),
        raccourci('Coup de main', () => { sousOngletServices = 'poste'; aller('services'); }, 'ajout'),
        raccourci('Sondage, appel', () => aller('sondages'), 'sondages'),
        raccourci('Inscriptions', () => aller('reglages', 'inscriptions'), 'inscription')) : null,
      // Notifications de cet appareil : repliées (le bandeau du haut prévient tant qu'elles ne sont pas activées).
      h('details', { class: 'panneau notifs-appareil' }, h('summary', {}, 'Notifications sur cet appareil'),
        h('div', { style: 'padding:0 16px 16px' }, pushPossible() ? h('div', { class: 'rangee' }, boutonAlerte(), alerteActive() && Notification.permission === 'granted' ? boutonEssaiEquipe() : null) : h('p', { class: 'discret', style: 'margin:0' }, 'Cet appareil ne permet pas les notifications.'),
          moi.demandes ? choixNotifs() : null)));
  }

  // Le PDF des intentions de la semaine écoulée, prêt dès le lundi.
  function blocIntentionsSemaine() {
    const zone = h('section', { class: 'panneau', hidden: true });
    api('/api/equipe/intentions').then(({ semaines }) => {
      const w = semaines.find((x) => x.terminee);
      if (!w || !w.nombre) return;
      remplir(zone, h('h2', {}, 'Intentions de prière'), h('div', { style: 'padding:0 16px 16px' },
        h('p', { style: 'margin:0 0 .6rem' }, 'Semaine du ' + jourLocal(w.lundi) + ' : ' + w.nombre + ' intention' + (w.nombre > 1 ? 's' : '') + '.'),
        h('a', { class: 'bouton petit', href: '/api/equipe/intentions/pdf?semaine=' + w.lundi, 'data-pdf': 'Intentions de prière · semaine du ' + jourLocal(w.lundi) }, 'Voir le PDF')));
      zone.hidden = false;
    }).catch(() => {});
    return zone;
  }

  // Ce que la personne veut recevoir : toutes les nouvelles demandes, ou seulement celles qui lui sont confiées.
  function choixNotifs() {
    const val = moi.prefs?.notifs || 'toutes';
    const option = (v, texte) => h('label', { class: 'case', style: 'margin-top:.6rem' }, h('input', { type: 'radio', name: 'prefNotifs', value: v, checked: val === v, onchange: async () => {
      try { const r = await api('/api/equipe/prefs', 'PUT', { notifs: v }); moi.prefs = r.prefs; alerteZone(v === 'confiees' ? 'Vous ne serez prévenu que des demandes qui vous sont confiées.' : 'Vous serez prévenu de chaque nouvelle demande.', 'ok'); } catch (err) { alerteZone(err.message); }
    } }), texte);
    const caseIntentions = h('label', { class: 'case', style: 'margin-top:.9rem' }, h('input', { type: 'checkbox', checked: moi.prefs?.intentions === false ? null : true, onchange: async (e) => {
      const oui = e.currentTarget.checked;
      try { const r = await api('/api/equipe/prefs', 'PUT', { intentions: oui }); moi.prefs = r.prefs; alerteZone(oui ? 'Vous serez prévenu de chaque intention de prière.' : 'Vous ne serez plus prévenu des intentions de prière.', 'ok'); } catch (err) { alerteZone(err.message); }
    } }), 'Être prévenu aussi de chaque intention de prière');
    return h('div', { style: 'margin-top:.6rem' }, h('p', { class: 'discret', style: 'margin:0' }, 'Je veux être prévenu :'),
      option('toutes', 'de chaque nouvelle demande, et des réponses des personnes'), option('confiees', 'seulement des demandes qui me sont confiées'), caseIntentions,
      h('p', { class: 'discret', style: 'margin:.7rem 0 0' }, 'Vous êtes aussi prévenu : des demandes qui vous sont confiées, des nouveaux volontaires' + (moi.gestion ? ', des annonces de la semaine à valider ou à corriger' : '') + ((moi.animeGroupes || []).length ? ', des messages des parents et des absences annoncées dans vos groupes' : '') + '.'));
  }

  // ---------- Aide : une fiche courte par page, selon les droits de la personne ----------
  function aide(zone) {
    const fiche = (page, titre, lignes) => h('section', { class: 'panneau fiche-aide' },
      h('h2', {}, titre, page ? h('button', { class: 'lien-titre', type: 'button', onclick: () => aller(page) }, 'Ouvrir ›') : null),
      h('ul', {}, lignes.map((l) => h('li', {}, l))));
    const anime = (moi.animeGroupes || []).length > 0;
    remplir(zone,
      h('p', { class: 'sous-titre-page' }, 'L\'essentiel de chaque page. Un doute, un bouton qui manque ? Rechargez la page (Cmd + Maj + R sur Mac, Ctrl + Maj + R sur PC) ; sur téléphone, fermez l\'appli puis rouvrez-la.'),
      h('div', { class: 'grille-aide' },
        fiche('aujourdhui', "Aujourd'hui", ['Ce qui attend : demandes, messages, nouveaux volontaires, annonces de la semaine.', 'Un clic sur un compteur ouvre la page concernée.', '« Être prévenu » : une notification sur cet appareil à chaque nouveauté.']),
        moi.demandes ? fiche('demandes', 'Demandes', ['Un clic sur une ligne ouvre la fiche à droite : Appeler, SMS, E-mail.', 'Statut Reçue, En cours, Traitée : la personne le voit sur son téléphone.', '« Réponse à la personne » : elle la lit dans l\'appli, et reçoit une notification si son téléphone les accepte.', '« Note interne » : jamais visible par la personne.', '« Intentions de prière » : la liste de la semaine à copier, imprimer ou partager en PDF.', '« Planning de la salle » : réservations, avec celles prises par téléphone.']) : null,
        moi.demandes ? fiche('intentions', 'Intentions de prière', ['Les intentions confiées depuis l\'appli, semaine par semaine (du lundi au dimanche).', '« Copier la liste », « Imprimer » ou le PDF de la semaine, prêt dès le lundi, à partager avec les personnes chargées de prier.', 'Une intention ne se confie à personne : elle rejoint simplement le PDF de la semaine.']) : null,
        moi.demandes ? fiche('salle', 'Planning des salles', ['Toutes les réservations à venir, y compris celles prises par téléphone : « Ajouter une réservation ».', 'Une demande de salle reçue dans l\'appli se réserve d\'un clic depuis sa fiche (page Demandes).', 'Les paroissiens voient seulement si une date est prise (les heures), jamais pour qui.']) : null,
        anime ? fiche('messages', 'Messages des parents', ['Les parents écrivent aux animateurs de leur groupe, sans laisser de coordonnées.', 'Répondez ici : la réponse arrive dans leur appli.']) : null,
        fiche('groupes', 'Groupes et événements', ['Un clic sur un groupe pour l\'ouvrir : animateurs, annonces aux familles, absences, dates.', '« Changer la date », « Annuler la séance » (les familles sont prévenues), « Dernier jour » pour un événement sur plusieurs jours.', 'Événement : cochez les groupes concernés, puis « Prévenir les familles ».', 'Jamais de photos d\'enfants dans les annonces.']),
        fiche('services', 'Coups de main et services', ['Coup de main ponctuel (une date, un nombre de personnes) ou service à pourvoir (durée, mission).', 'Les volontaires laissent nom et téléphone : « Copier la liste pour le responsable ».']),
        moi.gestion ? fiche('annonces', 'Annonces et affiches', ['Chaque semaine : choisir le PDF, vérifier le titre, puis « Envoyer aux prêtres pour validation ».', 'Les prêtres sont prévenus sur leur téléphone. Sur « Aujourd\'hui », ils voient le PDF, puis « Valider et publier » ou « Demander une correction » avec un commentaire.', 'Correction demandée : vous êtes prévenue ; déposez la version corrigée, elle remplace la précédente.', '« Publier directement » : quand les annonces sont déjà validées.', 'Onglet « Affiches » : une image (ou un PDF) montrée en grand sur l\'accueil jusqu\'à la date choisie, puis effacée toute seule.', 'Annonce urgente : seulement pour une vraie urgence (24 h en haut de l\'accueil).']) : null,
        moi.gestion ? fiche('sondages', 'Sondages et appels', ['Sondage anonyme : questions, durée, résultats publiés 24 h si on le souhaite.', 'Appel : une campagne mise en avant sur l\'accueil (ex. recherche de catéchistes).']) : null,
        moi.gestion ? fiche('reglages', 'Réglages', ['Inscriptions au caté : automatiques, ouvertes ou fermées, liens Enoria.', 'Information du moment sur les fiches des sacrements.', 'Horaires des messes, confessions, accueil.', 'Accès : secrétariat et prêtres, membres de l\'équipe. Après un ajout, la personne se connecte une fois.']) : null,
        fiche(null, 'Les règles à garder en tête', ['Les demandes restent au secrétariat et aux prêtres.', 'Les messages des parents vont seulement aux animateurs du groupe.', 'Tout s\'efface : demandes après 6 mois, messages après 3 mois, absences dès la fin de la séance.'])));
  }

  // Téléphone : les pages qui ne tiennent pas dans la barre du bas.
  function plus(zone) {
    remplir(zone, h('div', { class: 'panneau liste-plus' }, PAGES().filter(([id]) => !PAGES_BAS().includes(id)).map(([id, titre]) =>
      h('button', { type: 'button', onclick: () => aller(id) }, icone(id), h('span', { class: 'libelle' }, titre), ['demandes', 'messages', 'services', 'intentions'].includes(id) ? pastille(id, ['services', 'intentions'].includes(id)) : null, h('span', { class: 'fleche' }, '›')))));
    majPastilles();
  }

  // ---------- Alerte « nouvelle demande » sur cet appareil ----------
  const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const versOctets = (b64) => { const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
  const alerteActive = () => { try { return localStorage.getItem('alerteEquipe') === '1'; } catch { return false; } };
  async function basculerAlerte(activer) {
    const reg = await navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
    let sub = await reg.pushManager.getSubscription();
    if (activer) {
      if (await Notification.requestPermission() !== 'granted') throw new Error('Les notifications sont bloquées pour ce site dans le navigateur. Autorisez-les puis réessayez.');
      if (!sub) {
        const { cle } = await api('/api/push/cle');
        if (!cle) throw new Error('Les notifications ne sont pas encore activées sur le serveur (relancer publier.sh).');
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versOctets(cle) });
      }
    }
    if (sub) await api('/api/equipe/alertes', 'POST', { abonnement: sub.toJSON(), actif: activer });
    try { localStorage.setItem('alerteEquipe', activer ? '1' : '0'); } catch { /* */ }
  }
  // iPhone : les notifications n'existent que dans l'espace équipe installé sur l'écran d'accueil.
  const estIOSEq = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installeeEq = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const notifsActivesIci = () => pushPossible() && alerteActive() && Notification.permission === 'granted';
  // Une fois par jour, l'appareil abonné redit au serveur qu'il veut être prévenu (abonnement perdu ou renouvelé par le téléphone).
  async function verifierAbonnementEquipe() {
    if (!notifsActivesIci()) return;
    try {
      const jour = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem('alerteVerifiee') === jour) return;
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (!sub) { localStorage.setItem('alerteEquipe', '0'); return; }
      await api('/api/equipe/alertes', 'POST', { abonnement: sub.toJSON(), actif: true });
      localStorage.setItem('alerteVerifiee', jour);
    } catch { /* on réessaiera */ }
  }
  // Bandeau en haut de « Aujourd'hui » tant que cet appareil n'est pas prévenu.
  function bandeauNotifications(redessiner) {
    if (notifsActivesIci()) return null;
    if (!pushPossible() && estIOSEq() && !installeeEq()) return h('section', { class: 'panneau bandeau-notifs' },
      h('h2', {}, 'Être prévenu sur cet iPhone'),
      h('p', {}, 'Sur iPhone, les notifications ne marchent que si l\'espace équipe est installé sur l\'écran d\'accueil :'),
      h('ol', {}, h('li', {}, 'dans Safari, touchez le bouton Partager (le carré avec une flèche) ;'), h('li', {}, 'choisissez « Sur l\'écran d\'accueil », puis « Ajouter » ;'), h('li', {}, 'ouvrez l\'espace équipe depuis cette nouvelle icône et touchez « Activer les notifications ».')));
    if (!pushPossible()) return null;
    if (Notification.permission === 'denied') return h('section', { class: 'panneau bandeau-notifs' }, h('h2', {}, 'Notifications bloquées sur cet appareil'),
      h('p', { style: 'margin-bottom:0' }, 'Autorisez les notifications pour ce site dans les réglages du navigateur ou du téléphone (sur iPhone : Réglages › Notifications › Espace équipe), puis rechargez la page.'));
    return h('section', { class: 'panneau bandeau-notifs' }, h('h2', {}, 'Vous n\'êtes pas prévenu sur cet appareil'),
      h('p', {}, 'Activez les notifications pour savoir tout de suite qu\'une demande, une intention de prière, une réponse, un message de parent ou un volontaire est arrivé.'),
      h('button', { class: 'bouton soleil-btn', type: 'button', onclick: async (e) => {
        e.currentTarget.disabled = true;
        try { await basculerAlerte(true); alerteZone('C\'est activé : cet appareil sera prévenu. Touchez « Notification d\'essai » pour vérifier.', 'ok'); } catch (err) { alerteZone(err.message); }
        redessiner();
      } }, 'Activer les notifications'));
  }
  // La même alerte sert au secrétariat (nouvelles demandes) et aux animateurs (messages des parents de leurs groupes).
  const quoiAlerte = () => moi.demandes && (moi.animeGroupes || []).length ? 'nouvelles demandes et nouveaux messages' : moi.demandes ? 'nouvelles demandes' : 'nouveaux messages des parents';
  function boutonAlerte() {
    if (!pushPossible()) return null;
    const actif = alerteActive() && Notification.permission === 'granted';
    return h('button', {
      class: 'bouton petit' + (actif ? ' second' : ' soleil-btn'), type: 'button',
      title: actif ? 'Vous recevez une notification sur cet appareil à chaque nouvelle demande.' : 'Recevoir une notification sur cet appareil à chaque nouvelle demande.',
      onclick: async (e) => { e.currentTarget.disabled = true; try { await basculerAlerte(!actif); alerteZone(actif ? 'Notifications coupées sur cet appareil.' : 'C\'est activé : une notification arrivera sur cet appareil à chaque nouvelle demande.', 'ok'); } catch (err) { alerteZone(err.message); } afficher(); },
    }, actif ? 'Notifications activées' : 'Être prévenu des ' + quoiAlerte());
  }
  // Notification d'essai : seulement cet appareil.
  const boutonEssaiEquipe = () => h('button', { class: 'bouton petit second', type: 'button', onclick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true;
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (!sub) throw new Error('cet appareil n\'est pas abonné. Coupez puis réactivez les notifications.');
      await api('/api/push/essai', 'POST', { endpoint: sub.endpoint, langue: 'fr', equipe: true });
      alerteZone('Notification d\'essai envoyée : elle doit arriver dans quelques secondes. Rien ne vient ? Vérifiez dans les réglages de l\'appareil que les notifications sont autorisées (sur iPhone : Réglages › Notifications › Bannières).', 'ok');
    } catch (err) { alerteZone('La notification d\'essai n\'a pas pu partir : ' + err.message); }
    setTimeout(() => { b.disabled = false; }, 60000);
  } }, 'Notification d\'essai');

  // ---------- Demandes ----------
  const STATUTS = { nouvelle: ['Reçue', ''], en_cours: ['En cours', 'gris'], traitee: ['Traitée', 'ok'] };
  const LIBELLES = { rdv: 'Rendez-vous', benediction: 'Bénédiction', intention: 'Intention', contact: 'Message', malades: 'Visite à un malade', salle: 'Demande de salle', idee: 'Idée' };
  const CHAMPS = { pour: 'Pour', theme: 'Thème', idee: 'Idée', contact: 'Pour le recontacter', evenement: 'Événement', salle: 'Salle souhaitée', date: 'Date souhaitée', date2: 'Autre date possible', debut: 'De', fin: 'À', personnes: 'Nombre de personnes', personne: 'Pour qui', lieu: 'Où', motif: 'Motif', dispos: 'Disponibilités', nom: 'Nom', prenom: 'Prénom', telephone: 'Téléphone', email: 'E-mail', pretre: 'Prêtre souhaité', adresse: 'Adresse', objet: 'Objet', intention: 'Intention', message: 'Message' };
  // Réponses types : un libellé court sur le bouton, le texte complet (modifiable) dans la réponse.
  const MODELES = [
    ['Accusé de réception', 'Nous avons bien reçu votre demande, nous vous appelons très vite.'],
    ['Rendez-vous fixé', 'Rendez-vous fixé le … à …h avec don …, au presbytère (adresse).'],
    ['Passage d\'un prêtre', 'Un prêtre passera chez vous le … vers …h.'],
    ['Salle disponible', 'La salle est disponible à la date demandée. Merci de passer au secrétariat pour la convention et l\'offrande demandée.'],
    ['Salle indisponible', 'La salle n\'est malheureusement pas disponible à cette date. Pouvez-vous proposer une autre date ?'],
  ];
  const REPONSES_ANIMATEURS = [
    ['Merci de nous avoir prévenus', 'Merci de nous avoir prévenus, c\'est bien noté.'],
    ['Bien noté', 'Bien noté, merci !'],
    ['À la fin de la séance', 'Nous en parlons ensemble à la fin de la prochaine séance.'],
  ];
  // Pastilles de réponses types qui remplissent une zone de texte (curseur placé sur le premier « … »).
  const pastillesReponses = (modeles, zone) => h('div', { class: 'pastilles', style: 'margin:.4rem 0' }, modeles.map(([libelle, texte]) => h('button', {
    type: 'button', title: texte,
    onclick: () => { zone.value = texte; zone.focus(); const i = texte.indexOf('…'); if (i >= 0) zone.setSelectionRange(i, i + 1); },
  }, libelle)));
  let filtre = 'a_traiter', filtreType = '', recherche = '', choisie = null, rafraichirDemandes = null;
  const depuis = (iso) => {
    const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (min < 60) return `il y a ${Math.max(1, min)} min`;
    if (min < 24 * 60) return `il y a ${Math.round(min / 60)} h`;
    return fDate.format(new Date(iso)).replace(/ \d\d:\d\d$/, '');
  };

  // Changements faits ici depuis moins de 90 s : la liste du serveur peut avoir jusqu'à une minute de retard,
  // on ne la laisse pas défaire à l'écran ce qu'Alexandra vient de faire.
  const recents = new Map();
  const joursAttente = (d) => Math.floor((Date.now() - Date.parse(d.date)) / 86400000);
  const enAttente = (d) => (d.statut === 'nouvelle' && joursAttente(d) >= 3 ? 1 : 0);
  const RETARD = 90 * 1000;

  async function demandes(zone) {
    const liste = h('div', { class: 'liste-demandes' }, h('p', { class: 'discret' }, 'Chargement…'));
    const fiche = h('section', { class: 'fiche', 'aria-live': 'polite' });
    const bureau = h('div', { class: 'bureau' + (choisie ? ' avec-fiche' : '') }, liste, fiche);
    const zoneIntentions = h('div');
    const boutonIntentions = h('button', { class: 'bouton second', type: 'button', onclick: () => ouvrirIntentions() }, 'Intentions de prière');
    const boutonPlanning = h('button', { class: 'bouton second', type: 'button', onclick: () => planningSalle(zoneIntentions) }, 'Planning des salles');
    remplir(zone, h('div', { class: 'entete-page' }, h('p', { class: 'sous-titre-page', style: 'margin:0' }, 'Les demandes envoyées depuis l\'appli, actualisées chaque minute. Elles s\'effacent 6 mois après leur arrivée.'), h('div', { class: 'rangee' }, boutonPlanning, boutonIntentions)), zoneIntentions, bureau);
    let toutes = [];

    const dessinerListe = () => {
      const q = recherche.trim().toLowerCase();
      // Les intentions ne se « traitent » pas une par une : elles vont au PDF de la semaine.
      const aTraiter = toutes.filter((d) => d.statut !== 'traitee' && d.type !== 'intention');
      const visibles = toutes.filter((d) =>
        (filtre === 'toutes' || (filtre === 'a_moi' ? d.confieA === moi.email && d.statut !== 'traitee' : filtre === 'a_traiter' ? d.statut !== 'traitee' && d.type !== 'intention' : d.statut === filtre))
        && (!filtreType || d.type === filtreType)
        && (!q || `${d.qui} ${d.resume} ${LIBELLES[d.type]}`.toLowerCase().includes(q)))
        // Relance douce : une demande encore « Reçue » depuis plus de 3 jours remonte en haut de la liste.
        .sort((a, b) => enAttente(b) - enAttente(a));
      const chip = (id, texte) => h('button', { type: 'button', class: filtre === id ? 'actif' : '', onclick: () => { filtre = id; dessinerListe(); } }, texte);
      const champRecherche = h('input', { type: 'search', placeholder: 'Rechercher un nom, un motif…', value: recherche, 'aria-label': 'Rechercher', oninput: (e) => { recherche = e.target.value; const pos = e.target.selectionStart; dessinerListe(); const nv = liste.querySelector('input[type=search]'); nv.focus(); nv.setSelectionRange(pos, pos); } });
      const STATUT_TABLE = { nouvelle: ['Reçue', 's-recue'], en_cours: ['En cours', 's-cours'], traitee: ['Traitée', 's-traitee'] };
      const choisir = (d) => { choisie = d.id; bureau.classList.add('avec-fiche'); dessinerListe(); ouvrir(d.id); };
      remplir(liste,
        h('div', { class: 'filtres' },
          h('div', { class: 'segments', role: 'group', 'aria-label': 'Afficher' }, chip('a_traiter', `À traiter (${aTraiter.length})`), chip('a_moi', `À moi (${aTraiter.filter((d) => d.confieA === moi.email).length})`), chip('en_cours', 'En cours'), chip('traitee', 'Traitées'), chip('toutes', `Toutes (${toutes.length})`)),
          champRecherche,
          h('select', { 'aria-label': 'Type de demande', onchange: (e) => { filtreType = e.target.value; dessinerListe(); } },
            h('option', { value: '' }, 'Tous les types'), Object.entries(LIBELLES).map(([k, v]) => h('option', { value: k, selected: filtreType === k }, v)))),
        visibles.length ? h('div', { class: 'panneau tableau-pro' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Type'), h('th', {}, 'Personne et objet'), h('th', { class: 'col-date' }, 'Reçue'), h('th', {}, 'Statut'))),
          h('tbody', {}, visibles.map((d) => {
            const [lib, cl] = STATUT_TABLE[d.statut] || STATUT_TABLE.nouvelle;
            return h('tr', { class: 'ligne' + (choisie === d.id ? ' choisie' : '') + (d.statut === 'nouvelle' || d.attente ? ' neuve' : ''), tabindex: 0, 'aria-label': (LIBELLES[d.type] || d.type) + ' de ' + d.qui,
              onclick: () => choisir(d), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(d); } } },
              h('td', {}, h('span', { class: 'type-demande t-' + d.type }, LIBELLES[d.type] || d.type)),
              h('td', { class: 'cellule-personne' }, h('span', { class: 'nom' }, d.qui), h('span', { class: 'objet' }, d.attente ? h('b', { class: 'nouveau-message' }, 'Nouveau message · ') : null, d.confieNom ? h('b', { class: 'confie' }, '→ ' + d.confieNom + ' · ') : null, (d.resume || '') + (d.repondu && !d.attente ? ' · répondu' : ''))),
              h('td', { class: 'col-date' }, h('span', { class: enAttente(d) ? 'retard' : 'date' }, enAttente(d) ? 'depuis ' + joursAttente(d) + ' j' : depuis(d.date))),
              h('td', {}, h('span', { class: 'statut ' + cl }, lib), d.suiviPar && d.statut !== 'nouvelle' ? h('small', { class: 'suivi-par', title: 'Dernière action' }, d.suiviPar) : null));
          }))))
          : h('p', { class: 'panneau vide-pro' }, filtre === 'a_traiter' && !q && !filtreType ? 'Rien à traiter.' : 'Aucune demande ne correspond.'));
      // Compteur dans l'onglet du navigateur et sur l'icône de l'appli installée.
      compteurs.demandes = toutes.filter((d) => (d.statut === 'nouvelle' || d.attente) && d.type !== 'intention').length; majPastilles();
      const lundiCourant = (() => { const j = jourParis(0); const d = new Date(j + 'T12:00:00Z'); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10); })();
      const nI = toutes.filter((d) => d.type === 'intention' && jourParisIso(d.date) >= lundiCourant).length;
      boutonIntentions.textContent = 'Intentions de prière' + (nI ? ` (${nI})` : '');
    };

    async function ouvrir(id) {
      remplir(fiche, h('p', { class: 'discret' }, 'Chargement…'));
      let demande;
      try { ({ demande } = await api('/api/equipe/demandes/' + id)); } catch (e) { remplir(fiche, msg(e.message)); return; }
      const c = demande.champs;
      const tel = c.telephone ? c.telephone.replace(/[^\d+]/g, '') : '';
      // Échange avec la personne : elle peut répondre aux messages du secrétariat (3 déc. 2026).
      const echanges = demande.echanges && demande.echanges.length ? demande.echanges : demande.reponse ? [{ de: 'secretariat', texte: demande.reponse, le: demande.suivi?.le || demande.date }] : [];
      const reponse = h('textarea', { id: 'reponse', maxlength: 800, style: 'min-height:5rem', placeholder: echanges.length ? 'Votre nouveau message à la personne.' : 'Ce que la personne verra dans « Mes demandes » sur son téléphone.' });
      const etatReponse = h('span', { class: 'discret' });
      const changerStatut = async (statut, extra = {}) => {
        const r = await api('/api/equipe/demandes/' + id, 'PATCH', { statut, ...extra });
        if (extra.reponse !== undefined && extra.reponse) alerteZone(r.notifie ? 'Réponse envoyée : la personne est prévenue par une notification sur son téléphone.' : 'Réponse enregistrée : elle s\'affiche dans « Mes demandes » sur le téléphone de la personne (qui n\'a pas activé les notifications).', 'ok');
        recents.set(id, { statut, ...(extra.reponse !== undefined ? { repondu: !!extra.reponse, attente: false } : {}), t: Date.now() });
        const d = toutes.find((x) => x.id === id);
        if (d) { d.statut = statut; if (extra.reponse !== undefined) { d.repondu = !!extra.reponse; d.attente = false; } }
        dessinerListe(); ouvrir(id);
      };
      remplir(fiche,
        h('button', { class: 'retour seulement-mobile', type: 'button', onclick: () => { choisie = null; bureau.classList.remove('avec-fiche'); dessinerListe(); } }, '‹ Toutes les demandes'),
        h('p', { class: 'discret', style: 'margin:0' }, LIBELLES[demande.type] || demande.type, ' · reçue le ', fDate.format(new Date(demande.date))),
        h('h2', { style: 'margin:.2rem 0 .6rem' }, [c.prenom, c.nom].filter(Boolean).join(' ') || 'Anonyme'),
        blocContact(c, tel),
        h('dl', {}, Object.keys(CHAMPS).filter((k) => c[k] && !['nom', 'prenom', 'telephone', 'email'].includes(k)).map((k) => [h('dt', {}, CHAMPS[k]), h('dd', {}, /^\d{4}-\d{2}-\d{2}$/.test(c[k]) ? jourLocal(c[k]) : c[k])])),
        demande.type === 'intention' ? h('p', { class: 'encadre-salle' }, 'Cette intention rejoint le PDF de la semaine (Intentions de prière), partagé avec les personnes chargées de prier.') : blocConfier(demande, id),
        demande.type === 'salle' ? blocSalleDemande(demande) : null,
        h('h3', { style: 'margin-top:1rem' }, 'Statut'),
        h('div', { class: 'etats-demande', role: 'group', 'aria-label': 'Statut de la demande' },
          Object.entries(STATUTS).map(([cle, [texte]]) => h('button', {
            type: 'button', class: demande.statut === cle ? 'actif ' + cle : '', 'aria-pressed': String(demande.statut === cle),
            onclick: async () => { try { await changerStatut(cle); } catch (e) { alerteZone(e.message); } },
          }, texte))),
        echanges.length ? [h('h3', { style: 'margin-top:1.4rem' }, 'Échange avec la personne'),
          h('div', { class: 'echanges-demande' }, echanges.map((m) => h('div', { class: 'echange ' + (m.de === 'personne' ? 'de-personne' : 'de-secretariat') },
            h('small', {}, (m.de === 'personne' ? 'La personne' : 'Secrétariat' + (m.par ? ' (' + m.par + ')' : '')) + ' · ' + fDate.format(new Date(m.le))),
            h('p', {}, m.texte))))] : null,
        h('h3', { style: 'margin-top:1.4rem' }, echanges.length ? 'Écrire à la personne' : 'Réponse à la personne'),
        h('p', { class: 'discret', style: 'margin:0 0 .3rem' }, demande.prevenable ? 'Elle recevra une notification « Le secrétariat vous a répondu » et lira la réponse dans l\'appli.' : 'Elle lira la réponse dans « Mes demandes » de l\'appli (son téléphone ne reçoit pas les notifications : en cas d\'urgence, appelez).'),
        pastillesReponses(MODELES, reponse),
        reponse,
        h('div', { class: 'rangee', style: 'margin-top:.5rem' },
          h('button', { class: 'bouton petit', type: 'button', onclick: async () => { if (!reponse.value.trim()) { etatReponse.textContent = 'Écrivez d\'abord votre message.'; reponse.focus(); return; } try { await changerStatut(demande.statut === 'nouvelle' ? 'en_cours' : demande.statut, { reponse: reponse.value }); } catch (e) { etatReponse.textContent = e.message; } } }, 'Envoyer'),
          etatReponse),
        h('h3', { style: 'margin-top:1.4rem' }, 'Note interne'),
        h('p', { class: 'discret', style: 'margin:0 0 .3rem' }, 'Visible seulement par le secrétariat, l\'accueil et les prêtres, jamais par la personne. Utile pour passer le relais d\'une permanence à l\'autre.'),
        (() => { const n = h('textarea', { style: 'min-height:4rem', maxlength: 1000, placeholder: 'ex. Rappelée le 3/12, rendez-vous fixé avec don Pierre samedi 10h.' }, demande.note || ''); const etat = h('span', { class: 'discret' });
          return [n, h('div', { class: 'rangee', style: 'margin-top:.4rem' }, h('button', { class: 'bouton petit second', type: 'button', onclick: async () => { try { await api('/api/equipe/demandes/' + id, 'PATCH', { note: n.value }); etat.textContent = 'Note enregistrée.'; } catch (e) { etat.textContent = e.message; } } }, 'Enregistrer la note'), etat)]; })(),
        demande.suivi ? h('p', { class: 'discret', style: 'margin-top:1rem' }, `Dernière action : ${demande.suivi.par}, ${fDate.format(new Date(demande.suivi.le))}`) : null,
        moi.gestion ? h('div', { class: 'zone-suppression' }, boutonSuppr('Supprimer', async () => { await api('/api/equipe/demandes/' + id, 'DELETE'); recents.set(id, { supprime: true, t: Date.now() }); choisie = null; bureau.classList.remove('avec-fiche'); await charger(); remplir(fiche, h('p', { class: 'vide' }, 'Demande supprimée.')); })) : null);
    }

    // Intentions de prière à porter : une liste à copier ou imprimer, puis toutes marquées « Traitée » d'un clic.
    const ouvrirIntentions = () => afficherIntentions(zoneIntentions, toutes, true);

    async function charger() {
      try { ({ demandes: toutes } = await api('/api/equipe/demandes')); } catch (e) { remplir(liste, msg(e.message)); return; }
      const maintenant = Date.now();
      for (const [id, x] of recents) if (maintenant - x.t > RETARD) recents.delete(id);
      toutes = toutes.filter((d) => !recents.get(d.id)?.supprime).map((d) => { const x = recents.get(d.id); if (!x) return d; const { t: _t, ...modif } = x; return { ...d, ...modif }; });
      dessinerListe();
    }
    rafraichirDemandes = charger;
    await charger();
    if (choisie && toutes.some((d) => d.id === choisie)) ouvrir(choisie);
    else remplir(fiche, h('div', { class: 'fiche-vide' }, h('p', {}, 'Choisissez une demande dans la liste.')));
  }

  // ---------- Confier une demande à un prêtre (ou au secrétariat) ----------
  let personnes = null;
  const chargerPersonnes = async () => personnes || (personnes = (await api('/api/equipe/personnes')).personnes);
  function blocConfier(demande, id) {
    const zone = h('div', { class: 'bloc-confier' });
    const fD = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
    chargerPersonnes().then((liste) => {
      const choix = h('select', { 'aria-label': 'Confier à' }, h('option', { value: '' }, 'Personne en particulier'),
        liste.map((p) => h('option', { value: p.email, selected: demande.confieA === p.email }, p.nom + (p.email === moi.email ? ' (moi)' : ''))));
      choix.addEventListener('change', async () => {
        try {
          const r = await api('/api/equipe/demandes/' + id, 'PATCH', { confier: choix.value });
          demande.confieA = choix.value; demande.confieNom = r.confieNom;
          alerteZone(choix.value ? 'Demande confiée à ' + r.confieNom + (choix.value === moi.email ? '.' : ' : une notification lui est envoyée.') : 'Demande confiée à personne en particulier.', 'ok');
          if (rafraichirDemandes) rafraichirDemandes();
          dessiner();
        } catch (err) { alerteZone(err.message); }
      });
      const dessiner = () => remplir(zone, h('h3', { style: 'margin:1rem 0 .3rem' }, 'Confier à'), choix,
        demande.confieA && demande.confieLe ? h('p', { class: 'discret', style: 'margin:.3rem 0 0' }, 'Confiée à ' + demande.confieNom + (demande.confiePar ? ' par ' + demande.confiePar : '') + ', le ' + fD.format(new Date(demande.confieLe)) + '.') : null);
      dessiner();
    }).catch(() => {});
    return zone;
  }

  // ---------- Planning des salles (deux salles, chacune liée à l'agenda Google de son église) ----------
  // Salles réglées dans Réglages › Salles (IDENTITE_P.salles) ; une demande garde le libellé français de sa salle.
  const NOMS_SALLES = new Proxy({}, { get: (_, k) => IDENTITE_P.salles.find((s) => s.id === k)?.nom });
  const AGENDAS_SALLES = new Proxy({}, { get: (_, k) => IDENTITE_P.salles.find((s) => s.id === k)?.agendaNom || 'Google' });
  const salleDuLibelle = (l) => { const x = sansAccentsEq(l); return IDENTITE_P.salles.find((s) => x && x.startsWith(sansAccentsEq(s.nom)))?.id || ''; };
  const libelleCreneau = (r) => jourLocal(r.date) + (r.debut ? ' · ' + heure(r.date + 'T' + r.debut) + (r.fin ? '–' + heure(r.date + 'T' + r.fin) : '') : ' · toute la journée');
  const choixSalle = (valeur, nom = 'salle') => h('select', { name: nom, required: true },
    h('option', { value: '' }, 'Choisir la salle…'),
    IDENTITE_P.salles.map((s) => h('option', { value: s.id, selected: s.id === valeur }, s.nom)));
  async function reserverSalle(corps, quandFait) {
    let r = await fetch('/api/equipe/salle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), credentials: 'same-origin' });
    let d = await r.json().catch(() => ({}));
    if (r.status === 409) {
      const deja = d.conflits.map((c) => libelleCreneau(c) + ' (' + c.pour + ')').join(' ; ');
      if (!confirm('Cette salle est déjà réservée sur ce créneau : ' + deja + '.\n\nRéserver quand même ?')) return;
      r = await fetch('/api/equipe/salle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...corps, forcer: true }), credentials: 'same-origin' });
      d = await r.json().catch(() => ({}));
    }
    if (!r.ok) throw new Error(d.erreur || 'Erreur ' + r.status);
    const ag = d.agenda || {};
    alerteZone(NOMS_SALLES[d.reservation.salle] + ' réservée : ' + libelleCreneau(d.reservation) + '.'
      + (ag.inscrit ? ' Inscrite dans l\'agenda « ' + AGENDAS_SALLES[d.reservation.salle] + ' ».' : ag.erreur ? ' Pas inscrite dans l\'agenda Google : ' + ag.erreur + '.' : ''), ag.erreur ? 'erreur' : 'ok');
    quandFait();
  }
  // Où en est la réservation : convention, clés.
  const fJC = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const jourCourt = (d) => fJC.format(new Date(d.slice(0, 10) + 'T12:00:00Z'));
  const etatResa = (r) => {
    const e = r.etapes || {};
    return [e.conventionSignee ? 'Convention signée le ' + jourCourt(e.conventionSignee) : e.conventionEnvoyee ? 'Convention envoyée le ' + jourCourt(e.conventionEnvoyee) : 'Convention à envoyer',
      e.cles ? 'Clés : remise le ' + jourCourt(e.cles) + (e.cles.length > 10 ? ' à ' + heure(e.cles) : '') : 'Remise des clés à prévoir'];
  };
  function ficheResa(r, redessiner) {
    const e = r.etapes || {};
    const c = r.contact || {};
    const champ = (nom, libelle, type = 'text', ph = '') => [h('label', {}, libelle), h('input', { name: nom, type, value: c[nom] || '', maxlength: nom === 'adresse' ? 300 : 120, placeholder: ph })];
    const fContact = h('form', { class: 'fiche-resa-contact' },
      h('div', { class: 'grille-contact' },
        h('div', {}, champ('prenom', 'Prénom')), h('div', {}, champ('nom', 'Nom')),
        h('div', {}, champ('telephone', 'Portable', 'tel')), h('div', {}, champ('email', 'E-mail', 'email'))),
      champ('adresse', 'Adresse postale', 'text', 'ex. 12 rue des Lilas, ' + (IDENTITE_P.commune || 'Ville')),
      h('button', { class: 'bouton petit second', type: 'submit', style: 'margin-top:.5rem' }, 'Enregistrer le contact'));
    fContact.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try { await api('/api/equipe/salle/' + r.id, 'PATCH', { contact: Object.fromEntries(new FormData(fContact)) }); alerteZone('Contact enregistré.', 'ok'); redessiner(); } catch (err) { alerteZone(err.message); }
    });
    const maj = async (corps) => { try { await api('/api/equipe/salle/' + r.id, 'PATCH', corps); redessiner(); } catch (err) { alerteZone(err.message); } };
    const etape = (cle, libelle) => h('label', { class: 'case etape-resa' },
      h('input', { type: 'checkbox', checked: !!e[cle], onchange: (ev) => maj({ [cle]: ev.target.checked }) }),
      h('span', {}, h('b', {}, libelle), e[cle] ? h('small', { class: 'discret' }, ' le ' + jourCourt(e[cle])) : null));
    const cles = h('input', { type: 'datetime-local', value: e.cles && e.cles.length > 10 ? e.cles : e.cles ? e.cles + 'T10:00' : '', onchange: (ev) => maj({ cles: ev.target.value }) });
    const tel = (c.telephone || '').replace(/[^\d+]/g, '');
    return h('div', { class: 'fiche-resa' },
      h('div', { class: 'colonnes-resa' },
        h('div', {}, h('h4', {}, 'Personne qui loue'),
          c.prenom || c.nom || tel || c.email || c.adresse ? h('p', { class: 'resume-contact' }, [c.prenom, c.nom].filter(Boolean).join(' '),
            tel ? [h('br'), h('a', { href: 'tel:' + tel }, c.telephone), ' ', boutonCopier(tel, 'Copier')] : null,
            c.email ? [h('br'), h('a', { href: 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(c.email) + '&su=' + encodeURIComponent('Réservation de la ' + NOMS_SALLES[r.salle]?.toLowerCase()), target: '_blank', rel: 'noopener' }, c.email)] : null,
            c.adresse ? [h('br'), c.adresse] : null) : h('p', { class: 'discret' }, 'Pas encore de coordonnées.'),
          h('details', {}, h('summary', {}, 'Modifier le contact'), fContact)),
        h('div', {}, h('h4', {}, 'Suivi'),
          etape('conventionEnvoyee', 'Convention envoyée'),
          etape('conventionSignee', 'Convention signée'),
          h('label', { style: 'margin-top:.6rem' }, 'Remise des clés prévue'), cles,
          r.google ? h('p', { class: 'discret', style: 'margin:.7rem 0 0' }, 'Inscrite dans l\'agenda « ' + (AGENDAS_SALLES[r.salle] || 'Google') + ' ».') : null,
          r.note ? h('p', { class: 'discret', style: 'margin:.4rem 0 0' }, 'Note : ' + r.note) : null)),
      h('div', { style: 'margin-top:.6rem' }, boutonSuppr('Retirer la réservation', async () => {
        const d = await api('/api/equipe/salle/' + r.id, 'DELETE');
        alerteZone('Réservation retirée' + (d.agenda === 'retiree' ? ', et de l\'agenda Google.' : d.agenda === 'echec' ? ' ; elle n\'a pas pu être retirée de l\'agenda Google : supprimez-la à la main.' : '.'), d.agenda === 'echec' ? 'erreur' : 'ok');
        redessiner();
      })));
  }
  let filtreSalle = '';
  async function planningSalle(zone, fermable = true) {
    remplir(zone, h('p', { class: 'discret' }, 'Chargement du planning…'));
    let liste, google;
    try { ({ reservations: liste, google } = await api('/api/equipe/salle')); } catch (e) { remplir(zone, msg(e.message)); return; }
    const redessiner = () => planningSalle(zone, fermable);
    const auj = jourParis(0);
    const aVenir = liste.filter((r) => r.date >= auj && (!filtreSalle || !r.salle || r.salle === filtreSalle));
    const aInscrire = liste.filter((r) => r.date >= auj && r.salle && !r.google).length;
    const sansSalle = liste.filter((r) => r.date >= auj && !r.salle).length;
    const v = (n) => h('input', { name: n, maxlength: n === 'adresse' ? 300 : 120 });
    const f = h('form', { class: 'form-salle' },
      h('label', {}, 'Salle'), choixSalle(filtreSalle),
      h('div', { class: 'rangee' },
        h('div', { style: 'flex:2' }, h('label', {}, 'Date'), h('input', { name: 'date', type: 'date', required: true, min: auj })),
        h('div', { style: 'flex:1' }, h('label', {}, 'De'), h('input', { name: 'debut', type: 'time' })),
        h('div', { style: 'flex:1' }, h('label', {}, 'À'), h('input', { name: 'fin', type: 'time' }))),
      h('label', {}, 'Pour qui, pour quoi'), h('input', { name: 'pour', required: true, maxlength: 120, placeholder: 'ex. Famille Kumar, anniversaire de mariage' }),
      h('details', {}, h('summary', {}, 'Coordonnées de la personne (facultatif)'),
        h('div', { class: 'grille-contact' }, h('div', {}, h('label', {}, 'Prénom'), v('prenom')), h('div', {}, h('label', {}, 'Nom'), v('nom')),
          h('div', {}, h('label', {}, 'Portable'), v('telephone')), h('div', {}, h('label', {}, 'E-mail'), v('email'))),
        h('label', {}, 'Adresse postale'), v('adresse')),
      h('label', {}, 'Note ', h('span', { class: 'opt' }, '(facultatif)')), h('input', { name: 'note', maxlength: 300, placeholder: 'ex. Offrande reçue, tables à installer' }),
      h('button', { class: 'bouton', type: 'submit' }, 'Réserver'));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!f.reportValidity()) return;
      const d = Object.fromEntries(new FormData(f));
      const { prenom, nom, telephone, email, adresse, ...reste } = d;
      try { await reserverSalle({ ...reste, contact: { prenom, nom, telephone, email, adresse } }, redessiner); } catch (err) { alerteZone(err.message); }
    });
    const chip = (k, libelle) => h('button', { type: 'button', class: filtreSalle === k ? 'actif' : '', onclick: () => { filtreSalle = k; redessiner(); } }, libelle);
    remplir(zone, h('section', { class: 'panneau intentions' },
      h('h2', {}, `Réservations à venir (${aVenir.length})`, fermable ? h('button', { class: 'lien-titre', type: 'button', onclick: () => remplir(zone) }, 'Fermer') : null),
      h('div', { style: 'padding:0 16px' },
        h('div', { class: 'segments', role: 'group', 'aria-label': 'Salle' }, IDENTITE_P.salles.length > 1 ? [chip('', 'Toutes les salles'), IDENTITE_P.salles.map((s) => chip(s.id, s.nom))] : null),
        h('p', { class: 'discret', style: 'margin:.6rem 0 0' }, google
          ? 'Chaque réservation s\'inscrit dans l\'agenda Google de sa salle : ' + (IDENTITE_P.salles.filter((s) => s.agendaNom).map((s) => '« ' + s.agendaNom + ' » pour ' + s.nom.charAt(0).toLowerCase() + s.nom.slice(1)).join(', ') || 'à régler dans Réglages › Salles') + '.'
          : 'Les réservations ne s\'inscrivent pas encore dans les agendas Google : l\'accès est à installer une fois (voir avec don Pierre).'),
        google && aInscrire ? h('button', { class: 'bouton petit', type: 'button', style: 'margin-top:.5rem', onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { const d = await api('/api/equipe/salle/synchroniser', 'POST', {}); alerteZone(d.inscrites + ' réservation(s) inscrite(s) dans les agendas Google.' + (d.erreurs.length ? ' Problème : ' + d.erreurs.join(' ; ') : ''), d.erreurs.length ? 'erreur' : 'ok'); redessiner(); } catch (err) { alerteZone(err.message); }
        } }, 'Inscrire dans l\'agenda Google (' + aInscrire + ')') : null,
        sansSalle ? h('p', { class: 'message attention', style: 'margin:.6rem 0 0' }, sansSalle + ' réservation(s) faite(s) avant le choix de la salle : retirez-la(les) et refaites-la(les) en choisissant la salle.') : null),
      aVenir.length ? h('div', { class: 'liste-resas' }, aVenir.map((r) => h('details', { class: 'resa-salle' },
        h('summary', {},
          h('span', { class: 'quand-resa' }, libelleCreneau(r)),
          h('span', { class: 'qui-resa' }, h('b', {}, r.pour), h('small', {}, (NOMS_SALLES[r.salle] || 'Salle à préciser') + ' · ' + etatResa(r).join(' · ')))),
        ficheResa(r, redessiner))))
        : h('p', { class: 'vide-pro' }, 'Aucune réservation à venir.'),
      h('div', { style: 'padding:0 16px 16px' }, h('h3', { style: 'margin:.6rem 0 0' }, 'Ajouter une réservation'),
        h('p', { class: 'discret', style: 'margin:.2rem 0 0' }, 'Par exemple une réservation prise par téléphone. Les paroissiens qui demandent une salle voient seulement si la date est prise (les heures), jamais pour qui.'), f)));
  }
  // ---------- Pages du menu : planning de la salle et intentions de prière (secrétariat, accueil, prêtres) ----------
  const pageSalle = (zone) => planningSalle(zone, false);
  async function pageIntentions(zone) {
    remplir(zone, h('p', { class: 'discret' }, 'Chargement…'));
    let toutes;
    try { ({ demandes: toutes } = await api('/api/equipe/demandes')); } catch (e) { remplir(zone, msg(e.message)); return; }
    await afficherIntentions(zone, toutes, false);
  }
async function afficherIntentions(zoneIntentions, toutes, fermable) {
    const j0 = jourParis(0), d0 = new Date(j0 + 'T12:00:00Z'), lundiCourant = new Date(d0.getTime() - ((d0.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
    const aPorter = toutes.filter((d) => d.type === 'intention' && jourParisIso(d.date) >= lundiCourant).sort((a, b) => a.date.localeCompare(b.date));
    remplir(zoneIntentions, h('p', { class: 'discret' }, 'Chargement des intentions…'));
    const details = (await Promise.all(aPorter.slice(0, 80).map((d) => api('/api/equipe/demandes/' + d.id).then((r) => r.demande).catch(() => null)))).filter(Boolean);
    const fJ = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
    const lignes = details.map((d) => ({ id: d.id, texte: d.champs.intention || '', prenom: d.champs.prenom || '', quand: fJ.format(new Date(d.date)) }));
    const texte = 'Intentions de prière confiées à la paroisse\n\n' + lignes.map((l) => `- ${l.texte}${l.prenom ? ' (' + l.prenom + ')' : ''}`).join('\n');
    const imprimer = () => {
      const w = window.open('', '_blank');
      if (!w) { alerteZone('Le navigateur a bloqué la fenêtre d\'impression : utilisez « Copier la liste ».'); return; }
      const doc = w.document;
      doc.title = 'Intentions de prière';
      const st = doc.createElement('style');
      st.textContent = 'body{font:16pt Georgia,serif;margin:2cm;color:#222}h1{font-size:20pt}li{margin:0 0 .6em}small{color:#666}';
      doc.head.append(st);
      const h1 = doc.createElement('h1'); h1.textContent = 'Intentions de prière';
      const ul = doc.createElement('ul');
      for (const l of lignes) { const li = doc.createElement('li'); li.textContent = l.texte + (l.prenom ? ' (' + l.prenom + ')' : ''); ul.append(li); }
      doc.body.append(h1, ul);
      w.focus(); w.print();
    };
    const zoneSemaines = h('div', { class: 'semaines-intentions' });
    api('/api/equipe/intentions').then(({ semaines }) => remplir(zoneSemaines, h('h3', {}, 'PDF de chaque semaine (du lundi au dimanche)'),
      h('ul', {}, semaines.slice(0, 14).map((w) => h('li', {},
        h('span', {}, 'Semaine du ' + jourLocal(w.lundi) + ' · ' + w.nombre + ' intention' + (w.nombre > 1 ? 's' : '') + (w.terminee ? '' : ' · en cours')),
        w.nombre ? h('a', { class: 'bouton petit' + (w.terminee ? '' : ' second'), href: '/api/equipe/intentions/pdf?semaine=' + w.lundi, 'data-pdf': 'Intentions de prière · semaine du ' + jourLocal(w.lundi) }, w.terminee ? 'Voir le PDF' : 'PDF provisoire') : null))))).catch(() => {});
    remplir(zoneIntentions, h('section', { class: 'panneau intentions' },
      h('h2', {}, `Intentions de cette semaine (${lignes.length})`, fermable ? h('button', { class: 'lien-titre', type: 'button', onclick: () => remplir(zoneIntentions) }, 'Fermer') : null),
      lignes.length ? [
        h('ul', { class: 'liste-intentions' }, lignes.map((l) => h('li', {}, h('span', {}, l.texte), h('small', {}, [l.prenom, l.quand].filter(Boolean).join(' · '))))),
        h('div', { class: 'rangee', style: 'padding:0 16px 16px' },
          h('button', { class: 'bouton petit second', type: 'button', onclick: async (e) => { try { await navigator.clipboard.writeText(texte); e.currentTarget.textContent = 'Liste copiée'; } catch { prompt('Copiez cette liste :', texte); } } }, 'Copier la liste'),
          h('button', { class: 'bouton petit second', type: 'button', onclick: imprimer }, 'Imprimer'),
          h('a', { class: 'bouton petit', href: '/api/equipe/intentions/pdf?semaine=' + lundiCourant, 'data-pdf': 'Intentions de prière · cette semaine' }, 'PDF provisoire de la semaine'))]
        : h('p', { class: 'vide-pro' }, 'Aucune intention pour l\'instant cette semaine.'),
      zoneSemaines));
  }


  // Dans la fiche d'une demande de salle : la date est-elle libre ? Réserver d'un clic.
  function blocSalleDemande(demande) {
    const c = demande.champs;
    const zone = h('div', { class: 'encadre-salle' }, h('p', { class: 'discret', style: 'margin:0' }, 'Vérification du planning…'));
    const voulu = { date: c.date, debut: c.debut || '', fin: c.fin || '', salle: salleDuLibelle(c.salle) };
    const chev = (a, b) => a.date === b.date && (!a.salle || !b.salle || a.salle === b.salle) && (a.debut || '00:00') < (b.fin || '23:59') && (b.debut || '00:00') < (a.fin || '23:59');
    const selectSalle = choixSalle(voulu.salle);
    selectSalle.addEventListener('change', () => { voulu.salle = selectSalle.value; dessiner(); });
    const dessiner = async () => {
      let liste;
      try { ({ reservations: liste } = await api('/api/equipe/salle')); } catch (e) { remplir(zone, msg(e.message)); return; }
      const deja = liste.find((r) => r.demande === demande.id);
      const conflits = liste.filter((r) => r.demande !== demande.id && chev(r, voulu));
      remplir(zone,
        h('h3', { style: 'margin:0 0 .3rem' }, c.salle ? 'Salle demandée : ' + c.salle : 'Salle'),
        deja ? h('p', { class: 'statut s-traitee', style: 'margin:0' }, (NOMS_SALLES[deja.salle] || 'Salle') + ' réservée : ' + libelleCreneau(deja) + '. Suivi (convention, clés) : page Planning des salles.')
          : conflits.length ? h('p', { class: 'statut s-recue', style: 'margin:0' }, 'Déjà réservée sur ce créneau : ' + conflits.map((x) => libelleCreneau(x) + ' (' + x.pour + ')').join(' ; '))
          : h('p', { class: 'statut s-traitee', style: 'margin:0' }, 'Libre le ' + jourLocal(c.date) + (c.debut ? ' de ' + c.debut.replace(':', 'h') + ' à ' + (c.fin || '').replace(':', 'h') : '') + '.'),
        deja ? null : h('label', { style: 'margin-top:.5rem' }, 'Salle'), deja ? null : selectSalle,
        deja ? null : h('button', { class: 'bouton petit', type: 'button', style: 'margin-top:.5rem', onclick: async () => {
          if (!selectSalle.value) { alerteZone('Choisissez la salle.'); selectSalle.focus(); return; }
          try { await reserverSalle({ ...voulu, salle: selectSalle.value, pour: [[c.prenom, c.nom].filter(Boolean).join(' '), c.evenement].filter(Boolean).join(', '), note: c.personnes ? c.personnes + ' personnes' : '', demande: demande.id, contact: { prenom: c.prenom, nom: c.nom, telephone: c.telephone, email: c.email, adresse: c.adresse } }, dessiner); } catch (err) { alerteZone(err.message); }
        } }, 'Réserver la salle pour cette demande'));
    };
    if (c.date) dessiner(); else remplir(zone, h('p', { class: 'discret' }, 'Pas de date dans cette demande.'));
    return zone;
  }

  // ---------- Groupes et séances ----------
  // Importer les dates de toute l'année depuis un tableau (Excel, Google Sheets, fichier CSV) : groupe, date, début, fin, lieu.
  function blocImportTableau() {
    const zone = h('div');
    const texte = h('textarea', { style: 'min-height:8rem;font-family:ui-monospace,monospace;font-size:.85rem', placeholder: 'Collez ici les lignes copiées depuis Excel ou Google Sheets (colonnes : Groupe, Date, Début, Fin, Lieu)' });
    const fichier = h('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain' });
    fichier.addEventListener('change', async () => { const f = fichier.files[0]; if (f) texte.value = await f.text(); fichier.value = ''; });
    const creer = h('input', { type: 'checkbox', checked: true });
    const apercu = h('div');
    // Tableau modèle à remplir (CSV, s'ouvre dans Excel ou Google Sheets).
    const modele = () => {
      const csv = '\ufeffGroupe;Date;Début;Fin;Lieu\nCaté CM1 — Saint-Paul;12/09/2026;10:00;11:30;Salle Saint-Paul\nCaté CM1 — Saint-Paul;26/09/2026;10:00;11:30;\nAumônerie 6e-5e;18/09/2026;18:30;20:00;\n';
      const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: 'dates-des-groupes.csv' });
      document.body.append(a); a.click(); a.remove();
    };
    const lire = () => {
      const lignes = texte.value.split(/\r?\n/).filter((l) => l.trim());
      if (!lignes.length) return { lignes: [], erreurs: [] };
      const sep = lignes[0].includes('\t') ? '\t' : lignes[0].includes(';') ? ';' : ',';
      const cellules = (l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"'));
      const sortie = [], erreurs = [];
      let passees = 0;
      lignes.forEach((l, i) => {
        const [groupe, date, debut, fin, lieu] = cellules(l);
        if (i === 0 && /^groupe$/i.test(normaliserTexte(groupe || ''))) return; // ligne de titres
        const r = lireLigneDates([date, debut, fin ? 'à ' + fin : ''].filter(Boolean).join(' '));
        if (!groupe || r.seances.length !== 1) { erreurs.push('ligne ' + (i + 1) + ' : ' + l.slice(0, 80)); return; }
        if (r.seances[0].debut.slice(0, 10) < jourParis(0)) { passees++; return; }
        sortie.push({ groupe, ...r.seances[0], lieu: lieu || '' });
      });
      return { lignes: sortie, erreurs, passees };
    };
    remplir(zone, h('div', { class: 'bloc chaud', style: 'margin-top:1.5rem' },
      h('h3', {}, 'Importer les dates de l\'année (tableau)'),
      h('p', { class: 'discret' }, 'Le plus rapide pour préparer toute l\'année : remplissez le tableau modèle (une ligne par date : groupe, date, début, fin, lieu) dans Excel ou Google Sheets, copiez les lignes et collez-les ici, ou choisissez le fichier CSV. Vous verrez le résultat avant d\'importer.'),
      h('button', { class: 'bouton petit second', type: 'button', style: 'width:auto', onclick: modele }, 'Télécharger le tableau modèle'),
      texte, h('div', { style: 'margin:.4rem 0' }, fichier),
      h('label', { class: 'case' }, creer, 'Créer les groupes qui n\'existent pas encore'),
      h('button', { class: 'bouton second', type: 'button', style: 'margin-top:.6rem', onclick: () => {
        const { lignes, erreurs, passees } = lire();
        const parGroupe = {};
        for (const l of lignes) (parGroupe[l.groupe] ||= []).push(l);
        remplir(apercu,
          lignes.length ? h('ul', { class: 'apercu-dates' }, Object.entries(parGroupe).map(([gr, ls]) => h('li', {}, h('b', {}, gr), ' : ' + ls.length + ' date' + (ls.length > 1 ? 's' : '') + ', du ' + jourLocal(ls[0].debut) + ' au ' + jourLocal(ls[ls.length - 1].debut)))) : h('p', { class: 'discret' }, 'Aucune date lue.'),
          erreurs.length ? h('div', { class: 'message erreur' }, erreurs.length + ' ligne(s) non comprise(s) : ', h('br'), erreurs.slice(0, 8).join(' · ')) : null,
          passees ? h('p', { class: 'discret' }, passees + ' date(s) déjà passée(s), mise(s) de côté.') : null,
          lignes.length ? h('button', { class: 'bouton', type: 'button', onclick: async (e) => {
            const bt = e.currentTarget; bt.disabled = true;
            try {
              const r = await api('/api/equipe/import-dates', 'POST', { lignes: lignes.map(({ groupe, debut, fin, lieu }) => ({ groupe, debut, fin, lieu })), creer: creer.checked });
              alerteZone(r.ajoutees + ' date(s) ajoutée(s)' + (r.crees.length ? ', ' + r.crees.length + ' groupe(s) créé(s)' : '') + (r.doublons ? ', ' + r.doublons + ' déjà présente(s)' : '') + (r.inconnus.length ? '. Groupes inconnus : ' + r.inconnus.join(', ') : '') + '.', 'ok');
              setTimeout(afficher, 1200);
            } catch (err) { alerteZone(err.message); bt.disabled = false; }
          } }, 'Importer ' + lignes.length + ' date' + (lignes.length > 1 ? 's' : '')) : null);
      } }, 'Lire le tableau'),
      apercu));
    return zone;
  }

  async function groupes(zone) {
    await IDENTITE_PRETE;
    ajouter(zone, h('p', { class: 'discret' }, 'Chargement…'));
    let liste;
    try { ({ groupes: liste } = await api('/api/equipe/groupes')); } catch (e) { remplir(zone, msg(e.message)); return; }
    tousLesGroupes = liste;
    // Événements aussi présents dans les agendas Google (#appli) : même jour et un mot important en commun → doublon probable.
    let google = [];
    try { google = (await api('/api/agenda')).items.filter((i) => i.type === 'evenement'); } catch { /* agenda indisponible */ }
    const mots = (t) => new Set(String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((m) => m.length > 4));
    const doublon = (g) => (g.type === 'evenement' ? google.find((i) => (g.seances || []).some((x) => x.debut.slice(0, 10) === i.debut.slice(0, 10)) && [...mots(i.titre)].some((m) => mots(g.nom).has(m))) : null);
    // Tableau rangé par église (d'après la fin du nom, comme dans l'appli), puis adultes et préparations, puis événements.
    const aujourdhuiIso = jourParis(0);
    const prochaine = (g) => (g.seances || []).find((x) => x.debut.slice(0, 10) >= aujourdhuiIso && !x.annulee);
    const fP = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    const datePro = (x) => { const [y, m, d] = x.debut.slice(0, 10).split('-').map(Number); return fP.format(new Date(Date.UTC(y, m - 1, d))) + (x.debut.slice(11, 16) !== '00:00' ? ', ' + heure(x.debut) : ''); };
    const eglise = (g) => egliseDuGroupe(g.nom);
    const sections = [
      ...IDENTITE_P.eglises.map((e) => ['Groupes de ' + e.nom, liste.filter((g) => (g.type || 'groupe') === 'groupe' && eglise(g) === e.nom)]),
      ['Groupes de toute la paroisse', liste.filter((g) => (g.type || 'groupe') === 'groupe' && eglise(g) === 'Toute la paroisse')],
      ['Adultes et préparations', liste.filter((g) => ['prepa', 'confirmation', 'catechumenat'].includes(g.type))],
      ['Événements', liste.filter((g) => g.type === 'evenement'), 'Un événement vient d\'ici, ou de l\'agenda Google s\'il porte #appli dans sa description. Pour éviter les doublons, choisissez l\'un ou l\'autre.'],
    ].filter(([, gs]) => gs.length);
    const peut = (g) => moi.gestion || moi.membre || (moi.animeGroupes || []).includes(g.id);
    // Venue de la carte « Prochaine séance » : ouvrir directement le groupe (et son message aux familles).
    if (groupeAOuvrir) {
      const { id, ancre } = groupeAOuvrir;
      groupeAOuvrir = null;
      const cible = liste.find((x) => x.id === id);
      if (cible && peut(cible)) {
        editerGroupe(zone, cible);
        if (ancre === 'reunion') setTimeout(() => { const f = document.getElementById('reunion-parents'); if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'center' }); f.querySelector('input')?.focus({ preventScroll: true }); } }, 400);
        if (ancre === 'message') setTimeout(() => { const f = document.getElementById('message-familles'); if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'center' }); f.querySelector('textarea')?.focus({ preventScroll: true }); } }, 400);
        return;
      }
    }
    const ligne = (g) => {
      const p = prochaine(g);
      const nA = (g.animateurs || []).length;
      const ouvrir = () => { if (peut(g)) editerGroupe(zone, g); };
      return h('tr', { class: 'ligne' + (peut(g) ? '' : ' inactive'), tabindex: peut(g) ? 0 : null, onclick: ouvrir, onkeydown: (e) => { if (e.key === 'Enter') ouvrir(); } },
        h('td', { class: 'cellule-personne' }, h('span', { class: 'nom' }, sansEglise(g.nom)),
          doublon(g) ? h('span', { class: 'objet doublon' }, 'Aussi dans l\'agenda Google (« ' + doublon(g).titre + ' ») : il apparaît deux fois dans l\'appli. Retirez l\'un des deux.')
            : g.public ? h('span', { class: 'objet' }, g.public) : null),
        h('td', { class: 'col-date' }, g.type === 'evenement' ? h('span', { class: 'date' }, '—')
          : nA ? h('span', { class: 'statut s-traitee' }, nA + (nA > 1 ? ' animateurs' : ' animateur')) : g.referent ? h('span', { class: 'statut s-traitee', title: 'Pas encore d\'animateur : les parents écrivent au prêtre référent' }, 'Prêtre référent') : h('span', { class: 'statut s-recue' }, 'Aucun animateur')),
        h('td', {}, p ? h('span', { class: 'date' }, datePro(p)) : h('span', { class: 'date' }, 'Aucune date à venir')),
        h('td', { class: 'col-fin' }, peut(g) ? h('span', { class: 'fleche' }, 'Modifier ›') : null));
    };
    remplir(zone,
      h('div', { class: 'entete-page' }, h('p', { class: 'sous-titre-page', style: 'margin:0' }, 'Les familles qui suivent un groupe voient ses dates dans l\'appli et leur agenda ; une annulation ou une annonce leur arrive en notification.'),
        moi.gestion ? h('button', { class: 'bouton', type: 'button', onclick: () => document.getElementById('nouveau-groupe')?.scrollIntoView({ behavior: 'smooth' }) }, 'Nouveau groupe') : null),
      (() => { const miens = liste.filter((g) => (g.type || 'groupe') !== 'evenement' && peut(g)); return miens.length > 1 ? blocMessageGroupes(miens) : null; })(),
      sections.map(([titre, gs, aideSection]) => h('section', { class: 'panneau tableau-pro', style: 'margin-bottom:14px' }, h('h2', {}, titre, h('span', { class: 'nombre' }, String(gs.length))),
        aideSection ? h('p', { class: 'discret', style: 'margin:-4px 16px 8px' }, aideSection) : null,
        h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Groupe'), h('th', { class: 'col-date' }, 'Animateurs'), h('th', {}, 'Prochaine date'), h('th', { class: 'col-fin' }, ''))),
          h('tbody', {}, gs.map(ligne))))),
      moi.gestion ? blocImportTableau() : null,
      moi.gestion ? [h('h2', { id: 'nouveau-groupe', style: 'margin-top:2rem' }, 'Nouveau groupe ou événement'),
      formulaireGroupe({}, async (donnees) => {
        const { groupe } = await api('/api/equipe/groupes', 'POST', donnees);
        editerGroupe(zone, groupe);
      }, 'Créer')] : null);
  }

  // ---------- Écrire aux familles de plusieurs groupes (tout le caté, toute l'aumônerie…) ----------
  // Raccourcis par « famille » de groupes (premier mot du nom : Caté, Aumônerie, Tim, Major, Cristeros…).
  function blocMessageGroupes(groupes) {
    const zone = h('section', { class: 'panneau message-groupes' });
    const choisis = new Set();
    const nomCourt = (g) => sansEglise(g.nom);
    const eglise = (g) => egliseDuGroupe(g.nom);
    const famille = (g) => nomCourt(g).split(/\s+/)[0].replace(/[^\p{L}+]/gu, '') || nomCourt(g);
    const familles = {};
    for (const g of groupes) (familles[famille(g)] ||= []).push(g);
    const dessiner = (ouvert) => {
      if (!ouvert) {
        remplir(zone, h('div', { class: 'rangee', style: 'justify-content:space-between;padding:12px 16px' },
          h('span', {}, h('b', {}, 'Écrire aux familles de plusieurs groupes'), h('br'), h('small', { class: 'discret' }, 'Tout le caté, toute l\'aumônerie, les lycéens… en un seul message.')),
          h('button', { class: 'bouton petit', type: 'button', onclick: () => dessiner(true) }, 'Écrire')));
        return;
      }
      const cases = new Map();
      const majCases = () => { for (const [id, c] of cases) c.checked = choisis.has(id); compte.textContent = choisis.size ? choisis.size + ' groupe' + (choisis.size > 1 ? 's' : '') + ' choisi' + (choisis.size > 1 ? 's' : '') : 'Aucun groupe choisi'; };
      const compte = h('span', { class: 'discret' });
      const puce = (libelle, gs) => h('button', { class: 'puce-famille', type: 'button', onclick: () => {
        const tous = gs.every((g) => choisis.has(g.id));
        for (const g of gs) tous ? choisis.delete(g.id) : choisis.add(g.id);
        majCases();
      } }, libelle + ' (' + gs.length + ')');
      const parEglise = [...IDENTITE_P.eglises.map((e) => e.nom), 'Toute la paroisse'].map((e) => [e, groupes.filter((g) => eglise(g) === e)]).filter(([, gs]) => gs.length);
      const texte = h('textarea', { maxlength: 500, required: true, style: 'min-height:5rem', placeholder: 'ex. Chers parents, la messe des familles du 13 décembre sera suivie d\'un goûter de Noël. Les enfants peuvent venir déguisés en bergers !' });
      const notif = h('input', { type: 'checkbox', checked: true });
      const envoyer = h('button', { class: 'bouton', type: 'submit' }, 'Envoyer aux familles');
      const f = h('form', { style: 'padding:0 16px 16px' },
        h('p', { class: 'discret', style: 'margin-top:0' }, 'Le message s\'ajoute aux annonces de chaque groupe choisi et s\'affiche « À noter » sur l\'accueil des familles. Chaque téléphone ne reçoit qu\'une notification, même s\'il suit plusieurs de ces groupes.'),
        h('p', { style: 'margin:.4rem 0 .3rem;font-weight:600' }, 'Choisir d\'un coup'),
        h('div', { class: 'puces-familles' }, puce('Tous les groupes', groupes), Object.entries(familles).filter(([, gs]) => gs.length > 0).map(([n, gs]) => puce(n, gs))),
        parEglise.map(([e, gs]) => [h('p', { class: 'titre-eglise-pro' }, e), h('div', { class: 'cases-groupes' }, gs.map((g) => {
          const c = h('input', { type: 'checkbox', onchange: () => { c.checked ? choisis.add(g.id) : choisis.delete(g.id); majCases(); } });
          cases.set(g.id, c);
          return h('label', { class: 'case' }, c, nomCourt(g));
        }))]),
        h('p', { style: 'margin:.6rem 0 0' }, compte),
        h('label', {}, 'Message aux familles ', h('span', { class: 'opt' }, '(500 caractères au plus)')), texte,
        h('p', { class: 'message erreur', style: 'margin:.6rem 0' }, 'Jamais de photos d\'enfants, ni de nom de famille ou de numéro de téléphone.'),
        h('label', { class: 'case' }, notif, 'Prévenir les familles par notification'),
        h('div', { class: 'rangee' }, envoyer, h('button', { class: 'bouton second', type: 'button', onclick: () => { choisis.clear(); dessiner(false); } }, 'Annuler')));
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!choisis.size) { alerteZone('Cochez au moins un groupe.'); return; }
        if (!texte.value.trim()) { texte.focus(); return; }
        envoyer.disabled = true;
        try {
          const r = await api('/api/equipe/message-groupes', 'POST', { groupes: [...choisis], texte: texte.value, notifier: notif.checked });
          const b = r.diffusion ? await diffuser(r.diffusion, 'Message aux familles') : null;
          choisis.clear();
          dessiner(false);
          alerteZone('Message publié pour ' + r.groupes.length + ' groupe' + (r.groupes.length > 1 ? 's' : '') + '.' + (b ? ' ' + bilanEnvoi(b) : ''), b && b.echecs ? 'erreur' : 'ok');
        } catch (err) { alerteZone(err.message); envoyer.disabled = false; }
      });
      remplir(zone, h('h2', {}, 'Écrire aux familles de plusieurs groupes'), f);
      majCases();
    };
    dessiner(false);
    return zone;
  }

  const BADGES_TYPE = { evenement: 'Événement', prepa: 'Préparation baptême', confirmation: 'Confirmation adultes', catechumenat: 'Catéchuménat adultes' };
  let tousLesGroupes = [];
  // Événement : cases à cocher des groupes concernés (rangés par église).
  function choixGroupesLies(g) {
    const reguliers = tousLesGroupes.filter((x) => (x.type || 'groupe') !== 'evenement' && x.id !== g.id);
    return h('fieldset', { class: 'groupes-lies', hidden: g.type !== 'evenement' },
      h('legend', {}, 'Groupes concernés ', h('span', { class: 'opt' }, '(facultatif : leurs familles pourront être prévenues, et l\'événement s\'affichera sur leur page)')),
      reguliers.length ? h('div', { class: 'cases-groupes' }, reguliers.map((x) => h('label', { class: 'case' }, h('input', { type: 'checkbox', name: 'groupesLies', value: x.id, checked: (g.groupesLies || []).includes(x.id) }), x.nom)))
        : h('p', { class: 'discret' }, 'Aucun groupe pour l\'instant.'));
  }
  function formulaireGroupe(g, quandValide, texteBouton) {
    const liste = h('datalist', { id: 'groupesEnoria' }, (moi.groupes || []).map((n) => h('option', { value: n })));
    const f = h('form', {},
      liste,
      h('label', {}, 'C\'est…'), h('select', { name: 'type' }, h('option', { value: 'groupe', selected: !g.type || g.type === 'groupe' }, 'Un groupe régulier (caté, aumônerie…)'), h('option', { value: 'evenement', selected: g.type === 'evenement' }, 'Un événement (pèlerinage, veillée, fête…)'), h('option', { value: 'prepa', selected: g.type === 'prepa' }, 'Une préparation au baptême (dates affichées sur la fiche Baptême)'), h('option', { value: 'confirmation', selected: g.type === 'confirmation' }, 'La préparation à la confirmation des adultes (dates affichées sur la fiche Confirmation)'), h('option', { value: 'catechumenat', selected: g.type === 'catechumenat' }, 'Le catéchuménat des adultes (dates affichées sur la fiche Baptême › Adulte)')),
      h('label', {}, 'Nom'), h('input', { name: 'nom', required: true, value: g.nom || '', list: 'groupesEnoria', placeholder: 'ex. Caté CM1, Pèlerinage à Lourdes' }),
      h('label', {}, 'Pour qui ', h('span', { class: 'opt' }, '(facultatif)')), h('input', { name: 'public', value: g.public || '', placeholder: 'ex. Enfants de CM1' }),
      h('label', { class: 'case', style: 'margin-top:.7rem' }, h('input', { type: 'checkbox', name: 'majeurs', checked: (typeof g.majeurs === 'boolean' ? g.majeurs : /adulte|major|cristeros/i.test(g.nom || '')) ? true : null }),
        'Jeunes majeurs ou adultes : ils suivent le groupe, s\'inscrivent, signalent leurs absences et écrivent aux animateurs eux-mêmes (sinon, ce sont les parents)'),
      h('label', {}, 'Lieu habituel ', h('span', { class: 'opt' }, '(facultatif)')), h('input', { name: 'lieu', value: g.lieu || '' }),
      h('label', {}, 'Lien d\'inscription Enoria ', h('span', { class: 'opt' }, '(facultatif : Outils › Formulaires publics dans Enoria)')), h('input', { name: 'lienInscription', type: 'url', value: g.lienInscription || '', placeholder: 'https://w.enoria.link/…' }),
      h('label', {}, 'Lien du groupe WhatsApp ', h('span', { class: 'opt' }, '(facultatif : dans WhatsApp, infos du groupe › Inviter via un lien › Copier le lien)')), h('input', { name: 'whatsapp', type: 'url', value: g.whatsapp || '', placeholder: 'https://chat.whatsapp.com/…' }),
      h('label', {}, 'Présentation ', h('span', { class: 'opt' }, '(facultatif)')), h('textarea', { name: 'description' }, g.description || ''),
      h('label', {}, 'Message du moment ', h('span', { class: 'opt' }, '(affiché en haut, ex. « Apporter la Bible »)')), h('input', { name: 'message', value: g.message || '' }),
      h('label', {}, 'Ordre d\'affichage ', h('span', { class: 'opt' }, '(1 = en premier)')), h('input', { name: 'ordre', type: 'number', min: 1, max: 99, value: g.ordre ?? 99 }),
      choixGroupesLies(g),
      h('button', { class: 'bouton', type: 'submit' }, texteBouton));
    // La liste des groupes concernés n'apparaît que pour un événement.
    f.querySelector('[name=type]').addEventListener('change', (e) => { f.querySelector('.groupes-lies').hidden = e.target.value !== 'evenement'; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      const d = Object.fromEntries(fd);
      d.groupesLies = fd.getAll('groupesLies');
      d.majeurs = !!f.querySelector('[name=majeurs]')?.checked;
      try { await quandValide(d); } catch (err) { alerteZone(err.message); }
    });
    return f;
  }

  // ---------- Animateurs (catéchistes) d'un groupe : ajout un par un, avec l'état de leur première connexion ----------
  function blocAnimateurs(g, majVersion) {
    // Chaque changement d'animateur ou de référent change la version du groupe : l'éditeur doit la connaître pour enregistrer.
    const poster = async (corps) => { const r = await api('/api/equipe/groupes/' + g.id + '/animateurs', 'POST', corps); if (r.version && majVersion) majVersion(r.version); return r; };
    const zoneA = h('div', { class: 'bloc', id: 'animateurs' });
    const invitation = (email) => `Bonjour, je vous ai ajouté(e) comme animateur(trice) du groupe « ${g.nom} » dans l'appli de la paroisse. Ouvrez ${location.origin}/equipe et connectez-vous une fois avec votre compte Enoria (adresse ${email}) : vous pourrez publier des annonces aux familles, voir les absences et répondre aux messages des parents.`;
    let ref = null; // prêtre référent { email, nom }
    const zoneRef = h('div', { class: 'referent-groupe' });
    let personnes = null;
    const dessinerRef = async () => {
      const avecAnim = (g.animateurs || []).length > 0;
      const texte = !avecAnim ? 'Tant que ce groupe n\'a aucun animateur inscrit, il est seul à recevoir les messages et les absences des parents, et il leur répond (page Messages des parents).'
        : ref && ref.retire ? 'Il ne reçoit plus les messages et les absences des parents : seuls les animateurs les reçoivent.'
        : 'Il reçoit les messages et les absences des parents, comme les animateurs, et peut leur répondre (page Messages des parents).';
      // Avec des animateurs, le référent peut ne plus recevoir les messages (et les recevoir de nouveau).
      const caseRetrait = ref && avecAnim ? h('label', { class: 'case', style: 'margin-top:.5rem' },
        h('input', { type: 'checkbox', checked: ref.retire ? null : true, onchange: async (e) => {
          const c = e.currentTarget; c.disabled = true;
          try {
            const r = await poster({ referentRetire: !c.checked });
            ref = r.referent; g.referentRetire = !!ref?.retire;
            alerteZone(ref.retire ? ref.nom + ' ne recevra plus les messages des parents de ce groupe. Les animateurs les reçoivent.' : ref.nom + ' recevra de nouveau les messages des parents de ce groupe.', 'ok');
          } catch (err) { alerteZone(err.message); }
          dessinerRef();
        } }), 'Le prêtre référent reçoit aussi les messages et les absences des parents') : null;
      if (!moi.gestion) { remplir(zoneRef, h('p', { style: 'margin:0' }, h('strong', {}, 'Prêtre référent : '), ref ? ref.nom : 'aucun'), h('p', { class: 'discret', style: 'margin:.2rem 0 0' }, texte)); return; }
      if (!personnes) { try { personnes = (await api('/api/equipe/paroisse')).clerge.filter((c) => c.email).map((c) => ({ email: c.email, nom: c.nom })); } catch { personnes = []; } }
      const choix = h('select', { id: 'referent-groupe' },
        h('option', { value: '' }, 'Aucun'),
        personnes.map((p) => h('option', { value: p.email, selected: ref && ref.email === p.email ? true : null }, p.nom)),
        ref && !personnes.some((p) => p.email === ref.email) ? h('option', { value: ref.email, selected: true }, ref.nom) : null);
      choix.addEventListener('change', async () => {
        choix.disabled = true;
        try {
          const r = await poster({ referent: choix.value });
          ref = r.referent; g.referent = ref ? ref.email : '';
          alerteZone(ref ? 'Prêtre référent : ' + ref.nom + '.' + ((g.animateurs || []).length ? '' : ' Les parents peuvent maintenant lui écrire depuis l\'appli.') : 'Plus de prêtre référent pour ce groupe.', 'ok');
          dessiner(derniere);
        } catch (err) { alerteZone(err.message); }
        choix.disabled = false;
      });
      remplir(zoneRef, h('label', { for: 'referent-groupe' }, 'Prêtre référent'), choix, caseRetrait, h('p', { class: 'discret', style: 'margin:.3rem 0 0' }, texte),
        personnes.length ? null : h('p', { class: 'discret', style: 'margin:.3rem 0 0' }, 'La liste vient de Réglages › Prêtres et diacres (avec leur adresse).'));
    };
    let derniere = [];
    const dessiner = (liste) => {
      if (derniere.length !== liste.length && zoneRef.childNodes.length) setTimeout(dessinerRef);
      derniere = liste;
      const champ = h('input', { id: 'nouvel-animateur', type: 'email', required: true, autocomplete: 'off', placeholder: 'prenom.nom@exemple.fr' });
      const fAjout = h('form', { style: 'margin-top:.8rem' }, h('label', { for: 'nouvel-animateur' }, 'Ajouter un animateur ou un catéchiste ', h('span', { class: 'opt' }, '(adresse e-mail de son compte Enoria)')), champ, h('button', { class: 'bouton', type: 'submit' }, 'Ajouter'));
      fAjout.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const r = await poster({ ajouter: champ.value });
          g.animateurs = r.animateurs.map((x) => x.email); dessiner(r.animateurs);
          alerteZone('Ajouté. Envoyez-lui maintenant l\'invitation : elle doit se connecter une fois.', 'ok');
        } catch (err) { alerteZone(err.message); }
      });
      remplir(zoneA,
        h('p', { class: 'discret', style: 'margin-top:0' }, 'Ils publient les annonces de ce groupe, voient les absences et répondent aux messages des parents. Ils ne voient que leurs groupes.'),
        liste.length ? h('ul', { class: 'liste-animateurs' }, liste.map((a) => h('li', {},
          h('div', {}, h('strong', {}, a.email), h('br'),
            a.connecte ? h('span', { class: 'badge ok' }, 'Connecté') : h('span', { class: 'badge' }, 'Pas encore connecté')),
          h('div', { class: 'rangee' },
            !a.connecte ? h('a', { class: 'bouton petit', href: 'mailto:' + encodeURIComponent(a.email) + '?subject=' + encodeURIComponent('Votre accès à l\'appli de la paroisse') + '&body=' + encodeURIComponent(invitation(a.email)) }, 'Envoyer l\'invitation par mail') : null,
            !a.connecte ? h('button', { class: 'bouton petit second', type: 'button', onclick: async (e) => { const txt = invitation(a.email); try { await navigator.clipboard.writeText(txt); e.currentTarget.textContent = 'Invitation copiée'; } catch { prompt('Copiez ce message et envoyez-le par SMS ou WhatsApp :', txt); } } }, 'Copier pour SMS ou WhatsApp') : null,
            moi.gestion ? boutonSuppr('Retirer', async () => { const r = await poster({ retirer: a.email }); g.animateurs = r.animateurs.map((x) => x.email); dessiner(r.animateurs); }) : null)))) : h('p', { class: 'message info' }, ref ? 'Aucun animateur pour l\'instant : les messages et les absences des parents vont au prêtre référent (' + ref.nom + ').' : 'Aucun animateur pour l\'instant : choisissez un prêtre référent ci-dessous pour que les parents puissent écrire au groupe.'),
        moi.gestion ? [fAjout, h('p', { class: 'discret', style: 'margin-bottom:0' }, 'Après l\'ajout, envoyez-lui l\'invitation (par mail, SMS ou WhatsApp) : il ouvre le lien et se connecte une fois avec son compte Enoria. Pas besoin de l\'ajouter aussi dans Réglages.')] : null,
        zoneRef);
    };
    dessiner((g.animateurs || []).map((email) => ({ email, connecte: false })));
    dessinerRef();
    api('/api/equipe/groupes/' + g.id + '/animateurs').then((r) => { ref = r.referent; dessiner(r.animateurs); dessinerRef(); }).catch(() => {});
    return zoneA;
  }

  // Lien de la page du groupe à donner aux familles : copier, ou QR code à projeter / imprimer (réunion de rentrée).
  function blocLienGroupe(g) {
    const url = location.origin + '/#/groupe/' + g.id;
    const qr = h('div', { class: 'qr-groupe', hidden: true });
    return h('div', { class: 'bloc' },
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Lien à donner aux familles : ', h('a', { href: url, target: '_blank', rel: 'noopener' }, url)),
      h('div', { class: 'rangee' },
        h('button', { class: 'bouton petit second', type: 'button', onclick: async (e) => { try { await navigator.clipboard.writeText(url); e.currentTarget.textContent = 'Lien copié'; } catch { prompt('Copiez ce lien :', url); } } }, 'Copier le lien'),
        h('button', { class: 'bouton petit second', type: 'button', onclick: () => {
          if (qr.hidden && typeof qrcode === 'function') { const q = qrcode(0, 'M'); q.addData(url); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
          qr.hidden = !qr.hidden;
        } }, 'QR code')),
      qr);
  }

  function editerGroupe(zone, g) {
    let seances = (g.seances || []).map((s) => ({ ...s }));
    // Version lue au chargement : le serveur refuse d'enregistrer si quelqu'un a modifié le groupe entre-temps.
    let version = g.maj?.le || '';
    // Absences annoncées par les parents, séance par séance (chargées à part).
    let absences = {};
    api('/api/equipe/groupes/' + g.id + '/absences').then((r) => { absences = r.absences || {}; refaire(); }).catch(() => {});
    const tableau = h('div');
    // Dates : les passées sont repliées ; « Annuler la séance » (familles prévenues) est séparé de « Supprimer ».
    let voirPassees = false;
    const enEdition = new Set();
    const recapAbsences = h('div');
    const refaire = () => {
      seances.sort((a, b) => a.debut.localeCompare(b.debut));
      const aujourdhui = new Date().toISOString().slice(0, 10);
      const passees = seances.filter((x) => x.debut.slice(0, 10) < aujourdhui);
      const visibles = voirPassees ? seances : seances.filter((x) => x.debut.slice(0, 10) >= aujourdhui);
      // Changer la date, l'heure ou le lieu d'une date existante (enregistré avec « Enregistrer les dates »).
      const editeur = (s) => {
        const jour = h('input', { type: 'date', value: s.debut.slice(0, 10), 'aria-label': 'Date' });
        const deb = h('input', { type: 'time', value: s.debut.slice(11, 16) === '00:00' && !s.fin ? '' : s.debut.slice(11, 16), 'aria-label': 'Début (vide = journée)' });
        const fin = h('input', { type: 'time', value: s.fin ? s.fin.slice(11, 16) : '', 'aria-label': 'Fin' });
        const lieu = h('input', { value: s.lieu || '', placeholder: 'Lieu (si différent du lieu habituel)', 'aria-label': 'Lieu' });
        const dernier = h('input', { type: 'date', value: s.jusquau || '', 'aria-label': 'Dernier jour (si plusieurs jours)' });
        return h('div', { class: 'edition-date' },
          h('div', { class: 'rangee', style: 'flex-wrap:nowrap;gap:.4rem' }, jour, deb, fin),
          h('label', { class: 'petit-label' }, 'Dernier jour ', h('span', { class: 'opt' }, '(si l\'événement dure plusieurs jours)')), dernier, lieu,
          h('div', { class: 'rangee', style: 'margin-top:.4rem' },
            h('button', { class: 'bouton petit', type: 'button', onclick: () => {
              if (!jour.value) return;
              const plusieurs = dernier.value && dernier.value > jour.value;
              s.debut = `${jour.value}T${deb.value || '00:00'}`;
              s.jusquau = plusieurs ? dernier.value : '';
              // Plusieurs jours : l'heure de fin est celle du dernier jour.
              s.fin = deb.value && fin.value ? `${plusieurs ? dernier.value : jour.value}T${fin.value}` : '';
              s.lieu = lieu.value.trim();
              enEdition.delete(s); refaire();
              alerteZone('Date modifiée : cliquez sur « Enregistrer les dates » pour la garder.', 'ok');
            } }, 'OK'),
            h('button', { class: 'lien-discret', type: 'button', onclick: () => { enEdition.delete(s); refaire(); } }, 'Annuler')));
      };
      const ligne = (s) => h('tr', { class: s.annulee ? 'seance-annulee' : null },
        h('td', {}, enEdition.has(s) ? editeur(s) : [s.parents ? [h('span', { class: 'badge' }, 'Réunion de parents'), h('br')] : null, h('strong', {}, jourLocal(s.debut), s.jusquau ? ' → ' + jourLocal(s.jusquau) : ''), h('br'), h('span', { class: 'discret' }, s.debut.slice(11, 16) === '00:00' && !s.fin ? 'journée' : [heure(s.debut), s.fin ? '–' + heure(s.fin) : '']),
          s.lieu ? [h('br'), h('span', { class: 'discret' }, s.lieu)] : null,
          h('br'), h('button', { class: 'lien-discret', type: 'button', onclick: () => { enEdition.add(s); refaire(); } }, 'Changer la date')],
          s.annulee ? [h('br'), h('span', { class: 'badge plein' }, 'Annulée')] : null,
          (absences[s.id] || []).length ? [h('br'), h('span', { class: 'badge' }, 'Absents : ' + absences[s.id].map(texteAbsent).join(', '))] : null),
        h('td', {}, h('input', { value: s.note || '', placeholder: 'Note (ex. apporter la Bible)', 'aria-label': 'Note pour cette séance', oninput: (e) => { s.note = e.target.value; } })),
        h('td', { class: 'actions-seance' },
          h('button', { class: 'bouton petit' + (s.annulee ? '' : ' second'), type: 'button', onclick: () => { s.annulee = !s.annulee; refaire(); alerteZone(s.annulee ? 'Séance marquée annulée : enregistrez pour prévenir les familles.' : 'Séance rétablie : enregistrez pour confirmer.', 'ok'); } }, s.annulee ? 'Rétablir' : 'Annuler la séance'),
          (() => { let arme = false; const b = h('button', { class: 'lien-discret', type: 'button', onclick: () => {
            if (!arme) { arme = true; b.textContent = 'Confirmer : retirer cette date ?'; setTimeout(() => { arme = false; b.textContent = 'Retirer'; }, 4000); return; }
            seances.splice(seances.indexOf(s), 1); refaire();
          } }, 'Retirer'); return b; })()));
      remplir(tableau,
        passees.length ? h('button', { class: 'lien-discret', type: 'button', onclick: () => { voirPassees = !voirPassees; refaire(); } }, voirPassees ? 'Masquer les dates passées' : `Afficher les dates passées (${passees.length})`) : null,
        visibles.length ? h('table', { class: 'seances dates-groupe' }, visibles.map(ligne)) : h('p', { class: 'vide' }, 'Aucune date à venir.'),
        seances.length ? h('button', { class: 'bouton', type: 'button', onclick: () => infos.requestSubmit() }, 'Enregistrer les dates') : null);
      const aVenir = seances.filter((x) => x.debut.slice(0, 10) >= aujourdhui && (absences[x.id] || []).length);
      remplir(recapAbsences, aVenir.length ? aVenir.map((x) => h('div', { class: 'recap-absences' }, h('p', { style: 'margin:.6rem 0 .2rem' }, h('strong', {}, jourLocal(x.debut))), listeAbsents(absences[x.id]))) : h('p', { class: 'vide' }, 'Aucune absence annoncée pour les prochaines séances.'));
    };
    refaire();

    // Vacances scolaires (Réglages) : à sauter dans une série hebdomadaire.
    let vacances = [];
    const caseVacances = h('label', { class: 'case', hidden: true }, h('input', { type: 'checkbox', name: 'sauterVacances', checked: true }), 'Sauter les vacances scolaires');
    api('/api/contenus?vacances=1').then((c) => { vacances = c.vacances || []; if (vacances.length) { caseVacances.hidden = false; caseVacances.append(' (' + vacances.length + ' période' + (vacances.length > 1 ? 's' : '') + ', voir Réglages)'); } }).catch(() => {});
    const ajout = h('form', {},
      h('div', { class: 'rangee' },
        h('div', { style: 'flex:2' }, h('label', {}, 'Date'), h('input', { name: 'date', type: 'date', required: true })),
        h('div', { style: 'flex:1' }, h('label', {}, 'Début ', h('span', { class: 'opt' }, '(vide = journée)')), h('input', { name: 'debut', type: 'time' })),
        h('div', { style: 'flex:1' }, h('label', {}, 'Fin'), h('input', { name: 'fin', type: 'time' }))),
      h('label', {}, 'Dernier jour ', h('span', { class: 'opt' }, '(si l\'événement dure plusieurs jours, ex. un pèlerinage du 3 au 8 avril)')), h('input', { name: 'dernier', type: 'date' }),
      h('label', {}, 'Lieu ', h('span', { class: 'opt' }, '(si différent du lieu habituel)')), h('input', { name: 'lieu' }),
      h('div', { class: 'rangee' },
        h('div', { style: 'flex:1;min-width:11rem' }, h('label', {}, 'Répéter'), h('select', { name: 'frequence' },
          h('option', { value: 'semaine' }, 'Chaque semaine'), h('option', { value: 'quinzaine' }, 'Toutes les deux semaines'), h('option', { value: 'mois' }, 'Chaque mois (même rang, ex. 1er dimanche)'))),
        h('div', { style: 'flex:1;min-width:11rem' }, h('label', {}, 'Jusqu\'au ', h('span', { class: 'opt' }, '(vide = une seule date)')), h('input', { name: 'jusqua', type: 'date' }))),
      caseVacances,
      h('button', { class: 'bouton second', type: 'submit' }, 'Ajouter'));
    ajout.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(ajout));
      // Un seul événement sur plusieurs jours (pas de répétition).
      if (d.dernier && d.dernier > d.date) {
        seances.push({ debut: `${d.date}T${d.debut || '00:00'}`, fin: d.debut && d.fin ? `${d.dernier}T${d.fin}` : '', jusquau: d.dernier, lieu: d.lieu || '', note: '', annulee: false });
        ajout.reset(); refaire();
        alerteZone('Événement ajouté sur plusieurs jours. N\'oubliez pas d\'enregistrer.', 'ok');
        return;
      }
      const fin = d.jusqua && d.jusqua > d.date ? d.jusqua : d.date;
      // Dates de la série : chaque semaine, toutes les deux semaines, ou chaque mois au même rang (« 2e samedi », « dernier dimanche »).
      const premier = new Date(d.date + 'T12:00:00Z');
      const rang = Math.ceil(premier.getUTCDate() / 7), jourSem = premier.getUTCDay();
      const nieme = (a, m) => { // n-ième jourSem du mois (rang 5 = le dernier)
        const d1 = new Date(Date.UTC(a, m, 1, 12)); let j = 1 + ((jourSem - d1.getUTCDay() + 7) % 7) + (rang - 1) * 7;
        const dernierJour = new Date(Date.UTC(a, m + 1, 0, 12)).getUTCDate(); while (j > dernierJour) j -= 7;
        return new Date(Date.UTC(a, m, j, 12));
      };
      const suivante = (x, k) => d.frequence === 'mois' ? nieme(premier.getUTCFullYear(), premier.getUTCMonth() + k) : new Date(premier.getTime() + k * (d.frequence === 'quinzaine' ? 14 : 7) * 86400000);
      let n = 0, sautees = 0;
      for (let k = 0; k < 120 && n < 60; k++) {
        const j = suivante(premier, k).toISOString().slice(0, 10);
        if (j > fin) break;
        if (d.sauterVacances && vacances.some((v) => j >= v.du && j <= v.au)) { sautees++; continue; }
        seances.push({ debut: `${j}T${d.debut || '00:00'}`, fin: d.debut && d.fin ? `${j}T${d.fin}` : '', lieu: d.lieu || '', note: '', annulee: false });
        n++;
      }
      ajout.reset();
      refaire();
      alerteZone(`${n} date(s) ajoutée(s)` + (sautees ? `, ${sautees} semaine(s) de vacances sautée(s)` : '') + `. N'oubliez pas d'enregistrer.`, 'ok');
    });

    // Coller plusieurs dates d'un coup (depuis le guide, un PDF, un mail…) : aperçu, puis ajout aux dates du groupe.
    const zoneApercu = h('div');
    const texteDates = h('textarea', { style: 'min-height:7rem', placeholder: 'Une date par ligne, telle qu\'écrite dans le guide, par exemple :\nSamedi 12 décembre 10h-11h30\n9 et 23 janvier, 6 février\n12/03 de 14h à 15h30' });
    const lieuDates = h('input', { maxlength: 200, placeholder: g.lieu ? 'vide = ' + g.lieu : '' });
    const debutDefaut = h('input', { type: 'time' }), finDefaut = h('input', { type: 'time' });
    const collerDates = h('div', { class: 'bloc' },
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Copiez les dates depuis le guide paroissial, un PDF ou un mail, collez-les ici, puis « Lire les dates ». Vous verrez la liste avant de l\'ajouter.'),
      texteDates,
      h('div', { class: 'rangee' },
        h('div', { style: 'flex:1' }, h('label', {}, 'Heure de début ', h('span', { class: 'opt' }, '(si la ligne n\'en donne pas)')), debutDefaut),
        h('div', { style: 'flex:1' }, h('label', {}, 'Heure de fin'), finDefaut)),
      h('label', {}, 'Lieu ', h('span', { class: 'opt' }, '(si différent du lieu habituel)')), lieuDates,
      h('button', { class: 'bouton second', type: 'button', style: 'margin-top:.6rem', onclick: () => {
        const { seances: lues, ignorees } = lireDates(texteDates.value);
        // Heures par défaut pour les lignes qui n'en donnent pas.
        for (const x of lues) if (x.debut.endsWith('T00:00') && debutDefaut.value) { x.debut = x.debut.slice(0, 11) + debutDefaut.value; x.fin = finDefaut.value ? (x.jusquau || x.debut.slice(0, 10)) + 'T' + finDefaut.value : ''; }
        const aujourdhuiIso = jourParis(0);
        const passees = lues.filter((x) => (x.jusquau || x.debut.slice(0, 10)) < aujourdhuiIso).length;
        const nouvelles = lues.filter((x) => (x.jusquau || x.debut.slice(0, 10)) >= aujourdhuiIso && !seances.some((s) => s.debut === x.debut));
        remplir(zoneApercu,
          lues.length ? h('p', { style: 'margin:.8rem 0 .3rem' }, h('b', {}, nouvelles.length + ' date' + (nouvelles.length > 1 ? 's' : '') + ' à ajouter'), lues.length - passees > nouvelles.length ? ' (' + (lues.length - passees - nouvelles.length) + ' déjà dans le groupe)' : '', passees ? ' · ' + passees + ' date' + (passees > 1 ? 's' : '') + ' déjà passée' + (passees > 1 ? 's' : '') + ', mise' + (passees > 1 ? 's' : '') + ' de côté' : '') : null,
          nouvelles.length ? h('ul', { class: 'apercu-dates' }, nouvelles.map((x) => h('li', {}, libelleSeance(x)))) : null,
          ignorees.length ? h('div', { class: 'message erreur' }, 'Lignes non comprises (aucune date trouvée) : ', h('br'), ignorees.slice(0, 10).join(' · ')) : null,
          nouvelles.length ? h('button', { class: 'bouton', type: 'button', onclick: () => {
            for (const x of nouvelles) seances.push({ ...x, lieu: lieuDates.value.trim(), note: '', annulee: false });
            texteDates.value = ''; remplir(zoneApercu); refaire();
            alerteZone(nouvelles.length + ' date(s) ajoutée(s). N\'oubliez pas d\'enregistrer le groupe.', 'ok');
          } }, 'Ajouter ces ' + nouvelles.length + ' dates') : null);
      } }, 'Lire les dates'),
      zoneApercu);

    const infos = formulaireGroupe(g, async (donnees) => {
      const r = await api('/api/equipe/groupes/' + g.id, 'PUT', { ...donnees, seances, version });
      version = r.groupe.maj.le;
      if (r.diffusion) { const b = await diffuser(r.diffusion, 'Enregistré. Notification aux familles'); alerteZone('Enregistré. ' + bilanEnvoi(b), b.echecs ? 'erreur' : 'ok'); }
      else alerteZone('Enregistré.', 'ok');
      setTimeout(afficher, r.diffusion ? 2500 : 900);
    }, 'Enregistrer le groupe et ses dates');

    // ----- Réunion de parents : date, horaire, lieu ; ajoutée aux dates du groupe, familles prévenues -----
    function formReunion() {
      const date = h('input', { type: 'date', required: true, min: jourParis(0) });
      const debut = h('input', { type: 'time', required: true, value: '10:00' });
      const fin = h('input', { type: 'time', value: '11:00' });
      const lieu = h('input', { required: true, maxlength: 200, value: g.lieu || '', placeholder: 'ex. Salle paroissiale' });
      const message = h('textarea', { maxlength: 300, style: 'min-height:3.5rem', placeholder: 'ex. Présentation de l\'année et de la retraite de première communion.' });
      const notif = h('input', { type: 'checkbox', checked: true });
      const f = h('form', { id: 'reunion-parents', class: 'bloc' },
        h('p', { class: 'discret', style: 'margin-top:0' }, 'Elle s\'ajoute aux dates du groupe : les familles qui le suivent la voient sur leur accueil et dans l\'agenda de leur téléphone, et reçoivent un rappel la veille.'),
        h('div', { class: 'rangee', style: 'align-items:flex-end;flex-wrap:wrap' },
          h('div', { style: 'flex:2;min-width:9rem' }, h('label', {}, 'Date'), date),
          h('div', { style: 'flex:1;min-width:6rem' }, h('label', {}, 'Début'), debut),
          h('div', { style: 'flex:1;min-width:6rem' }, h('label', {}, 'Fin ', h('span', { class: 'opt' }, '(facultatif)')), fin)),
        h('label', {}, 'Lieu'), lieu,
        h('label', {}, 'Message aux parents ', h('span', { class: 'opt' }, '(facultatif)')), message,
        h('label', { class: 'case' }, notif, 'Prévenir tout de suite les familles par notification'),
        h('button', { class: 'bouton', type: 'submit' }, 'Ajouter la réunion'));
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!f.reportValidity()) return;
        const b = f.querySelector('button[type=submit]'); b.disabled = true;
        try {
          const r = await api('/api/equipe/groupes/' + g.id + '/reunion', 'POST', { date: date.value, debut: debut.value, fin: fin.value, lieu: lieu.value, message: message.value, notifier: notif.checked });
          const bilan = r.diffusion ? await diffuser(r.diffusion, 'Réunion de parents') : null;
          editerGroupe(zone, r.groupe);
          alerteZone('Réunion de parents ajoutée aux dates du groupe.' + (bilan ? ' ' + bilanEnvoi(bilan) : ''), bilan && bilan.echecs ? 'erreur' : 'ok');
        } catch (err) { alerteZone(err.message); b.disabled = false; }
      });
      return f;
    }

    // ----- Fil d'annonces aux familles (texte + image ou PDF facultatif), avec notification -----
    const filAnnonces = h('div');
    const fDateA = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const dessinerFil = () => {
      const texteA = h('textarea', { name: 'texte', maxlength: 500, required: true, style: 'min-height:4rem', placeholder: 'ex. Samedi, rendez-vous directement à l\'église à 14h. Pensez à l\'autorisation de sortie ci-jointe.' });
      const fichierA = h('input', { type: 'file', name: 'fichier', accept: 'application/pdf,image/jpeg,image/png,image/webp' });
      const fA = h('form', { id: 'message-familles' },
        h('label', {}, 'Message aux familles ', h('span', { class: 'opt' }, '(500 caractères au plus)')), texteA,
        h('label', {}, 'Pièce jointe ', h('span', { class: 'opt' }, '(facultatif : PDF ou image, 5 Mo au plus)')), fichierA,
        h('p', { class: 'message erreur', style: 'margin:.6rem 0' }, 'Jamais de photos d\'enfants : seulement des documents (autorisation, programme, plan d\'accès…).'),
        h('button', { class: 'bouton', type: 'submit' }, 'Publier et prévenir les familles'));
      fA.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!texteA.value.trim()) return;
        const bouton = fA.querySelector('button[type=submit]');
        bouton.disabled = true;
        try {
          let fichier = null;
          const f = fichierA.files[0];
          if (f) {
            if (f.size > 5 * 1024 * 1024) throw new Error('Le fichier dépasse 5 Mo.');
            const rep = await fetch('/api/equipe/fichiers?groupe=' + g.id + '&nom=' + encodeURIComponent(f.name), { method: 'PUT', headers: { 'Content-Type': f.type || 'application/octet-stream' }, body: f, credentials: 'same-origin' });
            const d = await rep.json().catch(() => ({}));
            if (!rep.ok) throw new Error(d.erreur || 'Erreur ' + rep.status);
            fichier = d.fichier.id;
          }
          const r = await api('/api/equipe/groupes/' + g.id + '/notifier', 'POST', { texte: texteA.value, fichier });
          // Le dernier message devient aussi le « message du moment » : reporté dans le formulaire pour ne pas être renvoyé.
          const champMessage = infos.querySelector('[name=message]');
          if (champMessage) champMessage.value = r.message;
          version = r.version;
          g.annonces = r.annonces;
          dessinerFil();
          const b = await diffuser(r.diffusion, 'Annonce aux familles');
          alerteZone('Annonce publiée. ' + bilanEnvoi(b), b.echecs ? 'erreur' : 'ok');
        } catch (err) { alerteZone(err.message); bouton.disabled = false; }
      });
      remplir(filAnnonces,
        h('p', { class: 'discret' }, 'L\'annonce reste affichée sur la page du groupe (la plus récente en haut, effacée au bout de 3 mois) et part en notification aux familles qui suivent le groupe.'),
        fA,
        (g.annonces || []).length ? h('div', { style: 'margin-top:1rem' }, g.annonces.map((x) => h('div', { class: 'bloc' },
          h('p', { class: 'discret', style: 'margin:0' }, fDateA.format(new Date(x.le)) + (x.par ? ' · ' + x.par : '')),
          h('p', { style: 'white-space:pre-line' }, x.texte),
          x.fichier ? h('p', {}, h('a', { href: '/api/fichiers/' + x.fichier.id, target: '_blank', rel: 'noopener' }, x.fichier.nom)) : null,
          boutonSuppr('Supprimer cette annonce', async () => { const r = await api('/api/equipe/groupes/' + g.id + '/annonces/' + x.id, 'DELETE'); g.annonces = r.annonces; version = r.version; const champ = infos.querySelector('[name=message]'); if (champ && r.message !== undefined) champ.value = r.message; dessinerFil(); })))) : null);
    };
    dessinerFil();

    remplir(zone, 
      h('button', { class: 'retour', type: 'button', style: 'background:none;border:0;padding:0;font:inherit', onclick: afficher }, '‹ Tous les groupes'),
      h('h2', { style: 'margin-top:.4rem' }, g.nom),
      (g.type || 'groupe') === 'groupe' || (g.animateurs || []).length ? [h('h2', {}, 'Animateurs et catéchistes'), blocAnimateurs(g, (v) => { version = v; })] : null,
      blocLienGroupe(g),
      h('h2', {}, 'Annonces aux familles'), filAnnonces,
      (g.type || 'groupe') === 'evenement' ? null : [h('h2', {}, 'Réunion de parents'), formReunion()],
      h('h2', {}, 'Absences annoncées'), recapAbsences,
      h('h2', {}, 'Dates'), tableau,
      h('h2', {}, 'Ajouter des dates'), ajout,
      h('h2', {}, 'Coller plusieurs dates'), collerDates,
      g.type === 'evenement' ? [h('h2', {}, 'Prévenir les familles des groupes concernés'), h('div', { class: 'bloc' },
        h('p', { class: 'discret', style: 'margin-top:0' }, (g.groupesLies || []).length
          ? 'Groupes concernés : ' + tousLesGroupes.filter((x) => (g.groupesLies || []).includes(x.id)).map((x) => x.nom).join(', ') + '. Les familles qui suivent ces groupes reçoivent une notification avec le nom, la prochaine date et le lieu de l\'événement.'
          : 'Cochez les groupes concernés dans « Infos » ci-dessous, puis enregistrez. Vous pourrez ensuite prévenir leurs familles.'),
        (g.groupesLies || []).length && moi.gestion ? h('button', { class: 'bouton', type: 'button', onclick: async (e) => {
          const bt = e.currentTarget; bt.disabled = true;
          try { const r = await api('/api/equipe/groupes/' + g.id + '/prevenir', 'POST', {}); const b = await diffuser(r.diffusion, 'Notification aux familles'); alerteZone(bilanEnvoi(b), b.echecs ? 'erreur' : 'ok'); }
          catch (err) { alerteZone(err.message); }
          bt.disabled = false;
        } }, 'Prévenir les familles') : null)] : null,
      h('h2', {}, 'Infos'), infos,
      moi.gestion ? h('div', { style: 'margin-top:2rem' }, boutonSuppr('Supprimer ce groupe', async () => { await api('/api/equipe/groupes/' + g.id, 'DELETE'); afficher(); })) : null);
    window.scrollTo(0, 0);
  }

  // ---------- Messages des parents aux animateurs (groupes de la personne connectée) ----------
  async function messages(zone, ouvert) {
    let d;
    try { d = await api('/api/equipe/messages'); } catch (e) { remplir(zone, msg(e.message)); return; }
    const fDateM = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const enTete = h('div', { class: 'rangee', style: 'justify-content:space-between;margin-bottom:.6rem' },
      h('p', { class: 'discret', style: 'margin:0' }, 'Seuls les animateurs du groupe lisent ces messages. Les parents ne laissent aucune coordonnée : répondez ici, la réponse arrive dans leur appli. Effacés 3 mois après le dernier message.'),
      boutonAlerte());
    if (ouvert) {
      let f;
      try { ({ fil: f } = await api('/api/equipe/messages/' + ouvert.groupe + '/' + ouvert.id)); } catch (e) { remplir(zone, msg(e.message)); return; }
      const reponse = h('textarea', { maxlength: 800, style: 'min-height:5rem', placeholder: 'Votre réponse, que le parent lira dans l\'appli.' });
      remplir(zone, enTete,
        h('button', { class: 'retour', type: 'button', style: 'background:none;border:0;padding:0;font:inherit', onclick: () => messages(zone) }, '‹ Tous les messages'),
        h('h2', { style: 'margin:.3rem 0 .2rem' }, 'Parent de ' + f.prenom),
        h('p', { class: 'discret', style: 'margin-top:0' }, ouvert.groupeNom || ''),
        h('div', { class: 'conversation' }, f.messages.map((m) => h('div', { class: 'bulle ' + (m.de === 'parent' ? 'parent' : 'nous') },
          h('p', {}, m.texte), h('small', {}, (m.de === 'parent' ? 'Parent' : (m.par || 'Animateurs')) + ' · ' + fDateM.format(new Date(m.le)))))),
        h('label', {}, 'Répondre'), pastillesReponses(REPONSES_ANIMATEURS, reponse), reponse,
        h('div', { class: 'rangee', style: 'margin-top:.6rem' },
          h('button', { class: 'bouton petit', type: 'button', onclick: async (e) => {
            if (!reponse.value.trim()) return;
            e.currentTarget.disabled = true;
            try { await api('/api/equipe/messages/' + ouvert.groupe + '/' + ouvert.id, 'POST', { texte: reponse.value }); alerteZone('Réponse envoyée.', 'ok'); messages(zone, ouvert); } catch (err) { alerteZone(err.message); e.currentTarget.disabled = false; }
          } }, 'Envoyer la réponse'),
          boutonSuppr('Supprimer la conversation', async () => { await api('/api/equipe/messages/' + ouvert.groupe + '/' + ouvert.id, 'DELETE'); messages(zone); })));
      return;
    }
    remplir(zone, enTete,
      d.fils.length ? h('div', {}, d.fils.map((f) => h('button', {
        type: 'button', class: 'ligne-demande' + (f.attente ? ' neuve' : ''),
        onclick: () => messages(zone, f),
      },
        h('span', { class: 'haut' }, h('strong', {}, 'Parent de ' + (f.prenom || '?')), h('span', { class: 'discret' }, f.maj ? fDateM.format(new Date(f.maj)) : '')),
        h('span', { class: 'bas' }, f.attente ? h('span', { class: 'badge' }, 'À répondre') : h('span', { class: 'badge ok' }, 'Répondu'), ' ', f.groupeNom, ' — ', f.extrait || ''))))
        : h('p', { class: 'vide' }, 'Aucun message pour l\'instant. Les parents qui suivent vos groupes peuvent vous écrire depuis la page du groupe.'));
  }

  // ---------- Statistiques anonymes (prêtres, secrétariat) ----------
  // ---------- Statistiques (secrétariat et prêtres) : quatre onglets, simples compteurs sans donnée personnelle ----------
  let sousOngletStats = 'frequentation';
  // Barres horizontales d'une seule couleur, valeur écrite au bout (lisible sans couleur, survol = libellé et valeur).
  function barresStats(lignes, { pct = false } = {}) {
    const total = lignes.reduce((a, l) => a + l.n, 0);
    const max = Math.max(1, ...lignes.map((l) => l.n));
    return h('div', { class: 'barres-stats', role: 'table' }, lignes.map((l) => {
      const p = total ? Math.round(100 * l.n / total) : 0;
      return h('div', { class: 'ligne-barre', role: 'row', title: `${l.libelle} : ${l.n}` + (pct ? ` (${p} %)` : '') },
        h('span', { class: 'lib', role: 'cell' }, l.libelle),
        h('span', { class: 'piste', 'aria-hidden': 'true' }, l.n ? h('i', { style: `width:${Math.max(1.5, 100 * l.n / max)}%` }) : null),
        h('b', { role: 'cell' }, String(l.n) + (pct ? ` · ${p} %` : '')));
    }));
  }
  const fSemaine = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const semaineDu = (iso) => 'sem. du ' + fSemaine.format(new Date(iso.slice(0, 10) + 'T12:00:00Z'));
  const dureeTexte = (hr) => hr === null || hr === undefined ? '—' : hr < 1 ? 'moins d\'1 h' : hr < 24 ? Math.round(hr) + ' h' : (hr / 24).toFixed(1).replace('.', ',') + ' j';
  const tuileStat = (valeur, texte) => h('div', { class: 'bloc' }, h('b', {}, String(valeur)), h('span', {}, texte));
  const NOMS_PAGES = { accueil: 'Accueil', messes: 'Messes', demarches: 'Démarches', groupes: 'Liste des groupes', groupe: 'Page d\'un groupe', 'mon-enfant': 'Suivre le groupe de mon enfant',
    evenements: 'À venir', agenda: 'À venir', services: 'Coups de main', service: 'Un coup de main ou service', sacrements: 'Sacrements', feuille: 'Annonces de la semaine',
    inscriptions: 'Inscriptions', donnees: 'Vos données', notifications: 'Notifications', sondage: 'Sondage', installer: 'Installer l\'appli', 'mes-demandes': 'Mes demandes', merci: 'Demande envoyée' };
  const nomPageStat = (p) => {
    const [a, b] = String(p || '').split('/');
    if (a === 'demande') return 'Démarche : ' + (LIBELLES[b] || b || '?').toLowerCase();
    if (a === 'sacrement') return 'Fiche : ' + (b || '?');
    return NOMS_PAGES[a] || a;
  };
  const NOMS = { installee: 'Appli installée', navigateur: 'Dans le navigateur', iphone: 'iPhone', android: 'Android', ordinateur: 'Ordinateur', autre: 'Autre téléphone',
    fr: 'Français', pt: 'Portugais', en: 'Anglais', ta: 'Tamoul' };
  const versLignes = (o) => Object.entries(o || {}).map(([k, n]) => ({ libelle: NOMS[k] || k, n })).sort((a, b) => b.n - a.n);

  async function stats(zone) {
    const chip = (id, texte) => h('button', { type: 'button', class: sousOngletStats === id ? 'actif' : '', onclick: () => { sousOngletStats = id; remplir(zone); stats(zone); } }, texte);
    const contenu = h('div', {}, h('p', { class: 'discret' }, 'Chargement…'));
    remplir(zone,
      h('div', { class: 'onglets', style: 'flex-wrap:wrap' }, chip('frequentation', 'Fréquentation'), chip('demandes', 'Demandes'), chip('abonnes', 'Notifications'), chip('participation', 'Participation')),
      h('p', { class: 'discret' }, 'Simples compteurs, sans aucun nom ni coordonnée.'),
      contenu);
    try {
      if (sousOngletStats === 'frequentation') remplir(contenu, await statsFrequentation());
      else {
        const d = await api('/api/equipe/stats');
        remplir(contenu, sousOngletStats === 'demandes' ? statsDemandes(d) : sousOngletStats === 'abonnes' ? statsAbonnes(d) : statsParticipation(d));
      }
    } catch (e) { remplir(contenu, msg(e.message)); }
  }

  async function statsFrequentation() {
    const f = await api('/api/equipe/frequentation');
    if (!f.relie) return h('div', { class: 'bloc' },
      h('h3', { style: 'margin-top:0' }, 'La lecture de la fréquentation n\'est pas encore reliée'),
      h('p', {}, f.comptage ? 'L\'appli compte déjà les visites (anonymement). Pour lire les chiffres ici, il manque une clé de lecture Cloudflare, à créer une seule fois :' : 'Le comptage des visites n\'est pas encore en marche : il faut d\'abord activer le service Analytics Engine de Cloudflare (gratuit), puis le relier dans wrangler.toml. Pour lire ensuite les chiffres ici, il faudra aussi une clé de lecture, à créer une seule fois :'),
      h('ol', {},
        h('li', {}, 'Sur dash.cloudflare.com : votre profil › Jetons d\'API › Créer un jeton › Jeton personnalisé.'),
        h('li', {}, 'Autorisation : Compte › Account Analytics › Lire. Créez le jeton et copiez-le.'),
        h('li', {}, 'Dans le Terminal, lancez sh publier.sh : à l\'étape « Statistiques », collez le jeton (il ne s\'affiche pas).')),
      h('p', { class: 'discret' }, 'Les chiffres de fréquentation sont gardés 3 mois par Cloudflare.'));
    const semaines = f.parSemaine || [];
    const derniere = semaines[semaines.length - 1];
    const jours = f.parJour || [];
    const aujourdhui = jourParis(0);
    const auj = jours.find((j) => j.jour === aujourdhui)?.n || 0;
    const moyenne = jours.length ? Math.round(jours.reduce((a, j) => a + j.n, 0) / jours.length) : 0;
    const modes = f.modes || {};
    const totalModes = Object.values(modes).reduce((a, b) => a + b, 0);
    const notifs = f.notifications || [];
    const envoyees = notifs.reduce((a, s) => a + s.envoyees, 0), ouvertes = notifs.reduce((a, s) => a + s.ouvertes, 0);
    if (!semaines.length && !jours.length) return h('p', { class: 'panneau vide-pro' }, 'Pas encore de visite comptée : les chiffres apparaîtront après les premières ouvertures de l\'appli.');
    return [
      h('div', { class: 'tuiles-stats' },
        tuileStat(derniere ? derniere.n : 0, 'téléphones cette semaine'),
        tuileStat(auj, 'téléphones aujourd\'hui'),
        tuileStat(moyenne, 'par jour en moyenne (30 jours)'),
        tuileStat(totalModes ? Math.round(100 * (modes.installee || 0) / totalModes) + ' %' : '—', 'des visites depuis l\'appli installée')),
      h('h2', {}, 'Téléphones qui ont ouvert l\'appli, par semaine'),
      h('p', { class: 'discret' }, 'Chaque téléphone compte une fois par semaine, quel que soit le nombre de visites.'),
      semaines.length ? barresStats(semaines.map((s) => ({ libelle: semaineDu(s.semaine), n: s.n }))) : h('p', { class: 'vide' }, 'Pas encore de semaine complète.'),
      h('h2', {}, 'Pages les plus consultées (30 jours)'),
      (f.pages || []).length ? barresStats(f.pages.map((p) => ({ libelle: nomPageStat(p.page), n: p.n }))) : h('p', { class: 'vide' }, 'Rien pour l\'instant.'),
      h('h2', {}, 'Notifications aux paroissiens'),
      h('p', { class: 'discret' }, envoyees ? `${envoyees} remises aux téléphones, ${ouvertes} touchées pour ouvrir l'appli (${Math.round(100 * ouvertes / envoyees)} %), sur 12 semaines.` : 'Aucune notification envoyée sur la période.'),
      notifs.length ? h('table', { class: 'seances' }, h('thead', {}, h('tr', {}, h('th', {}, 'Semaine'), h('th', {}, 'Envoyées'), h('th', {}, 'Ouvertes'))),
        h('tbody', {}, notifs.slice().reverse().map((s) => h('tr', {}, h('td', {}, semaineDu(s.semaine)), h('td', {}, String(s.envoyees)), h('td', {}, String(s.ouvertes)))))) : null,
      h('h2', {}, 'Comment on ouvre l\'appli (28 jours)'),
      h('div', { class: 'grille-stats' },
        h('div', {}, h('h3', {}, 'Installée ou non'), barresStats(versLignes(f.modes), { pct: true })),
        h('div', {}, h('h3', {}, 'Appareil'), barresStats(versLignes(f.appareils), { pct: true })),
        h('div', {}, h('h3', {}, 'Langue choisie'), barresStats(versLignes(f.langues), { pct: true }))),
      h('p', { class: 'discret' }, 'Ces proportions comptent une visite par téléphone et par jour.'),
    ];
  }

  function statsDemandes(d) {
    const mois = Object.keys(d.demandes.parMois).sort().reverse();
    const types = Object.keys(LIBELLES);
    const fMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
    const st = d.demandes.parStatut || {};
    return [
      h('p', { class: 'discret' }, 'Les demandes sont effacées au bout de 6 mois (les intentions au bout de 3) : les chiffres portent sur cette période.'),
      h('div', { class: 'tuiles-stats' },
        tuileStat(d.demandes.total, 'demandes et intentions'),
        tuileStat(dureeTexte(d.demandes.delaiMedianHeures), 'délai médian de prise en charge'),
        tuileStat(dureeTexte(d.demandes.delaiTraiteeHeures), 'délai médian jusqu\'à « Traitée »'),
        tuileStat(d.demandes.confiees, 'demandes confiées à un prêtre')),
      d.demandes.avecDelaiTraitee ? null : h('p', { class: 'discret' }, 'Le délai jusqu\'à « Traitée » se calcule à partir du 11 décembre 2026 (date où l\'appli a commencé à le noter).'),
      h('h2', {}, 'Où en sont les demandes (hors intentions)'),
      barresStats([{ libelle: 'Reçues', n: st.nouvelle || 0 }, { libelle: 'En cours', n: st.en_cours || 0 }, { libelle: 'Traitées', n: st.traitee || 0 }], { pct: true }),
      h('h2', {}, 'Demandes par mois'),
      mois.length ? h('div', { class: 'defile-stats' }, h('table', { class: 'seances' }, h('thead', {}, h('tr', {}, h('th', {}, 'Mois'), types.map((t) => h('th', {}, LIBELLES[t])))),
        h('tbody', {}, mois.map((m) => h('tr', {}, h('td', {}, fMois.format(new Date(m + '-15'))), types.map((t) => h('td', {}, String(d.demandes.parMois[m][t] || 0))))))))
        : h('p', { class: 'vide' }, 'Aucune demande pour l\'instant.'),
    ];
  }

  function statsAbonnes(d) {
    const t = d.telephones;
    return [
      h('div', { class: 'tuiles-stats' },
        tuileStat(t.total, 'téléphones qui reçoivent des notifications'),
        tuileStat(t.annonces, 'abonnés aux annonces de la paroisse'),
        tuileStat(t.avecGroupe, 'suivent au moins un groupe'),
        tuileStat(t.rappel, 'reçoivent le rappel la veille des séances')),
      h('h2', {}, 'Langue des téléphones abonnés'),
      barresStats(versLignes(t.langues), { pct: true }),
      h('h2', {}, 'Familles abonnées à chaque groupe'),
      t.groupes.length ? barresStats(t.groupes.map((g) => ({ libelle: g.nom, n: g.n }))) : h('p', { class: 'vide' }, 'Aucune famille abonnée pour l\'instant.'),
    ];
  }

  function statsParticipation(d) {
    const services = d.services || [];
    const sansReponse = services.filter((s) => !s.volontaires).length;
    const volontaires = services.reduce((a, s) => a + s.volontaires, 0);
    const salleMois = Object.entries(d.salle?.parMois || {}).sort();
    const fMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
    return [
      h('div', { class: 'tuiles-stats' },
        tuileStat(services.length, 'coups de main et services en ligne'),
        tuileStat(volontaires, 'volontaires et personnes intéressées'),
        tuileStat(sansReponse, 'sans aucune réponse pour l\'instant'),
        tuileStat(d.intentions.total, 'intentions de prière (3 mois)')),
      h('h2', {}, 'Coups de main et services'),
      services.length ? h('div', { class: 'defile-stats' }, h('table', { class: 'seances' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Service'), h('th', {}, 'Réponses'), h('th', {}, 'En ligne depuis'), h('th', {}, 'Relances'))),
        h('tbody', {}, services.slice().sort((a, b) => a.volontaires - b.volontaires).map((s) => h('tr', {},
          h('td', {}, s.titre, s.genre === 'poste' ? h('small', { class: 'discret' }, ' · service à pourvoir') : null),
          h('td', {}, s.places ? `${s.volontaires} / ${s.places}` : String(s.volontaires)),
          h('td', {}, s.publie ? Math.max(0, Math.floor((Date.now() - Date.parse(s.publie)) / 86400000)) + ' j' : '—'),
          h('td', {}, String(s.relances))))))) : h('p', { class: 'vide' }, 'Aucun coup de main en ligne.'),
      (d.appels || []).length ? [h('h2', {}, 'Appels'), barresStats(d.appels.map((a) => ({ libelle: a.titre, n: a.interesses })))] : null,
      h('h2', {}, 'Sondages'),
      (d.sondages || []).length ? barresStats(d.sondages.map((s) => ({ libelle: s.question + (s.nbQuestions > 1 ? ` (+${s.nbQuestions - 1} questions)` : ''), n: s.votes }))) : h('p', { class: 'vide' }, 'Aucun sondage gardé.'),
      h('h2', {}, 'Intentions de prière par semaine'),
      d.intentions.parSemaine.length ? barresStats(d.intentions.parSemaine.map((s) => ({ libelle: semaineDu(s.lundi), n: s.n }))) : h('p', { class: 'vide' }, 'Aucune intention gardée.'),
      h('h2', {}, 'Conversations des parents avec les animateurs (3 mois)'),
      (d.messages || []).length ? barresStats(d.messages.map((m) => ({ libelle: m.nom, n: m.n }))) : h('p', { class: 'vide' }, 'Aucune conversation pour l\'instant.'),
      h('h2', {}, 'Réservations de salle'),
      h('p', { class: 'discret' }, `${d.salle?.aVenir || 0} réservation(s) à venir. Les réservations passées sont oubliées 30 jours après leur date.`),
      salleMois.length ? barresStats(salleMois.map(([m, n]) => ({ libelle: fMois.format(new Date(m + '-15')), n }))) : null,
    ];
  }

  let sousOngletAnnonces = 'feuille';
  // ---------- Circuit de la feuille : déposée par le secrétariat, validée par un prêtre, puis publiée ----------
  // Le bloc du brouillon en attente : « Valider et publier » ou « Demander une correction » pour les autres,
  // l'état et « Abandonner » pour la personne qui l'a déposée. « apres » redessine la page.
  function blocFeuilleAValider(b, apres) {
    const fLe = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
    const voir = h('a', { class: 'bouton second petit', href: '/api/equipe/feuille-brouillon?pdf=1&v=' + b.id, 'data-pdf': b.titre || 'Annonces de la semaine' }, 'Voir le PDF');
    const entete = [
      h('p', { style: 'margin:0;font-weight:600' }, b.titre),
      h('p', { class: 'discret', style: 'margin:.2rem 0 0' }, 'Déposées par ' + (b.deMoi ? 'vous' : b.par || 'le secrétariat') + ', ' + fLe.format(new Date(b.le))
        + (b.notifier ? ' · notification aux paroissiens à la publication' : ' · sans notification')),
    ];
    const correction = b.statut === 'a_corriger'
      ? h('div', { class: 'message attention', style: 'margin:.7rem 0 0' }, h('b', {}, 'Correction demandée' + (b.corrigePar ? ' par ' + b.corrigePar : '') + ' : '), b.commentaire)
      : null;
    let actions;
    if (b.deMoi) {
      actions = [h('p', { class: 'discret', style: 'margin:.7rem 0' }, b.statut === 'a_corriger'
        ? 'Déposez la version corrigée avec l\'onglet « Annonces de la semaine » : elle remplacera celle-ci.'
        : 'Un prêtre (ou une autre personne du secrétariat) doit les valider : il a été prévenu. Elles seront publiées dès leur validation.'),
      h('div', { class: 'actions-feuille' }, voir, boutonSuppr('Abandonner ces annonces', async () => { await api('/api/equipe/feuille-brouillon', 'DELETE'); apres(); }))];
    } else {
      const commentaire = h('textarea', { maxlength: 1000, style: 'min-height:4rem', placeholder: 'ex. Corriger l\'heure de la messe de mardi (18h30 et non 18h).' });
      const zoneCorr = h('div', { hidden: true },
        h('label', {}, 'Ce qu\'il faut corriger'), commentaire,
        h('button', { class: 'bouton second petit', type: 'button', style: 'margin-top:.5rem', onclick: async (e) => {
          if (!commentaire.value.trim()) { commentaire.focus(); return; }
          e.target.disabled = true;
          try { await api('/api/equipe/feuille-brouillon', 'POST', { action: 'corriger', id: b.id, commentaire: commentaire.value }); await apres(); alerteZone('Demande de correction envoyée à ' + (b.par || 'la personne qui l\'a déposée') + '.', 'ok'); }
          catch (err) { alerteZone(err.message); e.target.disabled = false; }
        } }, 'Envoyer la demande de correction'));
      const valider = h('button', { class: 'bouton petit', type: 'button', onclick: async (e) => {
        e.target.disabled = true;
        try {
          const r = await api('/api/equipe/feuille-brouillon', 'POST', { action: 'valider', id: b.id });
          const bilan = r.diffusion ? await diffuser(r.diffusion, 'Annonces de la semaine') : null;
          await apres();
          alerteZone('Annonces validées et publiées.' + (bilan ? ' ' + bilanEnvoi(bilan) : ''), bilan && bilan.echecs ? 'erreur' : 'ok');
        } catch (err) { alerteZone(err.message); e.target.disabled = false; }
      } }, 'Valider et publier');
      actions = [h('div', { class: 'actions-feuille', style: 'margin-top:.8rem' }, voir, valider,
        h('button', { class: 'bouton second petit', type: 'button', onclick: () => { zoneCorr.hidden = !zoneCorr.hidden; if (!zoneCorr.hidden) commentaire.focus(); } }, 'Demander une correction')), zoneCorr];
    }
    return h('div', { class: 'bloc chaud feuille-a-valider' },
      h('p', { class: 'etiquette-feuille' + (b.statut === 'a_corriger' ? ' corriger' : '') }, b.statut === 'a_corriger' ? 'À corriger' : 'En attente de validation'),
      entete, correction, actions);
  }

  // ---------- Annonces : annonce urgente à tous et feuille de la semaine ----------
  async function annonces(zone) {
    let etat, brouillon = null;
    try {
      [etat, { brouillon }] = await Promise.all([api('/api/feuille'), api('/api/equipe/feuille-brouillon').catch(() => ({ brouillon: null }))]);
    } catch (e) { remplir(zone, msg(e.message)); return; }
    const fDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

    // Annonce urgente
    const texteA = h('textarea', { name: 'texte', maxlength: 200, required: true, style: 'min-height:4rem', placeholder: 'ex. Ce soir, la messe de 19h est annulée.' });
    const notifA = h('input', { type: 'checkbox', name: 'notifier', checked: true });
    const fA = h('form', {},
      h('label', {}, 'Texte de l\'annonce ', h('span', { class: 'opt' }, '(200 caractères au plus)')), texteA,
      h('label', { class: 'case' }, notifA, 'Envoyer aussi une notification aux téléphones abonnés aux annonces de la paroisse'),
      h('button', { class: 'bouton', type: 'submit' }, 'Publier l\'annonce'));
    fA.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!texteA.value.trim()) return;
      try {
        const r = await api('/api/equipe/annonce', 'POST', { texte: texteA.value, notifier: notifA.checked });
        const b = r.diffusion ? await diffuser(r.diffusion, 'Annonce') : null;
        await annonces(zone);
        alerteZone('Annonce publiée.' + (b ? ' ' + bilanEnvoi(b) : ''), b && b.echecs ? 'erreur' : 'ok');
      } catch (err) { alerteZone(err.message); }
    });

    // Feuille de la semaine (PDF)
    const fichier = h('input', { type: 'file', name: 'pdf', accept: 'application/pdf', required: true });
    // Titre proposé : le dimanche qui vient (aujourd'hui si on est dimanche).
    const dimanche = new Date(); dimanche.setDate(dimanche.getDate() + ((7 - dimanche.getDay()) % 7));
    const titreF = h('input', { name: 'titre', maxlength: 120, value: 'Semaine du ' + new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(dimanche) });
    const notifF = h('input', { type: 'checkbox', name: 'notifierFeuille', checked: true });
    // Circuit habituel : la feuille part en validation ; « Publier directement » reste possible (prêtre, urgence).
    const boutonF = h('button', { class: 'bouton', type: 'submit' }, '4. Envoyer pour validation');
    const modeF = (v, titre, detail) => h('label', { class: 'case choix-mode' }, h('input', { type: 'radio', name: 'modeFeuille', value: v, checked: v === 'validation',
      onchange: () => { boutonF.textContent = v === 'validation' ? '4. Envoyer pour validation' : '4. Publier les annonces'; } }), h('span', {}, h('b', {}, titre), h('br'), h('small', { class: 'discret' }, detail)));
    const fF = h('form', {},
      h('label', {}, '1. Choisissez le PDF ', h('span', { class: 'opt' }, '(le même que celui envoyé sur WhatsApp, 5 Mo au plus)')), fichier,
      h('label', {}, '2. Vérifiez le titre'), titreF,
      h('label', { class: 'case' }, notifF, 'Prévenir par notification les téléphones abonnés aux annonces de la paroisse, au moment de la publication'),
      h('label', {}, '3. Qui la publie ?'),
      modeF('validation', 'Envoyer aux prêtres pour validation', 'Ils sont prévenus sur leur téléphone ; les annonces sont publiées dès que l\'un d\'eux les valide.'),
      modeF('direct', 'Publier directement', 'Quand les annonces sont déjà validées.'),
      boutonF);
    fF.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = fichier.files[0];
      if (!f) return;
      if (f.size > 5 * 1024 * 1024) { alerteZone('Le fichier dépasse 5 Mo : enregistrez-le en « taille réduite » et réessayez.'); return; }
      const direct = fF.querySelector('input[name=modeFeuille]:checked')?.value === 'direct';
      boutonF.disabled = true;
      try {
        const rep = await fetch('/api/equipe/feuille?titre=' + encodeURIComponent(titreF.value) + '&notifier=' + (notifF.checked ? 1 : 0) + '&mode=' + (direct ? 'direct' : 'validation'),
          { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: f, credentials: 'same-origin' });
        const r = await rep.json().catch(() => ({}));
        if (!rep.ok) throw new Error(r.erreur || 'Erreur ' + rep.status);
        const b = r.diffusion ? await diffuser(r.diffusion, 'Annonces de la semaine') : null;
        await annonces(zone);
        alerteZone(direct ? 'Annonces publiées.' + (b ? ' ' + bilanEnvoi(b) : '') : 'Annonces envoyées pour validation : les prêtres sont prévenus.', b && b.echecs ? 'erreur' : 'ok');
      } catch (err) { alerteZone(err.message); boutonF.disabled = false; }
    });

    // Trois onglets bien séparés, pour ne pas déposer une affiche à la place de la feuille (3 déc. 2026).
    const chip = (id, texte) => h('button', { type: 'button', class: sousOngletAnnonces === id ? 'actif' : '', onclick: () => { sousOngletAnnonces = id; remplir(zone); annonces(zone); } }, texte);
    const onglets = h('div', { class: 'onglets', style: 'flex-wrap:wrap' }, chip('feuille', 'Annonces de la semaine'), chip('affiches', 'Affiches'), chip('urgente', 'Annonce urgente'));
    if (sousOngletAnnonces === 'affiches') { remplir(zone, onglets, sectionAffiches(zone)); return; }
    if (sousOngletAnnonces === 'urgente') {
      remplir(zone, onglets,
        h('h2', { style: 'margin-top:.4rem' }, 'Annonce urgente à toute la paroisse'),
        h('p', { class: 'discret' }, 'Affichée 24 h en haut de l\'accueil de l\'appli. Réservée aux vraies urgences (messe annulée, église fermée…) : trop de notifications pousse les paroissiens à toutes les couper.'),
        etat.annonce ? h('div', { class: 'bloc chaud' }, h('p', { style: 'margin-top:0;font-weight:600' }, etat.annonce.texte), h('p', { class: 'discret' }, 'Publiée ' + fDate.format(new Date(etat.annonce.le))),
          boutonSuppr('Retirer l\'annonce', async () => { await api('/api/equipe/annonce', 'DELETE'); annonces(zone); })) : null,
        fA);
      return;
    }
    remplir(zone, onglets,
      h('h2', { style: 'margin-top:.4rem' }, 'Annonces de la semaine (PDF)'),
      h('p', { class: 'message info' }, 'Ici, seulement le PDF des annonces de la semaine. Pour une affiche (Noël, concert, pèlerinage…), ouvrez l\'onglet « Affiches ».'),
      h('p', { class: 'discret' }, 'Les annonces sont visibles par tous (noms compris). Seul le dernier PDF publié reste en ligne : le précédent disparaît, et un PDF non remplacé s\'efface au bout de 10 jours.'),
      brouillon ? blocFeuilleAValider(brouillon, () => annonces(zone)) : null,
      etat.feuille ? h('div', { class: 'bloc' }, h('p', { class: 'etiquette-feuille en-ligne' }, 'En ligne'), h('p', { style: 'margin-top:0;font-weight:600' }, etat.feuille.titre), h('p', { class: 'discret' }, 'Publiée ' + fDate.format(new Date(etat.feuille.le)) + ' · ', h('a', { href: '/api/feuille/pdf?v=' + etat.feuille.id, 'data-pdf': etat.feuille.titre || 'Annonces de la semaine' }, 'Voir le PDF')),
        boutonSuppr('Retirer les annonces', async () => { await api('/api/equipe/feuille', 'DELETE'); annonces(zone); })) : h('p', { class: 'vide' }, 'Pas d\'annonces de la semaine en ligne pour l\'instant.'),
      fF);
  }

  // ---------- Affiches temporaires de l'accueil (ex. horaires de Noël) ----------
  // Préparation d'une affiche avant l'envoi : un PDF part tel quel ; une image (JPG, PNG, WebP, mais aussi les photos
  // d'iPhone en HEIC, GIF, TIFF, BMP, AVIF…) est convertie en JPG si besoin et réduite à 1600 px si elle est lourde,
  // pour s'afficher vite sur les téléphones.
  const EXT_PDF = /\.pdf$/i, EXT_IMAGE = /\.(jpe?g|jfif|png|webp|heic|heif|gif|bmp|tiff?|avif)$/i;
  const decoderImage = (f) => new Promise((ok, ko) => {
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('illisible')); };
    img.src = url;
  });
  // Une affiche en PDF : sa première page est transformée en image (pdf.js, chargé seulement à ce moment-là),
  // pour s'afficher en grand sur l'accueil comme une photo. Si la conversion échoue, le PDF part tel quel.
  // ---------- Visionneuse de PDF (intentions, annonces de la semaine) ----------
  // Le PDF s'affiche par-dessus l'espace équipe, avec « ‹ Retour » : ouvert à la place de la page, il ne laissait
  // aucun moyen de revenir dans l'espace équipe installé (sur ordinateur comme sur téléphone).
  // Le retour du téléphone (Android) ferme aussi la visionneuse.
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[data-pdf]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    ouvrirPdf(a.getAttribute('href'), a.dataset.pdf);
  });
  async function ouvrirPdf(url, titre) {
    const pages = h('div', { class: 'pdf-pages' }, h('p', { class: 'discret pdf-etat' }, 'Chargement du PDF…'));
    let fichier = null;
    const nomFichier = (titre || 'document').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() + '.pdf';
    const fermer = () => { vue.remove(); document.removeEventListener('keydown', clavier); window.removeEventListener('popstate', surRetour); document.body.classList.remove('pdf-ouvert'); };
    const surRetour = () => fermer();
    const clavier = (e) => { if (e.key === 'Escape') history.back(); };
    const telecharger = async () => {
      if (!fichier) return;
      const f = new File([fichier], nomFichier, { type: 'application/pdf' });
      // Téléphone : feuille de partage (Enregistrer dans Fichiers, Imprimer, envoyer) ; ordinateur : téléchargement.
      if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ files: [f], title: titre }); } catch { /* annulé */ } return; }
      const lien = h('a', { href: URL.createObjectURL(f), download: nomFichier });
      document.body.append(lien); lien.click(); lien.remove();
      setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
    };
    const boutonTelecharger = h('button', { class: 'bouton petit', type: 'button', disabled: true, onclick: telecharger }, 'Télécharger');
    const boutonImprimer = h('button', { class: 'bouton petit second', type: 'button', disabled: true, onclick: () => {
      const w = window.open(URL.createObjectURL(new Blob([fichier], { type: 'application/pdf' })), '_blank');
      if (!w) alerteZone('Le navigateur a bloqué la fenêtre : utilisez « Télécharger », puis imprimez le fichier.');
    } }, 'Imprimer');
    const vue = h('div', { class: 'visionneuse-pdf', role: 'dialog', 'aria-modal': 'true', 'aria-label': titre },
      h('div', { class: 'pdf-barre' },
        h('button', { class: 'pdf-retour', type: 'button', onclick: () => history.back() }, '‹ Retour'),
        h('b', { class: 'pdf-titre' }, titre),
        h('div', { class: 'pdf-actions' }, matchMedia('(pointer: coarse)').matches ? null : boutonImprimer, boutonTelecharger)),
      pages);
    document.body.append(vue);
    document.body.classList.add('pdf-ouvert');
    history.pushState({ pdf: true }, '');
    window.addEventListener('popstate', surRetour);
    document.addEventListener('keydown', clavier);
    vue.querySelector('.pdf-retour').focus();
    try {
      const r = await fetch(url, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Session expirée : reconnectez-vous.' : 'Ce PDF n\'a pas pu être ouvert.');
      fichier = await r.arrayBuffer();
      boutonTelecharger.disabled = false; boutonImprimer.disabled = false;
      const pdfjs = await import('/vendor/pdfjs/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
      const tache = pdfjs.getDocument({ data: new Uint8Array(fichier.slice(0)), standardFontDataUrl: '/vendor/pdfjs/standard_fonts/', isEvalSupported: false });
      const doc = await tache.promise;
      pages.replaceChildren();
      const largeur = Math.min(pages.clientWidth - 24, 900);
      for (let n = 1; n <= Math.min(doc.numPages, 40); n++) {
        if (!vue.isConnected) break;
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const echelle = largeur / base.width, nette = Math.min(window.devicePixelRatio || 1, 2);
        const vp = page.getViewport({ scale: echelle * nette });
        const toile = h('canvas', { class: 'pdf-page', width: Math.floor(vp.width), height: Math.floor(vp.height), style: 'width:' + Math.floor(vp.width / nette) + 'px' });
        pages.append(toile);
        await page.render({ canvasContext: toile.getContext('2d'), viewport: vp }).promise;
      }
      if (doc.numPages > 40) pages.append(h('p', { class: 'discret pdf-etat' }, 'Les 40 premières pages sont affichées : « Télécharger » pour le document entier.'));
      tache.destroy();
    } catch (err) {
      pages.replaceChildren(h('div', { class: 'message erreur pdf-etat' }, err.message && !/pdf|worker|module|import/i.test(err.message) ? err.message : 'Le PDF ne peut pas s\'afficher ici : utilisez « Télécharger ».'));
    }
  }

  async function pdfEnImage(f) {
    const pdfjs = await import('/vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
    const tache = pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()), standardFontDataUrl: '/vendor/pdfjs/standard_fonts/', isEvalSupported: false });
    const doc = await tache.promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const vue = page.getViewport({ scale: Math.min(4, 2200 / Math.max(base.width, base.height)) });
    const c = document.createElement('canvas');
    c.width = Math.round(vue.width); c.height = Math.round(vue.height);
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, canvas: c, viewport: vue }).promise;
    const pages = doc.numPages;
    tache.destroy().catch(() => {});
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
    if (!blob) throw new Error('conversion');
    const image = new File([blob], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    image.pagesPdf = pages;
    return image;
  }
  async function preparerAffiche(f) {
    if (f.type === 'application/pdf' || EXT_PDF.test(f.name)) {
      try { return await pdfEnImage(f); }
      catch { return f.type === 'application/pdf' ? f : new File([f], f.name, { type: 'application/pdf' }); }
    }
    if (!f.type.startsWith('image/') && !EXT_IMAGE.test(f.name)) throw new Error('Choisissez une image (JPG, JPEG, PNG, photo de téléphone…) ou un PDF.');
    const type = f.type === 'image/jpg' || f.type === 'image/pjpeg' ? 'image/jpeg' : f.type;
    const direct = ['image/jpeg', 'image/png', 'image/webp'].includes(type);
    let img = null;
    try { img = window.createImageBitmap ? await createImageBitmap(f) : await decoderImage(f); }
    catch { try { img = await decoderImage(f); } catch { img = null; } }
    if (!img) {
      if (direct) return type === f.type ? f : new File([f], f.name, { type });
      throw new Error('Ce navigateur ne sait pas lire ce format de photo. Ouvrez-la et enregistrez-la en JPG (sur Mac : Aperçu › Fichier › Exporter › JPEG), ou utilisez Safari.');
    }
    const largeur = img.width || img.naturalWidth, hauteur = img.height || img.naturalHeight;
    const echelle = Math.min(1, 1600 / Math.max(largeur, hauteur));
    if (direct && echelle === 1 && f.size < 1.2 * 1024 * 1024) return type === f.type ? f : new File([f], f.name, { type });
    const c = document.createElement('canvas');
    c.width = Math.round(largeur * echelle); c.height = Math.round(hauteur * echelle);
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86));
    if (!blob) { if (direct) return f; throw new Error('Conversion de la photo impossible : enregistrez-la en JPG et réessayez.'); }
    if (direct && blob.size >= f.size) return type === f.type ? f : new File([f], f.name, { type });
    return new File([blob], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  }

  function sectionAffiches(zonePage) {
    const zone = h('div');
    const fJ = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    const jourLong_ = (j) => fJ.format(new Date(j + 'T12:00:00Z'));
    const dessiner = async () => {
      let liste = [];
      try { ({ affiches: liste } = await api('/api/equipe/affiches')); } catch (e) { remplir(zone, msg(e.message)); return; }
      const fichier = h('input', { type: 'file', accept: 'image/*,.heic,.heif,application/pdf,.pdf', required: true });
      const titre = h('input', { maxlength: 100, required: true, placeholder: 'ex. Horaires des messes de Noël' });
      const aujourdhui = jourParis(0);
      const jusqua = h('input', { type: 'date', required: true, min: aujourdhui, max: jourParis(92) });
      const notif = h('input', { type: 'checkbox', checked: true });
      const bouton = h('button', { class: 'bouton', type: 'submit' }, 'Publier l\'affiche');
      const f = h('form', {},
        h('label', {}, '1. Choisissez l\'affiche ', h('span', { class: 'opt' }, '(PDF, JPG, JPEG, PNG ou photo de téléphone ; elle s\'affiche en grand sur l\'accueil, un PDF par sa première page)')), fichier,
        h('label', {}, '2. Titre'), titre,
        h('label', {}, '3. Visible jusqu\'au ', h('span', { class: 'opt' }, '(inclus ; elle disparaît ensuite toute seule)')), jusqua,
        h('label', { class: 'case' }, notif, 'Prévenir par notification les téléphones abonnés aux annonces de la paroisse'),
        bouton);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        let fi = fichier.files[0];
        if (!fi || !titre.value.trim() || !jusqua.value) return;
        bouton.disabled = true;
        try {
          fi = await preparerAffiche(fi);
          if (fi.size > 5 * 1024 * 1024) throw new Error('Le fichier dépasse 5 Mo : enregistrez-le en taille réduite et réessayez.');
          const rep = await fetch('/api/equipe/affiches?titre=' + encodeURIComponent(titre.value) + '&jusqua=' + jusqua.value + '&nom=' + encodeURIComponent(fi.name) + '&notifier=' + (notif.checked ? 1 : 0),
            { method: 'PUT', headers: { 'Content-Type': fi.type || 'application/octet-stream' }, body: fi, credentials: 'same-origin' });
          const r = await rep.json().catch(() => ({}));
          if (!rep.ok) throw new Error(r.erreur || 'Erreur ' + rep.status);
          const b = r.diffusion ? await diffuser(r.diffusion, 'Affiche') : null;
          await dessiner();
          const pages = fi.pagesPdf > 1 ? ' Le PDF a ' + fi.pagesPdf + ' pages : seule la première s\'affiche sur l\'accueil.' : '';
          const enPdf = fi.type === 'application/pdf' ? ' Ce PDF n\'a pas pu être transformé en image : il apparaît comme un lien « Voir l\'affiche ».' : '';
          alerteZone('Affiche publiée sur l\'accueil de l\'appli.' + pages + enPdf + (b ? ' ' + bilanEnvoi(b) : ''), b && b.echecs ? 'erreur' : 'ok');
        } catch (err) { alerteZone(err.message); bouton.disabled = false; }
      });
      remplir(zone,
        h('h2', { style: 'margin-top:.4rem' }, 'Affiches de l\'accueil'),
        h('p', { class: 'discret' }, 'Une affiche (horaires de Noël, concert, pèlerinage…) s\'affiche en grand sur l\'accueil de l\'appli jusqu\'à la date choisie, puis s\'efface toute seule. Visible par tous : jamais de photo d\'enfant ni de numéro personnel.'),
        liste.length ? h('div', { class: 'liste-affiches' }, liste.map((a) => h('div', { class: 'bloc affiche-equipe' },
          a.type.startsWith('image/') ? h('img', { src: '/api/affiches/' + a.id, alt: '', loading: 'lazy' }) : h('span', { class: 'vignette-pdf' }, 'PDF'),
          h('div', {}, h('p', { style: 'margin:0;font-weight:600' }, a.titre),
            h('p', { class: 'discret', style: 'margin:.2rem 0 .6rem' }, 'Visible jusqu\'au ' + jourLong_(a.jusqua) + (a.par ? ' · déposée par ' + a.par : '')),
            h('div', { class: 'actions-feuille' }, h('a', { class: 'bouton second petit', href: '/api/affiches/' + a.id, target: '_blank', rel: 'noopener' }, 'Voir'),
              boutonSuppr('Retirer', async () => { await api('/api/equipe/affiches?id=' + a.id, 'DELETE'); await dessiner(); }))))))
          : h('p', { class: 'vide' }, 'Aucune affiche en ligne pour l\'instant.'),
        f);
    };
    dessiner();
    return zone;
  }

  // ---------- Réglages ----------
  // ---------- Inscriptions et informations des fiches (sans toucher au code) ----------
  const NOMS_FICHES = { bapteme: 'Baptême', communion: 'Première communion', confirmation: 'Confirmation', mariage: 'Mariage', reconciliation: 'Confession', malades: 'Sacrement des malades', acte: 'Acte de baptême' };
  const NOMS_LIENS = { cate: 'Caté (CP au CM2)', college: 'Aumônerie des collégiens', lycee: 'Tim, aumônerie des lycéens' };
  const NOMS_CASUELS = { bapteme: 'Baptême', communion: 'Première communion', confirmation: 'Confirmation', mariage: 'Mariage' };
  const NOMS_DATES_ANNEE = { baptemeCate: 'Baptême des enfants du caté', catechumenat: 'Entrée en catéchuménat (enfants du caté)', reunionParents: 'Réunion des parents (baptême au caté)', dossier: 'Dossier de baptême à rendre avant le', communion: 'Première communion des CM2' };
  const NOMS_LIENS_PAROISSE = { don: 'Faire un don', messe: 'Demander une messe', bapteme: 'Pré-inscription au baptême', mariage: 'Demande de mariage', sacrementAdulte: 'Sacrement pour un adulte', monFoyer: 'Mon espace famille Enoria', acteBapteme: 'Demande d\'acte de baptême', whatsappConfirmation: 'Groupe WhatsApp des confirmands adultes', whatsappCatechumenat: 'Groupe WhatsApp du catéchuménat' };
  async function blocContenus(zone, quoi) {
    let c;
    try { c = await api('/api/equipe/contenus'); } catch (e) { remplir(zone, msg(e.message)); return; }
    const ins = c.inscriptions;
    const defaut = (window.PAROISSE && window.PAROISSE.liens) || {};
    const mode = (v, titre, detail) => h('label', { class: 'case choix-mode' }, h('input', { type: 'radio', name: 'mode', value: v, checked: ins.mode === v, onchange: majFin }), h('span', {}, h('strong', {}, titre), h('br'), h('span', { class: 'discret' }, detail)));
    const fin = h('div', {}, h('label', {}, 'Fermer automatiquement le ', h('span', { class: 'opt' }, '(facultatif)')), h('input', { type: 'date', name: 'fin', value: ins.fin || '' }));
    function majFin() { fin.hidden = fI.querySelector('[name=mode]:checked')?.value !== 'ouvert'; }
    const fI = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Quand c\'est ouvert, l\'accueil, la page Groupes et la page Inscriptions de l\'appli affichent les boutons vers les formulaires Enoria. Quand c\'est fermé, elles affichent le message ci-dessous.'),
      mode('auto', 'Automatique', 'Ouvertes de juin à octobre, fermées le reste de l\'année.'),
      mode('ouvert', 'Ouvertes maintenant', 'Jusqu\'à ce que vous les fermiez, ou jusqu\'à la date choisie.'),
      mode('ferme', 'Fermées', 'Aucun bouton d\'inscription dans l\'appli.'),
      fin,
      h('h3', { style: 'margin-top:1.4rem' }, 'Liens des formulaires Enoria'),
      h('p', { class: 'discret' }, 'Dans Enoria : Outils › Formulaires publics, copiez le lien du formulaire. Laissez vide pour garder le lien actuel.'),
      Object.entries(NOMS_LIENS).map(([k, nom]) => {
        const champ = h('input', { type: 'url', name: 'lien_' + k, value: ins.liens[k] || '', placeholder: defaut[k] || 'https://w.enoria.link/…' });
        return [h('label', {}, nom), h('div', { class: 'rangee', style: 'flex-wrap:nowrap' }, h('div', { style: 'flex:1' }, champ),
          h('button', { class: 'bouton petit second', type: 'button', style: 'width:auto;margin:0', onclick: () => { const u = champ.value || defaut[k]; if (u) window.open(u, '_blank', 'noopener'); } }, 'Tester'))];
      }),
      h('label', {}, 'Message quand les inscriptions sont fermées ', h('span', { class: 'opt' }, '(facultatif ; vide = « ouvertes de juin à octobre », traduit dans les 4 langues)')),
      h('textarea', { name: 'message', maxlength: 400, placeholder: 'ex. Les inscriptions rouvriront le 1er juin. Pour une situation particulière, appelez le secrétariat.' }, ins.message || ''),
      h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer les inscriptions'));
    majFin();
    fI.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(fI));
      try {
        await api('/api/equipe/contenus', 'PUT', { inscriptions: { mode: d.mode, fin: d.fin, message: d.message, liens: { cate: d.lien_cate, college: d.lien_college, lycee: d.lien_lycee } } });
        alerteZone(d.mode === 'ferme' ? 'Inscriptions fermées dans l\'appli.' : d.mode === 'ouvert' ? 'Inscriptions ouvertes dans l\'appli.' : 'Inscriptions en automatique (juin à octobre).', 'ok');
      } catch (err) { alerteZone(err.message); }
    });
    const fF = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Une phrase affichée en haut de la fiche, par exemple « Prochaine préparation au mariage : inscriptions avant le 15 janvier ». Laissez vide pour ne rien afficher. Elle s\'affiche en français dans toutes les langues.'),
      Object.entries(NOMS_FICHES).map(([k, nom]) => [h('label', {}, nom), h('input', { name: k, maxlength: 400, value: c.infos[k] || '' })]),
      h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer les informations'));
    fF.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await api('/api/equipe/contenus', 'PUT', { infos: Object.fromEntries(new FormData(fF)) }); alerteZone('Informations enregistrées.', 'ok'); } catch (err) { alerteZone(err.message); }
    });
    // Vacances scolaires : remplies d'après le calendrier officiel (zone C), modifiables (demande de Pierre, 3 déc. 2026).
    const fV = h('form', {});
    const dessinerVacances = (auto, retirees) => {
      const officielles = Object.fromEntries((auto.officielles || []).map((o) => [o.annee + ' ' + o.nom, o]));
      const ligne = (v) => {
        const off = v.officiel ? officielles[v.officiel] : null;
        const etat = v.officiel ? 'Officiel' : v.remplace ? 'Corrigé' : 'Ajouté';
        const r = h('div', { class: 'ligne-vacances' + (v.officiel ? ' officielle' : '') },
          h('input', { class: 'v-nom', value: v.nom, placeholder: 'Nom', 'aria-label': 'Nom des vacances', maxlength: 60 }),
          h('input', { class: 'v-du', type: 'date', value: v.du, 'aria-label': 'Premier jour' }),
          h('input', { class: 'v-au', type: 'date', value: v.au, 'aria-label': 'Dernier jour' }),
          h('span', { class: 'etat-vacances' + (v.officiel ? '' : ' modifie'), title: v.remplace ? 'Remplace : ' + v.remplace : '' }, v.nom || v.du ? etat : 'Nouvelle'),
          h('button', { class: 'bouton petit second', type: 'button', onclick: () => {
            if (v.officiel) retirees.add(v.officiel);
            r.remove();
          } }, 'Retirer'));
        r.dataset.officiel = v.officiel || '';
        r.dataset.remplace = v.remplace || '';
        if (off) r.dataset.origine = JSON.stringify({ nom: off.nom, du: off.du, au: off.au });
        return r;
      };
      const lignes = h('div', { class: 'lignes-vacances' }, auto.vacances.map(ligne));
      remplir(fV,
        h('p', { class: 'discret', style: 'margin-top:0' }, 'Remplies automatiquement d\'après le calendrier officiel de l\'Éducation nationale (académie choisie dans Réglages › Identité de la paroisse), chaque année. Vous pouvez corriger une date, retirer une période ou en ajouter une (par exemple une semaine sans caté). En ajoutant des séances chaque semaine à un groupe, la case « Sauter les vacances scolaires » évite ces périodes.'),
        auto.erreur ? h('div', { class: 'message erreur' }, 'Le calendrier officiel n\'a pas pu être lu pour l\'instant (' + auto.erreur + ') : seules les périodes saisies s\'affichent. Réessayez plus tard, ou saisissez les dates.') : null,
        lignes,
        h('div', { class: 'rangee', style: 'margin-top:.6rem' },
          h('button', { class: 'bouton petit second', type: 'button', onclick: () => lignes.append(ligne({ nom: '', du: '', au: '' })) }, 'Ajouter une période'),
          retirees.size || auto.vacances.some((v) => !v.officiel) ? h('button', { class: 'lien-discret', type: 'button', onclick: async () => {
            if (!confirm('Revenir au calendrier officiel ? Vos corrections et ajouts seront effacés.')) return;
            try { const r = await api('/api/equipe/contenus', 'PUT', { vacances: [], vacancesRetirees: [] }); dessinerVacances(r.vacancesAuto, new Set()); alerteZone('Calendrier officiel rétabli.', 'ok'); } catch (err) { alerteZone(err.message); }
          } }, 'Rétablir le calendrier officiel') : null),
        h('button', { class: 'bouton', type: 'submit', style: 'margin-top:.8rem' }, 'Enregistrer les vacances'));
      fV.onsubmit = async (e) => {
        e.preventDefault();
        const vacances = [];
        const ret = new Set(retirees);
        for (const r of fV.querySelectorAll('.ligne-vacances')) {
          const v = { nom: r.querySelector('.v-nom').value.trim(), du: r.querySelector('.v-du').value, au: r.querySelector('.v-au').value };
          if (r.dataset.officiel) {
            const o = JSON.parse(r.dataset.origine || '{}');
            if (o.nom === v.nom && o.du === v.du && o.au === v.au) continue; // période officielle inchangée : rien à garder
            if (!v.du || !v.au) { ret.add(r.dataset.officiel); continue; } // dates effacées = période retirée
            vacances.push({ ...v, remplace: r.dataset.officiel });
          } else if (v.du && v.au) {
            if (v.au < v.du) { alerteZone('« ' + (v.nom || 'Période') + ' » : le dernier jour est avant le premier.'); return; }
            vacances.push(r.dataset.remplace ? { ...v, remplace: r.dataset.remplace } : v);
          }
        }
        try {
          const r = await api('/api/equipe/contenus', 'PUT', { vacances, vacancesRetirees: [...ret] });
          dessinerVacances(r.vacancesAuto, new Set(r.vacancesRetirees || []));
          alerteZone(r.vacancesAuto.vacances.length + ' période(s) de vacances à éviter.', 'ok');
        } catch (err) { alerteZone(err.message); }
      };
    };
    dessinerVacances(c.vacancesAuto || { vacances: c.vacances || [], officielles: [], erreur: '' }, new Set(c.vacancesRetirees || []));

    // Fiches des sacrements : prêtres nommés, casuel, dates de l'année (décision de Pierre, 4 déc. 2026).
    const fS = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Les noms des prêtres dans les fiches (le curé ; le prêtre référent des lycéens) viennent de la rubrique « Prêtres et diacres ».'),
      h('h3', { style: 'margin-top:1rem' }, 'Casuel'),
      h('p', { class: 'discret' }, 'L\'offrande demandée pour chaque sacrement. Quand un montant est renseigné, la fiche l\'indique ; vide, elle n\'en parle pas. La confession et le sacrement des malades n\'ont jamais de casuel. L\'offrande d\'une messe se règle avec son lien, dans « Liens Enoria et WhatsApp ».'),
      Object.entries(NOMS_CASUELS).map(([k, nom]) => [h('label', {}, nom), h('div', { class: 'rangee', style: 'flex-wrap:nowrap;align-items:center' },
        h('input', { name: 'casuel_' + k, inputmode: 'decimal', maxlength: 8, value: c.casuel?.[k] || '', placeholder: 'vide = pas affiché', style: 'max-width:12rem' }), h('span', {}, '€'))]),
      h('h3', { style: 'margin-top:1.4rem' }, 'Dates de l\'année'),
      h('p', { class: 'discret' }, 'Affichées dans les fiches Baptême (7 à 11 ans) et Première communion. Une date passée disparaît d\'elle-même : il suffit de remettre les nouvelles chaque année.'),
      Object.entries(NOMS_DATES_ANNEE).map(([k, nom]) => [h('label', {}, nom), h('input', { type: 'date', name: 'date_' + k, value: c.dates?.[k] || '', style: 'max-width:14rem' })]),
      h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer les fiches'));
    fS.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(fS));
      const pris = (pref) => Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith(pref)).map(([k, v]) => [k.slice(pref.length), v]));
      try { await api('/api/equipe/contenus', 'PUT', { casuel: pris('casuel_'), dates: pris('date_') }); alerteZone('Fiches enregistrées : l\'appli les affiche dès maintenant.', 'ok'); } catch (err) { alerteZone(err.message); }
    });
    // Demande de salle : offrande et horaires.
    const heures = (nom, v) => h('select', { name: nom, style: 'max-width:9rem' }, Array.from({ length: 19 }, (_, i) => i + 6).map((n) => h('option', { value: n, selected: Number(v) === n ? true : null }, n + 'h')));
    const fSa = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Conditions montrées aux paroissiens dans le formulaire « Demander une salle », et vérifiées à l\'envoi.'),
      h('label', {}, 'Offrande demandée ', h('span', { class: 'opt' }, '(vide = pas de montant affiché)')),
      h('div', { class: 'rangee', style: 'flex-wrap:nowrap;align-items:center' }, h('input', { name: 'offrande', inputmode: 'decimal', maxlength: 8, value: c.salle?.offrande || '', style: 'max-width:12rem' }), h('span', {}, '€')),
      h('div', { class: 'rangee' }, h('div', {}, h('label', {}, 'Pas avant'), heures('debut', c.salle?.debut ?? 9)), h('div', {}, h('label', {}, 'Pas après'), heures('fin', c.salle?.fin ?? 21))),
      h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer'));
    fSa.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(fSa));
      try { await api('/api/equipe/contenus', 'PUT', { salle: { offrande: d.offrande, debut: Number(d.debut), fin: Number(d.fin) } }); alerteZone('Conditions de la salle enregistrées.', 'ok'); } catch (err) { alerteZone(err.message); }
    });
    // Liens des formulaires de la paroisse (Enoria, WhatsApp).
    const fL = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Dans Enoria : Outils › Formulaires publics, copiez le lien du formulaire. Laissez vide pour garder le lien d\'installation (en gris). Un groupe WhatsApp sans lien n\'apparaît pas dans l\'appli. Les liens d\'inscription au caté et à l\'aumônerie sont dans la rubrique « Inscriptions ».'),
      Object.entries(NOMS_LIENS_PAROISSE).map(([k, nom]) => {
        const champ = h('input', { type: 'url', name: k, value: c.liens?.[k] || '', placeholder: defaut[k] || (k.startsWith('whatsapp') ? 'https://chat.whatsapp.com/…' : 'https://w.enoria.link/…') });
        return [h('label', {}, nom), h('div', { class: 'rangee', style: 'flex-wrap:nowrap' }, h('div', { style: 'flex:1' }, champ),
          h('button', { class: 'bouton petit second', type: 'button', style: 'width:auto;margin:0', onclick: () => { const u = champ.value || defaut[k]; if (u) window.open(u, '_blank', 'noopener'); } }, 'Tester')),
          // Sous le lien de la demande de messe : l'offrande indiquée sous le bouton de l'appli.
          k === 'messe' ? [h('label', { class: 'opt', style: 'font-weight:400' }, 'Offrande indiquée sous le bouton « Demander une messe » (vide = rien d\'indiqué)'),
            h('div', { class: 'rangee', style: 'flex-wrap:nowrap;align-items:center' }, h('input', { name: 'offrandeMesse', inputmode: 'decimal', maxlength: 8, value: c.offrandeMesse || '', style: 'max-width:12rem' }), h('span', {}, '€'))] : null];
      }),
      h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer les liens'));
    fL.addEventListener('submit', async (e) => {
      e.preventDefault();
      const { offrandeMesse, ...liens } = Object.fromEntries(new FormData(fL));
      try { await api('/api/equipe/contenus', 'PUT', { liens, offrandeMesse }); alerteZone('Liens enregistrés.', 'ok'); } catch (err) { alerteZone(err.message); }
    });

    remplir(zone, h('div', { class: 'bloc' }, { inscriptions: fI, vacances: fV, infos: fF, sacrements: fS, salle: fSa, liens: fL }[quoi]));
  }

  // Prêtres et diacres de la paroisse (au moins un) ; affecter quelqu'un à un groupe en fait le prêtre référent
  // de ce groupe (décision de Pierre, 4 déc. 2026) : il reçoit les messages et les absences des parents.
  async function reglagesClerge(zone) {
    let d;
    try { d = await api('/api/equipe/paroisse'); } catch (e) { remplir(zone, msg(e.message)); return; }
    const FONCTIONS = { cure: 'Curé', vicaire: 'Vicaire', pretre: 'Prêtre', diacre: 'Diacre' };
    const groupes = d.groupes || [];
    const liste = h('div', { class: 'liste-clerge' });
    const fiche = (c) => {
      const casesGroupes = groupes.map((g) => h('label', { class: 'case' }, h('input', { type: 'checkbox', value: g.id, checked: (c.groupes || []).includes(g.id) ? true : null,
        onchange: (e) => { if (!e.currentTarget.checked) return; // un groupe n'a qu'un référent : on le décoche chez les autres
          for (const x of liste.querySelectorAll('.fiche-clerge input[type=checkbox][value="' + g.id + '"]')) if (x !== e.currentTarget) x.checked = false; } }), g.nom));
      const f = h('div', { class: 'bloc fiche-clerge' },
        h('div', { class: 'rangee' },
          h('div', { style: 'flex:2;min-width:14rem' }, h('label', {}, 'Nom ', h('span', { class: 'opt' }, '(comme il doit apparaître, avec « don » ou « père »)')), h('input', { class: 'c-nom', maxlength: 80, value: c.nom || '', placeholder: 'ex. père Jean Martin' })),
          h('div', { style: 'flex:1;min-width:9rem' }, h('label', {}, 'Fonction'), h('select', { class: 'c-fonction' }, Object.entries(FONCTIONS).map(([k, v]) => h('option', { value: k, selected: (c.fonction || 'pretre') === k ? true : null }, v))))),
        h('label', {}, 'Adresse e-mail ', h('span', { class: 'opt' }, '(celle de son compte Enoria ; nécessaire pour être affecté à un groupe)')),
        h('input', { class: 'c-email', type: 'email', maxlength: 120, value: c.email || '', placeholder: 'prenom.nom@exemple.fr' }),
        groupes.length ? h('div', { class: 'groupes-referent' }, h('p', { style: 'margin:.8rem 0 .2rem;font-weight:600' }, 'Groupes dont il est le prêtre référent', (c.groupes || []).length ? ' (' + c.groupes.length + ')' : ''),
          h('p', { class: 'discret' }, 'Il recevra les messages et les absences des parents de ces groupes, et pourra leur répondre (avec les animateurs s\'il y en a).'),
          h('div', { class: 'cases-groupes' }, casesGroupes)) : null,
        h('button', { class: 'lien-discret', type: 'button', onclick: () => {
          if (liste.querySelectorAll('.fiche-clerge').length <= 1) { alerteZone('Il faut au moins un prêtre ou un diacre.'); return; }
          f.remove();
        } }, 'Retirer'));
      return f;
    };
    for (const c of d.clerge.length ? d.clerge : [{ fonction: 'cure' }]) liste.append(fiche(c));
    const form = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Les prêtres et diacres de la paroisse. Le curé est nommé dans les fiches des sacrements (baptême et démarches des adultes) ; le prêtre référent du groupe des lycéens (Tim) dans la fiche Baptême d\'un lycéen. Affecter quelqu\'un à un groupe en fait son prêtre référent.'),
      liste,
      h('button', { class: 'bouton petit second', type: 'button', style: 'width:auto', onclick: () => liste.append(fiche({ fonction: 'pretre' })) }, 'Ajouter un prêtre ou un diacre'),
      h('button', { class: 'bouton', type: 'submit', style: 'margin-top:.8rem' }, 'Enregistrer'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const clerge = [...liste.querySelectorAll('.fiche-clerge')].map((f) => ({
        nom: f.querySelector('.c-nom').value, fonction: f.querySelector('.c-fonction').value, email: f.querySelector('.c-email').value,
        groupes: [...f.querySelectorAll('.cases-groupes input:checked')].map((x) => x.value) }));
      try {
        const r = await api('/api/equipe/paroisse', 'PUT', { clerge });
        alerteZone('Prêtres et diacres enregistrés.' + (r.clerge.some((c) => c.groupes.length) ? ' Les prêtres référents des groupes sont à jour.' : ''), 'ok');
        reglagesClerge(zone);
      } catch (err) { alerteZone(err.message); }
    });
    remplir(zone, form);
  }

  // Identité de la paroisse (étape 2 de INVENTAIRE-MODELE.md) : ce que l'appli affiche d'elle-même.
  async function reglagesIdentite(zone) {
    let d;
    try { d = await api('/api/equipe/paroisse'); } catch (e) { remplir(zone, msg(e.message)); return; }
    const conf = window.PAROISSE || {};
    const val = (k) => d[k] || conf[k] || '';
    const champ = (k, label, aide, attrs = {}) => [h('label', { for: 'id-' + k }, label, aide ? [' ', h('span', { class: 'opt' }, aide)] : null), h('input', { id: 'id-' + k, name: k, value: val(k), maxlength: k === 'nom' ? 120 : 80, ...attrs })];
    const couleur = h('input', { type: 'color', name: 'couleur', id: 'id-couleur', value: d.couleur || '#9f2013', style: 'width:4rem;height:2.6rem;padding:2px' });
    const academie = h('select', { name: 'academie', id: 'id-academie', style: 'max-width:16rem' }, h('option', { value: '' }, 'Aucune (seulement les périodes saisies)'),
      (d.academies || []).map((a) => h('option', { value: a, selected: d.academie === a ? true : null }, a)));
    // Logo : réduit dans le navigateur (512 px au plus), envoyé tel quel ; il remplace celui d'installation partout.
    const apercu = h('img', { src: '/logo.webp?v=' + Date.now(), alt: 'Logo actuel', style: 'max-height:90px;max-width:180px;display:block;margin:.4rem 0;border-radius:10px;background:#fff;padding:4px' });
    const fichier = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
    fichier.addEventListener('change', async () => {
      const f = fichier.files[0];
      if (!f) return;
      try {
        const img = await createImageBitmap(f);
        const e = Math.min(1, 512 / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const vers = (type, q) => new Promise((ok) => cv.toBlob(ok, type, q));
        let blob = await vers('image/webp', 0.9);
        if (!blob || blob.type !== 'image/webp') blob = await vers('image/png');
        if (blob.size > 300 * 1024) blob = await vers('image/jpeg', 0.85);
        const r = await fetch('/api/equipe/logo', { method: 'PUT', headers: { 'Content-Type': blob.type }, body: blob });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.erreur || 'Envoi impossible');
        apercu.src = '/logo.webp?v=' + Date.now();
        alerteZone('Nouveau logo enregistré : l\'appli l\'affiche dans quelques minutes.', 'ok');
      } catch (err) { alerteZone(err.message || 'Image illisible.'); }
      fichier.value = '';
    });
    const form = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Ce que l\'appli dit d\'elle-même : accueil, fiches des sacrements, notifications, page « Vos données », itinéraires.'),
      champ('nom', 'Nom de la paroisse', '(ex. Paroisse Saint-Paul de Maville)', { required: true }),
      champ('nomCourt', 'Nom court', '(titres et notifications, ex. Paroisse de Maville)'),
      champ('ville', 'Ville', '(« Bienvenue à … », fiches des sacrements)'),
      champ('commune', 'Commune', '(ajoutée aux adresses pour les itinéraires)'),
      champ('diocese', 'Diocèse', '(« Association diocésaine de … », page Vos données)'),
      champ('email', 'Adresse e-mail de la paroisse', '(page Vos données)', { type: 'email' }),
      h('label', { for: 'id-couleur' }, 'Couleur principale'),
      h('div', { class: 'rangee', style: 'align-items:center' }, couleur, h('button', { class: 'lien-discret', type: 'button', onclick: () => { couleur.value = '#9f2013'; } }, 'Couleur d\'origine (brique)')),
      h('label', { for: 'id-academie' }, 'Académie ', h('span', { class: 'opt' }, '(vacances scolaires remplies automatiquement)')), academie,
      h('button', { class: 'bouton', type: 'submit', style: 'margin-top:1rem' }, 'Enregistrer'),
      h('h3', { style: 'margin-top:1.6rem' }, 'Logo'),
      h('p', { class: 'discret' }, 'Image PNG, JPEG ou WebP, de préférence sur fond clair. L\'icône de l\'appli sur les téléphones ne change pas (elle se règle à l\'installation).'),
      apercu, fichier,
      d.logo ? h('button', { class: 'lien-discret', type: 'button', onclick: async () => {
        if (!confirm('Revenir au logo d\'origine ?')) return;
        try { await api('/api/equipe/logo', 'DELETE'); apercu.src = '/logo.webp?v=' + Date.now(); alerteZone('Logo d\'origine rétabli.', 'ok'); } catch (err) { alerteZone(err.message); }
      } }, 'Revenir au logo d\'origine') : null);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const identite = Object.fromEntries(new FormData(form));
      delete identite[''];
      try { await api('/api/equipe/paroisse', 'PUT', { identite }); Object.assign(IDENTITE_P, identite); alerteZone('Identité enregistrée : l\'appli l\'affiche dès maintenant.', 'ok'); } catch (err) { alerteZone(err.message); }
    });
    remplir(zone, form);
  }

  // Églises de la paroisse (au moins une) : nom, adresse, couleur ; un groupe se range sous une église par la fin de son nom.
  async function reglagesEglises(zone) {
    let d;
    try { d = await api('/api/equipe/paroisse'); } catch (e) { remplir(zone, msg(e.message)); return; }
    const COUL = { principale: 'Couleur de la paroisse', liturgique: 'Couleur du temps liturgique', or: 'Or', gris: 'Gris', bleu: 'Bleu', vert: 'Vert' };
    const liste = h('div');
    const fiche = (e) => {
      const tr = (l, nom) => [h('label', {}, nom), h('input', { class: 'e-tr', 'data-l': l, maxlength: 80, value: e.traductions?.[l] || '' })];
      const f = h('div', { class: 'bloc fiche-clerge', 'data-id': e.id || '' },
        h('div', { class: 'rangee' },
          h('div', { style: 'flex:2;min-width:12rem' }, h('label', {}, 'Nom ', h('span', { class: 'opt' }, '(ex. Saint-Martin)')), h('input', { class: 'e-nom', maxlength: 60, value: e.nom || '' })),
          h('div', { style: 'flex:1;min-width:10rem' }, h('label', {}, 'Couleur'), h('select', { class: 'e-couleur' }, Object.entries(COUL).map(([k, v]) => h('option', { value: k, selected: (e.couleur || 'gris') === k ? true : null }, v))))),
        h('label', {}, 'Adresse ', h('span', { class: 'opt' }, '(page Messes, itinéraire)')), h('input', { class: 'e-adresse', maxlength: 150, value: e.adresse || '' }),
        h('details', {}, h('summary', {}, 'Nom dans les autres langues (facultatif)'),
          h('p', { class: 'discret' }, 'Sinon l\'appli écrit « Église … » traduit (« … church », « Igreja de … », « … ஆலயம் »).'),
          tr('en', 'Anglais'), tr('pt', 'Portugais'), tr('ta', 'Tamoul')),
        h('button', { class: 'lien-discret', type: 'button', onclick: () => { if (liste.children.length <= 1) { alerteZone('Il faut au moins une église.'); return; } f.remove(); } }, 'Retirer'));
      return f;
    };
    for (const e of d.eglises.length ? d.eglises : [{ couleur: 'principale' }]) liste.append(fiche(e));
    const form = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Les églises de la paroisse : chacune a ses horaires de messe (rubrique Horaires) et sa carte dans la page Messes. Un groupe se range sous une église quand son nom finit par « — Nom de l\'église » (ex. « Caté CM1 — Saint-Martin »).'),
      liste,
      h('button', { class: 'bouton petit second', type: 'button', style: 'width:auto', onclick: () => liste.append(fiche({ couleur: 'gris' })) }, 'Ajouter une église'),
      h('button', { class: 'bouton', type: 'submit', style: 'margin-top:.8rem' }, 'Enregistrer'));
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const eglises = [...liste.children].map((f) => ({ id: f.dataset.id, nom: f.querySelector('.e-nom').value, adresse: f.querySelector('.e-adresse').value, couleur: f.querySelector('.e-couleur').value,
        traductions: Object.fromEntries([...f.querySelectorAll('.e-tr')].map((i) => [i.dataset.l, i.value])) }));
      try { const r = await api('/api/equipe/paroisse', 'PUT', { eglises }); IDENTITE_P.eglises = r.eglises; alerteZone('Églises enregistrées.', 'ok'); reglagesEglises(zone); } catch (err) { alerteZone(err.message); }
    });
    remplir(zone, form);
  }

  // Salles de la paroisse (aucune ou plusieurs) : nom, église, agenda Google où s'inscrivent les réservations.
  async function reglagesSalles(zone) {
    let d;
    try { d = await api('/api/equipe/paroisse'); } catch (e) { remplir(zone, msg(e.message)); return; }
    const liste = h('div');
    const fiche = (sa) => {
      const tr = (l, nom) => [h('label', {}, nom), h('input', { class: 's-tr', 'data-l': l, maxlength: 100, value: sa.traductions?.[l] || '' })];
      const f = h('div', { class: 'bloc fiche-clerge', 'data-id': sa.id || '' },
        h('div', { class: 'rangee' },
          h('div', { style: 'flex:2;min-width:12rem' }, h('label', {}, 'Nom ', h('span', { class: 'opt' }, '(ex. Grande salle du presbytère)')), h('input', { class: 's-nom', maxlength: 80, value: sa.nom || '' })),
          h('div', { style: 'flex:1;min-width:10rem' }, h('label', {}, 'Église'), h('select', { class: 's-eglise' }, h('option', { value: '' }, '—'),
            (d.eglises || []).map((e) => h('option', { value: e.id, selected: sa.eglise === e.id ? true : null }, e.nom))))),
        h('details', { open: sa.agenda ? true : null }, h('summary', {}, 'Agenda Google des réservations (facultatif)'),
          h('p', { class: 'discret' }, 'Identifiant de l\'agenda (Google Agenda › paramètres de l\'agenda › « ID de l\'agenda », il finit par @group.calendar.google.com), partagé avec le compte de service de l\'appli. Voir GUIDE-AGENDA-SALLES.md.'),
          h('label', {}, 'Identifiant de l\'agenda'), h('input', { class: 's-agenda', maxlength: 200, value: sa.agenda || '' }),
          h('label', {}, 'Nom de cet agenda ', h('span', { class: 'opt' }, '(pour les messages, ex. S. Martin)')), h('input', { class: 's-agendanom', maxlength: 60, value: sa.agendaNom || '' })),
        h('details', {}, h('summary', {}, 'Nom dans les autres langues (facultatif)'), tr('en', 'Anglais'), tr('pt', 'Portugais'), tr('ta', 'Tamoul')),
        h('button', { class: 'lien-discret', type: 'button', onclick: () => f.remove() }, 'Retirer'));
      return f;
    };
    for (const sa of d.salles || []) liste.append(fiche(sa));
    const form = h('form', {},
      h('p', { class: 'discret', style: 'margin-top:0' }, 'Les salles que les paroissiens peuvent demander (formulaire « Demander une salle ») et que le planning réserve. Sans salle, « Demander une salle » n\'apparaît pas dans l\'appli. L\'offrande et les horaires se règlent dans « Demande de salle ».'),
      liste,
      h('button', { class: 'bouton petit second', type: 'button', style: 'width:auto', onclick: () => liste.append(fiche({})) }, 'Ajouter une salle'),
      h('button', { class: 'bouton', type: 'submit', style: 'margin-top:.8rem' }, 'Enregistrer'));
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const salles = [...liste.children].map((f) => ({ id: f.dataset.id, nom: f.querySelector('.s-nom').value, eglise: f.querySelector('.s-eglise').value,
        agenda: f.querySelector('.s-agenda').value, agendaNom: f.querySelector('.s-agendanom').value,
        traductions: Object.fromEntries([...f.querySelectorAll('.s-tr')].map((i) => [i.dataset.l, i.value])) }));
      try { const r = await api('/api/equipe/paroisse', 'PUT', { salles }); IDENTITE_P.salles = r.salles.map(({ agenda, ...x }) => x); alerteZone('Salles enregistrées.', 'ok'); reglagesSalles(zone); } catch (err) { alerteZone(err.message); }
    });
    remplir(zone, form);
  }

  const RUBRIQUES_REGLAGES = [
    ['identite', 'Identité de la paroisse', 'maison'],
    ['inscriptions', 'Inscriptions au caté et à l\'aumônerie', 'inscription'],
    ['infos', 'Information du moment sur les fiches', 'infos'],
    ['eglises', 'Églises', 'maison'],
    ['clerge', 'Prêtres et diacres', 'pretre'],
    ['sacrements', 'Fiches des sacrements : casuel et dates', 'sacrement'],
    ['salles', 'Salles', 'salle'],
    ['salle', 'Demande de salle : offrande et horaires', 'salle'],
    ['liens', 'Liens Enoria et WhatsApp', 'lien'],
    ['horaires', 'Horaires des messes, confessions et accueil', 'horaires'],
    ['vacances', 'Vacances scolaires', 'vacances'],
    ['acces', 'Qui a accès à l\'espace équipe', 'acces'],
    ['agenda', 'Agenda Google affiché dans l\'appli', 'agenda'],
  ];
  async function reglages(zone) {
    const rub = RUBRIQUES_REGLAGES.find(([id]) => id === rubriqueReglages);
    if (!rub) return sommaireReglages(zone);
    const corps = h('div');
    remplir(zone, h('h2', { style: 'margin-top:.4rem' }, rub[1]), corps);
    if (rub[0] === 'horaires') return reglagesHoraires(corps);
    if (rub[0] === 'acces') return membresEquipe(corps);
    if (rub[0] === 'agenda') return agendaEquipe(corps, false);
    if (rub[0] === 'clerge') return reglagesClerge(corps);
    if (rub[0] === 'identite') return reglagesIdentite(corps);
    if (rub[0] === 'eglises') return reglagesEglises(corps);
    if (rub[0] === 'salles') return reglagesSalles(corps);
    return blocContenus(corps, rub[0]);
  }

  // Sommaire : une ligne par rubrique, avec l'état actuel en une phrase.
  async function sommaireReglages(zone) {
    const etats = {
      horaires: 'Messes de chaque église et des communautés, confessions, accueil du secrétariat.',
      agenda: 'Événements repris des agendas Google (#appli) ; masquer un événement.',
    };
    const liste = () => h('div', { class: 'panneau liste-plus liste-reglages' }, RUBRIQUES_REGLAGES.map(([id, titre, ic]) =>
      h('button', { type: 'button', onclick: () => aller('reglages', id) }, icone(ic),
        h('span', { class: 'libelle' }, titre, etats[id] ? h('small', {}, etats[id]) : null), h('span', { class: 'fleche' }, '›'))));
    remplir(zone, h('p', { class: 'discret', style: 'margin-top:0' }, 'Choisissez ce que vous voulez modifier.'), liste());
    // État actuel, sans attendre pour afficher la liste.
    const [c, m, pa] = await Promise.allSettled([api('/api/equipe/contenus'), api('/api/equipe/membres'), api('/api/equipe/paroisse')]);
    if (pa.status === 'fulfilled') {
      etats.identite = pa.value.nom ? [pa.value.nom, pa.value.academie ? 'vacances : académie de ' + pa.value.academie : 'pas d\'académie choisie pour les vacances'].join(' ; ') + '.' : 'À remplir : nom, ville, couleur, logo…';
      const eg = pa.value.eglises || [];
      etats.eglises = eg.length ? eg.map((x) => x.nom).join(', ') + '.' : 'Aucune église encore inscrite.';
      const sl = pa.value.salles || [];
      etats.salles = sl.length ? sl.map((x) => x.nom).join(', ') + '.' : 'Aucune salle : « Demander une salle » n\'apparaît pas dans l\'appli.';
      const cl = pa.value.clerge || [];
      etats.clerge = cl.length ? cl.map((x) => x.nom).join(', ') + '.' : 'Aucun prêtre ni diacre encore inscrit.';
    }
    if (onglet !== 'reglages' || rubriqueReglages) return;
    if (c.status === 'fulfilled') {
      const ins = c.value.inscriptions || {};
      etats.inscriptions = ins.mode === 'ouvert' ? 'Ouvertes' + (ins.fin ? ' jusqu\'au ' + jourLocal(ins.fin) : '') + '.'
        : ins.mode === 'ferme' ? 'Fermées.' : 'Automatique : ouvertes de juin à octobre.';
      const nb = Object.values(c.value.infos || {}).filter((x) => (x || '').trim()).length;
      etats.infos = nb ? nb + (nb > 1 ? ' fiches affichent' : ' fiche affiche') + ' une information.' : 'Aucune information affichée pour l\'instant.';
      const v = (c.value.vacancesAuto || {}).vacances || c.value.vacances || [];
      const cv = c.value, nbC = Object.keys(cv.casuel || {}).length;
      etats.sacrements = (nbC ? 'Casuel : ' + Object.entries(cv.casuel).map(([k, v]) => NOMS_CASUELS[k].toLowerCase() + ' ' + v + ' €').join(', ') + '.' : 'Aucun casuel affiché.');
      etats.salle = (cv.salle?.offrande ? 'Offrande : ' + cv.salle.offrande + ' €' : 'Sans montant affiché') + ', de ' + (cv.salle?.debut ?? 9) + 'h à ' + (cv.salle?.fin ?? 21) + 'h.';
      const nbL = Object.keys(cv.liens || {}).length;
      etats.liens = nbL ? nbL + ' lien' + (nbL > 1 ? 's' : '') + ' réglé' + (nbL > 1 ? 's' : '') + ' ici, les autres viennent de l\'installation.' : 'Liens de l\'installation (don, messe, baptême, mariage…).';
      etats.vacances = v.length + ' période' + (v.length > 1 ? 's' : '') + ' (calendrier officiel, zone C), à sauter dans les dates des groupes.';
    }
    if (m.status === 'fulfilled') {
      const x = m.value;
      const g = (x.gestion || []).length + (x.gestionFixe || []).length, a = (x.accueil || []).length, e = (x.membres || []).length;
      etats.acces = g + ' au secrétariat et prêtres, ' + a + ' à l\'accueil, ' + e + ' membre' + (e > 1 ? 's' : '') + ' de l\'équipe.';
    }
    remplir(zone, h('p', { class: 'discret', style: 'margin-top:0' }, 'Choisissez ce que vous voulez modifier.'), liste());
  }

  async function reglagesHoraires(zone) {
    let r;
    try { ({ reglages: r } = await api('/api/equipe/reglages')); } catch (e) { remplir(zone, msg(e.message)); return; }
    await IDENTITE_PRETE;
    const f = h('form', {},
      IDENTITE_P.eglises.length ? null : h('p', { class: 'message info' }, 'Ajoutez d\'abord les églises de la paroisse (Réglages › Églises) : chacune aura ici ses horaires de messe.'),
      IDENTITE_P.eglises.map((e, i) => [h('label', {}, 'Messes à ' + e.nom + ' ', i ? null : h('span', { class: 'opt' }, '(horaires habituels, une ligne par jour, ex. « Dimanche : 10h30 »)')),
        h('textarea', { name: 'messes_' + e.id, style: 'min-height:5rem' }, (r.messesEglises || {})[e.id] || '')]),
      h('label', {}, 'Messes des communautés ', h('span', { class: 'opt' }, '(une ligne par communauté)')),
      h('textarea', { name: 'messesAutres', style: 'min-height:6rem' }, r.messesAutres || ''),
      h('label', {}, 'Horaires des confessions ', h('span', { class: 'opt' }, '(une ligne par créneau ; affichés quand quelqu\'un choisit « Confession »)')),
      h('textarea', { name: 'confessions', style: 'min-height:9rem' }, r.confessions || ''),
      h('label', {}, 'Lieux des confessions'), h('input', { name: 'confessionsLieux', value: r.confessionsLieux || '' }),
      h('label', {}, 'Accueil du secrétariat ', h('span', { class: 'opt' }, '(une ligne par lieu ; affiché en bas de chaque page)')),
      h('textarea', { name: 'accueil', style: 'min-height:6rem' }, r.accueil || ''),
      h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer'));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      const messesEglises = Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith('messes_')).map(([k, v]) => [k.slice(7), v]));
      // Les anciens champs restent tenus pour Saint-Martin et Sainte-Geneviève (identifiants « sm » et « sg »).
      try { await api('/api/equipe/reglages', 'PUT', { ...d, messesEglises, messesSM: messesEglises.sm ?? r.messesSM, messesSG: messesEglises.sg ?? r.messesSG }); alerteZone('Réglages enregistrés.', 'ok'); } catch (err) { alerteZone(err.message); }
    });
    remplir(zone, r.maj ? h('p', { class: 'discret' }, `Modifié par ${r.maj.par}`) : null, h('div', { class: 'bloc' }, f));
  }

  // Liste des personnes autorisées (verrou de l'espace équipe).
  async function membresEquipe(zone) {
    let m;
    try { m = await api('/api/equipe/membres'); } catch (e) { remplir(zone, msg(e.message)); return; }
    const champGestion = h('textarea', { name: 'gestion', style: 'min-height:5rem', placeholder: 'prenom.nom@exemple.fr' }, m.gestion.join('\n'));
    const champAccueil = h('textarea', { name: 'accueil', style: 'min-height:5rem', placeholder: 'prenom.nom@exemple.fr' }, (m.accueil || []).join('\n'));
    const champ = h('textarea', { name: 'membres', style: 'min-height:8rem', placeholder: 'prenom.nom@exemple.fr' }, m.membres.join('\n'));
    const f = h('form', {},
      h('p', { style: 'margin-top:0' }, 'Seules les adresses listées ici (celles de leur compte Enoria) peuvent entrer dans l\'espace équipe. Après un ajout, demandez à la personne de se connecter rapidement : sa première connexion lie l\'adresse à son propre compte Enoria.'),
      h('h3', {}, 'Secrétariat et prêtres'),
      h('p', { class: 'discret', style: 'margin:0' }, 'Voient et traitent les demandes des paroissiens, publient les annonces de la semaine, les affiches et les sondages, gèrent les réglages.'),
      m.gestionFixe.length ? h('p', { class: 'discret' }, 'Toujours présents (réglés sur le serveur) : ', h('strong', {}, m.gestionFixe.join(', '))) : null,
      h('label', {}, 'Autres adresses ', h('span', { class: 'opt' }, '(une par ligne, ex. la secrétaire, les prêtres)')), champGestion,
      h('h3', { style: 'margin-top:1.6rem' }, 'Accueil'),
      h('p', { class: 'discret', style: 'margin:0' }, 'Bénévoles qui aident au secrétariat : voient et traitent les demandes (statut, réponse, note interne, confier à un prêtre), les intentions de prière et le planning de la salle. Ils ne touchent ni aux réglages, ni aux annonces de la semaine, aux affiches et annonces urgentes, ni aux sondages, ni aux accès, et ne suppriment pas de demande.'),
      h('label', {}, 'Adresses ', h('span', { class: 'opt' }, '(une par ligne)')), champAccueil,
      h('h3', { style: 'margin-top:1.6rem' }, 'Membres de l\'équipe'),
      h('p', { class: 'discret', style: 'margin:0' }, 'Gèrent les groupes, les dates et les coups de main, mais ne voient pas les demandes. Les animateurs se rattachent, eux, directement à leur groupe.'),
      h('label', {}, 'Adresses ', h('span', { class: 'opt' }, '(une par ligne)')), champ,
      h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer les accès'));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const r = await api('/api/equipe/membres', 'PUT', { membres: champ.value, gestion: champGestion.value, accueil: champAccueil.value });
        champ.value = r.membres.join('\n'); champGestion.value = r.gestion.join('\n'); champAccueil.value = (r.accueil || []).join('\n');
        alerteZone(`Accès enregistrés : ${r.gestion.length + r.gestionFixe.length} au secrétariat et aux prêtres, ${(r.accueil || []).length} à l'accueil, ${r.membres.length} membre(s) de l'équipe.`, 'ok');
      } catch (err) { alerteZone(err.message); }
    });
    remplir(zone, h('div', { class: 'bloc' }, f));
  }

  // Ce que l'appli reprend des agendas Google, avec la possibilité de masquer un événement.
  async function agendaEquipe(zone, relire) {
    remplir(zone, h('p', { class: 'discret' }, 'Lecture des agendas…'));
    let a;
    try { a = await api('/api/equipe/agenda' + (relire ? '?relire=1' : '')); } catch (e) { remplir(zone, msg(e.message)); return; }
    const fJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
    const quand = (i) => fJour.format(new Date(i.debut.slice(0, 10) + 'T12:00')) + (i.journee ? '' : ' · ' + i.debut.slice(11, 16).replace(':', 'h'));
    remplir(zone,
      h('p', {}, 'Les messes s\'affichent d\'office. Les autres événements des agendas Google n\'apparaissent que si leur description contient ', h('strong', {}, '#appli'), '. Un lien Enoria dans la description devient un bouton « S\'inscrire ». Une messe supprimée dans Google s\'affiche « Annulée ».'),
      !a.configure ? msg('Aucun agenda Google relié : relancez publier.sh et collez les adresses secrètes iCal.') : null,
      (a.erreurs || []).map((e) => msg('Agenda illisible — ' + e)),
      h('button', { class: 'bouton second petit', type: 'button', onclick: () => agendaEquipe(zone, true) }, 'Relire les agendas maintenant'),
      a.items.length ? h('table', { class: 'seances' }, h('tbody', {}, a.items.map((i) => {
        const masque = a.masques.includes(i.id);
        return h('tr', { style: masque ? 'opacity:.45' : null },
          h('td', { style: 'white-space:nowrap' }, quand(i)),
          h('td', {}, i.annulee ? [h('span', { class: 'badge plein' }, 'Annulée'), ' '] : null, i.titre, h('div', { class: 'discret' }, i.lieu)),
          h('td', {}, h('button', { class: 'bouton second petit', type: 'button', onclick: async () => {
            try { await api('/api/equipe/agenda', 'PUT', { id: i.id, masque: !masque }); agendaEquipe(zone, false); } catch (e) { alerteZone(e.message); }
          } }, masque ? 'Réafficher' : 'Masquer')));
      }))) : h('p', { class: 'vide' }, 'Rien à afficher pour l\'instant.'));
  }

  // ---------- Coups de main ----------
  // ---------- Sondages (anonymes) et appels (campagnes de recrutement) ----------
  let sousOngletSondages = 'sondage';
  const dansJours = (n) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() + n * 86400000));
  async function sondages(zone) {
    const DUREES_RESULTATS = [[1, '1 jour'], [2, '2 jours'], [3, '3 jours'], [7, '1 semaine'], [14, '2 semaines'], [30, '1 mois']];
    const dureeTexte = (n) => (DUREES_RESULTATS.find(([v]) => v === n) || [n, n + ' jours'])[1];
    const choixDureeResultats = (n, nom) => h('select', { name: nom, class: 'choix-duree', 'aria-label': 'Durée de publication des résultats' }, DUREES_RESULTATS.map(([v, t]) => h('option', { value: v, selected: v === n }, t)));
    ajouter(zone, h('p', { class: 'discret' }, 'Chargement…'));
    const [rs, rb] = await Promise.allSettled([api('/api/equipe/sondages'), api('/api/equipe/besoins')]);
    if (rs.status === 'rejected') { remplir(zone, msg(rs.reason.message)); return; }
    const listeS = rs.value.sondages, appels = rb.status === 'fulfilled' ? rb.value.besoins.filter((b) => b.genre === 'appel') : [];
    const aujourdhuiIso = jourParis(0);
    const chip = (id, texte) => h('button', { type: 'button', class: sousOngletSondages === id ? 'actif' : '', onclick: () => { sousOngletSondages = id; remplir(zone); sondages(zone); } }, texte);
    const enCours = (fin) => fin >= aujourdhuiIso;
    const maintenantLocal = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).replace(' ', 'T');
    const fin = (d) => (enCours(d) ? 'Jusqu\'au ' : 'Terminé le ') + jourLocal(d);
    const caseNotif = () => h('label', { class: 'case' }, h('input', { type: 'checkbox', name: 'notifier', checked: true }), 'Prévenir par notification les téléphones abonnés aux annonces de la paroisse');

    // Sondage : une ou plusieurs questions, chacune avec 2 à 5 réponses.
    const zoneQuestions = h('div', { class: 'questions-sondage' });
    const blocQuestion = () => {
      const bloc = h('fieldset', { class: 'question-sondage' },
        h('legend', {}, 'Question'),
        h('input', { class: 'q-texte', required: true, maxlength: 200, placeholder: 'ex. Quel horaire préférez-vous pour la messe des familles ?', 'aria-label': 'Texte de la question' }),
        h('p', { class: 'discret', style: 'margin:.5rem 0 0' }, 'Réponses possibles (2 à 5 ; laissez vides celles qui ne servent pas)'),
        [0, 1, 2, 3, 4].map((k) => h('input', { class: 'q-choix', maxlength: 80, required: k < 2, placeholder: ['ex. Samedi 18h', 'ex. Dimanche 11h', 'Réponse 3', 'Réponse 4', 'Réponse 5'][k], style: 'margin-top:.4rem', 'aria-label': 'Réponse ' + (k + 1) })),
        h('button', { class: 'lien-discret retirer-question', type: 'button', onclick: () => { bloc.remove(); numeroter(); } }, 'Retirer cette question'));
      return bloc;
    };
    const numeroter = () => {
      const blocs = [...zoneQuestions.children];
      blocs.forEach((b, k) => { b.querySelector('legend').textContent = 'Question ' + (k + 1); b.querySelector('.retirer-question').hidden = blocs.length === 1; });
      boutonAjout.hidden = blocs.length >= 10;
    };
    const boutonAjout = h('button', { class: 'bouton petit second', type: 'button', onclick: () => { zoneQuestions.append(blocQuestion()); numeroter(); zoneQuestions.lastChild.querySelector('.q-texte').focus(); } }, '+ Ajouter une question');
    zoneQuestions.append(blocQuestion());
    const champFin = h('input', { name: 'fin', type: 'date', value: dansJours(14), min: aujourdhuiIso, hidden: true, 'aria-label': 'Date de fin', style: 'margin-top:.4rem' });
    const fS = h('form', {},
      zoneQuestions, boutonAjout,
      h('label', {}, 'Durée du sondage'),
      h('select', { name: 'duree', onchange: (e) => { champFin.hidden = e.target.value !== 'date'; } },
        [['1', '1 jour (jusqu\'à ce soir)'], ['3', '3 jours'], ['7', '1 semaine'], ['14', '2 semaines'], ['30', '1 mois'], ['date', 'Jusqu\'à une date précise']].map(([v, l]) => h('option', { value: v, selected: v === '7' }, l))),
      champFin,
      h('label', { class: 'case' }, h('input', { type: 'checkbox', name: 'publierResultats' }), h('span', {}, 'Publier les résultats sur l\'accueil de l\'appli à la fin du sondage, pendant ', choixDureeResultats(1, 'joursResultats'))),
      caseNotif(),
      h('p', { class: 'discret' }, 'Anonyme : personne ne donne son nom. Un téléphone répond une fois ; il voit ensuite les résultats.'),
      h('button', { class: 'bouton', type: 'submit' }, 'Publier le sondage'));
    numeroter();
    fS.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(fS));
      const questions = [...zoneQuestions.children].map((b) => ({ question: b.querySelector('.q-texte').value, choix: [...b.querySelectorAll('.q-choix')].map((x) => x.value) }));
      try {
        const r = await api('/api/equipe/sondages', 'POST', { questions, ...(d.duree === 'date' ? { fin: d.fin } : { duree: Number(d.duree) }), publierResultats: !!d.publierResultats, joursResultats: Number(d.joursResultats) || 1, notifier: !!d.notifier });
        const b = r.diffusion ? await diffuser(r.diffusion, 'Sondage') : null;
        alerteZone('Sondage publié.' + (b ? ' ' + bilanEnvoi(b) : ''), b && b.echecs ? 'erreur' : 'ok');
        setTimeout(afficher, b ? 2500 : 600);
      } catch (err) { alerteZone(err.message); }
    });
    const carteSondage = (sd) => {
      const total = sd.questions[0].totaux.reduce((a, b) => a + b, 0);
      return h('div', { class: 'bloc' },
        h('h3', { style: 'margin-top:0' }, sd.questions.length > 1 ? `Sondage en ${sd.questions.length} questions` : sd.questions[0].question),
        h('p', { class: 'discret' }, fin(sd.fin), ' · ', total, total > 1 ? ' réponses' : ' réponse'),
        sd.questions.map((q) => {
          const tq = q.totaux.reduce((a, b) => a + b, 0);
          return h('div', { class: 'resultats' }, sd.questions.length > 1 ? h('b', {}, q.question) : null,
            q.choix.map((c, k) => { const p = tq ? Math.round((100 * q.totaux[k]) / tq) : 0;
              return h('div', { class: 'resultat' }, h('div', { class: 'rangee', style: 'justify-content:space-between' }, h('span', {}, c), h('b', {}, `${p} % (${q.totaux[k]})`)), h('span', { class: 'barre-resultat' }, h('i', { style: `width:${p}%` }))); }));
        }),
        h('p', { class: 'etat-resultats' }, sd.resultatsJusqua
          ? (enCours(sd.fin) ? 'Résultats : publiés sur l\'accueil à la fin du sondage, pendant ' + dureeTexte(sd.resultatsJours || 1) + '.'
            : sd.resultatsJusqua > maintenantLocal() ? 'Résultats publiés sur l\'accueil de l\'appli jusqu\'au ' + jourLocal(sd.resultatsJusqua) + ' à ' + heure(sd.resultatsJusqua) + '.' : 'Résultats publiés (c\'est terminé).')
          : 'Résultats : non publiés sur l\'accueil.'),
        h('div', { class: 'rangee' },
          enCours(sd.fin) ? [
            h('button', { class: 'bouton petit second', type: 'button', onclick: () => modifierSondage(sd, { action: 'prolonger', jours: 7 }, 'Sondage prolongé d\'une semaine.') }, 'Prolonger d\'une semaine'),
            boutonSuppr('Clore maintenant', () => modifierSondage(sd, { action: 'clore' }, 'Sondage clos : il n\'est plus proposé dans l\'appli.'))] : null,
          sd.resultatsJusqua && (enCours(sd.fin) || sd.resultatsJusqua > maintenantLocal())
            ? h('button', { class: 'bouton petit second', type: 'button', onclick: () => modifierSondage(sd, { action: 'depublier' }, 'Les résultats ne sont plus publiés.') }, enCours(sd.fin) ? 'Ne pas publier les résultats' : 'Retirer les résultats de l\'accueil')
            : null),
        // Publier les résultats : durée au choix ; pendant le sondage, tout de suite (le sondage est clos) ou à la fin.
        sd.resultatsJusqua && (enCours(sd.fin) || sd.resultatsJusqua > maintenantLocal()) ? null : (() => {
          const duree = choixDureeResultats(sd.resultatsJours || 1);
          const publier = (maintenant) => modifierSondage(sd, { action: 'publier', jours: Number(duree.value), maintenant },
            (maintenant || !enCours(sd.fin) ? 'Résultats publiés sur l\'accueil de l\'appli pendant ' : 'Les résultats seront publiés à la fin du sondage, pendant ') + dureeTexte(Number(duree.value)) + '.');
          return h('div', { class: 'publier-resultats' },
            h('label', {}, 'Publier les résultats sur l\'accueil pendant ', duree),
            h('div', { class: 'rangee' }, enCours(sd.fin)
              ? [boutonSuppr('Clore le sondage et publier maintenant', () => publier(true)),
                h('button', { class: 'bouton petit second', type: 'button', onclick: () => publier(false) }, 'Publier à la fin (' + jourLocal(sd.fin) + ')')]
              : h('button', { class: 'bouton petit', type: 'button', onclick: () => publier(true) }, 'Publier les résultats maintenant')));
        })(),
        h('div', { class: 'rangee', style: 'margin-top:.6rem' },
          boutonSuppr('Retirer le sondage', async () => { await api('/api/equipe/sondages/' + sd.id, 'DELETE'); afficher(); })));
    };
    async function modifierSondage(sd, corps, message) {
      try { await api('/api/equipe/sondages/' + sd.id, 'PATCH', corps); alerteZone(message, 'ok'); setTimeout(afficher, 700); } catch (err) { alerteZone(err.message); }
    }

    // Appel
    const fA = h('form', {},
      h('label', {}, 'Titre de l\'appel'), h('input', { name: 'titre', required: true, maxlength: 120, placeholder: 'ex. Nous cherchons des catéchistes pour la rentrée' }),
      h('label', {}, 'Texte'), h('textarea', { name: 'description', required: true, maxlength: 1500, style: 'min-height:7rem', placeholder: 'Pourquoi, pour qui, combien de temps, avec quelle aide… Les paroissiens intéressés laisseront leur nom et leur téléphone.' }),
      h('label', {}, 'Mis en avant jusqu\'au'), h('input', { name: 'fin', type: 'date', required: true, value: dansJours(30), min: aujourdhuiIso }),
      caseNotif(),
      h('button', { class: 'bouton', type: 'submit' }, 'Lancer l\'appel'));
    fA.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(fA));
      try {
        const r = await api('/api/equipe/besoins', 'POST', { genre: 'appel', titre: d.titre, description: d.description, fin: d.fin, notifier: !!d.notifier });
        const b = r.diffusion ? await diffuser(r.diffusion, 'Appel') : null;
        alerteZone('Appel lancé.' + (b ? ' ' + bilanEnvoi(b) : ''), b && b.echecs ? 'erreur' : 'ok');
        setTimeout(afficher, b ? 2500 : 600);
      } catch (err) { alerteZone(err.message); }
    });
    const carteAppel = (b) => h('div', { class: 'bloc' },
      h('h3', { style: 'margin-top:0' }, b.titre),
      h('p', { class: 'discret' }, fin(b.fin), ' · ', h('strong', {}, `${b.offres.length} personne(s) intéressée(s)`)),
      h('p', { style: 'white-space:pre-wrap' }, b.description),
      b.offres.length ? h('ul', {}, b.offres.map((o) => h('li', {}, o.nom, ' — ', h('a', { href: 'tel:' + o.telephone.replace(/\s/g, '') }, o.telephone), o.joignable ? h('span', { class: 'discret' }, ' · reçoit les messages') : null, ' ', boutonSuppr('Écarter', async () => { await api('/api/equipe/besoins/' + b.id + '/ecarter', 'POST', { cle: o.cle }); alerteZone(o.nom + ' ne fait plus partie des volontaires : la place est libérée.', 'ok'); afficher(); }), o.message ? h('span', { class: 'discret' }, ' « ' + o.message + ' »') : null))) : null,
      b.offres.length ? [blocTransmettre(b), blocMessagesVolontaires(b)] : null,
      h('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-top:.6rem' }, boutonModifierBesoin(b),
        boutonSuppr('Retirer l\'appel', async () => { await api('/api/equipe/besoins/' + b.id, 'DELETE'); afficher(); })));

    const sondage = sousOngletSondages === 'sondage';
    remplir(zone,
      h('div', { class: 'onglets', style: 'flex-wrap:wrap' }, chip('sondage', `Sondages (${listeS.length})`), chip('appel', `Appels (${appels.length})`)),
      h('p', { class: 'sous-titre-page' }, sondage
        ? 'Une ou plusieurs questions à la paroisse, chacune avec 2 à 5 réponses. Le sondage s\'affiche en haut de l\'accueil de l\'appli jusqu\'à sa date de fin ; les résultats restent ici 30 jours.'
        : 'Un appel à volontaires (catéchistes, chorale, accueil…), mis en avant sur l\'accueil de l\'appli jusqu\'à sa date de fin. Les personnes intéressées laissent leur nom et leur téléphone.'),
      sondage ? (listeS.length ? listeS.map(carteSondage) : h('p', { class: 'panneau vide-pro' }, 'Aucun sondage pour l\'instant.'))
        : (appels.length ? appels.map(carteAppel) : h('p', { class: 'panneau vide-pro' }, 'Aucun appel en cours.')),
      h('h2', { style: 'margin-top:2rem' }, sondage ? 'Nouveau sondage' : 'Nouvel appel'), h('div', { class: 'bloc' }, sondage ? fS : fA));
  }

  // Transmettre la liste des volontaires à la personne qui porte le service (paroissien responsable).
  // Message de l'équipe aux volontaires d'un service : visible sur leur téléphone, avec notification s'ils l'ont activée.
  function blocMessagesVolontaires(b) {
    const zone = h('div', { class: 'messages-volontaires' });
    const fM = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
    const joignables = b.offres.filter((o) => o.joignable).length;
    const dessiner = (ouvert) => {
      const texte = h('textarea', { maxlength: 500, style: 'min-height:3.5rem', placeholder: 'ex. Merci à tous ! Rendez-vous samedi 9h30 devant l\'église, apportez des gants.' });
      remplir(zone,
        (b.messagesVolontaires || []).length ? h('div', { class: 'historique-volontaires' }, h('p', { style: 'margin:.4rem 0 .2rem;font-weight:600' }, 'Messages envoyés aux volontaires'),
          b.messagesVolontaires.slice(0, 5).map((m) => h('p', { class: 'discret', style: 'margin:.15rem 0' }, fM.format(new Date(m.le)) + ' — ' + m.texte))) : null,
        ouvert ? h('form', { onsubmit: async (e) => {
          e.preventDefault();
          if (!texte.value.trim()) { texte.focus(); return; }
          const bt = e.currentTarget.querySelector('button[type=submit]'); bt.disabled = true;
          try {
            const r = await api('/api/equipe/besoins/' + b.id + '/message', 'POST', { texte: texte.value });
            const bilan = r.diffusion && r.diffusion.total ? await diffuser(r.diffusion, 'Message aux volontaires') : null;
            b.messagesVolontaires = r.messages;
            dessiner(false);
            alerteZone('Message envoyé : il s\'affiche chez les ' + r.volontaires + ' volontaire(s) dans l\'appli.' + (bilan ? ' ' + bilanEnvoi(bilan) : ' Aucun ne reçoit les notifications : prévenez-les aussi par téléphone.'), bilan && bilan.echecs ? 'erreur' : 'ok');
          } catch (err) { alerteZone(err.message); bt.disabled = false; }
        } }, h('label', {}, 'Message aux volontaires ', h('span', { class: 'opt' }, '(' + joignables + ' sur ' + b.offres.length + ' le recevront aussi en notification)')), texte,
          h('div', { class: 'rangee', style: 'margin-top:.4rem' }, h('button', { class: 'bouton petit', type: 'submit' }, 'Envoyer'), h('button', { class: 'bouton petit second', type: 'button', onclick: () => dessiner(false) }, 'Annuler')))
          : h('button', { class: 'bouton petit', type: 'button', onclick: () => { dessiner(true); zone.querySelector('textarea')?.focus(); } }, 'Message aux volontaires'));
    };
    dessiner(false);
    return zone;
  }

  function blocTransmettre(b) {
    const quand = b.date ? ' (' + jourLocal(b.date) + ' ' + heure(b.date) + ')' : '';
    const texte = `Volontaires pour « ${b.titre} »${quand} :\n` + b.offres.map((o) => `- ${o.nom} : ${o.telephone}${o.message ? ' (« ' + o.message + ' »)' : ''}`).join('\n') + '\n\nMerci de les appeler pour organiser le service. Ces coordonnées ne servent qu\'à cela.';
    return h('div', { class: 'rangee', style: 'margin:.6rem 0' },
      h('button', { class: 'bouton petit second', type: 'button', onclick: async (e) => { try { await navigator.clipboard.writeText(texte); e.currentTarget.textContent = 'Liste copiée'; } catch { prompt('Copiez cette liste :', texte); } } }, 'Copier la liste pour le responsable'),
      h('a', { class: 'bouton petit second', href: 'mailto:?subject=' + encodeURIComponent('Volontaires : ' + b.titre) + '&body=' + encodeURIComponent(texte) }, 'Envoyer par mail'));
  }

  // Coups de main ponctuels (date, nombre de personnes) et services à pourvoir (nom, description, durée, mission).
  let sousOngletServices = 'ponctuel';
  // Modifier un coup de main, un service à pourvoir ou un appel déjà publié.
  // Les volontaires restent inscrits ; personne n'est prévenu (« Message aux volontaires » si besoin).
  const peutModifierBesoin = (b) => moi.gestion || b.par === moi.nom;
  function boutonModifierBesoin(b) {
    if (!peutModifierBesoin(b)) return null;
    return h('button', { class: 'bouton petit second', type: 'button', onclick: (e) => {
      const carte = e.target.closest('.bloc');
      remplir(carte, h('h3', { style: 'margin-top:0' }, 'Modifier'), editeurBesoin(b, () => afficher()));
      carte.querySelector('input')?.focus();
    } }, 'Modifier');
  }
  function editeurBesoin(b, apres) {
    const genre = b.genre || 'ponctuel';
    const opt = (t) => h('span', { class: 'opt' }, t);
    const champs = genre === 'poste' ? [
      h('label', {}, 'Nom du service'), h('input', { name: 'titre', required: true, maxlength: 120, value: b.titre || '' }),
      h('label', {}, 'Description du service'), h('textarea', { name: 'description', required: true, maxlength: 1000 }, b.description || ''),
      h('label', {}, 'Durée de l\'engagement'), h('input', { name: 'duree', required: true, maxlength: 160, value: b.duree || '' }),
      h('label', {}, 'Contenu de la mission'), h('textarea', { name: 'mission', required: true, maxlength: 2000, style: 'min-height:6rem' }, b.mission || ''),
      h('label', {}, 'Lieu ', opt('(facultatif)')), h('input', { name: 'lieu', value: b.lieu || '' }),
    ] : genre === 'appel' ? [
      h('label', {}, 'Titre de l\'appel'), h('input', { name: 'titre', required: true, maxlength: 120, value: b.titre || '' }),
      h('label', {}, 'Texte'), h('textarea', { name: 'description', required: true, maxlength: 1500, style: 'min-height:7rem' }, b.description || ''),
      h('label', {}, 'Mis en avant jusqu\'au'), h('input', { name: 'fin', type: 'date', required: true, value: b.fin || '' }),
    ] : [
      h('label', {}, 'Ce qu\'il faut faire'), h('input', { name: 'titre', required: true, maxlength: 120, value: b.titre || '' }),
      h('div', { class: 'rangee' },
        h('div', { style: 'flex:2' }, h('label', {}, 'Date ', opt('(facultatif)')), h('input', { name: 'jour', type: 'date', value: b.date ? b.date.slice(0, 10) : '' })),
        h('div', { style: 'flex:1' }, h('label', {}, 'Heure'), h('input', { name: 'heure', type: 'time', value: b.date && b.date.slice(11, 16) !== '00:00' ? b.date.slice(11, 16) : '' }))),
      h('label', {}, 'Lieu ', opt('(facultatif)')), h('input', { name: 'lieu', value: b.lieu || '' }),
      h('label', {}, 'Nombre de personnes ', opt('(0 = sans limite)')), h('input', { name: 'places', type: 'number', min: 0, max: 200, value: b.places || 0 }),
      h('label', {}, 'Détails ', opt('(facultatif)')), h('textarea', { name: 'description', maxlength: 1000 }, b.description || ''),
    ];
    const n = (b.offres || []).length;
    const f = h('form', {}, champs,
      h('p', { class: 'discret' }, n ? `${n} personne(s) déjà inscrite(s) : elles le restent. Personne n'est prévenu de la modification ; si elle les concerne, utilisez ensuite « Message aux volontaires ».` : 'Personne n\'est prévenu de la modification.'),
      h('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap' },
        h('button', { class: 'bouton', type: 'submit' }, 'Enregistrer'),
        h('button', { class: 'bouton second', type: 'button', onclick: () => apres(false) }, 'Annuler')));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      if (genre === 'ponctuel') d.date = d.jour ? `${d.jour}T${d.heure || '00:00'}` : '';
      else d.places = b.places || 0;
      try {
        await api('/api/equipe/besoins/' + b.id, 'PUT', d);
        alerteZone('Modification enregistrée.', 'ok');
        apres(true);
      } catch (err) { alerteZone(err.message); }
    });
    return f;
  }

  // Relancer un coup de main ou un service resté sans réponse : il remonte en tête dans l'appli et redevient « Nouveau »,
  // avec une notification facultative (secrétariat et prêtres ; une relance par jour au plus).
  const depuisJours = (iso) => Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  function lignePublication(b) {
    if (!b.cree) return null;
    const dernier = b.relance || b.cree;
    const j = depuisJours(dernier);
    return h('p', { class: 'discret', style: 'margin:.1rem 0 .3rem' },
      'Publié le ' + jourLocal(b.cree) + (b.relance ? ' · relancé le ' + jourLocal(b.relance) : ''),
      !(b.offres || []).length && j >= 7 ? h('strong', { style: 'color:var(--brique, #9f2013)' }, ` · sans réponse depuis ${j} jours`) : null);
  }
  function blocRelance(b) {
    if (!moi.gestion || (b.genre || 'ponctuel') === 'appel') return null;
    const zone = h('div', { style: 'display:contents' });
    const caseN = h('input', { type: 'checkbox', checked: true });
    const recent = b.relance && Date.now() - Date.parse(b.relance) < 86400000;
    const lancer = async (e) => {
      e.currentTarget.disabled = true;
      try {
        const r = await api('/api/equipe/besoins/' + b.id + '/relancer', 'POST', { notifier: caseN.checked });
        const bil = r.diffusion ? await diffuser(r.diffusion, 'Relance') : null;
        alerteZone('Relancé : de nouveau signalé sur l\'accueil de l\'appli.' + (bil ? ' ' + bilanEnvoi(bil) : ''), bil && bil.echecs ? 'erreur' : 'ok');
        setTimeout(afficher, bil ? 2500 : 900);
      } catch (err) { alerteZone(err.message); e.target.disabled = false; }
    };
    const dessiner = (ouvert) => remplir(zone, ouvert
      ? h('div', { style: 'flex-basis:100%;padding:.7rem .8rem;border-radius:10px;background:rgba(0,0,0,.04)' },
        h('p', { style: 'margin:0 0 .4rem' }, (b.genre === 'poste' ? 'Le service remonte en tête de la liste dans l\'appli et redevient' : 'Le coup de main redevient') + ' « Nouveau » sur l\'accueil des téléphones.'),
        h('label', { class: 'case' }, caseN, 'Prévenir aussi par notification les téléphones abonnés aux annonces de la paroisse'),
        h('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.5rem' },
          h('button', { class: 'bouton petit', type: 'button', onclick: lancer }, 'Relancer maintenant'),
          h('button', { class: 'bouton petit second', type: 'button', onclick: () => dessiner(false) }, 'Annuler')))
      : h('button', { class: 'bouton petit second', type: 'button', disabled: recent ? true : null, title: recent ? 'Déjà relancé il y a moins de 24 heures' : null, onclick: () => dessiner(true) }, 'Relancer'));
    dessiner(false);
    return zone;
  }

  async function services(zone) {
    ajouter(zone, h('p', { class: 'discret' }, 'Chargement…'));
    let liste;
    try { ({ besoins: liste } = await api('/api/equipe/besoins')); } catch (e) { remplir(zone, msg(e.message)); return; }
    const poste = sousOngletServices === 'poste';
    const ceux = liste.filter((b) => (b.genre || 'ponctuel') === (poste ? 'poste' : 'ponctuel'));
    const nb = (g) => liste.filter((b) => (b.genre || 'ponctuel') === g).length;
    const chip = (id, texte) => h('button', { type: 'button', class: sousOngletServices === id ? 'actif' : '', onclick: () => { sousOngletServices = id; remplir(zone); services(zone); } }, texte);

    const fPonctuel = h('form', {},
      h('label', {}, 'Ce qu\'il faut faire'), h('input', { name: 'titre', required: true, placeholder: 'ex. Ménage de l\'église' }),
      h('div', { class: 'rangee' },
        h('div', { style: 'flex:2' }, h('label', {}, 'Date ', h('span', { class: 'opt' }, '(facultatif)')), h('input', { name: 'jour', type: 'date' })),
        h('div', { style: 'flex:1' }, h('label', {}, 'Heure'), h('input', { name: 'heure', type: 'time' }))),
      h('label', {}, 'Lieu ', h('span', { class: 'opt' }, '(facultatif)')), h('input', { name: 'lieu' }),
      h('label', {}, 'Nombre de personnes ', h('span', { class: 'opt' }, '(0 = sans limite)')), h('input', { name: 'places', type: 'number', min: 0, max: 200, value: 0 }),
      h('label', {}, 'Détails ', h('span', { class: 'opt' }, '(facultatif)')), h('textarea', { name: 'description' }),
      h('label', { class: 'case' }, h('input', { type: 'checkbox', name: 'notifier', checked: true }), 'Prévenir par notification les téléphones abonnés aux annonces de la paroisse'),
      h('button', { class: 'bouton', type: 'submit' }, 'Publier le coup de main'));
    const fPoste = h('form', {},
      h('label', {}, 'Nom du service'), h('input', { name: 'titre', required: true, maxlength: 120, placeholder: 'ex. Responsable des servants d\'autel' }),
      h('label', {}, 'Description du service'), h('textarea', { name: 'description', required: true, maxlength: 1000, placeholder: 'En quelques lignes : à quoi sert ce service, avec qui on travaille.' }),
      h('label', {}, 'Durée de l\'engagement'), h('input', { name: 'duree', required: true, maxlength: 160, placeholder: 'ex. Un an, renouvelable · environ 2 heures par mois' }),
      h('label', {}, 'Contenu de la mission'), h('textarea', { name: 'mission', required: true, maxlength: 2000, style: 'min-height:6rem', placeholder: 'Ce que la personne fera concrètement, une tâche par ligne.' }),
      h('label', {}, 'Lieu ', h('span', { class: 'opt' }, '(facultatif)')), h('input', { name: 'lieu' }),
      h('label', { class: 'case' }, h('input', { type: 'checkbox', name: 'notifier', checked: true }), 'Prévenir par notification les téléphones abonnés aux annonces de la paroisse'),
      h('button', { class: 'bouton', type: 'submit' }, 'Publier le service'));
    for (const f of [fPonctuel, fPoste]) f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      d.genre = f === fPoste ? 'poste' : 'ponctuel';
      // Sans heure : journée entière (00:00), jamais un « 9h » inventé.
      d.date = d.jour ? `${d.jour}T${d.heure || '00:00'}` : '';
      d.notifier = !!d.notifier;
      try {
        const r = await api('/api/equipe/besoins', 'POST', d);
        const b = r.diffusion ? await diffuser(r.diffusion, 'Notification') : null;
        alerteZone('Publié dans l\'appli.' + (b ? ' ' + bilanEnvoi(b) : ''), b && b.echecs ? 'erreur' : 'ok');
        setTimeout(afficher, b ? 2500 : 900);
      } catch (err) { alerteZone(err.message); }
    });
    remplir(zone,
      h('div', { class: 'onglets', style: 'flex-wrap:wrap' }, chip('ponctuel', `Coups de main ponctuels (${nb('ponctuel')})`), chip('poste', `Services à pourvoir (${nb('poste')})`)),
      h('p', { class: 'discret' }, poste
        ? 'Un service durable de la vie paroissiale (responsable, équipe, mission sur une année…). Les personnes intéressées laissent leur nom et leur téléphone ; elles apparaissent ici.'
        : 'Un besoin à une date précise (ménage, installation, accueil d\'un événement…). Les volontaires apparaissent ici.'),
      ceux.length ? null : h('p', { class: 'vide' }, poste ? 'Aucun service à pourvoir publié.' : 'Aucun coup de main publié.'),
      ceux.map((b) => h('div', { class: 'bloc' },
        h('h3', {}, b.titre),
        lignePublication(b),
        poste ? [b.duree ? h('p', { class: 'discret' }, 'Durée : ' + b.duree) : null, b.lieu ? h('p', { class: 'discret' }, b.lieu) : null]
          : h('p', { class: 'discret' }, [b.date ? jourLocal(b.date) + (b.date.slice(11, 16) !== '00:00' ? ' ' + heure(b.date) : '') : '', b.lieu, b.places ? `${b.offres.length} inscrit(s) sur ${b.places}` + (b.offres.length < b.places ? ` · reste ${b.places - b.offres.length} place(s)` : ' · complet') : `${b.offres.length} volontaire(s)`].filter(Boolean).join(' · ')),
        poste ? h('p', { style: 'margin:.3rem 0' }, h('strong', {}, `${b.offres.length} personne(s) intéressée(s)`)) : null,
        b.offres.length ? h('ul', {}, b.offres.map((o) => h('li', {}, o.nom, ' — ', h('a', { href: 'tel:' + o.telephone.replace(/\s/g, '') }, o.telephone), o.joignable ? h('span', { class: 'discret' }, ' · reçoit les messages') : null, ' ', boutonSuppr('Écarter', async () => { await api('/api/equipe/besoins/' + b.id + '/ecarter', 'POST', { cle: o.cle }); alerteZone(o.nom + ' ne fait plus partie des volontaires : la place est libérée.', 'ok'); afficher(); }), o.message ? h('span', { class: 'discret' }, ' « ' + o.message + ' »') : null))) : null,
        b.offres.length ? [blocTransmettre(b), blocMessagesVolontaires(b)] : null,
        h('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-top:.6rem' }, boutonModifierBesoin(b), blocRelance(b),
          boutonSuppr('Retirer', async () => { await api('/api/equipe/besoins/' + b.id, 'DELETE'); afficher(); })))),
      h('h2', {}, poste ? 'Publier un service à pourvoir' : 'Demander un coup de main'), poste ? fPoste : fPonctuel);
  }

  demarrer();
})();
