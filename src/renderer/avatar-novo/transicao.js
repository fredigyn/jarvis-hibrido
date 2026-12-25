// Pulso de brilho do reator sincronizado com os sons de iniciar e de voltar ao repouso.
// Recebe do avatar-reator.js (janela pai) o nivel e as faixas do som e apenas regula o brilho:
// nenhuma camada muda de rotacao, escala, posicao ou opacidade da imagem.
(() => {
  const body = document.body;
  const vars = ['--som-n', '--som-f', '--som-g', '--som-m', '--som-a'];
  let ativo = false, tipoAtual = '';
  const leds = [];

  function limparLeds() {
    while (leds.length) {
      const el = leds.pop();
      el.classList.remove('som-led');
      el.style.removeProperty('--tx-cor');
    }
  }

  // Guarda as camadas com LED do visual ativo (e a cor de cada uma) para o brilho sobreviver
  // ao estado de repouso enquanto o som de voltar estiver tocando.
  function capturarLeds() {
    limparLeds();
    document.querySelectorAll('#stage > .layer.custom-led').forEach(el => {
      const cor = getComputedStyle(el).getPropertyValue('--led-color').trim();
      if (cor) el.style.setProperty('--tx-cor', cor);
      el.classList.add('som-led');
      leds.push(el);
    });
  }

  const observer = new MutationObserver(() => {
    if (ativo && body.dataset.state === 'activated') capturarLeds();
  });

  function encerrar() {
    if (!ativo) return;
    ativo = false; tipoAtual = '';
    observer.disconnect();
    body.classList.remove('transicao-som');
    body.removeAttribute('data-som-tipo');
    for (const v of vars) body.style.removeProperty(v);
    limparLeds();
  }

  addEventListener('message', e => {
    const d = e.data;
    if (e.source !== parent || !d || d.__reator !== 1 || d.cmd !== 'transicao') return;
    if (!d.ativo) { encerrar(); return; }
    if (!ativo || tipoAtual !== d.tipo) {
      ativo = true; tipoAtual = d.tipo === 'voltar' ? 'voltar' : 'iniciar';
      body.classList.add('transicao-som');
      body.setAttribute('data-som-tipo', tipoAtual);
      capturarLeds();   // no voltar, captura o visual ativo antes de o modo trocar para repouso
      observer.observe(body, { attributes: true, attributeFilter: ['data-state'] });
    }
    body.style.setProperty('--som-n', String(+d.n || 0));
    body.style.setProperty('--som-f', String(+d.f || 0));
    body.style.setProperty('--som-g', String(+d.g || 0));
    body.style.setProperty('--som-m', String(+d.m || 0));
    body.style.setProperty('--som-a', String(+d.a || 0));
  });
})();
