# Clonagem de voz no Jarvis Híbrido

> Guia separado do [README.md](README.md): aqui está tudo sobre a voz do Jarvis — a voz pronta do **Gemini Live** (recomendada), o caminho de **clonagem e treinamento local com XTTS v2** que foi feito de verdade neste projeto, o passo a passo até o resultado e as alternativas mais simples (**Fish Audio** e **ElevenLabs**), com as cotas gratuitas corretas.

---

## 1. O caminho mais simples: só o Gemini Live

Você **não precisa clonar voz nenhuma** para usar o Jarvis Híbrido. A voz pronta do **Gemini Live** já é muito boa: funciona em qualquer PC compatível com o app, sem Python, sem placa de vídeo dedicada e sem treinar nada.

- Por padrão, o Jarvis usa a voz do Gemini (`gemini-4-live`) para falar. Se o servidor local de voz clonada não estiver disponível, ele cai nessa voz automaticamente — nada quebra.
- Dá para escolher entre várias vozes prontas do Gemini: botão direito no orbe → **🎵 Voz do Gemini** (o padrão é `Charon`).
- Para forçar a voz pronta do Gemini: botão direito → **🗣️ Voz do Jarvis** → **Voz pronta do Gemini**.
- A voz do Gemini também é usada se o servidor XTTS ainda estiver carregando ou se a cota gratuita da API acabar.

**Resumo:** se o seu objetivo é só conversar com o Jarvis e ele executar tarefas, fique com o Gemini Live. Clone uma voz apenas se quiser um timbre específico (a sua voz ou a de outro locutor autorizado).

---

## 2. O que foi usado neste projeto (caminho real, XTTS v2)

O Jarvis suporta uma **voz clonada local** gerada pelo servidor `servidor-voz.py` (cópia sanitizada em [`voz-clonada/servidor-voz.py`](voz-clonada/servidor-voz.py)). O caso real documentado em **11/12/2026** foi:

| Item | O que foi usado |
|---|---|
| Modelo | **XTTS v2** (fork `idiap` do Coqui TTS) com **fine-tune** do modelo |
| Ambiente | Python **3.11.9** em `venv`; `coqui-tts==0.28.0`; `coqui-tts-trainer==0.4.0`; `torch==2.6.0+cu124`; `transformers==4.57.6`; `numpy==2.4.6`; `librosa==0.11.0`; `soundfile==0.14.0` |
| Placa de vídeo | **NVIDIA RTX 4060 Laptop, 8 GB** (o Jarvis ficou fechado durante o treino) |
| Áudio de referência | 7 arquivos MP3 (`jarvis_nova_01.mp3` a `jarvis_nova_07.mp3`) na pasta `referencia\novas`, cortados em **33 trechos** (~**2,7 minutos** no total) |
| Transcrição | **Whisper**; números escritos por extenso (ex.: "quinze por cento") porque o treino aprende melhor assim |
| Treinamento | **12 épocas = 168 passos**, com pontos de salvamento (checkpoints) ao longo do caminho; levou cerca de **15 minutos** |
| Teste | 5 frases geradas em 3 versões embaralhadas (voz antiga, passo 120, passo 168) — **o passo 168 foi o escolhido** às cegas |
| Resultado | Modelo treinado copiado para `voz-xtts\modelo-treinado\modelo_passo168.pth` (reserva no passo 120); servidor na porta `8130`; teste ao vivo aprovado. O modelo carrega em ~22 s quando o Jarvis é ativado |

> **Aviso de honestidade:** os scripts originais do treino (`treinar-xtts.py`, `preparar-dataset.py` etc.) e a pasta `treino` foram removidos na limpeza de 15/12/2026 e **não estão neste repositório**. O passo a passo abaixo reconstrói o que foi feito a partir do relatório da época e do ambiente que ficou instalado; os hiperparâmetros exatos do treino não foram preservados. O pacote `coqui-tts` instalado traz uma base de referência em `TTS/demos/xtts_ft_demo/utils/gpt_train.py`.

---

## 3. Separando as coisas: modo Gemini × voz clonada

