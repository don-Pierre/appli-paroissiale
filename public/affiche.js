// Affiche imprimable : adresse de l'appli et QR code (script séparé pour la politique de sécurité du contenu).
const url = location.origin + '/';
document.getElementById('adresse').textContent = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
const qr = qrcode(0, 'M');
qr.addData(url);
qr.make();
document.getElementById('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
document.querySelector('.imprimer')?.addEventListener('click', () => print());
