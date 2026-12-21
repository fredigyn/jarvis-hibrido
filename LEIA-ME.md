# Jarvis Híbrido

Assistente de voz para Windows. O Gemini Live escuta e conversa; o cérebro das tarefas é uma página web aberta sob demanda no navegador interno (**ChatGPT** ou **5 contas Claude**) ou o **OpenCode local** (usa o modelo configurado nele, ex.: DeepSeek), escolhidos no menu do botão direito; o Desktop Commander executa ações no computador.

> **Para agentes de IA:** leia primeiro o [AGENTS.md](AGENTS.md) para ver o mapa enxuto do projeto e economizar tokens (evite abrir `src/renderer/avatar-orbe.js` e `src/renderer/vendor/` sem necessidade).
>
> Visão geral e instalação para o público: [README.md](README.md) · Guia de voz (Gemini, XTTS treinado, Fish Audio, ElevenLabs): [CLONAGEM-DE-VOZ.md](CLONAGEM-DE-VOZ.md).

## Instalar e abrir

1. Extraia a pasta do projeto.
2. Dê duplo clique em **Instalar e abrir.bat**.
3. O instalador prepara as dependências, cria o atalho **Jarvis Híbrido** e abre o aplicativo.

Não mova a pasta depois de criar o atalho. Se mover, execute o `.bat` novamente.

## Usar

| Ação | Como |
|---|---|
| Ativar/encerrar conversa | Duplo clique no orbe (ou no rosto 3D) |
| Abrir menu | Botão direito no orbe |
| Painéis HUD (sensores/Nano Banana/cérebro) | Botão direito no fundo do rosto/orbe |
| Mostrar/ocultar Jarvis | `Ctrl+Shift+J` ou ícone da bandeja |
| Cancelar tarefa | Botão de cancelar ou `Esc` |
| Ver a tela | Botão redondo, `Tab`, `Ctrl+Alt+S` ou pedido por voz |

Depois do duplo clique, o orbe se transforma no rosto 3D, o Gemini Live é ativado e o Desktop Commander é iniciado em segundo plano.

## Cérebros (ChatGPT, 5 contas Claude e OpenCode local)

O Jarvis guarda **7 cérebros** configurados em `src/main/cerebros.js`. As **6 contas web** têm cada uma sua partição própria em disco (`persist:*`) para manter o login salvo:

1. **🟢 1 · ChatGPT** (`persist:jarvis-browser`)
2. **🟠 2 · Claude (conta 1)** (`persist:jarvis-claude` — padrão)
3. **🟠 3 · Claude (conta 2)** (`persist:jarvis-claude-2`)
4. **🟠 4 · Claude (conta 3)** (`persist:jarvis-claude-3`)
5. **🟠 5 · Claude (conta 4)** (`persist:jarvis-claude-4`)
6. **🟠 6 · Claude (conta 5)** (`persist:jarvis-claude-5`)
7. **⚡ 7 · OpenCode (DeepSeek)** — roda local, sem página web (veja abaixo).

**Economia de memória sem atrasar os pedidos:** apenas a conta web selecionada fica **sempre pré-carregada e ativa em segundo plano** (invisível, para a página já estar pronta quando você faz um pedido), enquanto as outras contas permanecem fechadas sem gastar RAM. Ao trocar de conta (botão direito → **🧠 Cérebro**), a anterior é desmontada da memória e a nova já começa a carregar, mantendo todos os logins salvos em disco. Se quiser zerar também a conta atual, clique em **🧹 Liberar RAM do cérebro atual**. O cérebro OpenCode local não usa `<webview>` nem memória de navegador.

O painel do HUD (rosto/orbe) mostra o cérebro ativo com a cor e o logo da marca (Claude, ChatGPT ou a baleia do DeepSeek). Com cérebro web, clicar no painel abre o navegador; com o OpenCode, clicar no painel reabre o painel de resultado da última tarefa fixo na tela, sem temporizador (se ainda não houve tarefa, mostra um aviso curto).

O Jarvis remove padrões comuns de chaves, senhas e tokens antes de enviar um pedido, tanto para a página web quanto para o OpenCode.

