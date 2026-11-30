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
    var etapa = '';
    try { etapa = window.localStorage.getItem(CHAVE) || ''; } catch { /* segue */ }
    if (etapa === 'concluido' || !caixa || !caixa.parentNode || caixa.parentNode.querySelector('.lg2-retorno')) return;
    var d = document.createElement('div');
    d.className = 'lg2-retorno';
    d.setAttribute('role', 'group');
    d.style.cssText = 'margin:16px 0;padding:12px 14px;border:1px solid #684A97;border-radius:12px;background:#fff;text-align:center;color:#684A97;';
    function guardar(valor) { try { window.localStorage.setItem(CHAVE, valor); } catch { /* segue */ } }
    function botao(texto, acao) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = texto;
      b.style.cssText = 'min-height:44px;padding:8px 16px;border-radius:999px;border:2px solid #684A97;background:#fff;color:#684A97;font:inherit;font-weight:700;cursor:pointer;';
      b.addEventListener('click', acao); return b;
    }
    function terminar() { guardar('concluido'); d.textContent = 'Obrigado pelo retorno!'; d.style.fontWeight = '700'; }
    function sugestao() {
      d.textContent = '';
      var rotulo = document.createElement('label'); rotulo.textContent = 'Quer sugerir alguma melhoria? (opcional)';
      rotulo.style.cssText = 'display:block;font-weight:700;';
      var nota = document.createElement('p'); nota.textContent = 'Não escreva seu nome, telefone ou dados do seu negócio.';
      nota.style.cssText = 'margin:4px 0 8px;font-size:0.9em;font-weight:400;';
      var campo = document.createElement('textarea'); campo.maxLength = 500; campo.rows = 4;
      campo.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:0 0 8px;padding:10px 12px;border:2px solid #684A97;border-radius:12px;font:inherit;color:#333;resize:vertical;';
      rotulo.appendChild(nota); rotulo.appendChild(campo); d.appendChild(rotulo);
      var enviarBotao = botao('Enviar', function () {
        var texto = campo.value.trim();
        if (!texto) { terminar(); return; }
        enviarBotao.disabled = true;
        try {
          window.fetch('/api/lg2/sugestao', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modulo: modulo, texto: texto }) }).then(function (r) {
            if (r.ok) terminar(); else { enviarBotao.disabled = false; nota.textContent = 'Não foi possível enviar. Tente novamente ou pule esta etapa.'; }
          }).catch(function () { enviarBotao.disabled = false; nota.textContent = 'Não foi possível enviar. Tente novamente ou pule esta etapa.'; });
        } catch { enviarBotao.disabled = false; }
      });
      var acoes = document.createElement('div'); acoes.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px;';
      acoes.appendChild(enviarBotao); acoes.appendChild(botao('Pular', terminar)); d.appendChild(acoes);
    }
    function pergunta(facilidade) {
      d.textContent = '';
      var titulo = facilidade ? 'Foi fácil de usar?' : 'Quanto essa etapa te ajudou?';
      var pontas = facilidade ? ['Muito difícil', 'Muito fácil'] : ['Nada', 'Muito'];
      d.setAttribute('aria-label', titulo);
      var t = document.createElement('p'); t.textContent = titulo; t.style.cssText = 'margin:0 0 8px;font-weight:700;color:#684A97;'; d.appendChild(t);
      var linha = document.createElement('div'); linha.style.cssText = 'display:flex;gap:6px;justify-content:center;';
      [1, 2, 3, 4, 5].forEach(function (nota) {
        var b = botao(String(nota), function () {
          enviar(facilidade ? 'lg2_ease' : 'lg2_feedback', ROTA_MODULO, { modulo: modulo, nota: nota });
          guardar(facilidade ? 'sugestao' : String(nota));
          if (facilidade) sugestao(); else pergunta(true);
        });
        b.style.cssText += 'width:48px;height:48px;padding:0;border-radius:50%;flex:0 0 auto;';
        b.setAttribute('data-nota', String(nota));
        b.setAttribute('aria-label', nota + ' de 5' + (nota === 1 ? ' (' + pontas[0] + ')' : nota === 5 ? ' (' + pontas[1] + ')' : ''));
        linha.appendChild(b);
      });
      d.appendChild(linha);
      var legenda = document.createElement('div'); legenda.setAttribute('aria-hidden', 'true');
      legenda.style.cssText = 'display:flex;justify-content:space-between;max-width:270px;margin:6px auto 0;font-size:0.85em;';
      pontas.forEach(function (p) { var x = document.createElement('span'); x.textContent = p; legenda.appendChild(x); });
      d.appendChild(legenda);
    }
    caixa.parentNode.insertBefore(d, caixa);
    if (etapa === 'sugestao') sugestao(); else pergunta(!!etapa);
  }

  try {
    var script = document.currentScript;
    var modulo = Number(script && script.getAttribute('data-modulo'));
    var moduloErro = modulo >= 1 && modulo <= 10 && Math.floor(modulo) === modulo ? modulo : 0;
    var erros = 0;
    function registrarErro(ev) {
      try {
        if (erros >= 5 || !noSite(window.location)) return;
        var parte = 'outro';
        if (ev && ev.filename) {
          try {
          var url = new URL(ev.filename, window.location.href);
          if (url.origin === window.location.origin) {
            var nome = url.pathname.split('/').pop().toLowerCase();
            var encontrado = /^(app|motor|padrao|diagrama|metricas|jornada|diagnostico)\d*\.js$/.exec(nome);
            if (encontrado) parte = encontrado[1];
          }
          } catch { /* nome desconhecido */ }
        }
        erros++; enviar('lg2_app_error', moduloErro === 0 ? '/lg2/jornada' : ROTA_MODULO, { modulo: moduloErro, parte: parte });
      } catch { /* nunca atrapalha */ }
    }
    window.addEventListener('error', registrarErro);
    window.addEventListener('unhandledrejection', registrarErro);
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
