"""Servidor local de voz clonada (Jarvis BR) - so aceita conexoes deste computador.
Usa apenas o que ja esta instalado (nada novo para baixar).

VOZ TREINADA (padrao) - Enderecos (porta 8130):
  GET  /saude        -> {"pronto": true} quando o modelo terminou de ligar
  POST /falar        -> corpo {"texto": "..."}  -> devolve um arquivo de audio WAV completo
  POST /falar-stream -> corpo {"texto": "..."}  -> devolve audio PCM 16 bits, 24000 Hz, mono,
                        frase por frase (a primeira frase chega antes das outras)
"""
import os, re, sys, json, time, threading
import numpy as np

base = os.environ.get('VOZ_RAIZ') or next(
    (p for p in (r'C:\JARVIS-HIBRIDO-VOZ-CLONADA', r'C:\OPEN-JARVIS-VOZ-CLONADA')
     if os.path.isdir(os.path.join(p, 'voz-xtts'))),
    r'C:\JARVIS-HIBRIDO-VOZ-CLONADA')
vox = base + r'\voz-xtts'
os.environ['TTS_HOME'] = vox + r'\modelo-treinado'
os.environ['HF_HOME'] = vox + r'\modelo-treinado'
os.environ['COQUI_TOS_AGREED'] = '1'

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORTA = int(os.environ.get('VOZ_PORTA', '8130'))
SR = 24000
PAUSA = 0.03         # respiro curto apos fim de frase (. ! ?)
PAUSA_CURTA = 0.0    # virgula/trecho ja tem respiro natural no audio
LIMITE_TRECHO = 220  # evita dividir frases normais; o streaming ja comeca em < 0,5 s
PRIMEIRO_PEDACO = 16 # ~0,7 s no 1o bloco (chega em ~0,28-0,35 s)
PEDACO_STREAM = 24   # blocos seguintes maiores reduzem re-decodificacao no HiFiGAN
# valores aprovados nos testes de escuta (teste2_B)
CONFIG = {'temperature': 0.4, 'repetition_penalty': 8.0}
import glob
REFS = sorted(glob.glob(base + r'\referencia\novas\*.mp3'))
# so para a fala: palavras que o modelo pronuncia mal (o texto na tela nao muda)
PRONUNCIA = [(r'\bselic\b', 'Seliki')]

estado = {'tts': None, 'lat': None, 'cfg': None}
trava = threading.Lock()  # a placa de video fala uma frase de cada vez


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def limpar(txt):
    txt = re.sub(r'<[^>]*>|\{[^}]*\}', ' ', txt)
    txt = re.sub(r'[\"“”«»\*\(\)\[\]#_~`]', '', txt)
    txt = txt.replace('...', ',').replace('…', ',')
    txt = re.sub(r'\s+', ' ', txt).strip()
    for padrao, troca in PRONUNCIA:
        txt = re.sub(padrao, troca, txt, flags=re.IGNORECASE)
    pergunta = bool(re.search(r'\?[.!?]*\s*$', txt))
    txt = re.sub(r'[.!?;:,]+\s*$', '', txt)
    if pergunta and txt:
        txt += '?'
    return txt.strip()


def _quebrar_longo(trecho):
    """Divide uma frase muito longa em pausas naturais (, ; : —) para reduzir o atraso inicial."""
    trecho = trecho.strip()
    if len(trecho) <= LIMITE_TRECHO:
        return [trecho]
    alvo = len(trecho) // 2
    candidatos = [m.end() for m in re.finditer(r'[,;:\u2014]\s+', trecho) if m.end() >= 45 and len(trecho) - m.end() >= 45]
    if not candidatos:
        return [trecho]
    corte = min(candidatos, key=lambda pos: abs(pos - alvo))
    return _quebrar_longo(trecho[:corte]) + _quebrar_longo(trecho[corte:])


def dividir(texto):
    partes = re.split(r'(?<=[.!?])\s+|\n+', texto.strip())
    saida = []
    for p in partes:
        for sub in _quebrar_longo(p):
            if limpar(sub):
                saida.append(sub)
    return saida


def pausa_depois(frase):
    fim = frase.strip()[-1:]
    return PAUSA_CURTA if fim in ',;:\u2014' else PAUSA