- O **Gemini Live** continua sendo quem ouve o microfone e entende a conversa. Quando o provedor selecionado é XTTS, Fish Audio ou ElevenLabs, o Jarvis ignora o áudio do Gemini e envia o **texto** da resposta ao provedor escolhido, frase por frase, em streaming.
- O servidor XTTS é iniciado sozinho pelo app (`src/main/voz-clonada.js`) quando a voz clonada está ligada. Ele procura:
  - `C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts\venv\Scripts\python.exe`
  - `C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts\servidor-voz.py`
- Endereços do servidor (só `127.0.0.1`, porta `8130` por padrão):
  - `GET /saude` → `{"pronto": true}` quando o modelo terminou de carregar
  - `POST /falar` → devolve um WAV completo
  - `POST /falar-stream` → devolve PCM 16 bits, 24 kHz, mono, frase por frase
- Variáveis aceitas: `VOZ_RAIZ` (pasta base; padrão `C:\JARVIS-HIBRIDO-VOZ-CLONADA`) e `VOZ_PORTA` (padrão `8130`).
- Quem já usava a pasta antiga `C:\OPEN-JARVIS-VOZ-CLONADA` não precisa mover nada: o app e o servidor procuram primeiro a pasta nova e usam a antiga como reserva.
- Se o servidor não existir, não iniciar ou demorar além da conta, a resposta sai com a **voz do Gemini**. O log fica em `C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts\log-servidor-app.txt`.
- Para trocar: botão direito → **🗣️ Voz do Jarvis** → Gemini, XTTS local, Fish Audio ou ElevenLabs. Numa instalação nova o padrão continua sendo a **voz pronta do Gemini**.
- Para cadastrar as APIs: botão direito → **🗣️ Voz do Jarvis → 🔑 Configurar APIs de Voz…**. As chaves Fish Audio e ElevenLabs são guardadas localmente com proteção DPAPI do Windows. O ID Fish é opcional; o ID ElevenLabs é obrigatório.
- Na janela de Configurações, **Testar voz** gera e reproduz a mesma frase curta no provedor selecionado. Assim você pode alternar entre Fish e ElevenLabs e comparar a naturalidade e a fluidez.
- A integração usa PCM mono a 24 kHz, o mesmo formato que o reprodutor do orbe já consome. Fish Audio usa o modelo `s2.1-pro-free`; ElevenLabs usa `eleven_multilingual_v2`.

### Estrutura de pastas esperada pelo servidor

```text
C:\JARVIS-HIBRIDO-VOZ-CLONADA\
├─ referencia\novas\
│  └─ jarvis_nova_01.mp3 ... jarvis_nova_07.mp3   (gravações de referência)
└─ voz-xtts\
   ├─ venv\Scripts\python.exe                     (Python 3.11 + coqui-tts + torch CUDA)
   ├─ servidor-voz.py                             (use a cópia de voz-clonada/servidor-voz.py)
   ├─ log-servidor-app.txt                        (gerado pelo app)
   └─ modelo-treinado\
      ├─ config.json
      ├─ vocab.json
      ├─ modelo_passo168.pth                      (modelo principal)
      └─ modelo_passo120_reserva.pth              (reserva)
```

> O modelo treinado, as gravações de referência e o `venv` **não são distribuídos no repositório** (são pesados e pessoais). O que o repositório traz é só a parte leve — o servidor [`voz-clonada/servidor-voz.py`](voz-clonada/servidor-voz.py) (≈19 KB), a integração no app (`src/main/voz-clonada.js`, ≈11 KB) e este guia (≈14 KB), cerca de **45 KB no total** — já sem dados pessoais, para você montar o seu próprio. Toda a parte pesada (Python, XTTS, modelo treinado, checkpoints) fica no seu computador.

---

## 4. Passo a passo da clonagem local (XTTS v2)

> Só vale a pena se você tiver uma **placa NVIDIA com uns 8 GB de VRAM** e quiser um timbre específico. Use somente **a sua voz** ou uma voz para a qual você tenha autorização expressa.

### 4.1. Junte o áudio de referência

