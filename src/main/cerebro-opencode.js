'use strict';
// Cérebro local: executa as tarefas pelo OpenCode (usa o modelo configurado nele, ex.: DeepSeek).
// A sessão "Jarvis" fica guardada nas configurações e é reaproveitada; se expirar, outra é criada.
function criarCerebroOpenCode({ opencode, store, askPermission, log = () => {}, onSession = () => {} }) {
  let fila = Promise.resolve();

  async function novaSessao() {
    const id = await opencode.createSession(store.get('workdir') || '', 'Jarvis');
    store.set({ sessionId: id });
    log('opencode nova sessão', id);
    try { onSession(id); } catch {}
    return id;
  }

  async function sessaoAtual() {
    const id = store.get('sessionId');
    if (id) {
      try { await opencode.messages(id); return id; }
      catch (err) { if (err.status !== 404) throw err; }
    }
    return novaSessao();
  }

  // Um pedido por vez, como no cérebro web: evita misturar respostas na mesma sessão.
  function pedir(prompt, signal, info, opts = {}) {
    const run = fila.then(async () => {
      const id = await sessaoAtual();
      if (info) info.sessao = id;
      log('opencode pedido', String(prompt).slice(0, 200));
      const resultado = await opencode.prompt(id, String(prompt), { onPermission: askPermission, signal, ...opts });
      const arquivos = await opencode.diff(id).catch(() => []);
      if (arquivos.length) log('opencode arquivos alterados', arquivos.length);
      if (info) info.arquivos = arquivos;
      return resultado;
    });
    fila = run.catch(() => {});
    return run;
  }

  return { pedir, novaSessao, sessaoAtual };
}

module.exports = { criarCerebroOpenCode };