def aparar_silencio(wav):
    """Remove excesso de silencio no inicio/fim gerado pelo modelo, preservando transicoes suaves."""
    if wav.size < int(SR * 0.1):
        return wav
    ativos = np.flatnonzero(np.abs(wav) > 0.004)
    if ativos.size == 0:
        return wav
    ini = max(0, int(ativos[0]) - int(SR * 0.02))
    fim = min(wav.size, int(ativos[-1]) + int(SR * 0.035))
    if fim <= ini:
        return wav
    recorte = wav[ini:fim].copy()
    fade = min(int(SR * 0.005), recorte.size // 4)
    if fade > 1:
        if ini > 0:
            recorte[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
        if fim < wav.size:
            recorte[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
    return recorte


def falar_frase(frase):
    texto_limpo = limpar(frase)
    with trava:
        if estado['lat'] is not None:
            try:
                modelo = estado['tts'].synthesizer.tts_model
                cfg = estado['cfg']
                cond, emb = estado['lat']
                out = modelo.inference(
                    texto_limpo, 'pt', cond, emb,
                    temperature=CONFIG['temperature'],
                    repetition_penalty=CONFIG['repetition_penalty'],
                    top_k=getattr(cfg, 'top_k', 50),
                    top_p=getattr(cfg, 'top_p', 0.85),
                    length_penalty=getattr(cfg, 'length_penalty', 1.0),
                    enable_text_splitting=False)
                return aparar_silencio(np.array(out['wav'], dtype=np.float32).reshape(-1))
            except Exception as e:
                log('voz em cache falhou (%r), voltando ao modo padrao' % (e,))
                estado['lat'] = None
        wav = estado['tts'].tts(text=texto_limpo, speaker_wav=REFS, language='pt', **CONFIG)
    return aparar_silencio(np.array(wav, dtype=np.float32).reshape(-1))


def aparar_silencio_fim(wav):
    """Remove excesso de silencio apenas no fim do ultimo bloco em streaming, com fade suave."""
    if wav.size < int(SR * 0.05):
        return wav
    ativos = np.flatnonzero(np.abs(wav) > 0.004)
    if ativos.size == 0:
        return wav[:int(SR * 0.02)]
    fim = min(wav.size, int(ativos[-1]) + int(SR * 0.035))
    if fim >= wav.size:
        return wav
    recorte = wav[:fim].copy()
    fade = min(int(SR * 0.005), recorte.size // 4)
    if fade > 1:
        recorte[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
    return recorte


def falar_frase_stream(frase):
    """Envia pedacos de audio assim que ficam prontos (~0,3 s para o 1o som) e apara silencio no inicio e fim."""
    import torch
    texto_limpo = limpar(frase)
    modelo = estado['tts'].synthesizer.tts_model
    cfg = estado['cfg']
    cond, emb = estado['lat']
    with trava, torch.inference_mode():
        sent = texto_limpo.strip().lower()
        toks = torch.IntTensor(modelo.tokenizer.encode(sent, lang='pt')).unsqueeze(0).to(modelo.device)
        assert toks.shape[-1] < modelo.args.gpt_max_text_tokens, 'Texto excede limite do XTTS'
        fake_inputs = modelo.gpt.compute_embeddings(cond.to(modelo.device), toks)
        gen = modelo.gpt.get_generator(
            fake_inputs=fake_inputs,
            top_k=getattr(cfg, 'top_k', 50),
            top_p=getattr(cfg, 'top_p', 0.85),
            temperature=CONFIG['temperature'],
            do_sample=True,
            num_beams=1,
            num_return_sequences=1,
            length_penalty=float(getattr(cfg, 'length_penalty', 1.0)),
            repetition_penalty=CONFIG['repetition_penalty'],
            output_attentions=False,
            output_hidden_states=True,
            return_dict_in_generate=True,
        )
        last_tokens = []
        all_latents = []
        wav_gen_prev = None
        wav_overlap = None
        is_end = False
        primeiro = True
        alvo = PRIMEIRO_PEDACO
        emb_dev = emb.to(modelo.device)
        while not is_end:
            try:
                x, latent = next(gen)
                last_tokens.append(x)
                all_latents.append(latent)
            except StopIteration:
                is_end = True
            if is_end or len(last_tokens) >= alvo:
                if not all_latents:
                    break
                gpt_latents = torch.cat(all_latents, dim=0)[None, :]
                wav_gen = modelo.hifigan_decoder(gpt_latents, g=emb_dev)
                wav_chunk, wav_gen_prev, wav_overlap = modelo.handle_chunks(
                    wav_gen.squeeze(), wav_gen_prev, wav_overlap, 1024, is_final=is_end
                )
                last_tokens = []
                alvo = PEDACO_STREAM
                arr = np.array(wav_chunk.detach().cpu().numpy(), dtype=np.float32).reshape(-1)
                if primeiro and arr.size > int(SR * 0.04):
                    ativos = np.flatnonzero(np.abs(arr) > 0.004)
                    if ativos.size > 0:
                        ini = max(0, int(ativos[0]) - int(SR * 0.015))
                        if ini > 0:
                            arr = arr[ini:]
                    primeiro = False
                if is_end and arr.size > int(SR * 0.04):
                    arr = aparar_silencio_fim(arr)
                if arr.size > 0:
                    yield arr


def para_pcm16(x):
    x = np.clip(x, -1.0, 1.0)
    return (x * 32767).astype('<i2').tobytes()


def silencio_pcm(segundos):
    if segundos <= 0:
        return b''
    return b'\x00\x00' * int(SR * segundos)


def wav_cabecalho(n_bytes):
    import struct
    return (b'RIFF' + struct.pack('<I', 36 + n_bytes) + b'WAVEfmt ' +
            struct.pack('<IHHIIHH', 16, 1, 1, SR, SR * 2, 2, 16) +
            b'data' + struct.pack('<I', n_bytes))


class Manipulador(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def _json(self, codigo, obj):
        dados = json.dumps(obj).encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(dados)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(dados)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_GET(self):
        if self.path.startswith('/saude'):
            self._json(200, {'pronto': estado['tts'] is not None})
        else:
            self._json(404, {'erro': 'nao encontrado'})

    def _ler_texto(self):
        n = int(self.headers.get('Content-Length') or 0)
        corpo = json.loads(self.rfile.read(n).decode('utf-8') or '{}')
        return str(corpo.get('texto', '')).strip()

    def do_POST(self):
        if self.path.startswith('/log'):
            try:
                n = int(self.headers.get('Content-Length') or 0)
                log('[app] ' + self.rfile.read(n).decode('utf-8', 'replace')[:300])
            except Exception:
                pass
            return self._json(200, {'ok': True})
        if estado['tts'] is None:
            return self._json(503, {'erro': 'voz ainda ligando, tente de novo em instantes'})
        try:
            texto = self._ler_texto()
        except Exception as e:
            return self._json(400, {'erro': 'pedido invalido: ' + str(e)})
        frases = dividir(texto)
        if not frases:
            return self._json(400, {'erro': 'texto vazio'})

        if self.path.startswith('/falar-stream'):
            self.send_response(200)
            self.send_header('Content-Type', 'application/octet-stream')
            self.send_header('X-Audio-Formato', 'pcm16;24000;mono')
            self.send_header('Transfer-Encoding', 'chunked')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            try:
                for i, f in enumerate(frases):
                    t0 = time.time()
                    enviados = 0
                    primeiro = None
                    if estado['lat'] is not None:
                        try:
                            for pedaco in falar_frase_stream(f):
                                dados = para_pcm16(pedaco)
                                if not dados:
                                    continue
                                if primeiro is None:
                                    primeiro = time.time() - t0
                                self.wfile.write(('%x\r\n' % len(dados)).encode() + dados + b'\r\n')
                                self.wfile.flush()
                                enviados += len(dados)
                        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                            raise
                        except Exception as e:
                            log('stream em pedacos falhou (%r), usando frase inteira' % (e,))
                    if enviados == 0:
                        audio_pcm = para_pcm16(falar_frase(f))
                        primeiro = time.time() - t0
                        if audio_pcm:
                            self.wfile.write(('%x\r\n' % len(audio_pcm)).encode() + audio_pcm + b'\r\n')
                            self.wfile.flush()
                            enviados = len(audio_pcm)
                    pausa = pausa_depois(f) if i < len(frases) - 1 or f.strip()[-1:] in '.!?' else PAUSA_CURTA
                    sil = silencio_pcm(pausa)
                    if sil:
                        self.wfile.write(('%x\r\n' % len(sil)).encode() + sil + b'\r\n')
                        self.wfile.flush()
                    log('frase: 1o som em %.2f s, total %.2f s (audio %.2f s): %s' % (
                        primeiro or 0, time.time() - t0, enviados / 2 / SR, f[:50]))
                self.wfile.write(b'0\r\n\r\n')
                self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                log('conexao fechada antes do fim (normal se o usuario interrompeu)')
            return

        if self.path.startswith('/falar'):
            partes = []
            for f in frases:
                partes.append(para_pcm16(falar_frase(f)) + silencio_pcm(pausa_depois(f)))
            pcm = b''.join(partes)
            dados = wav_cabecalho(len(pcm)) + pcm
            self.send_response(200)
            self.send_header('Content-Type', 'audio/wav')
            self.send_header('Content-Length', str(len(dados)))
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(dados)
            return
        self._json(404, {'erro': 'nao encontrado'})


def _memoria_mb():
    """(RAM em uso, memoria confirmada) deste processo, em MB; None se nao der para ler."""
    try:
        import ctypes
        from ctypes import wintypes

        class PMC(ctypes.Structure):
            _fields_ = [('cb', wintypes.DWORD), ('PageFaultCount', wintypes.DWORD),
                        ('PeakWorkingSetSize', ctypes.c_size_t), ('WorkingSetSize', ctypes.c_size_t),
                        ('QuotaPeakPagedPoolUsage', ctypes.c_size_t), ('QuotaPagedPoolUsage', ctypes.c_size_t),
                        ('QuotaPeakNonPagedPoolUsage', ctypes.c_size_t), ('QuotaNonPagedPoolUsage', ctypes.c_size_t),
                        ('PagefileUsage', ctypes.c_size_t), ('PeakPagefileUsage', ctypes.c_size_t)]
        pmc = PMC()
        pmc.cb = ctypes.sizeof(PMC)
        kernel = ctypes.WinDLL('kernel32', use_last_error=True)
        psapi = ctypes.WinDLL('psapi', use_last_error=True)
        kernel.GetCurrentProcess.restype = wintypes.HANDLE
        psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(PMC), wintypes.DWORD]
        if not psapi.GetProcessMemoryInfo(kernel.GetCurrentProcess(), ctypes.byref(pmc), pmc.cb):
            return None
        return pmc.WorkingSetSize / 1048576, pmc.PagefileUsage / 1048576
    except Exception:
        return None


def liberar_memoria():
    """Depois de carregar o modelo, devolve ao Windows as sobras do carregamento (copias na RAM e cache da placa)."""
    antes = _memoria_mb()
    try:
        import gc
        import torch
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        gc.collect()
    except Exception as e:
        log('Limpeza de memoria nao feita: %r' % (e,))
    depois = _memoria_mb()
    if antes and depois:
        log('Memoria do servidor: RAM %d -> %d MB, confirmada %d -> %d MB' % (antes[0], depois[0], antes[1], depois[1]))


def carregar_modelo():
    import types, torch
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    from TTS.tts.configs.xtts_config import XttsConfig
    from TTS.tts.models.xtts import Xtts
    pasta = vox + r'\modelo-treinado'
    ckpt = os.environ.get('VOZ_MODELO', pasta + r'\modelo_passo168.pth')
    log('Ligando o modelo de voz TREINADO: ' + os.path.basename(ckpt))
    t0 = time.time()
    cfg = XttsConfig()
    cfg.load_json(pasta + r'\config.json')
    modelo = Xtts.init_from_config(cfg)
    modelo.load_checkpoint(cfg, checkpoint_path=ckpt, vocab_path=pasta + r'\vocab.json', use_deepspeed=False)
    modelo.cuda().eval()
    tts = types.SimpleNamespace(synthesizer=types.SimpleNamespace(tts_model=modelo))
    try:
        lat = modelo.get_conditioning_latents(
            audio_path=REFS, gpt_cond_len=30, gpt_cond_chunk_len=6,
            max_ref_length=getattr(cfg, 'max_ref_len', 30),
            sound_norm_refs=getattr(cfg, 'sound_norm_refs', False))
        for _ in modelo.inference_stream(
                'Sistema pronto', 'pt', lat[0], lat[1],
                stream_chunk_size=PEDACO_STREAM,
                temperature=CONFIG['temperature'],
                repetition_penalty=CONFIG['repetition_penalty'],
                top_k=getattr(cfg, 'top_k', 50), top_p=getattr(cfg, 'top_p', 0.85),
                length_penalty=getattr(cfg, 'length_penalty', 1.0),
                enable_text_splitting=False):
            pass
        estado['lat'] = lat
        estado['cfg'] = cfg
        log('Voz treinada preparada em cache (streaming)')
    except Exception as e:
        log('ERRO ao preparar a voz treinada: %r' % (e,))
        raise
    estado['tts'] = tts
    liberar_memoria()
    log('Modelo treinado pronto em %d s' % round(time.time() - t0))


class ServidorVoz(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        exc = sys.exc_info()[1]
        if isinstance(exc, (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError)):
            return
        super().handle_error(request, client_address)


def priorizar_processo():
    """Prioridade acima do normal e sem o modo de economia do Windows (evita engasgos)."""
    try:
        import ctypes
        from ctypes import wintypes
        k = ctypes.WinDLL('kernel32', use_last_error=True)
        k.GetCurrentProcess.restype = wintypes.HANDLE
        k.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]
        k.SetProcessInformation.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
        h = k.GetCurrentProcess()
        ok1 = k.SetPriorityClass(h, 0x8000)
        estado = (wintypes.DWORD * 3)(1, 1, 0)
        ok2 = k.SetProcessInformation(h, 4, ctypes.byref(estado), ctypes.sizeof(estado))
        print('prioridade: %s, sem economia: %s' % (bool(ok1), bool(ok2)), flush=True)
    except Exception as e:
        print('prioridade nao ajustada: %r' % (e,), flush=True)


if __name__ == '__main__':
    priorizar_processo()
    servidor = ServidorVoz(('127.0.0.1', PORTA), Manipulador)
    threading.Thread(target=carregar_modelo, daemon=True).start()
    log('Servidor de voz aberto em http://127.0.0.1:%d (so este computador)' % PORTA)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