Na leitura direta da resposta do cérebro web, o Jarvis também remove linhas curtas de anúncios, upgrade, assinatura, cookies e chamadas promocionais antes de falar a resposta.

### Cérebro OpenCode local (DeepSeek)

- **Como escolher:** botão direito → **🧠 Cérebro** → **⚡ 7 · OpenCode (DeepSeek)**. A escolha fica salva.
- **O que ele usa:** o servidor local do OpenCode instalado no PC e o modelo que estiver configurado nele (por padrão, DeepSeek). O Jarvis só envia o pedido e recebe a resposta; a voz continua sendo o Gemini Live (ou a voz clonada).
- **Sessão:** o Jarvis reaproveita a sessão "Jarvis" no OpenCode; se ela expirar, cria outra automaticamente na pasta de trabalho. Com o OpenCode escolhido, o menu do botão direito também ganha **🆕 Nova sessão no OpenCode** (começa uma conversa nova, sem o histórico anterior) e **🗂️ Sessões do OpenCode** (lista as sessões do OpenCode para retomar uma delas).
- **Pasta de trabalho:** em **Configurações → OpenCode**, o campo **Pasta de trabalho das tarefas** (com o botão **Escolher…**) define onde o OpenCode trabalha; vazio usa a pasta do usuário. Trocar a pasta ou o servidor faz o Jarvis criar uma sessão nova.
- **Permissões:** se o OpenCode pedir permissão para uma ação que não libera sozinho, aparece uma caixa com **Negar** (padrão) e **Permitir uma vez**.
- **Cancelar:** o botão de cancelar ou `Esc` interrompe o turno no OpenCode de verdade.
- **Painel de resultado:** quando a tarefa do OpenCode termina, o rosto dá lugar a um painel escuro do mesmo tamanho do painel do navegador, com a resposta formatada (títulos, listas, negrito, código com botão **COPIAR**, tabelas e links clicáveis) e a lista de arquivos alterados. Na primeira exibição (automática) ele tem contagem de 12 segundos na barra de baixo e fecha sozinho, ou com um clique/`Esc`, devolvendo o rosto. Clicar no painel do cérebro no HUD com o OpenCode ativo reabre esse painel com o último resultado **fixo na tela, sem temporizador** — só fecha com clique ou `Esc`. O **COPIAR** do topo copia a resposta inteira.
- **Requisito:** ter o OpenCode Desktop instalado (com o modelo, ex.: DeepSeek, configurado). Se o servidor não estiver no ar, o Jarvis tenta iniciá-lo pelo CLI do OpenCode. O endereço e a senha do servidor ficam em **Configurações → OpenCode** e podem ser conferidos no botão **Testar OpenCode**.

## Desktop Commander

O Desktop Commander é iniciado automaticamente (janela oculta, direto pelo Node quando já está em cache no PC, sem abrir PowerShell extra) quando a conversa é ativada.

Para diagnosticar uma conexão, abra o menu com o botão direito e escolha **🖥️ Desktop Commander — mostrar console (diagnóstico)** para acompanhar a sessão atual.

## Cancelamento

O botão de cancelar interrompe a espera do Jarvis pela resposta do cérebro (página web ou OpenCode) e encerra o estado de trabalho. No cérebro web ele também aperta o botão de parar do site; no OpenCode ele interrompe o turno no servidor local. Ele não desfaz uma ação que o Desktop Commander já tenha concluído.

## Voz clonada (e separação de GPU)

