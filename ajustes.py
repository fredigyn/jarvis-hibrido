# -*- coding: utf-8 -*-
"""Personalidade, chaves de API e servidor de voz escolhidos no menu de configurações."""
import json, os
from pathlib import Path

import config
import segredos

ARQUIVO = Path(os.environ.get("APPDATA") or Path.home()) / "Jarvis-leve" / "ajustes.json"
_INSTRUCAO = config.SYSTEM_INSTRUCTION
_CHAVE_ENV = config.GEMINI_API_KEY
VOZES = [("Charon","informativa, masculina"),("Puck","animada, masculina"),("Fenrir","empolgada, masculina"),("Orus","firme, masculina"),
 ("Enceladus","soprosa, masculina"),("Iapetus","clara, masculina"),("Umbriel","tranquila, masculina"),("Algieba","suave, masculina"),
 ("Algenib","rouca, masculina"),("Rasalgethi","informativa, masculina"),("Alnilam","firme, masculina"),("Schedar","equilibrada, masculina"),
 ("Achird","amigável, masculina"),("Zubenelgenubi","casual, masculina"),("Sadachbia","vivaz, masculina"),("Sadaltager","sábia, masculina"),
 ("Zephyr","brilhante, feminina"),("Kore","firme, feminina"),("Leda","jovem, feminina"),("Aoede","leve, feminina"),
 ("Callirrhoe","tranquila, feminina"),("Autonoe","brilhante, feminina"),("Despina","suave, feminina"),("Erinome","clara, feminina"),
 ("Laomedeia","animada, feminina"),("Achernar","macia, feminina"),("Gacrux","madura, feminina"),("Pulcherrima","direta, feminina"),
 ("Vindemiatrix","gentil, feminina"),("Sulafat","acolhedora, feminina")]
PADRAO = {"tratamento": "senhor", "jeito": "", "frases": "", "google": "", "fish": "",
          "servidor": "clonada", "voz_google": config.GEMINI_VOICE, "fish_voz": "", "fish_modelo": "s2.1-pro-free",
          "som_apresentacao": True}


SECRETAS = ("google", "fish")


def ler():
    try:
        d = {**PADRAO, **json.loads(ARQUIVO.read_text(encoding="utf-8"))}
    except (OSError, ValueError):
        return dict(PADRAO)
    for k in SECRETAS:
        d[k] = segredos.abrir(d[k])
    return d


def gravar(d):
    d = {**d, **{k: segredos.proteger(d[k]) for k in SECRETAS}}
    ARQUIVO.parent.mkdir(parents=True, exist_ok=True)
    ARQUIVO.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")


def guardar_chaves():
    """Protege chaves antigas e tira a chave do arquivo .env, que é texto comum."""
    env = config.BASE_DIR / ".env"
    try:
        linhas = env.read_text(encoding="utf-8").splitlines()
    except (OSError, ValueError):
        linhas = []
    nova, resto = "", []
    for linha in linhas:
        nome, _, valor = linha.strip().partition("=")
        valor = valor.strip().strip('"').strip("'")
        if nome.strip() in ("GEMINI_API_KEY", "GOOGLE_API_KEY") and valor and valor != "coloque_sua_chave_aqui":
            nova = nova or valor
            resto.append("# chave guardada protegida pelo Jarvis (menu APIs)")
        else:
            resto.append(linha)
    d = ler()
    if nova:
        d["google"] = nova
    if not (d["google"] or d["fish"]):
        return
    gravar(d)
    # só apaga do .env depois de conferir que a chave protegida abre certinho
    salvo = json.loads(ARQUIVO.read_text(encoding="utf-8"))["google"]
    if nova and salvo.startswith(segredos.MARCA) and segredos.abrir(salvo) == nova:
        env.write_text("\n".join(resto) + "\n", encoding="utf-8")


def aplicar(runtime):
    try:
        guardar_chaves()
    except (OSError, ValueError, KeyError):
        pass  # pasta sem permissão: segue como estava
    d = ler()
    extra = []
    if d["tratamento"].strip() and d["tratamento"].strip() != "senhor":
        extra.append(f'Trate o usuário por "{d["tratamento"].strip()}".')
    if d["jeito"].strip():
        extra.append("Jeito de falar: " + d["jeito"].strip())
    if d["frases"].strip():
        extra.append("Frases que você pode usar quando combinar com a conversa:\n" + d["frases"].strip())
    config.SYSTEM_INSTRUCTION = _INSTRUCAO + ("\n\nPreferências do usuário (valem acima do tom descrito antes, "
        "sem mudar as regras de encaminhar tarefas):\n" + "\n".join(extra) if extra else "")
    config.GEMINI_API_KEY = d["google"] or _CHAVE_ENV
    config.GEMINI_VOICE = d["voz_google"]
    v = runtime.voz
    v.parar()
    v.motor, v.fish_chave, v.fish_voz, v.fish_modelo = d["servidor"], d["fish"], d["fish_voz"], d["fish_modelo"]
    valor_som = d.get("som_apresentacao", True)
    runtime.som_apresentacao = valor_som if isinstance(valor_som, bool) else str(valor_som).lower() not in ("false", "0", "nao", "não", "")
    v.pronta = v.motor == "fish" and bool(v.fish_chave and v.fish_voz)


def para_tela():
    d = ler()
    # as chaves não voltam para a tela, só a informação de que existem
    d["tem_google"] = bool(d.pop("google") or _CHAVE_ENV)
    d["tem_fish"] = bool(d.pop("fish"))
    d["vozes"] = VOZES
    return d


def salvar(runtime, novos):
    antes = ler()
    d = dict(antes)
    for k, v in (novos or {}).items():
        if k in PADRAO:
            v = str(v).strip()
            if k in ("google", "fish") and not v:
                continue  # campo em branco mantém a chave já salva
            d[k] = v
    if d["servidor"] == "fish" and not (d["fish"] and d["fish_voz"]):
        return {"ok": False, "mensagem": "Para usar o Fish Audio, salve a chave em APIs e informe o ID da voz."}
    gravar(d)
    aplicar(runtime)
    if d["servidor"] == "clonada":
        import threading
        threading.Thread(target=runtime.voz.ligar, daemon=True).start()
    precisa_reconectar = any(
        d[k] != antes[k] for k in ("google", "voz_google")
    )
    if runtime._active:
        if precisa_reconectar:
            async def reiniciar():
                await runtime._stop_session("ajustes alterados")
                await runtime._start_session()
            runtime.submit(reiniciar())
        elif runtime.session is not None:
            runtime.submit(runtime.session.update_personality(config.SYSTEM_INSTRUCTION))
    return {"ok": True, "mensagem": "Salvo e aplicado."}
