/* Logo do Empreenda+ trocada pela equipe em Gestão > Logos (/api/lg2/marca).
   Com logo: a capa e o topo mostram a imagem no lugar do "Empreenda+" escrito;
   a bolinha do Minds fica onde está. Sem logo, sem rede ou imagem quebrada: fica o texto. */
(function () {
  'use strict';
  if (!window.fetch) return;
  function img(url, classe) {
    var i = document.createElement('img');
    i.src = url; i.alt = 'Empreenda+'; i.className = classe;
    return i;
  }
  function trocar(alvo, url, classe) {
    if (!alvo) return;
    var nova = img(url, classe);
    nova.onload = function () { alvo.hidden = true; alvo.parentNode.insertBefore(nova, alvo); };
    nova.onerror = function () { /* imagem não abriu: continua o texto */ };
  }
  fetch('/api/lg2/marca', { credentials: 'same-origin', cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (c) {
      if (!c || typeof c.logo !== 'string' || c.logo.indexOf('/storage/v1/object/public/site-media/marca/') < 0) return;
      trocar(document.getElementById('capa-titulo'), c.logo, 'capa-logo-programa');
      trocar(document.getElementById('topo-kicker'), c.logo, 'topo-logo-programa');
    })
    .catch(function () {});
})();