1. Grave (ou separe) de **8 a 10 minutos** de fala limpa, em português do Brasil, em ambiente silencioso, sem música nem eco. No caso real foram só 7 MP3 (~2,7 min depois de cortados) e funcionou, mas o próprio relatório observa que **mais áudio tende a melhorar** e reduz o risco de o modelo "decorar" os trechos.
2. Prefira frases variadas, com números, datas, valores e palavras difíceis — o Jarvis fala esse tipo de coisa (o servidor tem regras próprias de limpeza de texto, e o texto longo foi testado com datas, horários, reais, porcentagens e palavras difíceis).
3. Salve os arquivos em `C:\JARVIS-HIBRIDO-VOZ-CLONADA\referencia\novas\` (o servidor carrega `*.mp3` dessa pasta; WAV também funciona se você ajustar o padrão ou converter para MP3).

### 4.2. Monte o ambiente Python (uma vez)

Use **Python 3.11** (o Python 3.15 padrão do Windows não serve para o Coqui TTS).

```powershell
# Na pasta C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts
py -3.11 -m venv venv
.\venv\Scripts\python -m pip install --upgrade pip

# PyTorch com CUDA (a instalação real usou torch 2.6.0+cu124)
.\venv\Scripts\pip install torch==2.6.0 --index-url https://download.pytorch.org/whl/cu124

# Coqui TTS (fork idiap) + trainer
.\venv\Scripts\pip install coqui-tts==0.28.0 coqui-tts-trainer==0.4.0

