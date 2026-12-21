'use strict';
// Reconhece pedidos de CRIAR/EDITAR imagem (vão para o Gemini / Nano Banana).
// O texto é comparado sem acentos e em minúsculas.

const VERBO = '(?:crie|cria|criar|gere|gera|gerar|faca|faz|fazer|desenhe|desenha|desenhar|ilustre|ilustra|ilustrar|monte|monta|montar|edite|edita|editar|transforme|transforma|transformar)';
const MEIO = '(?:(?:me|pra|para|mim|um|uma|umas|uns|o|a|as|os|essa|esta|esse|este|nova|novo|outra|outro|minha|meu|bela|belo|linda|lindo)\\s+){0,5}';
const COISA = '(?:imagem|imagens|foto|fotos|figura|figurinha|desenho|ilustracao|logotipo|logo|avatar|banner|wallpaper|papel de parede)';
// "imagem do sistema", "imagem docker" etc. não são desenho.
const TECNICO = '(?!\\s+(?:iso|docker|(?:do|de)\\s+(?:disco|sistema|backup|recuperacao)))';

const VERBO_E_COISA = new RegExp(`\\b${VERBO}\\s+${MEIO}${COISA}\\b${TECNICO}`);
const DESENHE = /^(?:(?:jarvis|por favor|me)[\s,]+)*(?:desenhe|desenha|desenhar)\s+(?:um|uma)\b/;
const PELO_NOME = /\b(?:no|com o|usando o|pelo)\s+nano banana\b|^(?:abr\w+\s+(?:o\s+)?)?nano banana\b/;
const E_PESQUISA = /^(?:(?:jarvis|por favor)[\s,]+)*(?:pesquis|procur|busc|encontr)/;
// Pergunta ou pedido de explicação não é pedido de imagem, mesmo citando "criar um avatar/imagem".
const E_EXPLICACAO = /^(?:(?:jarvis|por favor|me)[\s,]+)*(?:explique|explica|explicar|descreva|descrever|diga|dizer|conte|contar|qual|quais|como|por que|porque|o que|quando|onde|quem)\b/;
const E_EXPLICACAO_MEIO = /\b(?:caminho|ferramentas?|jeito|forma|passo a passo)\s+(?:para|de|pra)\s+(?:criar|fazer|gerar|desenhar|montar)\b/;

function ehPedidoDeImagem(task) {
  const texto = String(task || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (E_PESQUISA.test(texto) || E_EXPLICACAO.test(texto) || E_EXPLICACAO_MEIO.test(texto)) return false;
  return VERBO_E_COISA.test(texto) || DESENHE.test(texto) || PELO_NOME.test(texto);
}

module.exports = { ehPedidoDeImagem };