- O servidor local de voz XTTS fica em `C:\OPEN-JARVIS-VOZ-CLONADA\voz-xtts\servidor-voz.py` nesta instalação (o código também aceita a pasta nova `C:\JARVIS-HIBRIDO-VOZ-CLONADA`, que tem prioridade quando existe; cópia de referência sanitizada no repositório: `voz-clonada/servidor-voz.py`) na porta `8130` (`127.0.0.1`), carregando o modelo treinado `modelo-treinado\modelo_passo168.pth`.
- Numa instalação nova o padrão é a **voz pronta do Gemini**; a voz clonada é uma etapa opcional e a escolha fica salva nas configurações.
- Ele é iniciado automaticamente pelo app quando **Voz do Jarvis** está em *Voz clonada*. Enquanto o servidor ainda estiver carregando (ou se ele não estiver instalado), o Jarvis usa a voz do Gemini como reserva.
- **Desempenho:** o servidor de voz clonada roda na **RTX 4060** enquanto o aplicativo Electron do Jarvis roda separado na placa de vídeo integrada (configurado no Windows), evitando engasgos na fala.
- Guia completo (Gemini Live, passo a passo do XTTS treinado, alternativas Fish Audio/ElevenLabs e licenças): [CLONAGEM-DE-VOZ.md](CLONAGEM-DE-VOZ.md).

## Problemas comuns

- **O cérebro web não responde:** confirme o login na conta selecionada abrindo o painel lateral e reinicie a tarefa. Se a interface do site mudar, os seletores em `src/renderer/navegador.js` podem precisar de ajuste.
- **O OpenCode não responde:** confira se o OpenCode Desktop está instalado e aberto, com o modelo (ex.: DeepSeek) configurado. Veja o endereço/senha em **Configurações → OpenCode** e use **Testar OpenCode**.
- **Desktop Commander não conecta:** ative a conversa novamente e use **Desktop Commander — mostrar console** para conferir o log.
- **Microfone:** permita o acesso em *Configurações do Windows > Privacidade e segurança > Microfone*.
- **Logs:** ficam em `%APPDATA%\Jarvis Híbrido\jarvis.log` e `desktop-commander.log`.

## Estrutura dos arquivos

### Documentos e guias
- `README.md` — página pública do projeto: instalação (Node.js, Python, OpenCode, Gemini Live, Desktop Commander), vídeo de demonstração, papel de parede para baixar, cérebros, tese do OpenCode + DeepSeek 1214, créditos e seção para agentes de IA
- `LEIA-ME.md` — este manual de uso e manutenção
- `AGENTS.md` — mapa enxuto do código para agentes de IA
- `llms.txt` — resumo curto do projeto para agentes de IA (o que é, como instalar, links e palavras-chave)
- `LICENSE` — licença MIT do projeto (código e documentação)
- `CLONAGEM-DE-VOZ.md` — guia de voz: Gemini Live, treino XTTS v2 passo a passo, Fish Audio e ElevenLabs com cotas corretas
- `PAPEL-DE-PAREDE.md` — como baixar e aplicar o papel de parede do cenário JARVIS no Windows (`docs/wallpaper.jpg`, 1310×690)
- `docs/` — `logo.png`, `capa.jpg` (capa 1280×640 do projeto, usada na Demonstração do README e no Social preview do GitHub), `jarvis-ativado.jpg` (captura do Jarvis ativado com o HUD) e `wallpaper.jpg` (papel de parede 1310×690 do cenário JARVIS, para baixar e aplicar no Windows)
- `voz-clonada/servidor-voz.py` — cópia sanitizada do servidor XTTS local (opcional: o app usa a instalada em `C:\OPEN-JARVIS-VOZ-CLONADA\voz-xtts\servidor-voz.py` nesta máquina ou, em instalação nova, em `C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts\servidor-voz.py`; nenhum modelo, áudio ou `venv` vem no repositório)

