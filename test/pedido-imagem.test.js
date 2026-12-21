'use strict';
const assert = require('node:assert');
const { ehPedidoDeImagem } = require('../src/main/pedido-imagem');

for (const t of ['criar imagem', 'Crie uma imagem de um gato', 'gera uma foto de praia', 'Faça uma imagem futurista',
  'desenhe um dragão', 'faça um logo para minha loja', 'edite essa imagem e deixe o fundo azul',
  'crie uma imagem de um cachorro procurando um osso', 'crie um avatar 3D para o meu perfil',
  'use isso no nano banana', 'abrir nano banana']) {
  assert.strictEqual(ehPedidoDeImagem(t), true, `deveria ser imagem: ${t}`);
}
for (const t of ['pesquise imagens de gatos', 'procure como criar uma imagem', 'crie uma imagem do sistema',
  'crie uma imagem docker', 'crie uma pasta de fotos', 'faça um backup das minhas fotos', 'abra a foto da viagem',
  'qual o preço do dólar',
  'Explique o caminho e as ferramentas para criar um avatar 3D que fala.',
  'Explique o melhor caminho para criar um avatar 3D que fala, comparando o uso de ferramentas de vídeo, Blender e código.',
  'Me explique como criar um logo', 'Como criar uma imagem no Gemini?', 'Quais ferramentas usar para criar um avatar 3D?',
  'Quero saber o caminho para criar um avatar', '']) {
  assert.strictEqual(ehPedidoDeImagem(t), false, `não deveria ser imagem: ${t}`);
}
console.log('pedido-imagem: ok');
