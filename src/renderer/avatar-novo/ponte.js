(() => {
  const clica = s => { const b = document.querySelector(s); if (b) b.click(); };
  let estadoAtual = '';
  addEventListener('message', e => {
    const d = e.data;
    if (e.source !== parent || !d || !d.__reator) return;
    if (d.cmd === 'toggleExplode') { clica('#explode'); return; }
    if (d.cmd) return;   // transicao de brilho e outros comandos nao mudam o modo/estado
    const alvo = d.modo !== 'normal' ? 'rest' : (['working', 'executing', 'thinking'].includes(d.estado) ? 'working' : 'activated');
    if (alvo !== estadoAtual) { estadoAtual = alvo; clica('button[data-state="' + alvo + '"]'); }
    const fala = alvo === 'activated' && d.estado === 'speaking';
    const ouve = alvo === 'activated' && !fala && d.mic > 0.012;
    const c = document.body.classList;
    if (c.contains('speaking') !== fala) clica('#speech');
    if (c.contains('listening') !== ouve) clica('#listening');
  });
})();