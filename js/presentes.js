(function () {
  'use strict';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var lista = PRESENTES, pix = null, pronto = false, atual = null;
  var grade = $('#grade'), aviso = $('#aviso'), dComprar = $('#dlgComprar'), dPix = $('#dlgPix');

  function api(dados) {
    var falha = 'Não consegui conectar. Confira a internet e tente de novo.';
    return fetch(CONFIG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(dados) })
      .then(function (r) { return r.json(); })
      .catch(function () { throw new Error(falha); })
      .then(function (j) { if (!j.ok) { var e = new Error(j.erro || falha); e.esgotado = j.esgotado; throw e; } return j; });
  }
  function reais(v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function partes(p) { return p.item.split(' — '); }
  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) { e.className = classe; }
    if (texto) { e.textContent = texto; }
    return e;
  }

  /* ---------- grade ---------- */
  function desenhar() {
    var novo = document.createDocumentFragment();
    lista.forEach(function (p) {
      var li = el('li', p.esgotado ? 'esgotado' : ''), foto = el('div', 'foto'), img = el('img'), h = el('h2', '', partes(p)[0]);
      img.src = p.imagem || 'img/presentes/24.jpg'; img.alt = ''; img.loading = 'lazy'; img.width = img.height = 480;
      foto.appendChild(img);
      if (p.esgotado) { foto.appendChild(el('span', 'selo-esgotado', 'Esgotado')); }
      if (partes(p)[1]) { h.appendChild(el('small', '', partes(p)[1])); }
      li.appendChild(foto); li.appendChild(h); li.appendChild(el('p', 'preco', reais(p.valor)));
      if (!p.esgotado) {
        var a = el('div', 'acoes');
        if (p.tipo !== 'voucher') { a.appendChild(botao('botao claro', 'Vou comprar', p, abrirComprar)); }
        a.appendChild(botao('botao', 'Enviar Pix', p, abrirPix));
        li.appendChild(a);
      }
      novo.appendChild(li);
    });
    grade.textContent = '';
    grade.appendChild(novo);
  }
  function botao(classe, texto, p, abrir) {
    var b = el('button', classe, texto);
    b.type = 'button'; b.disabled = !pronto;
    b.setAttribute('aria-label', texto + ': ' + p.item);
    b.addEventListener('click', function () { abrir(p); });
    return b;
  }
  function carregar() {
    aviso.hidden = true;
    return api({ acao: 'presentes' }).then(function (j) {
      lista = j.presentes; pix = j.pix; pronto = true; desenhar();
    }).catch(function (e) {
      if (pronto) { return; }
      aviso.textContent = e.message + ' ';
      var b = el('button', '', 'Tentar de novo');
      b.type = 'button'; b.addEventListener('click', carregar);
      aviso.appendChild(b); aviso.hidden = false;
    });
  }
  desenhar();
  carregar();
  /* quem volta para a aba vê o que os outros já escolheram */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && pronto && !dComprar.open && !dPix.open) { carregar(); }
  });

  /* ---------- pop-ups ---------- */
  function preparar(d, p) {
    atual = p;
    $('.resumo img', d).src = p.imagem || 'img/presentes/24.jpg';
    $('.resumo strong', d).textContent = partes(p)[0];
    $('.resumo span', d).textContent = reais(p.valor);
    $('.erro', d).textContent = '';
    $('.feito', d).hidden = true;
  }
  $$('dialog').forEach(function (d) {
    $('.fechar', d).addEventListener('click', function () { d.close(); });
    $('.concluir', d).addEventListener('click', function () { d.close(); });
  });
  function ocupado(b, sim, texto) {
    if (!b.dataset.texto) { b.dataset.texto = b.textContent; }
    b.disabled = sim; b.textContent = sim ? texto : b.dataset.texto;
  }
  function nomeValido(campo, d) {
    var n = campo.value.trim().replace(/\s+/g, ' ');
    if (n.length < 5 || n.indexOf(' ') < 0) { $('.erro', d).textContent = 'Digite seu nome e sobrenome.'; campo.focus(); return ''; }
    $('.erro', d).textContent = '';
    return n;
  }

  function abrirComprar(p) { preparar(dComprar, p); $('form', dComprar).hidden = false; dComprar.showModal(); }
  $('form', dComprar).addEventListener('submit', function (ev) {
    ev.preventDefault();
    var p = atual, n = nomeValido($('#nomeComprar'), dComprar), b = $('[type=submit]', dComprar);
    if (!n) { return; }
    ocupado(b, true, 'Enviando');
    api({ acao: 'reservar', id: p.id, nome: n }).then(function () {
      p.esgotado = true; desenhar();
      $('form', dComprar).hidden = true; $('.feito', dComprar).hidden = false;
    }).catch(function (e) {
      $('.erro', dComprar).textContent = e.message;
      if (e.esgotado) { p.esgotado = true; desenhar(); }
    }).then(function () { ocupado(b, false); });
  });

  function abrirPix(p) {
    preparar(dPix, p);
    var tem = !!(pix && pix.chave);
    $('.semPix', dPix).hidden = tem; $('.comPix', dPix).hidden = !tem;
    if (tem) {
      var c = codigoPix(pix, p.valor), q = qrcode(0, 'M');
      q.addData(c); q.make();
      $('#qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      $('#codigo').value = c;
      $('#copiar').textContent = 'Copiar código';
    }
    dPix.showModal();
  }
  $('#copiar').addEventListener('click', function () {
    var b = this, t = $('#codigo');
    function ok() { b.textContent = 'Copiado'; setTimeout(function () { b.textContent = 'Copiar código'; }, 2500); }
    function antigo() { t.focus(); t.select(); t.setSelectionRange(0, 999); if (document.execCommand('copy')) { ok(); } }
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(t.value).then(ok, antigo); } else { antigo(); }
  });
  $('form', dPix).addEventListener('submit', function (ev) {
    ev.preventDefault();
    var p = atual, n = nomeValido($('#nomePix'), dPix), b = $('[type=submit]', dPix);
    if (!n) { return; }
    ocupado(b, true, 'Enviando');
    api({ acao: 'avisarPix', id: p.id, nome: n }).then(function () {
      $('.comPix', dPix).hidden = true; $('.feito', dPix).hidden = false;
    }).catch(function (e) { $('.erro', dPix).textContent = e.message; }).then(function () { ocupado(b, false); });
  });

  /* ---------- Pix Copia e Cola (padrão BR Code do Banco Central) ---------- */
  function simples(s, max) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().trim().slice(0, max).trim();
  }
  function campo(id, v) { return id + ('0' + v.length).slice(-2) + v; }
  function crc(s) {
    var c = 0xFFFF, i, j;
    for (i = 0; i < s.length; i++) {
      c ^= s.charCodeAt(i) << 8;
      for (j = 0; j < 8; j++) { c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; }
    }
    return ('000' + c.toString(16).toUpperCase()).slice(-4);
  }
  /* celular vai com +55; CPF e CNPJ, só números; e-mail e chave aleatória, como estão */
  function chavePix(k) {
    k = String(k).trim();
    if (k.indexOf('@') > 0 || /^[0-9a-f]{8}-/i.test(k)) { return k.toLowerCase(); }
    var n = k.replace(/\D/g, '');
    if (k.charAt(0) === '+') { return '+' + n; }
    if (/^\(?\d{2}\)?\s*9\d{4}[-\s]?\d{4}$/.test(k) && (/[()\s]/.test(k) || !cpf(n))) { return '+55' + n; }
    return n;
  }
  function cpf(n) {
    if (n.length !== 11 || /^(\d)\1+$/.test(n)) { return false; }
    return [9, 10].every(function (t) {
      var s = 0, i;
      for (i = 0; i < t; i++) { s += n.charAt(i) * (t + 1 - i); }
      return (s * 10 % 11) % 10 === +n.charAt(t);
    });
  }
  function codigoPix(p, valor) {
    var s = campo('00', '01') + campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chavePix(p.chave))) +
      campo('52', '0000') + campo('53', '986') + campo('54', Number(valor).toFixed(2)) + campo('58', 'BR') +
      campo('59', simples(p.nome, 25) || 'LOLA E IGOR') + campo('60', simples(p.cidade, 15) || 'VESPASIANO') +
      campo('62', campo('05', '***')) + '6304';
    return s + crc(s);
  }
})();