# Confira se a GPU aparece
.\venv\Scripts\python -c "import torch; print(torch.__version__, torch.cuda.is_available())"
```

O `Whisper` é usado só na preparação dos dados (transcrição dos trechos) e não precisa ficar no `venv` do servidor. Instale-o em um ambiente separado ou na mesma `venv`, conforme preferir.

### 4.3. Prepare o dataset

1. **Corte** as gravações em trechos curtos de fala (no caso real: **33 trechos**, somando ~**2,7 min**). Evite trechos com silêncio longo, ruído ou música.
2. **Transcreva** cada trecho com o Whisper e revise à mão.
3. **Escreva os números por extenso** ("quinze por cento" em vez de "15%") — foi uma decisão explícita do projeto para o treino aprender melhor.
4. Monte a pasta de treino (à parte, sem mexer no servidor que já funciona) com os WAVs e o arquivo de metadados no formato aceito pelo Coqui XTTS. O pacote instalado traz um exemplo de carregador em `TTS/demos/xtts_ft_demo/utils/gpt_train.py` e o formato `coqui` em `TTS/tts/datasets/formatters.py`.

### 4.4. Treine o XTTS v2 (fine-tune)

1. Carregue o modelo base **XTTS v2** e crie o `GPTTrainer` (o `coqui-tts-trainer` cuida do laço de treino, checkpoints e logs).
2. Use **12 épocas** (no caso real isso deu **168 passos**) e salve checkpoints ao longo do caminho para poder comparar.
3. Na RTX 4060 Laptop de 8 GB o treino levou cerca de **15 minutos** com o Jarvis fechado (para liberar a VRAM). Em placas menores deve ficar inviável; em placas maiores, mais rápido.
4. Guarde pelo menos os checkpoints dos passos **120** e **168** para o teste.

### 4.5. Faça o teste às cegas

1. Escolha 5 frases de teste (variadas, com números e nomes).
2. Gere as mesmas 5 frases em **3 versões embaralhadas**: voz antiga (sem treino), passo 120 e passo 168.
3. Ouça sem saber qual é qual e escolha a melhor. No caso real o passo **168** venceu e a voz antiga ficou em terceiro.

### 4.6. Instale o modelo e o servidor

1. Copie o checkpoint escolhido para `voz-xtts\modelo-treinado\modelo_passo168.pth` e o reserva para `modelo_passo120_reserva.pth`.
2. Garanta que `config.json` e `vocab.json` do modelo estejam na mesma pasta `modelo-treinado` (o servidor aponta `TTS_HOME` e `HF_HOME` para ela).
3. Copie [`voz-clonada/servidor-voz.py`](voz-clonada/servidor-voz.py) para `C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts\servidor-voz.py` (e mantenha o backup do servidor antigo, se houver).
4. Suba o servidor manualmente uma vez para conferir:

```powershell
C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts\venv\Scripts\python.exe C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts\servidor-voz.py
# em outro terminal:
Invoke-RestMethod http://127.0.0.1:8130/saude
```

5. Abra o Jarvis e dê **duplo clique no orbe**. O app inicia o servidor sozinho; quando `/saude` responde `pronto`, a fala sai pela voz treinada. No relatório real isso levou ~22 s e o teste ao vivo foi aprovado.
6. Se quiser voltar à voz do Gemini sem mexer em arquivos, use o menu **🗣️ Voz do Jarvis**.

### 4.7. Observações e pendências do treino real

- **Pouco áudio:** 2,7 min é pouco. A nota de erro (loss) nos trechos de avaliação subiu um pouco no final, o que pode indicar memorização dos trechos. No teste real o ouvido e a conversa ao vivo não mostraram problema, mas para retreinar junte **8–10 min**.
- **Texto longo:** o teste de texto longo foi gerado só com a voz treinada, sem comparação com a antiga; a aprovação veio da conversa ao vivo.
- **Limpeza opcional pendente:** os checkpoints intermediários ocupam cerca de **5 GB cada**, em duas pastas (`treino\saida` e `voz-xtts\modelo-treinado`). Quando tiver certeza de que não vai retreinar, dá para apagar os intermediários e manter só os passos 168 e 120. Nada foi apagado sem ordem.

---

## 5. Alternativas mais simples: Fish Audio e ElevenLabs

Se você não quer instalar Python/GPU nem treinar modelo, existem serviços online de clonagem de voz. **Fish Audio e ElevenLabs agora têm integração direta com o Jarvis Híbrido**: o app envia cada frase em streaming e reproduz o PCM no mesmo caminho de áudio do orbe. Configure as chaves em **botão direito → 🗣️ Voz do Jarvis → 🔑 Configurar APIs de Voz…** e selecione o provedor no mesmo menu. Use **Testar voz** para ouvir a frase de comparação antes de ativar a conversa.

As cotas gratuitas abaixo foram conferidas nas páginas oficiais em **dezembro de 2026** e podem mudar; confirme antes de contar com elas.

| Serviço | Plano grátis | O que dá para fazer no grátis | Clonagem de voz |
|---|---|---|---|
| **Fish Audio** | **US$ 0** — **8.000 créditos/mês** (≈ **7 min** de áudio), **500 caracteres por geração**, **3 vozes públicas** no plano gratuito, reset **mensal**, uso pessoal não comercial | Gerar fala com vozes prontas e clonar (dentro do limite) | Disponível no grátis, com limite de vozes e uso não comercial |
| **ElevenLabs** | **US$ 0** — **10.000 créditos/mês** (≈ **10 min** de áudio), sem uso comercial | Gerar fala com vozes prontas | **Não** no grátis. A **Instant Voice Cloning** começa no **Starter (US$ 6/mês, 30 mil créditos)**; a clonagem **Professional** fica no **Creator (US$ 22/mês)** |

> **Atenção à correção:** não existe "15 minutos por dia" de graça nesses serviços. As cotas são **mensais**: Fish Audio ~7 min/mês e ElevenLabs ~10 min/mês. Para uso contínuo com o Jarvis (que fala o dia inteiro), o caminho local XTTS é o único sem custo por minuto — e mesmo assim depende de GPU.

---

## 6. Cuidados com voz, licenças e privacidade

- **Só clone a sua própria voz** ou uma voz com autorização expressa do locutor. Clonar voz de terceiros sem permissão pode violar direitos de imagem/voz e leis de proteção de dados.
- **Licença do XTTS v2:** o modelo XTTS v2 do Coqui tem licença própria (**CPML**), de uso **não comercial**. Para uso pessoal no Jarvis tudo bem; para vender ou publicar produtos com a voz, verifique os termos.
- **Não publique** no repositório o modelo treinado, os áudios de referência nem o `venv`: além de pesados, são dados pessoais/biométricos.
- O servidor de voz só aceita conexões de `127.0.0.1` (este computador). Não exponha a porta `8130` na internet.
- O repositório do Jarvis Híbrido é sanitizado: não coloque nomes de contas, caminhos pessoais nem chaves de API nos arquivos.

---

## 7. Resumo em uma frase

**Para começar hoje:** use a voz pronta do Gemini Live. Se quiser um timbre específico sem manter um servidor local, configure Fish Audio ou ElevenLabs no menu do botão direito e compare pelo botão **Testar voz**. O XTTS v2 continua disponível como opção local.

Voltar ao [README.md](README.md) · Ver o [LEIA-ME.md](LEIA-ME.md) · Mapa para agentes em [AGENTS.md](AGENTS.md).
