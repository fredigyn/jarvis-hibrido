# AGENTS.md — Mapa rápido do Jarvis Híbrido (`C:\J.A.R.V.I.S`)

Guia enxuto para agentes economizarem tokens antes de explorar o repositório.

## 1. Regras do projeto (ler primeiro)
- **Documentos:** `README.md` (página pública e instalação), `LEIA-ME.md` (uso e manutenção), `CLONAGEM-DE-VOZ.md` (voz) e este `AGENTS.md` (mapa para agentes).
- **Usuário:** não é programador. Responder sempre em **português simples**, sem jargão técnico desnecessário.
- **Histórico = git:** antes de uma mudança grande, faça um `git commit` no repositório (é ele que guarda o histórico; para desfazer use `git restore`/`git checkout`). Não crie `.bak` nem cópias dentro do projeto; se for mesmo preciso um backup fora do git, ele vai para `%USERPROFILE%\Downloads\backup-jarvis\AAAA-MM-DD-motivo\`. Isso vale também para `C:\OPEN-JARVIS-VOZ-CLONADA`.
- **Arquivos pesados (NÃO ler inteiros para não gastar tokens):**
  - `assets/rosto/rosto.glb` (~2 MB) e `assets/rosto/pele.jpg` (~230 KB) — modelo 3D e textura do rosto, arquivos binários normais; não precisa abrir.
  - `assets/rosto-holo/robo_face.glb` (~15 MB, rosto holográfico legado, não carregado pelo avatar atual) e `src/renderer/rosto-holo/index.html` (~80 KB, shaders e lógica inline): não precisa abrir inteiros.
  - `src/renderer/avatar-orbe.js` (~414 KB).
  - src/renderer/avatar-novo/index.html (~466 KB), src/renderer/avatar-novo/s1.js (~628 KB) e src/renderer/avatar-novo/layers/*.png (camadas do reator): não precisa abrir inteiros.
  - `src/renderer/vendor/` (`three.min.js` `147`, `GLTFLoader.js`, `OrbitControls.js`).
- **Documentos antigos de andamento removidos (15/12/2026):** `ANDAMENTO-PAINEL.md`, o `LEIA-ME-AGENTE.md` da voz clonada e o antigo `app.js` do renderer. Este arquivo é o único guia vivo de andamento; o `LEIA-ME.md` só explica instalar e usar. Cópias de segurança: `%USERPROFILE%\Downloads\backup-jarvis\` (fora do repositório).
- **Guias sempre em dia:** a cada etapa da melhoria da arquitetura (arquivo criado, movido, renomeado ou removido), atualizar no mesmo trabalho: a tabela "Onde mexer" e a seção 2 deste arquivo, a seção "Estrutura dos arquivos" do `LEIA-ME.md` e a lista de testes/comandos. Só considerar a etapa concluída depois disso.

## 2. Arquitetura em 30 segundos
- **App Electron (`electron ^45.0.0`, entrada `src/main/main.js`)**: serve `src/renderer/` via protocolo `app://jarvis/`.
- **Conversa por voz (`src/main/gemini.js`)**: Gemini Live (`gemini-4-live`) escuta o microfone e gera texto (`said` / `outputTranscription`).
- **Voz do Jarvis:** `src/main/voz-clonada.js` mantém o XTTS local na porta `8130` (PCM 16-bit, 24 kHz mono); `src/main/voz-api.js` integra Fish Audio (`s2.1-pro-free`) e ElevenLabs (`eleven_multilingual_v2`) por streaming PCM 24 kHz. O menu de contexto **🗣️ Voz do Jarvis** seleciona Gemini, XTTS, Fish ou ElevenLabs; **🔑 Configurar APIs de Voz…** abre os campos das chaves e IDs, e **Testar voz** reproduz uma prévia. Chaves Fish/Eleven ficam no `settings.json` protegidas por `safeStorage`/DPAPI e nunca saem em `publicView()`.
- Modelo treinado ativo em `C:\OPEN-JARVIS-VOZ-CLONADA\voz-xtts\modelo-treinado\modelo_passo168.pth`; cópia sanitizada do servidor no repositório em `voz-clonada/servidor-voz.py`. Guia de voz: `CLONAGEM-DE-VOZ.md`. O código procura primeiro a pasta nova `C:\JARVIS-HIBRIDO-VOZ-CLONADA` e usa a antiga `C:\OPEN-JARVIS-VOZ-CLONADA` como reserva (nesta máquina a instalada ainda é a antiga).
- **Separação de GPU:** O servidor XTTS roda na **RTX 4060**; o app Electron roda na GPU integrada configurada no Windows para não disputar VRAM/CUDA com a fala. `main.js` ativa switches contra throttling/oclusão (`CalculateNativeWinOcclusion`, `disable-renderer-backgrounding`, `disable-backgrounding-occluded-windows`, `disable-background-timer-throttling`). Reforço no código: `main.js` usa `app.commandLine.appendSwitch('force_low_power_gpu')` e o rosto pede `powerPreference: 'low-power'`; no Windows, `C:\J.A.R.V.I.S\node_modules\electron\dist\electron.exe` está em `GpuPreference=1` (economia de energia = placa integrada).
- **8 Cérebros (6 web + OpenCode local + Gemini para imagens) + Zero-RAM em repouso (`src/main/cerebros.js`, `src/renderer/navegador.js`, `src/main/cerebro-opencode.js`):**
  - Web (menu **🧠 Cérebro**): `chatgpt` (`persist:jarvis-browser`), `claude` (`persist:jarvis-claude`, padrão `PADRAO = 'claude'`), `claude-2` (`persist:jarvis-claude-2`), `claude-3` (`persist:jarvis-claude-3`), `claude-4` (`persist:jarvis-claude-4`) e `claude-5` (`persist:jarvis-claude-5`) — rótulos "Claude (conta 1)" a "Claude (conta 5)".
  - Local: `opencode` (`tipo: 'opencode'`, `local: true`, sem partição nem `<webview>`; usa o servidor/modelo configurado no OpenCode Desktop, ex.: DeepSeek).
  - **1 `<webview>` por vez (conta selecionada sempre carregada):** ao iniciar ou trocar para uma conta web (`chatgpt` / `claude*`), `escolherCerebro()` já pré-carrega seu `<webview>` e mantém `#navegador` invisível com `.oculto` (`opacity: 0; pointer-events: none`) em vez de `display: none` (que derrubava o `WebFrame` e causava falhas de entrega). As demais contas ficam desmontadas (`0 MB` de RAM), **Liberar RAM do cérebro atual** desmonta manualmente, e o `gemini` (Nano Banana) continua desmontando ao fechar. Logins ficam salvos em disco nas partições `persist:*`. Com OpenCode selecionado, o painel do navegador fecha e **Liberar RAM** só informa que ele roda local.
  - HUD: painel `#pn-cerebro` (`avatar-paineis.js`, `avatar-rosto.css`) mostra logo/cor por `data-tipo` (`claude`, `chatgpt`, `opencode` = baleia DeepSeek) e dica "Clique para abrir o navegador" (web) ou "Clique para ver o último resultado" (OpenCode); clique abre o navegador (web) ou reabre o painel de resultado da última tarefa no OpenCode, fixo e sem contagem (`resultado:abrir`; sem resultado ainda, aviso curto).
