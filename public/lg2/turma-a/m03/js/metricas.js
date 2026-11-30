/* Métricas de uso do Laboratório de Gestão.
   Avisa ao site que o módulo foi aberto e que chegou ao fim, quando a pessoa copia um pedido
   para IA, abre os instrumentos ou imprime o resultado, e a resposta a "essa etapa ajudou?".
   Na jornada, avisa de onde a pessoa veio (?origem=). Só números e categorias fixas saem daqui:
   nenhuma resposta, nome ou texto da pessoa. Fora do site (arquivo local, localhost) não envia nada.
   Arquivo igual em todos os módulos e na jornada; o número vem de data-modulo no <script>. */
(function () {
  'use strict';
  var ENDERECO = '/api/telemetry/events';
  var CHAVE_SESSAO = 'lg2-metricas-sessao';
  var ROTA_MODULO = '/lg2';

  function noSite(loc) {
    try {
      if (loc.protocol !== 'https:' && loc.protocol !== 'http:') return false;
      return !/^(localhost|127\.|0\.0\.0\.0$|\[::1\]$|::1$)|\.localhost$/.test(loc.hostname);
    } catch { return false; }
  }

  function uuid() {
    var c = window.crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    var b = new Uint8Array(16);
    if (c && c.getRandomValues) c.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  var sessaoAtual = null;
  function sessao() {
    if (sessaoAtual) return sessaoAtual;
    try {
      sessaoAtual = window.sessionStorage.getItem(CHAVE_SESSAO);
      if (!sessaoAtual) { sessaoAtual = uuid(); window.sessionStorage.setItem(CHAVE_SESSAO, sessaoAtual); }
    } catch { sessaoAtual = sessaoAtual || uuid(); }
    return sessaoAtual;
  }

  function enviar(evento, rota, metadata) {
    try {
      if (!noSite(window.location) || typeof window.fetch !== 'function') return false;
      var corpo = { events: [{
        eventId: uuid(),
        occurredAt: new Date().toISOString(),
        sessionId: sessao(),
        eventName: evento,
        route: rota,
        metadata: metadata || {}
      }] };
      var p = window.fetch(ENDERECO, {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo)
      });
      if (p && typeof p.catch === 'function') p.catch(function () {});
      return true;
    } catch { return false; }
  }

  function visivel(el) {
    try {
      for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
        if (n.hidden) return false;
        var s = window.getComputedStyle(n);
        if (s.display === 'none' || s.visibility === 'hidden') return false;
      }
      return true;
    } catch { return false; }
  }

  window.LG2Metricas = { enviar: enviar, noSite: noSite };

  var ORIGENS = ['lancamento', 'divulgacao', 'whatsapp', 'instagram', 'email', 'direto', 'outro'];
  function origemDaVisita(loc, referencia) {
    try {
      var p = new URLSearchParams(loc.search).get('origem');
      if (p) return ORIGENS.indexOf(p) >= 0 ? p : 'outro';
      var guardada = window.sessionStorage.getItem('lg2-origem');
      if (guardada && ORIGENS.indexOf(guardada) >= 0) return guardada;
      var host = '';
      try { host = referencia ? new URL(referencia).hostname : ''; } catch { host = ''; }
      if (!host || host === loc.hostname) return 'direto';
      if (/whatsapp|wa\.me/.test(host)) return 'whatsapp';
      if (/instagram|facebook|fb\.|l\.instagram/.test(host)) return 'instagram';
      if (/mail/.test(host)) return 'email';
      return 'outro';
    } catch { return 'direto'; }
  }
  window.LG2Metricas.origemDaVisita = origemDaVisita;

  // Jornada: uma vez por sessão do navegador.
  try {
    if (/\/lg2\/jornada\//.test(window.location.pathname) && !window.sessionStorage.getItem('lg2-aberta')) {
      var origem = origemDaVisita(window.location, document.referrer);
      window.sessionStorage.setItem('lg2-origem', origem);
      window.sessionStorage.setItem('lg2-aberta', '1');
      enviar('lg2_journey_opened', '/lg2/jornada', { origem: origem });
    }
  } catch { /* nunca atrapalha */ }

  function retorno(modulo, caixa) {
    var CHAVE = 'lg2-retorno-m' + modulo;
    try { if (window.localStorage.getItem(CHAVE)) return; } catch { /* segue */ }
    if (!caixa || !caixa.parentNode || caixa.parentNode.querySelector('.lg2-retorno')) return;
    var d = document.createElement('div');
    d.className = 'lg2-retorno';
    d.setAttribute('role', 'group');
    d.setAttribute('aria-label', 'Essa etapa te ajudou?');
    d.style.cssText = 'margin:16px 0;padding:12px 14px;border:1px solid #684A97;border-radius:12px;background:#fff;text-align:center;';
    var t = document.createElement('p');
    t.textContent = 'Essa etapa te ajudou?';
    t.style.cssText = 'margin:0 0 8px;font-weight:700;color:#684A97;';
    d.appendChild(t);
    var linha = document.createElement('div');
    linha.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;';
    [[3, 'Sim'], [2, 'Mais ou menos'], [1, 'Não']].forEach(function (op) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = op[1];
      b.setAttribute('data-nota', String(op[0]));
      b.style.cssText = 'min-height:44px;padding:8px 16px;border-radius:999px;border:2px solid #684A97;background:#fff;color:#684A97;font:inherit;font-weight:700;cursor:pointer;';
      b.addEventListener('click', function () {
        enviar('lg2_feedback', ROTA_MODULO, { modulo: modulo, nota: op[0] });
        try { window.localStorage.setItem(CHAVE, String(op[0])); } catch { /* segue */ }
        d.textContent = 'Obrigado pelo retorno!';
        d.style.color = '#684A97';
        d.style.fontWeight = '700';
      });
      linha.appendChild(b);
    });
    d.appendChild(linha);
    caixa.parentNode.insertBefore(d, caixa);
  }

  try {
    var script = document.currentScript;
    var modulo = Number(script && script.getAttribute('data-modulo'));
    if (!(modulo >= 1 && modulo <= 10 && Math.floor(modulo) === modulo)) return;

    enviar('lg2_module_opened', ROTA_MODULO, { modulo: modulo });

    // Pedido para IA copiado: pelo botão (clipboard) ou pelo copiar do aparelho. Um aviso por segundo.
    var ultimaCopia = 0;
    var copiou = function () {
      var agora = Date.now();
      if (agora - ultimaCopia < 1000) return;
      ultimaCopia = agora;
      enviar('lg2_prompt_copied', ROTA_MODULO, { modulo: modulo });
    };
    try {
      var cb = window.navigator && window.navigator.clipboard;
      if (cb && typeof cb.writeText === 'function' && !cb.writeText.__lg2) {
        var original = cb.writeText.bind(cb);
        var embrulho = function (texto) { copiou(); return original(texto); };
        embrulho.__lg2 = true;
        try { cb.writeText = embrulho; } catch { /* navegador sem permissão de troca */ }
      }
    } catch { /* segue */ }
    document.addEventListener('copy', copiou, true);

    // Instrumentos e impressão do resultado.
    document.addEventListener('click', function (ev) {
      try {
        var alvo = ev.target && ev.target.closest && ev.target.closest('button, a');
        if (!alvo) return;
        var rotulo = (alvo.id || '') + ' ' + (alvo.textContent || '');
        if (/^(inst)\b|instrumento/i.test(rotulo)) enviar('lg2_tool_used', ROTA_MODULO, { modulo: modulo, acao: 'instrumentos' });
      } catch { /* segue */ }
    }, true);
    window.addEventListener('beforeprint', function () {
      enviar('lg2_tool_used', ROTA_MODULO, { modulo: modulo, acao: 'imprimir' });
    });

    var concluido = false;
    var observador = null;
    var conferir = function () {
      if (concluido) {
        // A tela do resultado pode ser redesenhada: recoloca a pergunta se ainda não respondeu.
        var c = document.querySelector('.lg2-proximo');
        if (c && visivel(c)) retorno(modulo, c);
        return;
      }
      var caixas = document.querySelectorAll('.lg2-proximo');
      for (var i = 0; i < caixas.length; i++) {
        if (visivel(caixas[i])) {
          concluido = true;
          enviar('lg2_module_completed', ROTA_MODULO, { modulo: modulo });
          retorno(modulo, caixas[i]);
          return;
        }
      }
    };
    if (typeof window.MutationObserver === 'function' && document.body) {
      observador = new window.MutationObserver(conferir);
      observador.observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'style']
      });
    }
    conferir();
  } catch { /* métricas nunca atrapalham o módulo */ }
})();
