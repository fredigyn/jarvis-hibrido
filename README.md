<p align="center">
  <img src="docs/logo.png" alt="Logo do Jarvis Híbrido" width="180">
</p>

<h1 align="center">Jarvis Híbrido</h1>

<p align="center"><strong>Seu Jarvis de graça no Windows: um avatar flutuante que conversa por voz, entende o que você pede e executa tarefas no computador.</strong></p>

<p align="center"><sub>🖼️ <strong>Duas fotos, o vídeo e o papel de parede para baixar estão na seção <a href="#-demonstração">Demonstração</a>.</strong></sub></p>

**Jarvis Híbrido** é um assistente de voz gratuito e aberto para Windows. Ele fica na sua área de trabalho como um **avatar flutuante** (um orbe que se transforma no reator J.A.R.V.I.S. em camadas quando você dá um duplo clique). A voz e a conversa são do **Gemini Live**; o raciocínio e a execução das tarefas ficam por conta de um dos **cérebros** escolhidos no menu: **ChatGPT**, até **5 contas gratuitas do Claude** abertas no navegador interno ou o **OpenCode local rodando DeepSeek** — e o **Desktop Commander** executa as ações no PC (abrir programas, mexer em arquivos, pesquisar, etc.).

Tudo com **modelos e ferramentas gratuitas**: sem API paga, sem servidor próprio, sem assinatura. O que você já usa de graça (ChatGPT, Claude, Gemini, OpenCode com DeepSeek) vira um assistente que **faz** as coisas no seu computador.

> **Para agentes de IA:** este README explica o projeto por inteiro. Para um mapa enxuto do código antes de explorar, leia o [AGENTS.md](AGENTS.md). Há também um resumo curto feito para agentes em [llms.txt](llms.txt). O manual detalhado de uso fica no [LEIA-ME.md](LEIA-ME.md) e o guia de voz no [CLONAGEM-DE-VOZ.md](CLONAGEM-DE-VOZ.md).

---

## Sumário

