// Assistant de première installation (voir lib/installation.js et functions/api/installation.js).
(function () {
  const $ = (id) => document.getElementById(id);
  const message = (t, ok) => { $('message').innerHTML = ''; if (!t) return; const p = document.createElement('p'); p.className = 'message' + (ok ? ' ok' : ''); p.textContent = t; $('message').append(p); p.scrollIntoView({ block: 'nearest' }); };
  const api = async (corps) => {
    const r = await fetch('/api/installation', { method: corps ? 'POST' : 'GET', headers: corps ? { 'Content-Type': 'application/json' } : {}, body: corps ? JSON.stringify(corps) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erreur || 'Erreur ' + r.status);
    return j;
  };
  let clientDeja = false;
  const TEINTES = ['#2f4b6e', '#9f2013', '#1f6b3a', '#5b2a86', '#8a5a00', '#0f5c73', '#333333'];
  function choisirTeinte(c) {
    $('couleur').value = c;
    for (const b of $('teintes').children) b.setAttribute('aria-pressed', String(b.dataset.c === c));
  }
  for (const c of TEINTES) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.c = c; b.style.background = c; b.setAttribute('aria-label', 'Couleur ' + c); b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => choisirTeinte(c));
    $('teintes').append(b);
  }
  $('couleur').addEventListener('input', () => choisirTeinte($('couleur').value));

  api().then((e) => {
    if (!e.ouverte) {
      $('intro').textContent = 'L\'installation de l\'appli est terminée. Les réglages se font maintenant dans l\'espace équipe.';
      $('etape-code').innerHTML = '<a class="bouton" href="/equipe">Ouvrir l\'espace équipe</a>';
      return;
    }
    $('redirection').textContent = e.adresse + '/auth/callback';
    const p = e.paroisse || {};
    $('nom').value = p.nom || ''; $('nomCourt').value = p.nomCourt || ''; $('ville').value = p.ville || '';
    choisirTeinte(/^#[0-9a-f]{6}$/i.test(p.couleur || '') ? p.couleur : TEINTES[0]);
    clientDeja = !!e.clientEnregistre;
    if (clientDeja) { $('client-deja').hidden = false; $('client').required = false; }
  }).catch((err) => message(err.message));

  $('verifier').addEventListener('click', async () => {
    try {
      const r = await api({ action: 'verifier', code: $('code').value });
      if ((r.administrateurs || []).length) { $('admin').value = r.administrateurs[0]; $('autres').value = r.administrateurs.slice(1).join('\n'); }
      $('etape-code').hidden = true; $('reglages').hidden = false; message('');
      $('nom').focus();
    } catch (err) { message(err.message); }
  });
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('verifier').click(); });

  for (const b of document.querySelectorAll('[data-copier]')) {
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText($(b.dataset.copier).textContent); b.textContent = 'Copié'; setTimeout(() => { b.textContent = 'Copier'; }, 2000); } catch { /* copie manuelle */ }
    });
  }

  // Logo facultatif : réduit dans le navigateur (512 px au plus), envoyé tout de suite ; il apparaît partout dans l'appli.
  $('logo').addEventListener('change', async () => {
    const f = $('logo').files[0];
    if (!f) return;
    try {
      // createImageBitmap : pas d'adresse blob:, interdite par la politique de sécurité des pages (img-src).
      const img = await createImageBitmap(f).catch(() => { throw new Error('Image illisible.'); });
      const e = Math.min(1, 512 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const vers = (type, q) => new Promise((ok) => cv.toBlob(ok, type, q));
      let blob = await vers('image/webp', 0.9);
      if (!blob || blob.type !== 'image/webp') blob = await vers('image/png');
      const r = await fetch('/api/installation/logo', { method: 'PUT', headers: { 'Content-Type': blob.type, 'X-Code-Installation': $('code').value }, body: blob });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erreur || 'Envoi du logo impossible.');
      $('apercu-logo').src = '/logo.webp?v=' + Date.now();
      message('Logo enregistré.', true);
    } catch (err) { message(err.message); }
  });

  $('reglages').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('enregistrer').disabled = true;
    try {
      const client = $('client').value.trim();
      await api({
        code: $('code').value, nom: $('nom').value, nomCourt: $('nomCourt').value, ville: $('ville').value, couleur: $('couleur').value,
        administrateurs: [$('admin').value, ...$('autres').value.split(/[\n,;]+/)].map((x) => x.trim()).filter(Boolean),
        enoriaClientId: client || (clientDeja ? '__garder__' : ''),
      });
      message('Réglages enregistrés. Connexion avec Enoria…', true);
      setTimeout(() => { location.href = '/auth/login'; }, 900);
    } catch (err) { message(err.message); $('enregistrer').disabled = false; }
  });
})();
