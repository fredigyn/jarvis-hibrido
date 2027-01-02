// Janelas Personalidade, APIs e Servidor de voz
(() => {
  const menu = document.getElementById('menu-cfg');
  menu.addEventListener('click', async e => {
    const b = e.target.closest('[data-tam]');
    if (!b) return;
    const r = await pywebview.api.tamanho_reator(Number(b.dataset.tam));
    menu.querySelector('.aj-tam span').textContent = 'Reator ' + r.porcento + '%';
  });

  const botaoWin = menu.querySelector('[data-x="windows"]');
  const mostrarWin = ligado => {
    const alvo = botaoWin.querySelector('.m-txt') || botaoWin;
    alvo.textContent = 'Iniciar com o Windows: ' + (ligado ? 'SIM' : 'NÃO');
  };
  addEventListener('pywebviewready', async () => mostrarWin(await pywebview.api.iniciar_windows()), { once: true });

  const botaoAp = menu.querySelector('[data-x="apresentacao"]');
  const mostrarAp = ligado => {
    const alvo = botaoAp.querySelector('.m-txt') || botaoAp;
    alvo.textContent = 'Som de apresentação: ' + (ligado ? 'SIM' : 'NÃO');
  };
  addEventListener('pywebviewready', async () => mostrarAp(await pywebview.api.som_apresentacao()), { once: true });
  menu.addEventListener('click', async e => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    if (b.dataset.x === 'windows') mostrarWin(await pywebview.api.iniciar_windows(true));
    else if (b.dataset.x === 'apresentacao') mostrarAp(await pywebview.api.som_apresentacao(true));
    else if (b.dataset.x === 'desmontar') { menu.hidden = true; await pywebview.api.desmontar_reator(); }
    else { menu.hidden = true; await pywebview.api.abrir_camadas(); }
  });

  // Botão direito no reator: este mesmo menu aparece junto do mouse.
  const gear = document.getElementById('vt-configuracoes');
  const lugarOriginal = menu.style.cssText;
  window.jarvisMenu = (sx, sy) => {
    menu.hidden = false;
    Object.assign(menu.style, { transform: 'none', bottom: 'auto' });
    const x = sx - window.screenX, y = sy - window.screenY;
    menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4)) + 'px';
    if (window.__recortarPaineis) window.__recortarPaineis();
  };
  gear.addEventListener('click', () => {
    menu.style.cssText = lugarOriginal;
    if (!menu.hidden && window.pywebview && pywebview.api.na_frente) { naFrente = true; pywebview.api.na_frente(true); }
    if (window.__recortarPaineis) window.__recortarPaineis();
  });

  // O menu abre ao lado direito do reator (nunca em cima dele); se nao couber, vai para a esquerda.
  let reposicionando = false;
  const aoLadoDoReator = async () => {
    if (menu.hidden || reposicionando || !window.pywebview || !pywebview.api.reator_retangulo) return;
    reposicionando = true;
    try {
      const r = await pywebview.api.reator_retangulo();
      if (!r || menu.hidden) return;
      const x0 = r.x - window.screenX, y0 = r.y - window.screenY, gap = 12;
      let left = x0 + r.largura + gap;
      if (left + menu.offsetWidth > innerWidth - 4) left = x0 - menu.offsetWidth - gap;
      const meio = y0 + r.altura / 2;
      Object.assign(menu.style, {
        transform: 'none', bottom: 'auto',
        left: Math.max(4, left) + 'px',
        top: Math.max(4, Math.min(meio - menu.offsetHeight / 2, innerHeight - menu.offsetHeight - 4)) + 'px',
      });
      if (window.__recortarPaineis) window.__recortarPaineis();
    } catch (e) {} finally { reposicionando = false; }
  };
  new MutationObserver(() => { if (!menu.hidden) aoLadoDoReator(); }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('blur', () => {
    menu.hidden = true;
    if (window.__recortarPaineis) window.__recortarPaineis();
  });
  // Enquanto o menu ou uma janela de ajuste estiver aberta, fica na frente.
  let naFrente = false;
  setInterval(() => {
    const aberto = ['menu-cfg', 'aj-caixa', 'cfg-painel'].some(id => { const e = document.getElementById(id); return e && !e.hidden; });
    if (aberto !== naFrente && window.pywebview) { naFrente = aberto; pywebview.api.na_frente(aberto); }
  }, 300);

  const cx = document.createElement('div');
  cx.id = 'aj-caixa'; cx.hidden = true;
  document.body.appendChild(cx);
  const campo = (rotulo, html) => '<label>' + rotulo + html + '</label>';
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const TELAS = {
    personalidade: ['PERSONALIDADE', d =>
      campo('Como ele chama você', '<input data-k="tratamento" value="' + esc(d.tratamento) + '">') +
      campo('Jeito de falar', '<textarea data-k="jeito" rows="4" placeholder="Ex.: descontraído, direto, com um pouco de humor">' + esc(d.jeito) + '</textarea>') +
      campo('Frases que ele pode usar (uma por linha)', '<textarea data-k="frases" rows="4" placeholder="Às suas ordens, chefe.">' + esc(d.frases) + '</textarea>')],
    apis: ['APIS', d =>
      campo('Google (Gemini)' + (d.tem_google ? ' · já configurada' : ''), '<input type="password" data-k="google" placeholder="' + (d.tem_google ? '**************** (salva)' : 'cole a chave') + '">') +
      campo('Fish Audio' + (d.tem_fish ? ' · já salva' : ''), '<input type="password" data-k="fish" placeholder="' + (d.tem_fish ? '**************** (salva)' : 'cole a chave') + '">') +
      '<small>As chaves ficam salvas só neste computador.</small>'],
    servidor: ['SERVIDOR DE VOZ', d => {
      const op = (v, t, sel) => '<option value="' + v + '"' + (v === sel ? ' selected' : '') + '>' + t + '</option>';
      return campo('Servidor', '<select data-k="servidor">' + op('google', 'Google (Gemini)', d.servidor) + op('clonada', 'Voz clonada (neste PC)', d.servidor) + op('fish', 'Fish Audio', d.servidor) + '</select>') +
        '<div data-so="google">' + campo('Voz do Google', '<select data-k="voz_google">' + d.vozes.map(v => op(v[0], v[0] + ' (' + v[1] + ')', d.voz_google)).join('') + '</select>') + '</div>' +
        '<div data-so="fish">' + campo('ID da voz no Fish Audio', '<input data-k="fish_voz" value="' + esc(d.fish_voz) + '">') +
        campo('Modelo', '<select data-k="fish_modelo">' + ['s2.1-pro-free', 's2.1-pro', 's3-pro', 's2-pro'].map(m => op(m, m, d.fish_modelo)).join('') + '</select>') + '</div>';
    }],
  };
  const mostrarCampos = () => {
    const s = cx.querySelector('[data-k="servidor"]');
    if (s) cx.querySelectorAll('[data-so]').forEach(e => e.hidden = e.dataset.so !== s.value);
  };
  async function abrir(tela) {
    menu.hidden = true;
    const d = await pywebview.api.get_ajustes();
    const [titulo, montar] = TELAS[tela];
    cx.innerHTML = '<header><strong>' + titulo + '</strong><button data-f>✕</button></header>' + montar(d) +
      '<div class="aj-msg"></div><footer><button data-s>Salvar</button></footer>';
    cx.hidden = false; mostrarCampos();
  }
  menu.addEventListener('click', e => { const b = e.target.closest('[data-aj]'); if (b) abrir(b.dataset.aj); });
  cx.addEventListener('change', mostrarCampos);
  cx.addEventListener('click', async e => {
    if (e.target.closest('[data-f]')) { cx.hidden = true; return; }
    if (!e.target.closest('[data-s]')) return;
    const dados = {};
    cx.querySelectorAll('[data-k]').forEach(c => dados[c.dataset.k] = c.value);
    const msg = cx.querySelector('.aj-msg');
    try { msg.textContent = (await pywebview.api.salvar_ajustes(dados)).mensagem; }
    catch (err) { msg.textContent = 'Erro ao salvar: ' + err.message; }
  });
})();