### Processo principal e preload
- `src/main/main.js` — janela, bandeja, menu, atalhos, IPC, ponte com os cérebros (web e OpenCode) e switches de desempenho (a coordenação; o resto foi separado nos módulos abaixo)
- `src/main/seguranca.js` — filtro que remove senhas, tokens e chaves de todo pedido antes de ir ao cérebro (web ou OpenCode)
- `src/main/desktop-commander.js` — inicia, para e mostra o console de diagnóstico do Desktop Commander
- `src/main/captura-tela.js` — foto da tela (botão *Ver tela* e pedido por voz): salva em *Imagens\Screenshots* e envia ao cérebro escolhido
- `src/main/gravacoes.js` - gravador de tela: aperta Win+Shift+R (ícone do cartão do HUD) e abre a pasta dos vídeos (resto do cartão)
- `src/main/atalho-gravacao.ps1` - script que envia as teclas Win+Shift+R
- `src/main/vigia-janela.js` — vigia que detecta o orbe coberto por outra janela (usa `janela-frente.ps1`)
- `src/main/cerebros.js` — lista única dos 6 cérebros web, o local `opencode` e o `gemini` (imagens) e suas partições persistentes
- `src/main/opencode.js` — cliente do servidor local do OpenCode (descoberta, API v2/v1, sessões, pedido, permissões, cancelamento e diff)
- `src/main/cerebro-opencode.js` — ponte do cérebro local: reaproveita a sessão "Jarvis", fila de um pedido por vez, permissões e cancelamento
- `src/main/settings.js` — leitura/gravação de configurações e segredos cifrados (DPAPI)
- `src/main/gemini.js` — sessão Gemini Live por WebSocket
- `src/main/personalidade.js` — texto padrão da personalidade do Jarvis
- `src/main/voices.js` — catálogo de vozes do Gemini
- `src/main/voz-clonada.js` — gerencia o servidor XTTS e a fila de áudio frase a frase
- `src/main/painel-server.js` — coleta CPU, RAM, GPU, temperaturas, cotações e clima
- `src/preload/orb.js` / `src/preload/settings.js` — pontes IPC seguras

### Interface (`src/renderer/`) — tudo offline/local
- `orb.html` / `orb.js` / `orb.css` — janela principal, WebAudio/microfone e Worklet (`pcm-worklet.js`)
- `navegador.js` / `navegador.css` (dentro de `orb.html`) — automação e gestão Zero-RAM dos 6 cérebros web (o OpenCode local roda sem `<webview>`); o painel do cérebro no HUD (avatar) mostra o cérebro ativo e, ao ser clicado, abre o painel do navegador (ou só avisa, no OpenCode)
- `painel.js` / `painel.css` - painel de resultado do cérebro OpenCode local (markdown simples, arquivos alterados, cópia, links; 12 s na exibição automática e fixo quando reaberto pelo HUD)
- `avatar-rosto.html` - página enxuta (~31 linhas) que conecta os módulos do avatar:
  - `avatar-rosto.css` — estilos do orbe, palco 3D e painéis HUD
  - `sons.js` e `avatar-orbe.js` — sons e animação do orbe 2D
  - `avatar-paineis.js` — painéis HUD de sensores, clima, cotações e o painel do cérebro ativo (substituiu o relógio; logos Claude, ChatGPT e DeepSeek)
  - `avatar-sintetizador.js` — som do modo trabalhando, sintetizador holográfico e controle de visibilidade
  - `vendor/three.min.js`, `vendor/GLTFLoader.js`, `vendor/OrbitControls.js` — Three.js r147 local (sem CDN)
  - `assets/rosto-holo/` - `robo_face.glb` (modelo 3D do rosto holográfico atual), carregado por `rosto-holo/index.html` via `app://jarvis/assets/rosto-holo/robo_face.glb`
  - `assets/rosto/` - `rosto.glb` e `pele.jpg` do rosto antigo (não são mais carregados)
  - `assets/gravador/` — `painel.png` (imagem do cartão do gravador de tela, usada por `avatar-paineis.js` via `app://jarvis/assets/gravador/painel.png`)
  - `rosto-holo.js` - ponte entre o orbe e o rosto holográfico: transição, duplo clique, estados (`state`/`level`/`coberto`) e posição do sintetizador
  - `rosto-holo/index.html` - rosto holográfico (Three.js, olhos, cabeça, mandíbula, cristal da testa), limitado a 60 fps na placa integrada; roda dentro de um iframe com `?embed`
  - `rosto-3d.js` - rosto antigo (não é mais carregado pelo `avatar-rosto.html`)
  - Crédito do modelo do rosto: "Robo_face" por Abhijith Sajikumar (Sketchfab), licença CC-BY-4.0
- `tela.js` / `tela.css` — botões *Ver tela*, mudo e cancelar
- `settings.html` / `settings.js` — tela de configurações