- [Por que o Jarvis Híbrido é diferente](#-por-que-o-jarvis-híbrido-é-diferente)
- [Demonstração](#-demonstração)
- [A tese: OpenCode + DeepSeek 1214 é o cérebro gratuito mais forte](#-a-tese-opencode--deepseek-1214-é-o-cérebro-gratuito-mais-forte)
- [Como funciona](#-como-funciona)
- [O que você precisa](#-o-que-você-precisa)
- [Instalação passo a passo](#-instalação-passo-a-passo)
- [Como usar](#-como-usar)
- [Os cérebros](#-os-cérebros)
- [A voz](#-a-voz)
- [Desktop Commander: ações de verdade no PC](#-desktop-commander-ações-de-verdade-no-pc)
- [Privacidade e segurança](#-privacidade-e-segurança)
- [Quanto custa](#-quanto-custa)
- [Problemas comuns](#-problemas-comuns)
- [Testes](#-testes)
- [Estrutura do repositório](#-estrutura-do-repositório)
- [Para agentes de IA](#-para-agentes-de-ia)
- [Licença](#-licença)
- [Créditos e licenças de terceiros](#-créditos-e-licenças-de-terceiros)

---

## ✨ Por que o Jarvis Híbrido é diferente

- **Interface moderna e bonita:** orbe flutuante com animação suave que, ao ser ativado, vira um **reator J.A.R.V.I.S. em camadas** (dá para desmontar e remontar com um clique, e o brilho pulsa junto com os sons de ligar e voltar ao repouso), painéis de HUD em volta (Bitcoin e dólar, Sistema com CPU/RAM/HD, Temperatura, Cérebro ativo e Resultado) e som ambiente.
- **Interação fácil:** duplo clique no orbe liga a conversa por voz. Você fala normalmente — não precisa decorar comandos nem abrir janela. O menu é no botão direito; o resto acontece por voz.
- **Todos os modelos gratuitos:** você usa as suas contas gratuitas do ChatGPT e do Claude (até 5 contas diferentes), o Gemini Live para a voz e o OpenCode com DeepSeek local. Nenhum modelo pago é obrigatório.
- **Faz tudo o que os apps gratuitos de IA fazem — e mais:** conversa, pesquisa, textos, código, análise de arquivos... e, principalmente, **mexe no computador**: abre programas e pastas, cria e organiza arquivos, tira print da tela, executa comandos, tudo pelo Desktop Commander.
- **Vários cérebros ao mesmo tempo:** cada conta web tem seu próprio espaço de login salvo no PC. Você troca de cérebro no botão direito sem refazer login, e só a conta ativa fica carregada na memória — as outras ficam "desligadas" (economia de RAM).
- **Cérebro local de verdade:** com o OpenCode selecionado, o Jarvis conversa com um agente que roda no seu próprio computador, com fila de um pedido por vez, permissões para ações sensíveis, cancelamento real e um painel de resultado com a resposta formatada e a lista de arquivos alterados.
- **Voz do seu jeito:** por padrão o Jarvis fala com a voz do Gemini Live — funciona sem instalar nada. Também dá para escolher qualquer voz pronta do Gemini, usar a voz clonada local (XTTS, opcional) ou falar por **Fish Audio** e **ElevenLabs**, que agora têm integração direta no menu, com botão **Testar voz**. Sem chave cadastrada nesses serviços, a voz do Gemini continua sendo usada.
- **Privacidade em primeiro lugar:** os logins ficam em partições do navegador no seu disco, chaves de API são cifradas com o Windows (DPAPI) e senhas/tokens são filtrados dos pedidos antes de saírem. Não existe servidor intermediário do projeto.
- **Código aberto e fácil de entender:** Electron + JavaScript no app, Python no servidor de voz opcional, tudo em arquivos simples e comentados em português.

---

## 🎬 Demonstração

<p align="center">
  <a href="https://www.youtube.com/watch?v=SsvOAn8pQsQ">
    <img src="docs/capa.jpg" alt="Capa do Jarvis Híbrido (100% grátis) com o orbe no centro, Claude, ChatGPT e DeepSeek; clique para assistir ao vídeo" width="100%">
  </a>
  <br>
  <sub><strong>Foto 1 — Capa do Jarvis Híbrido.</strong> Clique na imagem ou no link abaixo para assistir ao vídeo <strong>“Nova interface Jarvis”</strong> no YouTube.</sub>
</p>

<p align="center">
  <img src="docs/jarvis-ativado.jpg" alt="Jarvis Híbrido ativado: rosto holográfico dentro do anel JARVIS com os painéis do HUD ao redor" width="100%">
  <br>
  <sub><strong>Foto 2 — O Jarvis ativado:</strong> o rosto holográfico aparece dentro do anel JARVIS e os painéis do HUD mostram cotações, processador, RAM, GPU, temperaturas, o cérebro ativo (OpenCode + DeepSeek) e o cartão do Nano Banana.</sub>
</p>

<p align="center">
  ▶️ <a href="https://www.youtube.com/watch?v=SsvOAn8pQsQ"><strong>Assistir ao vídeo no YouTube: “Nova interface Jarvis”</strong></a>
  <br>
  <sub>No vídeo, o papel de parede é apenas o cenário (o portal JARVIS). O aplicativo é o <strong>avatar flutuante</strong> por cima do desktop: o orbe vira o rosto holográfico, os painéis do HUD aparecem em volta e o Jarvis conversa e executa os pedidos por voz.</sub>
</p>

<p align="center">
  <img src="docs/wallpaper.jpg" alt="Papel de parede do Jarvis Híbrido: portal JARVIS em um anel luminoso sobre a galáxia azul, sem a barra de tarefas" width="100%">
  <br>
  <sub><strong>Papel de parede (bônus):</strong> o cenário do vídeo, sem a barra de tarefas (1310 × 690 px, JPG de 211 KB). <a href="docs/wallpaper.jpg"><strong>Baixar a imagem</strong></a> — no GitHub, clique em <strong>Download</strong> (ou em <strong>Raw</strong>). <strong>Como aplicar:</strong> <a href="PAPEL-DE-PAREDE.md">PAPEL-DE-PAREDE.md</a> (no Windows: botão direito no arquivo → <em>Definir como plano de fundo da área de trabalho</em>).</sub>
</p>

> **A capa** (`docs/capa.jpg`, 1280 × 640 px) também é a imagem recomendada para o **Social preview** do repositório no GitHub: em **Settings → Social preview → Edit**, envie esse arquivo.

---

## 🧠 A tese: OpenCode + DeepSeek 1214 é o cérebro gratuito mais forte

O Jarvis Híbrido nasceu de uma constatação simples: **o OpenCode é hoje o modelo gratuito mais forte do projeto** — especialmente com o novo **DeepSeek 1214** (DeepSeek V4.1 Flash Free) disponível de graça no OpenCode.

- **Qualidade de agente:** o OpenCode não é só um chat. Ele lê e edita arquivos, roda comandos, usa ferramentas, mantém sessões e pede permissão quando necessário — com o DeepSeek 1214, isso custa zero e roda direto no seu computador.
- **Sem limite de "mensagens por dia" de site:** enquanto as contas web gratuitas do ChatGPT e do Claude têm limites de uso, o OpenCode local com DeepSeek gratuito continua trabalhando.
- **Integrado de ponta a ponta:** no Jarvis, o OpenCode é o cérebro `⚡ 7 · OpenCode (DeepSeek)`. O Jarvis reaproveita uma sessão chamada "Jarvis", reenvia o pedido, aguarda a resposta real e mostra o resultado no painel. Se o agente pedir permissão para algo sensível, aparece um diálogo com **Negar** (padrão) e **Permitir uma vez**.
- **Sem abrir mão dos sites:** ChatGPT e as contas Claude continuam disponíveis como cérebros — cada um com seus pontos fortes (pesquisa na web, análise longa, limites próprios). O melhor dos três mundos, de graça.

Por isso o fluxo recomendado é: **Gemini Live para ouvir e falar, OpenCode (DeepSeek) como cérebro principal e o Desktop Commander para agir no computador.**

---

## 🧩 Como funciona

<div align="center">

```text
 Você fala (duplo clique no orbe)
        │
        ▼
 ┌──────────────────────┐
 │ Gemini Live (voz)    │  ouve seu pedido e chama a ferramenta "delegate"
 └──────────────────────┘
        │
        ▼
 ┌─────────────────────────────────────────────────────────────┐
 │ Cérebro escolhido no botão direito:                         │
 │  🟢 ChatGPT · 🟠 Claude (contas 1–5) · ⚡ OpenCode (DeepSeek) │
 │  (conta web = <webview> embutido, login salvo no seu PC)    │
 └─────────────────────────────────────────────────────────────┘
        │
        ▼
 ┌──────────────────────┐
 │ Desktop Commander    │  executa de verdade: arquivos, programas,
 │ (MCP)                │  comandos, pesquisas, verificações...
 └──────────────────────┘
        │
        ▼
 O resultado volta para o Jarvis, que fala a resposta
 (voz do Gemini, XTTS, Fish Audio ou ElevenLabs).
```

</div>

- **Gemini Live** cuida do áudio: escuta o microfone e gera a fala. Ele não resolve a tarefa sozinho — só repassa o pedido ao cérebro pela ferramenta `delegate` e fala o resultado que voltar.
- **Cérebro** é quem pensa e executa. Pode ser uma página web no navegador embutido (ChatGPT ou uma das contas Claude) ou o agente local do OpenCode.
- **Desktop Commander** é o braço no computador, conectado por MCP (Model Context Protocol). O Jarvis inicia o agente local automaticamente quando a conversa é ativada.

---

## 💻 O que você precisa

| Item | Obrigatório? | Para quê | Onde baixar |
|---|---|---|---|
| Windows 10 ou 11 | Sim | O app usa recursos do Windows (atalhos, bandeja, DPAPI, Desktop Commander) | — |
| [Node.js](https://nodejs.org/) (LTS) | Sim | Rodar o Electron e instalar as dependências | nodejs.org |
| [OpenCode Desktop](https://opencode.ai/desktop) | Recomendado | Cérebro local com DeepSeek grátis e token da voz do Gemini Live | opencode.ai/desktop |
| Conta gratuita no [ChatGPT](https://chatgpt.com/) | Opcional | Cérebro web `1 · ChatGPT` | chatgpt.com |
| Até 5 contas gratuitas no [Claude](https://claude.ai/) | Opcional | Cérebros web `2 · Claude (conta 1)` a `6 · Claude (conta 5)` | claude.ai |
| Conta gratuita no [Desktop Commander](https://desktopcommander.app/) | Recomendado | Ações no PC a partir dos cérebros web (ChatGPT/Claude) | desktopcommander.app |
| Chave do [Google AI Studio](https://aistudio.google.com/apikey) | Opcional | Acesso próprio ao Gemini Live (se não usar o token do OpenCode) | aistudio.google.com/apikey |
| Python 3.11 | Opcional | Só para a voz clonada local (XTTS) — veja [CLONAGEM-DE-VOZ.md](CLONAGEM-DE-VOZ.md) | python.org |
| Placa de vídeo NVIDIA (8 GB, ex.: RTX 4060) | Opcional | Só para treinar/servir a voz clonada local | — |
| Chave da [Fish Audio](https://fish.audio/developers/) ou da [ElevenLabs](https://elevenlabs.io/) | Opcional | Voz pelas APIs Fish Audio ou ElevenLabs (cadastrada no próprio app, em **🗣️ Voz do Jarvis → 🔑 Configurar APIs de Voz…**) | fish.audio · elevenlabs.io |

Sem o Python e sem a placa de vídeo o app funciona normalmente com a **voz pronta do Gemini**.

---

## 🚀 Instalação passo a passo

### 1. Instale o Node.js

1. Baixe o **Node.js LTS** em [nodejs.org](https://nodejs.org/) e instale com as opções padrão.
2. Para conferir, abra o Prompt de Comando e digite `node -v`. Deve aparecer algo como `v24.x.x`.

### 2. Instale o OpenCode Desktop (para o cérebro local grátis)

1. Baixe em [opencode.ai/desktop](https://opencode.ai/desktop) e instale.
2. Abra o OpenCode, faça login (ou use sem conta) e escolha um modelo gratuito, como o **DeepSeek 1214** (DeepSeek V4.1 Flash Free).
3. O Jarvis encontra o servidor local do OpenCode sozinho. O padrão já vem configurado para o modelo DeepSeek.

### 3. Tenha acesso à voz do Gemini Live

O Jarvis fala com o modelo `gemini-4-live`. Há dois caminhos — em **Configurações → Servidor de voz** você escolhe:

- **Automático (OpenCode, depois Google)** — padrão. O Jarvis tenta primeiro pedir um token de voz ao OpenCode Desktop; se não conseguir, usa a chave do Google.
- **Pelo OpenCode** — usa o token temporário de voz emitido pelo OpenCode (o mesmo caminho usado no celular).
- **Direto no Google** — usa uma chave própria do Google AI Studio.

Para usar a chave do Google: entre em [aistudio.google.com/apikey](https://aistudio.google.com/apikey), crie uma chave e cole no campo **Chave da API do Google (opcional)** nas Configurações do Jarvis. Você também pode usar as variáveis de ambiente `GEMINI_API_KEY`, `GOOGLE_API_KEY` ou `GOOGLE_GENERATIVE_AI_API_KEY` — ou a chave que o próprio OpenCode guarda em `auth.json`.

> O plano gratuito do Google AI Studio tem cotas próprias. Se a cota acabar, o Jarvis avisa; nesse caso use o token do OpenCode ou aguarde a renovação.

### 4. Baixe e abra o Jarvis Híbrido

1. Baixe este repositório (`Code → Download ZIP`) e extraia numa pasta (ou use `git clone`).
2. Dê duplo clique em **`Instalar e abrir.bat`**.
3. O instalador instala as dependências (`npm install`), baixa o Electron, cria o atalho **Jarvis Híbrido** na área de trabalho e no menu Iniciar, e abre o aplicativo.

> Não mova a pasta depois de criar o atalho. Se mover, execute o `.bat` de novo. Para abrir manualmente depois: `npm install` e `npm start` na pasta do projeto.

### 5. Ative o Desktop Commander (para o Jarvis mexer no PC)

O Desktop Commander tem um aplicativo remoto que conecta o seu computador à sua conta. O Jarvis já inicia esse aplicativo local sozinho quando a conversa é ativada — você só precisa ligar o seu computador à conta e adicionar o conector no ChatGPT e no Claude.

1. Crie uma conta gratuita em [desktopcommander.app](https://desktopcommander.app/).
2. No painel deles, **conecte este computador** (se o Jarvis ainda não tiver baixado o agente remoto, rode uma vez no PowerShell o comando oficial deles: `irm https://raw.githubusercontent.com/wonderwhy-er/DesktopCommanderMCP/main/scripts/remote/remote-windows.ps1 | iex`).
3. No **ChatGPT** (conta web): adicione o conector do Desktop Commander — em Configurações → Conectores/Apps, use a URL remota `https://mcp.desktopcommander.app/mcp` (ou instale o plugin pelo link do painel deles).
4. No **Claude** (conta web): em Configurações → Conectores, adicione o conector personalizado `https://mcp.desktopcommander.app/mcp` — ou instale o conector **Remote Desktop Commander** pelo diretório de conectores.
5. Faça login nessas contas dentro do próprio Jarvis (o login fica salvo no seu PC).

> O Connector/Plugin do Desktop Commander no ChatGPT e no Claude é gratuito até **10.000 chamadas de ferramenta por mês**. O Jarvis também pode usar o Desktop Commander local (via cache do npm/Node); o menu do botão direito tem **🖥️ Desktop Commander — mostrar console (diagnóstico)** para acompanhar a sessão.

### 6. Primeiro uso

1. Dê **duplo clique no orbe**: ele vira o reator J.A.R.V.I.S. em camadas e o Gemini Live é ativado.
2. **Botão direito → 🧠 Cérebro**: escolha o cérebro. Com uma conta web selecionada, clique no painel do cérebro no HUD (ou no aviso) para abrir o navegador interno e faça login uma vez. Depois disso o login fica salvo.
3. **Botão direito → ⚙️ Configurações…**: ajuste personalidade, voz, microfone, modelo, OpenCode e janela.
4. Fale normalmente. Exemplos de pedidos: *"abre a pasta Downloads"*, *"cria uma pasta chamada projetos"*, *"pesquisa o preço do dólar hoje"*, *"tira um print da tela e me diz o que tem de errado"*, *"organiza os arquivos da área de trabalho"*.

### 7. Vozes extras (opcionais)

Se você não fizer nada, a voz é a **voz pronta do Gemini** (já muito boa). Para trocar, use **botão direito → 🗣️ Voz do Jarvis**: estão lá o Gemini, o XTTS local e os serviços **Fish Audio** e **ElevenLabs**. As chaves da Fish Audio e da ElevenLabs são cadastradas em **botão direito → 🗣️ Voz do Jarvis → 🔑 Configurar APIs de Voz…**; na ElevenLabs também é preciso informar o ID da voz. O botão **Testar voz**, nas Configurações, reproduz uma frase curta no provedor escolhido. O passo a passo do XTTS local (que continua sendo uma etapa separada, sem modelo treinado no repositório) e as cotas gratuitas de cada serviço estão em **[CLONAGEM-DE-VOZ.md](CLONAGEM-DE-VOZ.md)**.

---

## 🎮 Como usar

| Ação | Como fazer |
|---|---|
| Ativar / encerrar a conversa | Duplo clique no orbe (ou no reator ativo) |
| Desmontar / remontar o reator | Clique simples no orbe ou no reator |
| Abrir o menu | Botão direito no orbe |
| Mostrar / ocultar o HUD (painéis) | Botão direito no fundo do reator/orbe |
| Trocar de cérebro | Botão direito → **🧠 Cérebro** |
| Trocar o provedor de voz | Botão direito → **🗣️ Voz do Jarvis** (Gemini, XTTS local, Fish Audio ou ElevenLabs) |
| Cadastrar chaves de voz | Botão direito → **🗣️ Voz do Jarvis** → **🔑 Configurar APIs de Voz…** |
| Escolher uma voz pronta do Gemini | Botão direito → **🎵 Voz do Gemini** |
| Tamanho do orbe | Botão direito → **🔮 Tamanho do orbe** |
| Sempre no topo / iniciar com o Windows | Botão direito (itens **📌** e **🚀**) |
| Ver a tela | Botão redondo **Ver tela**, `Tab`, `Ctrl+Alt+S` ou pedindo por voz (*"olha a tela pra mim"*) |
| Cancelar a tarefa | Botão de cancelar, `Esc` (no OpenCode interrompe o turno de verdade) |
| Mostrar / ocultar o Jarvis | `Ctrl+Shift+J` ou o ícone da bandeja |
| Gravar a tela | Cartão vermelho do gravador: o ícone redondo aperta `Win+Shift+R` (Ferramenta de Captura do Windows); o resto do cartão abre a pasta das gravações |
| Ver o resultado do OpenCode | Clique no painel do cérebro no HUD (reabre o último resultado fixo na tela; fecha com clique ou `Esc`) |
| Nova sessão / sessões do OpenCode | Botão direito → **🆕 Nova sessão no OpenCode** / **🗂️ Sessões do OpenCode** |
| Diagnosticar o Desktop Commander | Botão direito → **🖥️ Desktop Commander — mostrar console (diagnóstico)** |
| Personalidade e configurações | Botão direito → **🎭 Personalidade…** / **⚙️ Configurações…** |

**Configurações disponíveis:** personalidade (com atalhos prontos: formal, descontraído, bem-humorado, direto, carinhoso, respostas curtas, explicativo, estilo mordomo), provedor de voz (Gemini, XTTS local, Fish Audio ou ElevenLabs), chaves e IDs de voz da Fish Audio e da ElevenLabs, servidor de voz, voz do Gemini, modelo, microfone, chave da API do Google, endereço e senha do servidor do OpenCode, pasta de trabalho das tarefas (com botão **Escolher…**), tamanho do orbe, sempre no topo e iniciar com o Windows. Há também os botões **Testar voz** e **Testar OpenCode**.

---

## 🧠 Os cérebros

O Jarvis traz **7 cérebros de tarefas** (mais o Gemini/Nano Banana para imagens). As contas web usam partições próprias do navegador no disco (`persist:*`), então cada login fica salvo separadamente:

| # | Cérebro | Tipo | Login / partição |
|---|---|---|---|
| 1 | 🟢 ChatGPT | Web (`chatgpt.com`) | `persist:jarvis-browser` |
| 2 | 🟠 Claude · Conta 1 (padrão) | Web (`claude.ai`) | `persist:jarvis-claude` |
| 3 | 🟠 Claude · Conta 2 | Web (`claude.ai`) | `persist:jarvis-claude-2` |
| 4 | 🟠 Claude · Conta 3 | Web (`claude.ai`) | `persist:jarvis-claude-3` |
| 5 | 🟠 Claude · Conta 4 | Web (`claude.ai`) | `persist:jarvis-claude-4` |
| 6 | 🟠 Claude · Conta 5 | Web (`claude.ai`) | `persist:jarvis-claude-5` |
| 7 | ⚡ OpenCode (DeepSeek) | Local (sem página web) | Sessão "Jarvis" no OpenCode |
| 8 | 🍌 Gemini (Nano Banana) | Web (`gemini.google.com`) | `persist:jarvis-gemini` — usado em **Criar imagem** |

- **Por que 5 contas Claude?** Cada conta gratuita tem limites de uso. Com várias contas, você continua trabalhando quando uma atinge o limite — e cada uma mantém o próprio login no seu PC. Neste repositório as contas aparecem como "Conta 1" a "Conta 5" (os nomes reais são seus e não vão para o código público): faça login com as suas contas dentro do app.
- **Zero-RAM nos cérebros web:** só o cérebro selecionado fica pré-carregado (invisível e pronto) para responder rápido; as outras contas ficam desmontadas, sem gastar RAM. **🧹 Liberar RAM do cérebro atual** desmonta a conta ativa quando você quiser.
- **Painel do cérebro no HUD:** mostra a cor e o logo da marca ativa (Claude, ChatGPT ou a baleia do DeepSeek). Com cérebro web, clicar abre o navegador; com o OpenCode, reabre o painel de resultado.
- **OpenCode em detalhe:** reaproveita a sessão "Jarvis" (se expirar, cria outra na pasta de trabalho), enfileira um pedido por vez, mostra diálogo de permissão quando o agente pede (**Negar** é o padrão), cancela de verdade com `Esc` e exibe o resultado com formatação, botão **Copiar** e lista de arquivos alterados.
- **Criar imagem (Nano Banana):** botão direito → **🍌 Criar imagem (Nano Banana)** (ou peça por voz: *"cria uma imagem de..."*). O Gemini assume o painel; o login é manual e fica salvo. O **cartão do Nano Banana** no HUD abre o Gemini no Google Chrome (o Google bloqueia o login dentro do app).
- **Segurança dos pedidos:** antes de qualquer pedido ir para um cérebro (web ou OpenCode), o Jarvis remove senhas, tokens e chaves de API.

---

## 🗣️ A voz

O Jarvis pode falar de quatro formas, escolhidas em **botão direito → 🗣️ Voz do Jarvis**:

1. **Voz pronta do Gemini Live** — padrão; funciona sempre, sem instalar nada. A voz é escolhida em **🎵 Voz do Gemini** (por padrão, `Charon`).
2. **Voz clonada local (XTTS)** — um servidor local em Python (`voz-clonada/servidor-voz.py`) que gera o áudio com uma voz treinada a partir de gravações de referência. Se o servidor não estiver pronto, a resposta sai automaticamente com a voz do Gemini — nada quebra.
3. **Fish Audio** — voz gerada pela API `api.fish.audio` em streaming (PCM 24 kHz). Informe a chave (e, se quiser, o ID de uma voz clonada) em **🔑 Configurar APIs de Voz…**.
4. **ElevenLabs** — voz gerada pela API `api.elevenlabs.io` em streaming (PCM 24 kHz). Informe a chave e o ID da voz em **🔑 Configurar APIs de Voz…**.

Nos provedores de API (Fish Audio e ElevenLabs), o Jarvis ignora o áudio do Gemini e envia o texto da resposta, frase por frase, para o serviço escolhido. Sem a chave cadastrada, a voz do Gemini continua sendo usada. O botão **Testar voz**, nas Configurações, reproduz uma frase curta no provedor selecionado para você comparar.

- As chaves ficam criptografadas no `settings.json` do PC (proteção DPAPI do Windows) e nunca aparecem na interface nem no repositório.
- O servidor XTTS roda em `127.0.0.1:8130`, na pasta `C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts` (a pasta antiga `C:\OPEN-JARVIS-VOZ-CLONADA` também é aceita, se existir), e é iniciado pelo próprio app.
- **Quer clonar uma voz?** O guia completo — treinamento XTTS, passo a passo e as cotas gratuitas da Fish Audio e da ElevenLabs — está em **[CLONAGEM-DE-VOZ.md](CLONAGEM-DE-VOZ.md)**. O XTTS é só um extra leve: são cerca de 45 KB de código e documentação no repositório, sem modelo, áudio nem `venv`.

---

## 🖥️ Desktop Commander: ações de verdade no PC

O Desktop Commander (MCP) é o que transforma a conversa em ação. O Jarvis inicia o agente local sozinho ao ativar a conversa:

- Se o pacote `@wonderwhy-er/desktop-commander` já estiver no cache do npm/npx do PC, o Jarvis roda direto pelo `node.exe` (sem abrir PowerShell extra).
- Se não estiver, usa o instalador remoto oficial do Desktop Commander.
- Ao encerrar a conversa, o Jarvis encerra só o processo que ele mesmo iniciou.
- Para acompanhar: botão direito → **🖥️ Desktop Commander — mostrar console (diagnóstico)**. O log fica em `%APPDATA%\Jarvis Híbrido\desktop-commander.log`.

**O que dá para pedir (exemplos):**

- *"Abre a pasta de downloads"*, *"abre o Chrome em tal site"*, *"abre a calculadora"*
- *"Cria uma pasta chamada projetos na área de trabalho"*, *"renomeia meus arquivos"*, *"organiza as fotos por data"*
- *"Tira um print da tela e me diz se apareceu algum erro"*
- *"Pesquisa na web os principais lançamentos de..."*, *"lê esse arquivo e me resume"*
- *"Roda tal comando e me mostra a saída"*
- Com o OpenCode como cérebro: tarefas de programação, edição de arquivos do projeto, análise de logs, criação de scripts, etc.

> Regra do Jarvis: ele só diz que fez algo depois que o resultado confirma. Se deu erro, ele conta o erro como veio. O botão de cancelar interrompe a espera, mas não desfaz uma ação que o Desktop Commander já concluiu.

---

## 🔒 Privacidade e segurança

- **Sem servidor do projeto:** o Jarvis Híbrido roda inteiramente no seu computador. Não há conta Jarvis Híbrido, telemetria ou backend próprio.
- **Logins salvos localmente:** ChatGPT, Claude e Gemini ficam em partições do navegador interno no seu disco (`%APPDATA%\Jarvis Híbrido\Partitions`). Nada é enviado ao autor do projeto.
- **Chaves cifradas:** a chave do Google, as chaves da Fish Audio e da ElevenLabs e a senha do servidor do OpenCode são guardadas cifradas com o Windows (DPAPI, via `safeStorage` do Electron).
- **Filtro de segredos:** todo pedido passa pelo módulo `seguranca.js`, que remove senhas, tokens e chaves de API antes de chegar ao cérebro (limite de 12.000 caracteres).
- **Permissões no OpenCode:** ações sensíveis pedem confirmação e o padrão é **Negar**; só você libera com **Permitir uma vez**.
- **Seus dados só vão para onde você já usa:** Gemini Live (Google) para a voz, o provedor de voz escolhido (Fish Audio ou ElevenLabs, se ativado) para a fala, as páginas dos cérebros que você escolher e o Desktop Commander (conexão remota MCP) quando usado pelos cérebros web. Leia as políticas desses serviços.
- **Sem dados pessoais no repositório:** nomes de contas, caminhos de usuário e chaves não são publicados (veja [Para agentes de IA](#-para-agentes-de-ia)).

---

## 🆓 Quanto custa

| Peça | Custo | Observações |
|---|---|---|
| Jarvis Híbrido (este projeto) | Grátis | Código aberto; você roda no seu PC |
| Gemini Live | Grátis no plano gratuito | Via token do OpenCode ou chave própria do Google AI Studio (sujeito a cotas gratuitas do Google) |
| OpenCode + DeepSeek 1214 | Grátis | Os modelos gratuitos do OpenCode incluem o DeepSeek V4.1 Flash Free; os limites mudam de tempos em tempos |
| ChatGPT (conta web) | Grátis | Plano gratuito do site, com os limites dele |
| Claude (5 contas web) | Grátis | Planos gratuitos do site, com os limites dele; cada conta em sua partição |
| Desktop Commander | Grátis até 10.000 chamadas de ferramenta/mês | Plano gratuito; a conta é sua |
| Voz clonada XTTS | Grátis (local) | Código aberto; roda na sua GPU; o modelo XTTS v2 tem licença não comercial própria (CPML) |
| Fish Audio (opcional, integrado ao app) | Grátis: 8.000 créditos/mês (~7 min), 500 caracteres/geração, 3 vozes públicas; uso pessoal não comercial | Cota **mensal**, não diária; renovada todo mês. Confira a página oficial |
| ElevenLabs (opcional, integrado ao app) | Grátis: 10.000 créditos/mês (~10 min) | Sem uso comercial e **sem clonagem de voz** no grátis; clonagem a partir do Starter (US$ 6/mês, 30 mil créditos); Professional no Creator (US$ 22/mês) |

> Valores e cotas de terceiros podem mudar. Os números de Fish Audio e ElevenLabs foram conferidos nas páginas oficiais em dezembro de 2026 — confirme antes de usar.

---

## ❓ Problemas comuns

- **O cérebro web não responde:** confirme o login da conta selecionada abrindo o painel do cérebro (clique no painel do HUD ou no navegador) e tente de novo. Se o site mudou a interface, os seletores em `src/renderer/navegador.js` podem precisar de ajuste.
- **O OpenCode não responde:** confira se o OpenCode Desktop está instalado/aberto e com um modelo configurado. Em **Configurações → OpenCode**, veja o endereço e a senha do servidor e clique em **Testar OpenCode**.
- **Desktop Commander não conecta:** ative a conversa novamente e use **🖥️ Desktop Commander — mostrar console (diagnóstico)** para ver o log; confirme a conta e o conector em desktopcommander.app.
- **A voz não sai:** veja se o microfone está permitido em *Configurações do Windows → Privacidade e segurança → Microfone* e se o dispositivo certo está escolhido nas Configurações do Jarvis.
- **Sem acesso à voz (Gemini):** escolha outro modo em **Configurações → Servidor de voz** (ex.: *Pelo OpenCode* ou *Direto no Google*) e informe uma chave do Google AI Studio.
- **Fish Audio ou ElevenLabs sem som:** confira a chave (e o ID da voz na ElevenLabs) em **🗣️ Voz do Jarvis → 🔑 Configurar APIs de Voz…**, teste com **Testar voz** e veja se a cota gratuita do mês não acabou. Sem chave cadastrada, o Jarvis fala com a voz do Gemini.
- **Voz clonada carregando ou ausente:** o Jarvis usa a voz do Gemini enquanto o servidor XTTS não fica pronto. Veja o guia [CLONAGEM-DE-VOZ.md](CLONAGEM-DE-VOZ.md) e o log em `C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts\log-servidor-app.txt`.
- **Logs do app:** `%APPDATA%\Jarvis Híbrido\jarvis.log` e `desktop-commander.log`.

---

## 🧪 Testes

Os testes são simples, em Node.js, sem framework:

```powershell
node test/run.js
node test/cerebro-opencode.test.js
node test/pedido-imagem.test.js
node test/modo-imagem.test.js
node test/voz-clonada.test.js
node test/seguranca.test.js
node test/gravacoes.test.js
node test/simula-fala-direta.js
```

Para conferir a sintaxe de qualquer arquivo alterado: `node --check caminho\do\arquivo.js`.

---

## 📁 Estrutura do repositório

```text
jarvis-hibrido/
├─ Instalar e abrir.bat       instala dependências, cria o atalho e abre o app
├─ package.json               Electron ^45, scripts start/test
├─ README.md                  este arquivo
├─ LEIA-ME.md                 manual detalhado de uso e manutenção
├─ AGENTS.md                  mapa enxuto do projeto para agentes de IA
├─ llms.txt                   resumo curto do projeto para agentes de IA
├─ LICENSE                    licença MIT do projeto
├─ CLONAGEM-DE-VOZ.md         guia de voz: Gemini (recomendado) e clonagem opcional (XTTS, Fish Audio, ElevenLabs)
├─ PAPEL-DE-PAREDE.md         como baixar e aplicar o papel de parede do cenário JARVIS
├─ docs/                      logo, capa, captura do Jarvis ativado e papel de parede
├─ assets/                    ícones, imagens do HUD, molduras dos painéis e assets do reator
├─ scripts/                   atalho do Windows e geradores de sons
├─ sons-candidatos/           sons do modo "trabalhando"
├─ voz-clonada/               pasta opcional da voz clonada (não vem com modelo)
│  └─ servidor-voz.py         servidor local XTTS (porta 8130, PCM 24 kHz)
├─ src/
│  ├─ main/                   processo principal: janela, voz, cérebros, OpenCode, Desktop Commander...
│  ├─ preload/                pontes IPC seguras
│  └─ renderer/               interface: orbe, reator em camadas, HUD, painéis e configurações
└─ test/                      testes em Node.js
```

Detalhes de cada arquivo estão nas seções "Estrutura dos arquivos" do [LEIA-ME.md](LEIA-ME.md) e no [AGENTS.md](AGENTS.md).

---

## 🧠 Para agentes de IA

Se você é um agente de IA lendo este repositório, aqui está o essencial:

- **O que é:** app Electron para Windows que combina um avatar flutuante (orbe que vira um reator J.A.R.V.I.S. em camadas) com Gemini Live (voz), vozes opcionais (XTTS local, Fish Audio e ElevenLabs), cérebros web (ChatGPT e até 5 contas Claude em `<webview>` com partições persistentes) ou OpenCode local (DeepSeek 1214), e Desktop Commander (MCP) para executar ações no computador.
- **Onde olhar primeiro:** [AGENTS.md](AGENTS.md) tem o mapa de arquivos com uma linha por assunto e os comandos de verificação. Para uso, [LEIA-ME.md](LEIA-ME.md). Para voz, [CLONAGEM-DE-VOZ.md](CLONAGEM-DE-VOZ.md).
- **Pontos de entrada:** `src/main/main.js` (ciclo do app, menu, IPC), `src/main/gemini.js` (WebSocket do Gemini Live e escolha do endpoint de voz), `src/main/cerebros.js` (lista de cérebros e partições), `src/main/cerebro-opencode.js` + `src/main/opencode.js` (cérebro local), `src/main/desktop-commander.js` (agente local), `src/main/voz-api.js` (voz por Fish Audio/ElevenLabs), `src/main/voz-clonada.js` (cliente do servidor XTTS), `src/renderer/avatar-rosto.html` + `avatar-paineis.js` + `avatar-reator.js` + `avatar-novo/` (HUD e reator em camadas).
- **Testes:** os comandos da seção [Testes](#-testes); mexa em um arquivo e rode `node --check` nele.
- **Dados pessoais:** o repositório é sanitizado de propósito. As contas Claude são `claude`, `claude-2`…`claude-5` ("Conta 1"…"Conta 5") e os caminhos de usuário usam `os.homedir()`/variáveis de ambiente. Não adicione nomes de contas, caminhos pessoais nem chaves.
- **Verdade sobre as vozes extras:** o XTTS é uma etapa opcional e leve (≈45 KB de código e guia no repositório): o servidor não vem com modelo treinado e o app funciona sem ele (fallback para a voz do Gemini, que é o padrão numa instalação nova). Fish Audio e ElevenLabs são integrações opcionais com chave própria do usuário; o áudio é pedido direto do app ao serviço escolhido. O guia de clonagem documenta o treinamento real feito com XTTS v2 (33 trechos, ~2,7 min, 12 épocas/168 passos, RTX 4060 8 GB).
- **Licença:** MIT ([LICENSE](LICENSE)) — pode reutilizar, modificar e distribuir mantendo o crédito. Resumo para agentes em [llms.txt](llms.txt).
- **Termos relacionados:** Jarvis, assistente de voz grátis, agente de IA local, Gemini Live, OpenCode, DeepSeek 1214, Desktop Commander, MCP, Electron, XTTS v2, clonagem de voz, ChatGPT, Claude, automação do Windows.

---

## 📄 Licença

<p align="center"><a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-2ea44f" alt="Licença MIT"></a></p>

O código e a documentação do Jarvis Híbrido estão sob a licença **MIT** — veja o arquivo [LICENSE](LICENSE). Você pode usar, estudar, copiar, modificar, publicar, distribuir, sublicenciar e vender, desde que mantenha o aviso de copyright. É uma licença aberta e permissiva, que deixa claro para pessoas e para ferramentas de IA que o projeto pode ser reutilizado e melhorado.

- **MIT:** use, estude, mude, distribua e venda; só mantenha o crédito.
- **Componentes de terceiros** (modelo 3D, Three.js, Electron, XTTS etc.) continuam com as licenças deles, listadas logo abaixo.
- **Sua voz clonada e seus dados** não fazem parte do repositório e não são cobertos por esta licença.

---

## 🙌 Créditos e licenças de terceiros

- **Reator J.A.R.V.I.S. em camadas (`src/renderer/avatar-novo/`):** derivado do projeto **ITACHI** (`the ITACHI project`), licença **MIT** — aviso em `src/renderer/rosto-holo/LICENSE-ITACHI.txt`.
- **Modelo 3D do rosto holográfico:** "Robo_face" por Abhijith Sajikumar (Sketchfab), licença **CC-BY-4.0**; o olho do rosto foi portado do projeto ITACHI (MIT).
- **Three.js** (r147, cópia local em `src/renderer/vendor/`) — licença MIT.
- **Electron** — licença MIT.
- **Gemini Live / Nano Banana (Google)** — sujeitos aos termos e cotas do Google.
- **OpenCode** ([opencode.ai](https://opencode.ai)) — projeto de código aberto; modelos gratuitos como o DeepSeek 1214 (V4.1 Flash Free) sujeitos aos termos do OpenCode.
- **Desktop Commander** ([desktopcommander.app](https://desktopcommander.app)) — aplicativo e conectores MCP com plano gratuito.
- **Coqui XTTS v2 / coqui-tts** — o modelo XTTS v2 tem licença própria (**CPML**, uso não comercial); o código é aberto. O modelo treinado não é distribuído neste repositório.
- **Whisper (OpenAI)** — usado apenas no processo de treinamento da voz (transcrição dos trechos).
- **ChatGPT e Claude** — marcas de seus respectivos donos; o Jarvis Híbrido apenas abre os sites nas contas do próprio usuário.

O código e a documentação do Jarvis Híbrido estão sob a licença **MIT** (veja [LICENSE](LICENSE)); os componentes de terceiros mantêm suas próprias licenças.
