# -*- coding: utf-8 -*-
"""Voz clonada (XTTS): o Gemini pensa, este módulo fala o texto dele com o servidor local."""
from __future__ import annotations

import json
import os
import queue
import re
import subprocess
import threading
import urllib.error
import urllib.request
from pathlib import Path
from typing import Callable

BASE = "http://127.0.0.1:8130"
RAIZES = [r"C:\JARVIS-HIBRIDO-VOZ-CLONADA", r"C:\OPEN-JARVIS-VOZ-CLONADA"]
FIM_FRASE = re.compile(r"[.!?…]+[\"')\]]*\s+|\n+")
_CHEFE = re.compile(r"\bchefe(s?)\b", re.IGNORECASE)


def _para_fala(texto: str) -> str:
    """Grafia fonetica so para o motor de voz: o XTTS lia 'chefe' como o frances 'quiche'."""
    def troca(m):
        base = "xefe" + (m.group(1) or "")
        palavra = m.group(0)
        if palavra.isupper():
            return base.upper()
        if palavra[:1].isupper():
            return base.capitalize()
        return base

    return _CHEFE.sub(troca, texto)


class VozClonada:
    def __init__(self, log: Callable[[str], None] = print) -> None:
        self.log = log
        self.tocar: Callable[[bytes], None] = lambda _pcm: None
        self.pronta = False
        self.motor = "clonada"
        self.fish_chave = self.fish_voz = ""
        self.fish_modelo = "s2.1-pro"
        self._fila: queue.Queue = queue.Queue()
        self._geracao = 0
        self._pendente = ""
        self._falando = False
        self._proc: subprocess.Popen | None = None
        threading.Thread(target=self._trabalhar, name="voz-fala", daemon=True).start()
        threading.Thread(target=self._vigiar, name="voz-vigia", daemon=True).start()

    @property
    def usar(self) -> bool:
        return self.motor != "google"

    @usar.setter
    def usar(self, valor: bool) -> None:
        if not valor:
            self.motor = "google"
        elif self.motor == "google":
            self.motor = "clonada"

    @property
    def ocupada(self) -> bool:
        return self._falando or not self._fila.empty()

    # -- servidor --------------------------------------------------------
    def _saude(self) -> bool | None:
        """True = pronto, False = carregando, None = servidor não responde."""
        try:
            with urllib.request.urlopen(BASE + "/saude", timeout=2) as r:
                return bool(json.load(r).get("pronto"))
        except Exception:
            return None

    def ligar(self) -> None:
        if self.motor != "clonada":
            return
        if self._proc is not None and self._proc.poll() is None:
            return
        if self._saude() is not None:
            return  # já existe um servidor rodando
        for raiz in RAIZES:
            pasta = Path(raiz) / "voz-xtts"
            python = pasta / "venv" / "Scripts" / "python.exe"
            script = pasta / "servidor-voz.py"
            if python.is_file() and script.is_file():
                with open(pasta / "log-servidor-app.txt", "ab") as saida:
                    self._proc = subprocess.Popen(
                        [str(python), str(script)], cwd=raiz, stdout=saida, stderr=saida,
                        env={**os.environ, "PYTHONIOENCODING": "utf-8"},
                        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                    )
                self.log(f"[Voz] ligando o servidor de {raiz}")
                return
        self.log("[Voz] servidor de voz clonada não encontrado; usando a voz do Gemini.")

    def _vigiar(self) -> None:
        pausa = threading.Event()
        while True:
            if self.motor == "fish":
                pronta = bool(self.fish_chave and self.fish_voz)
            else:
                pronta = self.motor == "clonada" and self._saude() is True
            if pronta != self.pronta:
                self.log("[Voz] voz clonada pronta." if pronta else "[Voz] voz clonada indisponível.")
            self.pronta = pronta
            pausa.wait(3)

    def desligar(self) -> None:
        self.parar()
        proc, self._proc = self._proc, None
        if proc is not None and proc.poll() is None:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))

    # -- fala ------------------------------------------------------------
    def alimentar(self, trecho: str) -> None:
        self._pendente += trecho
        while (m := FIM_FRASE.search(self._pendente)):
            self._enfileirar(self._pendente[: m.end()])
            self._pendente = self._pendente[m.end():]

    def fim_do_turno(self) -> None:
        self._enfileirar(self._pendente)
        self._pendente = ""

    def parar(self) -> None:
        self._geracao += 1
        self._pendente = ""
        self._falando = False
        with self._fila.mutex:
            self._fila.queue.clear()

    def _enfileirar(self, frase: str) -> None:
        frase = _para_fala(re.sub(r"https?://\S+|[*_`#>~|]+", "", frase)).strip()
        if any(c.isalnum() for c in frase):
            self._fila.put((self._geracao, frase))

    def _trabalhar(self) -> None:
        while True:
            geracao, frase = self._fila.get()
            if geracao != self._geracao:
                continue
            self._falando = True
            try:
                pedido = urllib.request.Request(
                    BASE + "/falar-stream", data=json.dumps({"texto": frase}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                if self.motor == "fish":
                    chave = self.fish_chave.strip()
                    if chave.lower().startswith("bearer "):
                        chave = chave[7:].strip()
                    def _req_fish(modelo):
                        return urllib.request.Request(
                            "https://api.fish.audio/v1/tts",
                            data=json.dumps({"text": frase, "reference_id": self.fish_voz, "format": "pcm",
                                             "sample_rate": 24000, "latency": "balanced"}).encode("utf-8"),
                            headers={"Authorization": "Bearer " + chave, "model": modelo,
                                     "Content-Type": "application/json", "User-Agent": "jarvis-leve"},
                        )
                    pedido = _req_fish(self.fish_modelo)
                resto = b""
                try:
                    with urllib.request.urlopen(pedido, timeout=60) as r:
                        while geracao == self._geracao and (bloco := r.read1(4800)):
                            bloco = resto + bloco
                            par = len(bloco) & ~1  # PCM 16 bits: só amostras inteiras
                            resto = bloco[par:]
                            self.tocar(bloco[:par])
                except urllib.error.HTTPError as exc:
                    if exc.code == 402 and self.motor == "fish" and self.fish_modelo != "s2.1-pro-free":
                        self.log(f"[Voz] modelo {self.fish_modelo} sem créditos; usando s2.1-pro-free.")
                        self.fish_modelo = "s2.1-pro-free"
                        with urllib.request.urlopen(_req_fish("s2.1-pro-free"), timeout=60) as r:
                            while geracao == self._geracao and (bloco := r.read1(4800)):
                                bloco = resto + bloco
                                par = len(bloco) & ~1
                                resto = bloco[par:]
                                self.tocar(bloco[:par])
                    else:
                        raise
            except urllib.error.HTTPError as exc:
                detalhe = ""
                try:
                    detalhe = exc.read().decode("utf-8", "replace")[:200]
                except Exception:
                    pass
                self.log(f"[Voz] falhou: HTTP {exc.code}: {detalhe or exc.reason}")
                self.pronta = False
            except Exception as exc:
                self.log(f"[Voz] falhou: {exc}")
                self.pronta = False
            finally:
                self._falando = False