- **Executor local (`src/main/desktop-commander.js`):** Desktop Commander (`@wonderwhy-er/desktop-commander remote`) iniciado direto pelo `node.exe` a partir do cache `_npx`/npm (sem PowerShell extra; fallback PowerShell só se não houver cache) ao ativar a conversa.
- **Vigia de janela (`src/main/vigia-janela.js` + `janela-frente.ps1`):** só roda quando *Sempre no topo* (`alwaysOnTop`) está desligado e o orbe visível (polling `1500 ms`), zerando processos PowerShell no uso padrão.
- **Segurança dos pedidos (`src/main/seguranca.js`):** todo pedido ao cérebro (web ou OpenCode) passa por `limparPedido` (remove senhas, tokens e chaves, limite de 12000 caracteres).
- **Conversa entre o `main.js` e a página do cérebro (web):** o main envia `cerebro-pedido` (e `cerebro-cancelar`); a página responde por `cerebro:trecho` (frases para falar na hora) e `cerebro:resultado` (texto final). Nomes expostos em `src/preload/orb.js` (`cerebroTrecho`, `cerebroResultado`). O main também envia `cerebro-cancelar` (id): o `navegador.js` para a espera na página, aperta o botão de parar do site e libera a fila. A espera também falha rápido com aviso em português quando a conta está sem login (página de login) ou o plano atingiu o limite de uso, ou se o site não começa a responder em 20 s. Aqui "chatgpt" só aparece como o id da conta ChatGPT em `cerebros.js`.
- **Cérebro OpenCode local (`src/main/cerebro-opencode.js`):** com `cerebro === 'opencode'`, `pedirAoCerebro` não manda nada ao renderer: a ponte reaproveita a sessão "Jarvis" salva em `sessionId` (se der 404, cria outra em `workdir || os.homedir()`), serializa um pedido por vez em fila e chama `opencode.prompt(sessionId, texto, { onPermission: askPermission, signal })`. Permissões abrem diálogo nativo com **Negar** (padrão) e **Permitir uma vez**; cancelar (Esc/botão) dispara `AbortSignal` → `opencode.abort(sessionId)` (turno interrompido no servidor). A resposta final volta pelo mesmo caminho de `delegate` (voz clonada ou Gemini); não há leitura direta frase a frase. Ao concluir, `info.arquivos` recebe `opencode.diff(id)` e o `delegate` envia `task-result` (task, texto até 6000 caracteres, arquivos) para o painel de resultado no orbe (mesmo tamanho do painel do navegador; na exibição automática dura 12 s com barra e segundos, fechando com clique ou `Esc`; via `resultado:estado`/`resultado:link`/`resultado:copiar`/`resultado-fechar`); o main guarda o último resultado em `ultimoResultadoOpenCode` e o clique no `#pn-cerebro` com OpenCode ativo o reabre (`resultado:abrir`) com `semTimer: true` — fixo na tela, sem contagem, fechando só com clique ou `Esc`. Com o OpenCode ativo, o menu do botão direito mostra **🆕 Nova sessão no OpenCode** (`cerebroOpencode.novaSessao()`) e **🗂️ Sessões do OpenCode** (`opencode.listSessions()` com timeout de 2 s; clicar grava `sessionId`). `workdir` é editável em Configurações → OpenCode (diálogo `settings:pick-folder`); mudar `workdir` ou `serverUrl` zera `sessionId`.
- **OpenCode (`src/main/opencode.js`):** cliente HTTP do servidor local (descoberta por `service.json`/portas, Basic auth, fallback CLI `service start` / `serve --port 4097`). Fala API v2 (`/api/...`) e v1 (`/session...`): `connect`, `listSessions`, `createSession`, `prompt`/`runPrompt` (poll de mensagens e permissões), `handlePermissions`, `abort`, `diff`. Usado no cérebro local, no token de voz do Gemini (modo *Automático*/*Pelo OpenCode*) e no botão "Testar OpenCode". O `src/renderer/painel.js`/`painel.css` é o painel de resultado do cérebro OpenCode (mesmo visual do app antigo).
- **Organização do `main.js`:** ele só coordena (janela, menu, IPC, ponte com o cérebro); lógica isolada vive em módulos próprios (`seguranca`, `desktop-commander`, `captura-tela`, `vigia-janela`), criados por funções `criarXxx({...})` que recebem `log`, `toOrb` etc.
- **Avatar e painéis HUD (estado atual):** `avatar-rosto.html` monta a tela e carrega `avatar-rosto.css`, `sons.js`, `avatar-orbe.js`, `avatar-paineis.js`, `avatar-sintetizador.js` e `avatar-reator.js`. O visual ativo é o **reator J.A.R.V.I.S. em camadas**: `avatar-novo/index.html` dentro de `#reator-cena`, com ponte por `postMessage` em `avatar-reator.js`/`avatar-novo/ponte.js` e brilho da transição ligar/repouso sincronizado pelos sons (`avatar-novo/transicao.js`), derivado do projeto ITACHI (MIT). O rosto holográfico antigo (`rosto-holo/`) continua no repositório, mas não é carregado pelo `avatar-rosto.html` (o antigo `rosto-holo.js` foi removido; `assets/rosto-holo/robo_face.glb` é legado). `avatar-paineis.js` cria os painéis HUD ativos (`cotacoes`, `sistema`, `temperatura`) e o painel `#pn-cerebro` separado, além do painel de resultado; cada cartão é um elemento `.pn` independente na coluna esquerda/direita (posição, arraste e animação próprios; não agrupar em `.pn-grupo`; após a animação, Sistema/Temperatura/Resultado mantêm `opacity:1`; não existe `avatar-paineis.css`, o CSS fica em `avatar-rosto.css`). As rotinas de dados usam os nós próprios (`atualizarCotacoes`, `atualizarSysbar`, `atualizarTemperatura`).

## 3. Onde mexer (mapa direto de arquivos)
| Assunto | Arquivos |
|---|---|
| Documentação pública e imagens do README | `README.md`, `LEIA-ME.md`, `CLONAGEM-DE-VOZ.md`, `PAPEL-DE-PAREDE.md`, `llms.txt`, `LICENSE` (MIT), `docs/` (logo, capa, captura do Jarvis ativado, papel de parede) |
| Ciclo do app, IPC, menu, atalhos (`Ctrl+Shift+J`), ponte com os cérebros | `src/main/main.js`, `src/preload/orb.js` |
| Filtro de senhas/tokens dos pedidos (testes em `test/seguranca.test.js`) | `src/main/seguranca.js` |
| Desktop Commander (iniciar, parar, console de diagnóstico) | `src/main/desktop-commander.js` |
| Botão Ver tela (captura, salva o print em `Imagens\Screenshots` como `Jarvis tela ....jpg` e envia ao **cérebro**; o Gemini não vê a imagem) | `src/main/captura-tela.js` |
| Vigia de janela coberta (poupa CPU/GPU) | `src/main/vigia-janela.js`, `src/main/janela-frente.ps1` |
| Lista de cérebros (6 contas web + `opencode` local + `gemini`) e partições | `src/main/cerebros.js` |
| Ponte do cérebro local OpenCode (sessão "Jarvis", fila, permissões, cancelamento) | `src/main/cerebro-opencode.js`, `src/main/opencode.js` |
| Automação ChatGPT/Claude, painel lateral, Zero-RAM (web) | `src/renderer/navegador.js`, `src/renderer/navegador.css` |
| Painel de resultado do cérebro OpenCode local (12 s, clique/Esc, copiar e links) | `src/renderer/painel.js`, `src/renderer/painel.css`, `src/main/main.js`, `src/preload/orb.js` |
| Painel do Cérebro no HUD (logos, troca de cérebro, liberar RAM) | `src/renderer/avatar-paineis.js`, `src/renderer/avatar-rosto.css`, `src/renderer/navegador.js`, `src/renderer/avatar-orbe.js` |
| Painéis HUD independentes (Bitcoin, Sistema, Temperatura e Resultado; animação/opacidade por cartão; Cérebro separado) | `src/renderer/avatar-paineis.js`, `src/renderer/avatar-rosto.css`, `src/renderer/avatar-rosto.html` |
| Gemini Live WebSocket e personalidade | `src/main/gemini.js`, `src/main/personalidade.js`, `src/main/voices.js`, `src/main/opencode.js` (token de voz e tarefas do cérebro OpenCode) |
| Voz clonada local XTTS (cliente Node + fila/streaming) | `src/main/voz-clonada.js` |
| APIs de voz Fish Audio / ElevenLabs (streaming PCM + prévia de teste) | `src/main/voz-api.js` |
| Voz clonada (servidor Python XTTS / GPU) | `C:\OPEN-JARVIS-VOZ-CLONADA\voz-xtts\servidor-voz.py` (cópia sanitizada: `voz-clonada/servidor-voz.py`; a pasta nova `C:\JARVIS-HIBRIDO-VOZ-CLONADA` tem prioridade quando existe) |
| Reprodução PCM, microfone e UI principal do orbe | `src/renderer/orb.html`, `src/renderer/orb.js`, `src/renderer/pcm-worklet.js` |
| Dados dos painéis HUD (Bitcoin/dólar, Sistema, Temperatura, Resultado e Cérebro) | `src/main/painel-server.js`, `src/renderer/avatar-paineis.js` |
| Reator em camadas (visual, transição de brilho, desmontar) | `src/renderer/avatar-reator.js`, `src/renderer/avatar-novo/index.html`, `src/renderer/avatar-novo/ponte.js`, `src/renderer/avatar-novo/transicao.js`, `src/renderer/avatar-rosto.css` |
| Rosto holográfico legado (não carregado pelo avatar atual) | src/renderer/rosto-holo/index.html, ssets/rosto-holo/robo_face.glb |
| Botão Ver tela / cancelar / mudo | `src/renderer/tela.js`, `src/renderer/tela.css` |
| Configurações (inclui pasta de trabalho do OpenCode) e armazenamento cifrado (DPAPI) | `src/main/settings.js`, `src/renderer/settings.html`, `src/renderer/settings.js`, `src/preload/settings.js` |

## 4. Comandos de verificação
```powershell
node test/run.js
node test/cerebro-opencode.test.js
node test/pedido-imagem.test.js
node test/modo-imagem.test.js
node test/voz-clonada.test.js
node test/seguranca.test.js
node test/gravacoes.test.js
node test/simula-fala-direta.js
node --check <caminho-do-arquivo.js>
# HUD: conferir sintaxe e testar manualmente ligar/desligar, opacidade, dados e arraste
node --check src/renderer/avatar-paineis.js
```

## Modo imagem (Gemini / Nano Banana)
- Cérebro `gemini` (`cerebros.js`): site `gemini.google.com` em `<webview>`, partição `persist:jarvis-gemini`, login Google manual. Sem API e sem salvamento automático.
- Entrada: menu do botão direito ou pedido de imagem reconhecido em `src/main/pedido-imagem.js`.
- `main.js`: o cérebro anterior fica em `cerebroAnterior` (settings) e volta ao fechar o painel ou na próxima abertura. Fechar o painel cancela o pedido em andamento.
- `navegador.js`: o webview do Gemini é desmontado ao fechar; se outro cérebro web estiver respondendo, o Gemini espera (há um só webview).
- Menu **Trocar cérebro** do HUD (`#cb-menu`): sem a opção Gemini desde 16/12/2026. O cartão Nano Banana (`#pn-nanobanana`) abre o Gemini no Chrome; o cérebro `gemini` dentro do app continua só pelo menu do botão direito e por pedido de imagem.

