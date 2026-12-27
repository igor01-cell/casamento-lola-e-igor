(function () {
  'use strict';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* ---------- comunicação com o Apps Script ---------- */
  function api(dados) {
    if (!CONFIG.api) { return Promise.reject(new Error('A confirmação ainda não está disponível. Tente mais tarde.')); }
    var falha = 'Não consegui conectar. Confira a internet e tente de novo.';
    /* text/plain evita o preflight que o Apps Script não responde */
    return fetch(CONFIG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(dados) })
      .then(function (r) { return r.json(); })
      .catch(function () { throw new Error(falha); })
      .then(function (j) { if (!j.ok) { throw new Error(j.erro || falha); } return j; });
  }

  /* ---------- textos configuráveis ---------- */
  function aplicarConfig() {
    $$('[data-cfg]').forEach(function (e) { var v = CONFIG[e.getAttribute('data-cfg')]; if (v) { e.textContent = v; } });
    $$('[data-versos]').forEach(function (e) { e.textContent = CONFIG[e.getAttribute('data-versos')] || ''; });
    var link = /^https:\/\//.test(CONFIG.linkMapa) ? CONFIG.linkMapa :
      'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(CONFIG.endereco);
    $('#mapa').href = link;
  }
  aplicarConfig();
  api({ acao: 'config' }).then(function (j) {
    /* endereço trocado na planilha sem link próprio: o mapa acompanha o novo endereço */
    if (j.config.endereco && j.config.endereco !== CONFIG.endereco && !j.config.linkMapa) { CONFIG.linkMapa = ''; }
    ['data', 'horario', 'endereco', 'linkMapa', 'prazoTexto', 'versos1', 'versos2'].forEach(function (k) {
      if (j.config[k]) { CONFIG[k] = String(j.config[k]); }
    });
    aplicarConfig();
  }).catch(function () {});

  /* ---------- abertura do convite ---------- */
  var convite = $('#convite'), video = $('#video'), site = $('#site'), seta = $('#seta');
  var calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var INICIO_FADE = 3.7, abriu = false, revelou = false;

  function revelar(imediato) {
    if (revelou) { return; }
    revelou = true;
    window.scrollTo(0, 0);
    document.body.classList.remove('travado');
    site.removeAttribute('inert');
    site.classList.add('visivel');
    seta.hidden = false;
    if (musica) { som.hidden = false; estadoSom(); }
    observar();
    if (imediato) { convite.remove(); return; }
    convite.classList.add('some');
    setTimeout(function () { video.pause(); convite.remove(); }, 1700);
  }
  function abrir() {
    if (abriu) { return; }
    abriu = true;
    convite.classList.add('abrindo');
    tocar(true);
    if (calmo) { revelar(); return; }
    video.muted = !CONFIG.somNoVideo;
    var p = video.play();
    if (p && p.catch) { p.catch(function () { revelar(); }); }
    setTimeout(function () { if (video.currentTime < 0.1) { revelar(); } }, 5000);  /* internet lenta */
    setTimeout(revelar, 12000);
  }
  video.addEventListener('timeupdate', function () { if (abriu && video.currentTime >= INICIO_FADE) { revelar(); } });
  video.addEventListener('ended', function () { revelar(); });
  $('#selo').addEventListener('click', abrir);
  if (location.hash === '#site') { site.style.transition = 'none'; revelar(true); }

  /* ---------- música: começa no toque do selo, repete e pausa quando a página sai da tela ---------- */
  var som = $('#som'), musica = null, querOuvir = true;
  if (CONFIG.musica && som) { musica = new Audio(CONFIG.musica); musica.loop = true; musica.preload = 'metadata'; }
  function estadoSom() {
    var toca = !musica.paused;
    som.setAttribute('aria-pressed', String(toca));
    som.setAttribute('aria-label', toca ? 'Pausar a música' : 'Tocar a música');
  }
  function tocar(suave) {
    if (!musica) { return; }
    musica.volume = suave ? 0 : 0.7;   /* no iPhone o volume é só o do aparelho */
    var p = musica.play();
    if (p && p.catch) { p.catch(function () { estadoSom(); }); }
    if (suave) {
      var t = setInterval(function () { musica.volume = Math.min(0.7, musica.volume + 0.035); if (musica.volume >= 0.7) { clearInterval(t); } }, 150);
    }
  }
  if (musica) {
    ['play', 'pause'].forEach(function (e) { musica.addEventListener(e, estadoSom); });
    som.addEventListener('click', function () { querOuvir = musica.paused; if (querOuvir) { tocar(); } else { musica.pause(); } });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { musica.pause(); } else if (abriu && querOuvir) { tocar(); }
    });
  }

  /* ---------- seta e entradas suaves ---------- */
  var paradas = $$('[data-parada]');
  function topo(e) { return e.getBoundingClientRect().top + window.pageYOffset; }
  function noFim() { return window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 60; }
  seta.addEventListener('click', function () {
    var y = window.pageYOffset, alvo = null;
    paradas.some(function (e) { if (topo(e) > y + 40) { alvo = topo(e); return true; } return false; });
    window.scrollTo(0, alvo === null ? document.documentElement.scrollHeight : alvo);
  });
  window.addEventListener('scroll', function () {
    if (!revelou) { return; }
    var f = noFim();
    seta.style.opacity = f ? 0 : 1; seta.style.pointerEvents = f ? 'none' : '';
  }, { passive: true });
  function observar() {
    var itens = $$('.surge');
    if (!('IntersectionObserver' in window)) { itens.forEach(function (e) { e.classList.add('on'); }); return; }
    var o = new IntersectionObserver(function (l) {
      l.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('on'); o.unobserve(x.target); } });
    }, { threshold: 0.12 });
    itens.forEach(function (e) { o.observe(e); });
  }

  /* ---------- confirmação ---------- */
  var dlg = $('#form'), convidado = null;
  var fBusca = $('[data-etapa=busca]'), fDados = $('[data-etapa=dados]');

  function etapa(n) { $$('[data-etapa]', dlg).forEach(function (e) { e.hidden = e.getAttribute('data-etapa') !== n; }); dlg.scrollTop = 0; }
  function erro(f, t) { $('.erro', f).textContent = t || ''; }
  function ocupado(f, sim, texto) {
    var b = $('[type=submit]', f);
    if (!b.dataset.texto) { b.dataset.texto = b.textContent; }
    b.disabled = sim; b.textContent = sim ? texto : b.dataset.texto;
  }
  function recomecar() { convidado = null; fBusca.reset(); fDados.reset(); erro(fBusca); erro(fDados); etapa('busca'); }

  $('#abrirForm').addEventListener('click', function () { recomecar(); dlg.showModal(); });
  $('.fechar').addEventListener('click', function () { dlg.close(); });
  $('#concluir').addEventListener('click', function () { dlg.close(); });
  $$('.voltar').forEach(function (b) { b.addEventListener('click', recomecar); });

  function escolher(c) { convidado = c; $('.ola').textContent = 'Olá, ' + c.nome + '!'; erro(fDados); etapa('dados'); }

  fBusca.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var nome = $('#nome').value.trim();
    if (nome.length < 3) { erro(fBusca, 'Digite seu nome e sobrenome.'); return; }
    erro(fBusca); ocupado(fBusca, true, 'Buscando');
    api({ acao: 'buscar', nome: nome }).then(function (j) {
      if (!j.convidados.length) {
        erro(fBusca, 'Não encontramos esse nome na lista. Digite nome e sobrenome como no convite ou fale com os noivos.');
        return;
      }
      var caixa = $('#nomes'); caixa.textContent = '';
      j.convidados.forEach(function (c) {
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = c.nome;
        b.addEventListener('click', function () { escolher(c); });
        caixa.appendChild(b);
      });
      etapa('escolha');
    }).catch(function (e) { erro(fBusca, e.message); }).then(function () { ocupado(fBusca, false); });
  });

  $('#telefone').addEventListener('input', function () {
    var d = this.value.replace(/\D/g, '');
    if (d.length > 11 && d.slice(0, 2) === '55') { d = d.slice(2); }
    d = d.slice(0, 11);
    var corte = d.length > 10 ? 7 : 6;
    this.value = d.length < 3 ? d : '(' + d.slice(0, 2) + ') ' + d.slice(2, corte) + (d.length > corte ? '-' + d.slice(corte) : '');
  });

  fDados.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var r = $('[name=resposta]:checked', fDados), email = $('#email').value.trim(), tel = $('#telefone').value.replace(/\D/g, '');
    if (!r) { erro(fDados, 'Escolha se você vai ou não.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { erro(fDados, 'Confira o e-mail.'); $('#email').focus(); return; }
    if (tel.length < 10) { erro(fDados, 'Confira o telefone, com DDD.'); $('#telefone').focus(); return; }
    erro(fDados); ocupado(fDados, true, 'Enviando');
    api({ acao: 'confirmar', id: convidado.id, resposta: r.value, email: email, telefone: tel }).then(function () {
      $('.fim').textContent = r.value === 'Vou' ? 'Presença confirmada! Esperamos você.' : 'Resposta registrada. Obrigado por avisar!';
      etapa('fim');
    }).catch(function (e) { erro(fDados, e.message); }).then(function () { ocupado(fDados, false); });
  });
})();