### Testes
- `test/run.js` — testes principais (descoberta, settings, sessões, delegate/permissão, retomada)
- `test/cerebro-opencode.test.js` — cérebro local do OpenCode: lista/seleção, sessão nova/reaproveitada, permissão, diff, cancelamento e nova sessão manual
- `test/pedido-imagem.test.js` — reconhecimento de pedidos de imagem (Nano Banana)
- `test/modo-imagem.test.js` — fluxo do modo imagem (Gemini no painel, volta ao cérebro anterior)
- `test/voz-clonada.test.js` — fila, limpeza e streaming da voz clonada
- `test/seguranca.test.js` — filtro de senhas, tokens e chaves nos pedidos
- `test/gravacoes.test.js` - escolha da pasta, criação se faltar, envio do atalho e avisos de erro
- `test/simula-fala-direta.js` — simulação de leitura direta


## Manutenção e limpeza do projeto

Para evitar que a pasta `C:\Jarvis` vire um depósito de cópias antigas, mantenha o projeto organizado seguindo estas regras:

- **Antes de alterar arquivos importantes**, confira `git status` e crie um commit ou uma cópia de segurança fora da pasta do projeto.
- **Backups avulsos** (`*.bak`, `*.bak-*` e pastas `backup-*`) não devem ficar acumulados junto ao código. Quando não forem mais necessários no diretório de trabalho, arquive-os em uma pasta externa, por exemplo `Downloads\backup-jarvis\`, identificando a data e o motivo. Só exclua um backup depois de confirmar que existe outra cópia válida ou que ele realmente não é mais necessário.
- **Não apague em massa** arquivos só pela extensão ou pelo nome. Um arquivo `.log` pode ser útil para diagnosticar falhas; confira a data e o conteúdo antes de arquivar ou remover.
- **Não remova manualmente** `.git`, `node_modules`, `package.json`, `package-lock.json`, `src/`, `assets/` ou `test/`: são partes do histórico, das dependências ou do funcionamento do aplicativo. Para dependências, use os comandos do npm quando necessário.
- Depois de qualquer limpeza, execute `npm test` e confira `git status` para garantir que os testes continuam passando e que nenhuma alteração de código foi descartada.
- Backups de segurança e arquivos pessoais de configuração devem permanecer fora da pasta do projeto; não os inclua em commits nem compartilhe segredos.

**Regra prática:** arquivar primeiro, verificar integridade da cópia e só então retirar o arquivo antigo do projeto. Na dúvida, não apagar; investigar antes.

## Criar imagens (Gemini / Nano Banana)
- **Abrir:** use **🧠 Cérebro → 🍌 Criar imagem** ou peça por voz ("criar imagem de...", "desenhe um...").
- **Primeira vez:** faça login com o Google dentro do painel. O login fica salvo.
- **Enquanto aberto:** os pedidos vão para o Gemini e você acompanha a criação; ver e baixar a imagem é pelo próprio site.
- **Fechar (✕ ou Esc):** libera a memória, cancela o pedido em andamento e devolve o cérebro anterior.
- Arquivos: `src/main/pedido-imagem.js`, `test/pedido-imagem.test.js`, `test/modo-imagem.test.js`.

## Gravador de tela (cartão do HUD)
- O cartão vermelho **Gravação de tela** (no lugar do Nano Banana) lembra o atalho do Windows **Win + Shift + R** (Ferramenta de Captura).
- **Clique no ícone redondo:** aperta o atalho **Win + Shift + R** por você e a barra de gravação do Windows aparece. Quem grava é o Windows (Windows 11, Ferramenta de Captura).
- **Clique no resto do cartão** (ou Enter/Espaço com ele em foco): abre a pasta `%USERPROFILE%\Videos\Gravações de Tela`, onde o Windows salva os vídeos. Se essa pasta não existir, o Jarvis procura a pasta Vídeos do Windows e, sem achar, cria a pedida.
- Ele aparece e some junto com os outros painéis do HUD (botão direito no orbe).
- Arquivos: `src/main/gravacoes.js`, `src/main/atalho-gravacao.ps1`, `src/renderer/avatar-paineis.js`, `src/renderer/avatar-rosto.css`, `test/gravacoes.test.js`.
