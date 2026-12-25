
(function () {
  const stageEl = document.getElementById('stage');
  const explodeBtn = document.getElementById('explode');
  const gapInput = document.getElementById('ex3dGap');
  const gapValEl = document.getElementById('ex3dGapVal');
  const resetBtn = document.getElementById('ex3dReset');
  if (!stageEl || !explodeBtn) return;

  // Ordem exata das 8 camadas no eixo Z (mantendo o tamanho original de cada camada)
  const LAYER_ORDER = [
    { id: 'layer-1', mult: -3.5, z: 1 },
    { id: 'layer-2', mult: -2.5, z: 2 },
    { id: 'layer-3', mult: -1.5, z: 3 },
    { id: 'layer-4', mult: -0.5, z: 4 },
    { id: 'layer-5', mult:  0.5, z: 50 },
    { id: 'layer-6', mult:  1.5, z: 60 },
    { id: 'layer-7', mult:  2.5, z: 70 },
    { id: 'layer-8', mult:  3.5, z: 80 }
  ];

  const exState = {
    gap: 260,
    rotX: -14,
    rotY: -36
  };

  function isExploded() {
    return document.body.classList.contains('exploded');
  }

  function applyExplode3D() {
    if (!isExploded()) {
      LAYER_ORDER.forEach((info) => {
        const el = document.getElementById(info.id);
        if (!el) return;
        el.style.removeProperty('transform');
        el.style.removeProperty('z-index');
      });
      return;
    }

    const g = exState.gap;
    if (gapInput) gapInput.value = String(g);
    if (gapValEl) gapValEl.textContent = g + 'px';

    // Cada camada recebe a mesma perspectiva 3D e Ã¢ngulo orbital, separada por translateZ real
    const baseZScale = g * 0.42; // mantÃ©m as 8 camadas bem enquadradas dentro da tela
    LAYER_ORDER.forEach((info) => {
      const el = document.getElementById(info.id);
      if (!el) return;
      const zPx = info.mult * baseZScale;
      const abrirX = window.parent !== window ? -info.mult * 85 : 0;   // no app: afasta as peças na horizontal para todas aparecerem
      el.style.setProperty(
        'transform',
        `translateX(${abrirX}px) perspective(1400px) rotateX(${exState.rotX.toFixed(1)}deg) rotateY(${exState.rotY.toFixed(1)}deg) translateZ(${zPx.toFixed(1)}px) scale(var(--manual-scale, 1))`,
        'important'
      );
      el.style.setProperty('z-index', String(info.z), 'important');
    });
  }

  // Reaplica sempre que o botÃ£o DESMONTAR / RECOMPOR for acionado
  const observer = new MutationObserver(() => {
    if (isExploded()) {
      requestAnimationFrame(applyExplode3D);
    } else {
      applyExplode3D();
    }
  });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  if (gapInput) {
    gapInput.addEventListener('input', (e) => {
      exState.gap = Number(e.target.value);
      applyExplode3D();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      exState.rotX = -14;
      exState.rotY = -36;
      applyExplode3D();
    });
  }

  // Clique simples no reator desmonta e recompõe; arrastar/girar permanece desativado.
  stageEl.addEventListener('click', (e) => {
    if (e.target.closest('button, input, #explode3dBar, .controls, #layerPanel')) return;
    if (!isExploded()) {
      exState.gap = 260;
      exState.rotX = -14;
      exState.rotY = -36;
    }
    explodeBtn.click();
    setTimeout(applyExplode3D, 16);
  });

  // Atalho de teclado EspaÃ§o para alternar Montar/Desmontar
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.target.matches('button, input, textarea')) {
      e.preventDefault();
      if (!isExploded()) {
        exState.gap = 260;
        exState.rotX = -14;
        exState.rotY = -36;
      }
      explodeBtn.click();
      setTimeout(applyExplode3D, 16);
    }
  });

  // Se abrir jÃ¡ desmontado, aplica imediatamente
  applyExplode3D();
})();

// montar = desmontar ao contrario: mesma duracao, curva invertida (a ordem invertida ja vem do CSS)
document.head.insertAdjacentHTML('beforeend', '<style>body.recompondo #stage#stage>.layer,body.recompondo #stage#stage>svg{transition-property:transform,opacity!important;transition-duration:.78s,.35s!important;transition-timing-function:cubic-bezier(.64,0,.78,0),ease!important}</style>');
