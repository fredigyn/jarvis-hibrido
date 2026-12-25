(() => {
  // ---------- quais painÃ©is existem (a ordem Ã© a de cima para baixo em cada lado) ----------
  // dial: 'vel' = velocÃ­metro com ponteiro; 'anel' = anel de progresso
  const PAINEIS = [
    { id:'cotacoes', lado:'esq', tipo:'cot', menu:'Bitcoin e dÃ³lar' },
    { id:'sistema', lado:'esq', tipo:'sysbar', menu:'Sistema (CPU, RAM e HD)' },
    { id:'temperatura', lado:'dir', tipo:'temp', menu:'Temperatura' },
  ];
  const el = id => document.getElementById(id);
  const fmt = (n, c = 1) => n.toLocaleString('pt-BR', { minimumFractionDigits:c, maximumFractionDigits:c });
  const num = n => Math.round(n).toLocaleString('pt-BR');
  const no = id => PAINEIS.find(p => p.id === id).no;

  // ---------- geometria dos mostradores (cÃ­rculo de 200 x 200; o arco vai de 135Â° a 405Â°, 270Â° no total) ----------
  const pt = (r, g, c = 100) => [(c + r * Math.cos(g * Math.PI / 180)).toFixed(2), (c + r * Math.sin(g * Math.PI / 180)).toFixed(2)];
  const arco = (r, g0, g1, c = 100) => { const a = pt(r, g0, c), b = pt(r, g1, c); return 'M' + a[0] + ' ' + a[1] + 'A' + r + ' ' + r + ' 0 ' + (g1 - g0 > 180 ? 1 : 0) + ' 1 ' + b[0] + ' ' + b[1]; };
  const traco = (r0, r1, g, cls) => { const a = pt(r0, g), b = pt(r1, g); return '<line class="tk' + (cls ? ' ' + cls : '') + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"/>'; };

  function dialVel() {      // velocÃ­metro: nÃºmeros de 0 a 100 e ponteiro
    let s = '<circle class="bg" cx="100" cy="100" r="96"/><circle class="ring" cx="100" cy="100" r="72"/>' +
      '<path class="trk" stroke-width="3" d="' + arco(84, 135, 405) + '"/><path class="arc" stroke-width="3" pathLength="100" d="' + arco(84, 135, 405) + '"/>';
    for (let i = 0; i <= 10; i++) s += traco(i % 5 ? 90 : 89, 92, 135 + i * 27, '');
    s += '<g class="nd"><circle class="halo" cx="184" cy="100" r="8"/><circle class="kn" cx="184" cy="100" r="3.4"/></g>';
    return '<svg class="dsv" viewBox="0 0 200 200" aria-hidden="true">' + s + '</svg>';
  }
  function dialAnel() {     // anel grosso com uma bolinha na ponta do progresso
    let s = '<circle class="bg" cx="100" cy="100" r="96"/><circle class="ring" cx="100" cy="100" r="66"/>' +
      '<path class="trk" stroke-width="5" d="' + arco(80, 135, 405) + '"/><path class="arc" stroke-width="5" pathLength="100" d="' + arco(80, 135, 405) + '"/>';
    s += '<g class="nd"><circle class="halo" cx="180" cy="100" r="9"/><circle class="kn" cx="180" cy="100" r="3.8"/></g>';
    return '<svg class="dsv" viewBox="0 0 200 200" aria-hidden="true">' + s + '</svg>';
  }
  const DIAL = { vel: dialVel(), anel: dialAnel() };
  const ORBITA = '<svg class="orbita" viewBox="0 0 100 100" aria-hidden="true"><g class="gira">' +
    '<circle cx="50" cy="50" r="44" fill="none" stroke="rgba(110,215,255,.35)" stroke-width="1"/>' +
    '<circle cx="50" cy="50" r="33" fill="none" stroke="rgba(110,215,255,.28)" stroke-width="1" stroke-dasharray="2 4"/>' +
    '<path d="' + arco(40, 200, 290, 50) + '" fill="none" stroke="rgba(127,224,255,.8)" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="' + arco(28, 20, 110, 50) + '" fill="none" stroke="rgba(127,224,255,.5)" stroke-width="1.5" stroke-linecap="round"/>' +
    '<path d="' + arco(44, 120, 170, 50) + '" fill="none" stroke="#7fe0ff" stroke-width="2.5" stroke-linecap="round"/>' +
    '</g><text x="50" y="52">B</text></svg>';

  // ---------- Ã­cones pequenos (traÃ§o fino) ----------
  const ICONES = {
    cpu:  '<rect x="6" y="6" width="12" height="12" rx="2.2"/><rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1"/><path d="M9 3v3M12 3v3M15 3v3M9 18v3M12 18v3M15 18v3M3 9h3M3 12h3M3 15h3M18 9h3M18 12h3M18 15h3"/>',
    ram:  '<rect x="2.5" y="6.5" width="19" height="9.5" rx="1.8"/><rect x="5" y="9" width="3.2" height="4.5" rx=".6"/><rect x="10.4" y="9" width="3.2" height="4.5" rx=".6"/><rect x="15.8" y="9" width="3.2" height="4.5" rx=".6"/><path d="M5 16v2.5M8 16v2.5M11 16v2.5M14 16v2.5M17 16v2.5M20 16v2.5"/>',
    gpu:  '<rect x="2" y="6.5" width="20" height="10" rx="2"/><circle cx="14.5" cy="11.5" r="3.4"/><circle cx="14.5" cy="11.5" r="1"/><path d="M5 9.5h4M5 11.5h4M5 13.5h3M4.5 16.5v2.5M8 16.5v2.5M12 16.5v2.5"/>',
    temp: '<path d="M10 14.6V5.2a2 2 0 0 1 4 0v9.4a4.1 4.1 0 1 1-4 0z"/><circle cx="12" cy="17.2" r="1.6"/><path d="M12 8v7.4"/>',
    disk: '<rect x="3" y="6" width="18" height="12" rx="2.2"/><path d="M7 12h6"/><circle cx="17" cy="12" r="1"/>',
  };
  const ico = k => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONES[k] + '</svg>';

  // ---------- desenho de cada tipo de painel ----------
  function construir(p) {
    if (p.tipo === 'sys') return '<div class="dial">' + DIAL[p.dial] + '<div class="dc">' + (p.dial === 'anel' ? '<div class="rt">' + p.titulo + '</div>' : '') +
      '<div class="vl"><span class="v">--</span><span class="un"></span></div></div></div>' +
      '<div class="tab"><i class="ac"></i>' + ico(p.icone) + (p.dial === 'vel' ? '<div class="tit">' + p.titulo + '</div>' : '') + '<div class="d1"></div><div class="d2"></div></div>';
    if (p.tipo === 'cot') { const IMG = location.protocol === 'file:' ? 'bitcoin-painel.png' : 'app://jarvis/bitcoin-painel.png'; return '<div class="btc-painel"><img class="btc-painel-img" src="' + IMG + '" alt="Bitcoin e dÃ³lar" draggable="false"><div class="btc-dados"><div class="btc-dado"><span class="btc-rot">BITCOIN <i class="ct-var" data-k="btc-var"></i></span><strong class="ct-valor" data-k="btc"><small>US$</small>â€”</strong></div><div class="btc-dado"><span class="btc-rot">DÃ“LAR <i class="ct-var" data-k="usd-var"></i></span><strong class="ct-valor" data-k="usd"><small>R$</small>â€”</strong></div></div></div>'; }
    if (p.tipo === 'resultado') return '<img class="rs-painel-img" src="resultado-painel.png" alt="" draggable="false"><div class="rs-conteudo"><div class="rs-titulo">RESULTADO</div><div class="rs-icones"><div class="rs-item"><img src="../../assets/resultado/computador.svg" alt="" draggable="false"><span>TAREFAS NO PC</span></div><div class="rs-item"><img src="../../assets/resultado/pesquisa.svg" alt="" draggable="false"><span>PESQUISA</span></div><div class="rs-item"><img src="../../assets/resultado/cerebro.svg" alt="" draggable="false"><span>PLANEJAMENTO</span></div></div></div>';
    if (p.tipo === 'nb') {   // cartÃ£o do Nano Banana: a prÃ³pria imagem (assets/nanobanana/painel.png); clicar em qualquer parte abre o Gemini no Chrome
      const IMG = location.protocol === 'file:' ? '../../assets/nanobanana/painel.png' : 'app://jarvis/assets/nanobanana/painel.png';
      return '<div class="nb-quadro"><img class="nb-img" src="' + IMG + '" alt="Nano Banana - abrir o Gemini no Chrome" draggable="false"></div>';
    }
    if (p.tipo === 'temp') {
      const MOLDURA = location.protocol === 'file:' ? '../../assets/temperatura/moldura.png' : 'app://jarvis/assets/temperatura/moldura.png';
      const gauge = (sensor, rotulo) => {
        let segs = '';
        for (let i = 0; i < 22; i++) segs += traco(77, 89, -85 + i * 7.2, 'tp-seg');
        return '<div class="tp-item sem-dados" data-sensor="' + sensor + '">' +
          '<svg class="tp-svg" viewBox="0 0 200 200" aria-hidden="true">' +
          '<circle class="tp-bg" cx="100" cy="100" r="64"/>' +
          '<circle class="tp-ring-ext" cx="100" cy="100" r="90"/>' +
          '<circle class="tp-ring-int" cx="100" cy="100" r="66"/>' +
          '<path class="tp-cobre" d="' + arco(72, -65, 65) + '"/>' +
          '<path class="tp-cobre" d="' + arco(72, 115, 245) + '"/>' +
          segs +
          '<path class="tp-trk" pathLength="100" d="' + arco(81, 95, 355) + '"/>' +
          '<path class="tp-arc" pathLength="100" d="' + arco(81, 95, 355) + '"/>' +
          '<path class="tp-clamp" d="M100 6v10M100 184v10M6 100h10M184 100h10"/>' +
          '</svg>' +
          '<div class="tp-centro"><span class="tp-val">--</span><span class="tp-un">Â°C</span></div>' +
          '<div class="tp-dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
          '<div class="tp-rot">' + rotulo + '</div>' +
          '</div>';
      };
      return '<div class="btc-painel tp-painel"><div class="tp-wrap">' +
        '<img class="tp-moldura" src="' + MOLDURA + '" alt="" draggable="false">' +
        '<div class="tp-titulo">TEMPERATURA</div>' + '<div class="tp-lista">' + gauge('gpu', 'GPU') + gauge('cpu', 'CPU') + '</div>' +
        '</div></div>';
    }
    if (p.tipo === 'sysbar') {
      const MOLDURA = location.protocol === 'file:' ? '../../assets/sistema/moldura.png' : 'app://jarvis/assets/sistema/moldura.png';
      const segs = '<i></i>'.repeat(24);
      const linha = (k, icone, rotulo) => '<div class="ss-row sem-dados" data-k="' + k + '">' +
        '<div class="ss-cab">' + ico(icone) + '<span class="ss-rot">' + rotulo + '</span><span class="ss-val">--</span></div>' +
        '<div class="ss-bar" aria-hidden="true">' + segs + '</div>' +
        '</div>';
      return '<div class="btc-painel ss-painel"><div class="ss-wrap">' +
        '<img class="ss-moldura" src="' + MOLDURA + '" alt="" draggable="false">' +
        '<div class="ss-titulo">SISTEMA</div>' + '<div class="ss-lista">' +
        linha('cpu', 'cpu', 'Processador') +
        linha('ram', 'ram', 'MemÃ³ria RAM') +
        linha('disk', 'disk', 'Disco C:') +
        '</div></div></div>';
    }
  }
  // Cada cartÃ£o permanece independente na sua coluna para manter posiÃ§Ã£o e arraste prÃ³prios.
  PAINEIS.forEach(p => {
    const d = document.createElement('div');
    d.className = 'pn off ' + p.tipo + (p.dial ? ' ' + p.dial : '') + (p.tipo === 'sys' ? ' sem-dados' : ' velho');
    d.id = 'pn-' + p.id; d.style.display = 'none';
    d.innerHTML = construir(p);
    el(p.lado === 'esq' ? 'col-esq' : 'col-dir').appendChild(d);
    p.no = d;
    if (p.tipo === 'resultado') d.addEventListener('click', () => { try { parent.postMessage({ __jarvis_abrir_cerebro: 1 }, '*'); } catch (err) {} });
  });
  // ---------- painel do cÃ©rebro (substituiu o relÃ³gio; fica sempre visÃ­vel com o Jarvis ligado) ----------
  const cerebroNo = document.createElement('div');
  cerebroNo.id = 'pn-cerebro'; cerebroNo.className = 'pn cerebro'; cerebroNo.hidden = true;
  cerebroNo.setAttribute('role', 'button');
  cerebroNo.setAttribute('tabindex', '0');
  cerebroNo.setAttribute('aria-label', 'Abrir o painel do cÃ©rebro');
  // Logos das marcas (simple-icons): Claude = estrela da Anthropic; ChatGPT = nÃ³ da OpenAI; OpenCode = baleia da DeepSeek (modelo padrÃ£o).
  const LOGO_CLAUDE = '<svg class="cb-lg cb-lg-claude" viewBox="0 0 24 24" aria-hidden="true"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>';
  const LOGO_GPT = '<svg class="cb-lg cb-lg-gpt" viewBox="0 0 24 24" aria-hidden="true"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>';
  const LOGO_OPENCODE = '<svg class="cb-lg cb-lg-opencode" viewBox="0 0 24 24" aria-hidden="true"><path d="M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45"/></svg>';
  const IMG_CEREBRO = location.protocol === 'file:' ? 'cerebro-painel.png' : 'app://jarvis/cerebro-painel.png';
  cerebroNo.innerHTML = '<img class="cb-painel-img" src="' + IMG_CEREBRO + '" alt="" draggable="false"><div class="fr"><i class="ac"></i>' +
    '<span class="cb-logo" aria-hidden="true">' + LOGO_CLAUDE + LOGO_GPT + LOGO_OPENCODE + '</span>' +
    '<div class="cb-txt"><small class="cb-tag">CÃ‰REBRO Â· CLAUDE</small>' +
    '<strong class="cb-info">Pronto para a tarefa</strong>' +
    '<em class="cb-dica">Clique para abrir o navegador</em></div>' +
    '<span class="cb-seta" aria-hidden="true">â†—</span></div>';
  el('col-dir').prepend(cerebroNo);
  // Menu de troca de cÃ©rebro: abre para a esquerda quando o mouse fica em cima da logo do painel.
  const LISTA_CEREBROS = [
    ['chatgpt', 'chatgpt', '1 Â· ChatGPT'], ['claude', 'claude', '2 Â· Claude (conta 1)'], ['claude-2', 'claude', '3 Â· Claude (conta 2)'],
    ['claude-3', 'claude', '4 Â· Claude (conta 3)'], ['claude-4', 'claude', '5 Â· Claude (conta 4)'],
    ['claude-5', 'claude', '6 Â· Claude (conta 5)'], ['opencode', 'opencode', '7 Â· OpenCode (DeepSeek)'],
  ];
  const menuCb = document.createElement('div');
  menuCb.id = 'cb-menu'; menuCb.setAttribute('role', 'menu');
  menuCb.innerHTML = '<div class="cb-mt">TROCAR CÃ‰REBRO</div>' +
    LISTA_CEREBROS.map(c => '<button type="button" class="cb-it" role="menuitemradio" data-id="' + c[0] + '" data-tipo="' + c[1] + '"><i class="cb-pt"></i><span>' + c[2] + '</span></button>').join('') +
    '<div class="cb-sep"></div><button type="button" class="cb-it cb-lib" data-acao="liberar"><i class="cb-pt"></i><span>Liberar RAM do cÃ©rebro atual</span></button>';
  cerebroNo.appendChild(menuCb);
  let cbTimer = 0;
  const cbAbre = () => { clearTimeout(cbTimer); menuCb.classList.add('aberto'); };
  const cbFecha = () => { clearTimeout(cbTimer); cbTimer = setTimeout(() => menuCb.classList.remove('aberto'), 300); };
  const cbLogo = cerebroNo.querySelector('.cb-logo');
  [cbLogo, menuCb].forEach(n => { n.addEventListener('mouseenter', cbAbre); n.addEventListener('mouseleave', cbFecha); });
  menuCb.addEventListener('keydown', e => e.stopPropagation());
  menuCb.addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('.cb-it');
    if (!b) return;
    menuCb.classList.remove('aberto');
    try {
      if (b.dataset.acao === 'liberar') parent.postMessage({ __jarvis_cerebro_liberar: 1 }, '*');
      else parent.postMessage({ __jarvis_cerebro_escolher: b.dataset.id }, '*');
    } catch (err) {}
  });
  const abrirCerebro = () => { try { parent.postMessage({ __jarvis_abrir_cerebro: 1 }, '*'); } catch (e) {} };
  cerebroNo.addEventListener('click', abrirCerebro);
  cerebroNo.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirCerebro(); } });
  addEventListener('message', e => {
    const d = e.data;
    if (!d || d.__jarvis_cerebro !== 1 || e.source !== parent) return;
    if (d.tipo) cerebroNo.dataset.tipo = d.tipo;
    if (d.id) menuCb.querySelectorAll('.cb-it[data-id]').forEach(b => b.classList.toggle('sel', b.dataset.id === d.id));
    const local = !!d.local;
    cerebroNo.dataset.local = local ? '1' : '';
    cerebroNo.setAttribute('aria-label', local ? 'CÃ©rebro OpenCode (clique para ver o Ãºltimo resultado)' : 'Abrir o painel do cÃ©rebro');
    const seta = cerebroNo.querySelector('.cb-seta'); if (seta) seta.textContent = local ? 'âš¡' : 'â†—';
    const tag = cerebroNo.querySelector('.cb-tag'); if (tag && d.tag) tag.textContent = d.tag;
    const info = cerebroNo.querySelector('.cb-info'); if (info) info.textContent = d.trabalhando ? 'Trabalhando na tarefaâ€¦' : 'Pronto para a tarefa';
    const dica = cerebroNo.querySelector('.cb-dica'); if (dica && d.dica) dica.textContent = d.dica;
  });

  // ---------- arrastar painÃ©is e salvar posiÃ§Ã£o entre sessÃµes ----------
  const POS_KEY = 'jarvis.paineisPos';
  let posicoes = {};
  try {
    const sv = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (sv && typeof sv === 'object') posicoes = sv;
  } catch (err) {}
  function salvarPosicoes() {
    try { localStorage.setItem(POS_KEY, JSON.stringify(posicoes)); } catch (err) {}
  }
  function aplicarPosicao(n) {
    const p = posicoes[n.id] || (n.dataset.posFallback && posicoes[n.dataset.posFallback]);
    const x = p && isFinite(p.x) ? p.x : 0;
    const y = p && isFinite(p.y) ? p.y : 0;
    n.style.setProperty('--drag-x', x + 'px');
    n.style.setProperty('--drag-y', y + 'px');
  }
  function ativarArrasto(n) {
    aplicarPosicao(n);
    const st = { pronto: false, ativo: false, moveu: false, id: -1, sx: 0, sy: 0, bx: 0, by: 0, minDx: 0, maxDx: 0, minDy: 0, maxDy: 0, fim: -1e9 };
    n.addEventListener('pointerdown', e => {
      if (e.button !== 0 || n.classList.contains('off') || n.hidden) return;
      if (e.target.closest('#cb-menu')) return;
      const cur = posicoes[n.id] || { x: 0, y: 0 };
      const bx = isFinite(cur.x) ? cur.x : 0;
      const by = isFinite(cur.y) ? cur.y : 0;
      const r = n.getBoundingClientRect();
      Object.assign(st, {
        pronto: true, ativo: false, moveu: false, id: e.pointerId,
        sx: e.clientX, sy: e.clientY, bx, by,
        minDx: -r.left + 4, maxDx: innerWidth - r.right - 4,
        minDy: -r.top + 4, maxDy: innerHeight - r.bottom - 4
      });
    });
    addEventListener('pointermove', e => {
      if (!st.pronto || e.pointerId !== st.id) return;
      const dx = e.clientX - st.sx, dy = e.clientY - st.sy;
      if (!st.ativo) {
        if (Math.hypot(dx, dy) < 5) return;
        st.ativo = true; st.moveu = true;
        n.classList.add('arrastando');
        try { n.setPointerCapture(e.pointerId); } catch (err) {}
      }
      const cx = Math.max(st.minDx, Math.min(st.maxDx, dx));
      const cy = Math.max(st.minDy, Math.min(st.maxDy, dy));
      const nx = Math.round(st.bx + cx), ny = Math.round(st.by + cy);
      posicoes[n.id] = { x: nx, y: ny };
      n.style.setProperty('--drag-x', nx + 'px');
      n.style.setProperty('--drag-y', ny + 'px');
    });
    const soltar = e => {
      if (!st.pronto || e.pointerId !== st.id) return;
      const moveu = st.moveu;
      st.pronto = false; st.ativo = false; st.moveu = false;
      n.classList.remove('arrastando');
      try { n.releasePointerCapture(e.pointerId); } catch (err) {}
      if (moveu) {
        st.fim = performance.now();
        salvarPosicoes();
      }
    };
    addEventListener('pointerup', soltar);
    addEventListener('pointercancel', soltar);
    n.addEventListener('click', e => {
      if (performance.now() - st.fim < 350) { e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
    n.addEventListener('dblclick', e => e.stopPropagation());
  }
  PAINEIS.forEach(p => ativarArrasto(p.no));
  ativarArrasto(cerebroNo);

  // ---------- ligar / desligar (comeÃ§a em repouso: sem painÃ©is) ----------
  let visivel = false;
  let modo = false;              // Jarvis ligado (orbe no modo normal)
  const ligado = () => visivel;
  const DX = { esq:'-46px', dir:'46px' };
  function cerebroMostrar(on) {
    if (on === !cerebroNo.hidden) return;
    clearTimeout(cerebroNo.t);
    if (on) {
      cerebroNo.hidden = false; cerebroNo.style.setProperty('--dx', DX.dir); cerebroNo.style.setProperty('--d', '1.1s');
      cerebroNo.classList.remove('ativando'); void cerebroNo.offsetWidth; cerebroNo.classList.add('ativando');
      cerebroNo.t = setTimeout(() => cerebroNo.classList.remove('ativando'), 5000);
    } else {
      cerebroNo.hidden = true; cerebroNo.classList.remove('ativando');
    }
  }
  function aplica() {
    const linha = { esq:0, dir:0 };
    PAINEIS.forEach(p => {
      const r = linha[p.lado]++, n = p.no;
      n.style.setProperty('--dx', DX[p.lado]);
      clearTimeout(p.t); n.classList.remove('ativando');
      if (visivel) {
        n.style.setProperty('--d', (1.1 + r * .22 + (p.lado === 'dir' ? .10 : 0)).toFixed(2) + 's');
        n.style.setProperty('--do', '0s');
        n.style.display = ''; n.classList.remove('off'); void n.offsetWidth; n.classList.add('ativando');
        p.t = setTimeout(() => n.classList.remove('ativando'), 5000);
      } else {
        n.style.setProperty('--do', ((3 - r) * .07).toFixed(2) + 's');
        n.classList.add('off');
        p.t = setTimeout(() => { if (!visivel) n.style.display = 'none'; }, 900);
      }
    });
    Object.values(TAREFAS).forEach(t => { t.ult = 0; t.espera = 0; });
    ciclo();
  }
  // Os painÃ©is de dados seguem o modo do orbe; o painel do cÃ©rebro fica sempre visÃ­vel enquanto o Jarvis estÃ¡ ligado.
  window.__paineisSet = v => { modo = !!v; visivel = modo; cerebroMostrar(modo); aplica(); };

  // ---------- menu do botÃ£o direito ----------
  const menu = el('menu-paineis');
  function montaMenu() {
    menu.innerHTML = '<div class="it"><span>' + (visivel ? 'Ocultar painÃ©is' : 'Mostrar painÃ©is') + '</span></div>';
  }
  function abre(x, y) {
    montaMenu(); menu.classList.add('aberto');
    const w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + 'px';
    menu.style.top = Math.max(6, Math.min(y, innerHeight - h - 6)) + 'px';
  }
  const fecha = () => menu.classList.remove('aberto');
  addEventListener('contextmenu', e => {
    e.preventDefault();
    try { parent.postMessage({ __jarvis_menu: 1 }, '*'); } catch (err) {}
  });
  addEventListener('pointerdown', e => { if (!menu.contains(e.target)) fecha(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape') fecha(); });
  addEventListener('blur', fecha);
  menu.addEventListener('click', e => {
    if (!e.target.closest('.it')) return;
    visivel = !visivel; aplica(); fecha();
  });
  menu.addEventListener('dblclick', e => e.stopPropagation());

  // ---------- busca de dados no servidor do Jarvis ----------
  const BASES = (location.protocol === 'file:' ? [] : ['']).concat(['http://127.0.0.1:8124']);
  async function api(caminho) {
    for (const b of BASES) { try { const r = await fetch(b + caminho, { cache:'no-store' }); if (r.ok) return await r.json(); } catch (e) {} }
    return null;
  }

  // --- sistema (processador, RAM, placa de vÃ­deo, temperaturas)
  const nivelUso = u => u >= 90 ? 'critico' : u >= 75 ? 'alto' : '';
  const nivelTemp = t => t >= 85 ? 'critico' : t >= 75 ? 'alto' : '';
  const status = t => t < 55 ? 'Fresco' : t < 75 ? 'Normal' : t < 85 ? 'Quente' : 'Muito quente';
  function mostra(id, valor, un, d1, d2, pct, nivel) {
    const n = no(id);
    n.querySelector('.v').textContent = valor; n.querySelector('.un').textContent = un;
    n.querySelector('.d1').textContent = d1 || ''; n.querySelector('.d2').textContent = d2 || '';
    n.style.setProperty('--p', Math.max(0, Math.min(100, pct)).toFixed(1));
    n.classList.remove('alto', 'critico', 'sem-dados'); if (nivel) n.classList.add(nivel);
  }
  const semDados = id => no(id).classList.add('sem-dados');
  async function atualizarSistema() {
    const ids = ['cpu', 'ram', 'gpu', 'temp-pc', 'temp-gpu'];
    const d = await api('/api/sistema');
    if (!d) { ids.forEach(semDados); return false; }
    const ok = (id, f) => { try { f(); } catch (e) { semDados(id); } };
    ok('cpu', () => typeof d.cpu.uso === 'number' ? mostra('cpu', num(d.cpu.uso), '%', d.cpu.modelo, d.cpu.threads + ' threads', d.cpu.uso, nivelUso(d.cpu.uso)) : semDados('cpu'));
    ok('ram', () => mostra('ram', num(d.ram.uso), '%', fmt(d.ram.usada) + ' / ' + fmt(d.ram.total) + ' GB', 'em uso', d.ram.uso, nivelUso(d.ram.uso)));
    ok('gpu', () => d.gpu ? mostra('gpu', num(d.gpu.uso), '%', d.gpu.nome, 'uso da GPU', d.gpu.uso, nivelUso(d.gpu.uso)) : semDados('gpu'));
    ok('temp-pc', () => typeof d.tempPc === 'number' ? mostra('temp-pc', num(d.tempPc), 'Â°C', status(d.tempPc), 'sensor do sistema', (d.tempPc - 30) / 70 * 100, nivelTemp(d.tempPc)) : semDados('temp-pc'));
    ok('temp-gpu', () => d.gpu ? mostra('temp-gpu', num(d.gpu.temp), 'Â°C', status(d.gpu.temp), d.gpu.nome, (d.gpu.temp - 30) / 70 * 100, nivelTemp(d.gpu.temp)) : semDados('temp-gpu'));
    return true;
  }

  // --- bitcoin e dÃ³lar
  function mostraVar(k, v) {
    const e = no('cotacoes').querySelector('[data-k="' + k + '"]');
    if (typeof v !== 'number' || !isFinite(v)) { e.textContent = ''; e.className = 'ct-var'; return; }
    e.textContent = (v >= 0 ? 'â–² ' : 'â–¼ ') + fmt(Math.abs(v), 2) + '%'; e.className = 'ct-var ' + (v >= 0 ? 'sobe' : 'desce');
  }
  async function atualizarCotacoes() {
    const d = await api('/api/cotacoes'), n = no('cotacoes');
    if (!d) { n.classList.add('velho'); return false; }
    if (typeof d.btcUsd === 'number') { n.querySelector('[data-k="btc"]').innerHTML = '<small>US$</small>' + fmt(d.btcUsd, 2); mostraVar('btc-var', d.btcVar); }
    if (typeof d.usdBrl === 'number') { n.querySelector('[data-k="usd"]').innerHTML = '<small>R$</small>' + fmt(d.usdBrl, 4); mostraVar('usd-var', d.usdVar); }
    n.classList.remove('velho'); return true;
  }

  // --- temperaturas (GPU, CPU)
  function mostraTemp(painel, sensor, valor) {
    const item = painel.querySelector('.tp-item[data-sensor="' + sensor + '"]');
    if (!item) return;
    if (typeof valor !== 'number' || !isFinite(valor)) {
      item.querySelector('.tp-val').textContent = '--';
      item.style.setProperty('--p', '0');
      item.classList.remove('alto', 'critico');
      item.classList.add('sem-dados');
      return;
    }
    const pct = Math.max(0, Math.min(100, (valor - 20) / 80 * 100));
    item.querySelector('.tp-val').textContent = Math.round(valor);
    item.style.setProperty('--p', pct.toFixed(1));
    item.classList.remove('alto', 'critico', 'sem-dados');
    const nv = nivelTemp(valor);
    if (nv) item.classList.add(nv);
  }
  async function atualizarTemperatura() {
    const n = no('temperatura'), d = await api('/api/sistema');
    if (!d) {
      ['gpu', 'cpu'].forEach(s => mostraTemp(n, s, null));
      n.classList.add('velho');
      return false;
    }
    mostraTemp(n, 'gpu', d.gpu && typeof d.gpu.temp === 'number' ? d.gpu.temp : null);
    mostraTemp(n, 'cpu', typeof d.tempCpu === 'number' ? d.tempCpu : null);
    n.classList.remove('velho');
    return true;
  }

  // --- sistema (Processador, MemÃ³ria RAM, Disco)
  function mostraSysRow(painel, k, texto, pct, nivel, rotulo) {
    const row = painel.querySelector('.ss-row[data-k="' + k + '"]');
    if (!row) return;
    if (rotulo) row.querySelector('.ss-rot').textContent = rotulo;
    const val = row.querySelector('.ss-val');
    const segs = row.querySelectorAll('.ss-bar i');
    if (typeof pct !== 'number' || !isFinite(pct)) {
      val.textContent = '--';
      segs.forEach(s => { s.className = ''; });
      row.classList.remove('alto', 'critico');
      row.classList.add('sem-dados');
      return;
    }
    const clamped = Math.max(0, Math.min(100, pct));
    const ativos = clamped > 0 ? Math.max(1, Math.round(clamped / 100 * segs.length)) : 0;
    val.textContent = texto;
    segs.forEach((s, i) => {
      s.className = i < ativos ? (i === ativos - 1 ? 'on ponta' : 'on') : '';
    });
    row.classList.remove('alto', 'critico', 'sem-dados');
    if (nivel) row.classList.add(nivel);
  }
  async function atualizarSysbar() {
    const n = no('sistema'), d = await api('/api/sistema');
    if (!d) {
      ['cpu', 'ram', 'disk'].forEach(k => mostraSysRow(n, k, '--', null, ''));
      n.classList.add('velho');
      return false;
    }
    const cpuUso = d.cpu && typeof d.cpu.uso === 'number' ? d.cpu.uso : null;
    mostraSysRow(n, 'cpu', cpuUso !== null ? num(cpuUso) + '%' : '--', cpuUso, cpuUso !== null ? nivelUso(cpuUso) : '');
    const ramUso = d.ram && typeof d.ram.uso === 'number' ? d.ram.uso : null;
    mostraSysRow(n, 'ram', ramUso !== null ? num(ramUso) + '%' : '--', ramUso, ramUso !== null ? nivelUso(ramUso) : '');
    const disk = d.disco && typeof d.disco.livreGb === 'number' ? d.disco : null;
    mostraSysRow(n, 'disk', disk ? num(disk.livreGb) + ' GB livres' : '--', disk ? disk.uso : null, disk ? nivelUso(disk.uso) : '', disk ? 'Disco ' + disk.unidade : 'Disco C:');
    n.classList.remove('velho');
    return true;
  }

  // --- clima (removido: o cartÃ£o do clima virou o Nano Banana)
  // ---------- agenda: cada coisa se atualiza no seu ritmo, sÃ³ se o painel estiver ligado ----------
  const TAREFAS = {
    cot: { ids:['cotacoes'], cada:15000, run:atualizarCotacoes },
    sys: { ids:['sistema'], cada:3000, run:atualizarSysbar },
    temp: { ids:['temperatura'], cada:3000, run:atualizarTemperatura },
  };
  Object.values(TAREFAS).forEach(t => { t.ult = 0; t.espera = 0; t.busy = false; });
  async function ciclo() {
    if (document.hidden) return;
    for (const t of Object.values(TAREFAS)) {
      if (t.busy || !t.ids.some(ligado) || Date.now() - t.ult < t.espera) continue;
      t.busy = true; t.ult = Date.now();
      t.run().then(ok => { t.espera = ok ? t.cada : Math.min(t.cada, 20000); }).catch(() => { t.espera = Math.min(t.cada, 20000); }).finally(() => { t.busy = false; });
    }
  }
  aplica();
  setInterval(ciclo, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { Object.values(TAREFAS).forEach(t => { if (t.cada > 60000) t.espera = 0; }); ciclo(); } });
  addEventListener('online', () => { Object.values(TAREFAS).forEach(t => { t.espera = 0; }); ciclo(); });
})();


