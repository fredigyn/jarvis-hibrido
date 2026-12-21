'use strict';
// Vozes predefinidas do Gemini Live (30 HD). No Gemini 4 dá para usar
// qualquer outra voz da biblioteca digitando o nome nas Configurações.
const VOICES = [
  { id: 'Achird', label: 'Achird', tone: 'masculina, amigável' },
  { id: 'Achernar', label: 'Achernar', tone: 'feminina, suave' },
  { id: 'Algenib', label: 'Algenib', tone: 'masculina, rouca' },
  { id: 'Algieba', label: 'Algieba', tone: 'masculina, suave' },
  { id: 'Alnilam', label: 'Alnilam', tone: 'masculina, firme' },
  { id: 'Aoede', label: 'Aoede', tone: 'feminina, leve' },
  { id: 'Autonoe', label: 'Autonoe', tone: 'feminina, brilhante' },
  { id: 'Callirrhoe', label: 'Callirrhoe', tone: 'feminina, descontraída' },
  { id: 'Charon', label: 'Charon', tone: 'masculina, informativa' },
  { id: 'Despina', label: 'Despina', tone: 'feminina, suave' },
  { id: 'Enceladus', label: 'Enceladus', tone: 'masculina, sussurrada' },
  { id: 'Erinome', label: 'Erinome', tone: 'feminina, clara' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'masculina, animada' },
  { id: 'Gacrux', label: 'Gacrux', tone: 'feminina, madura' },
  { id: 'Iapetus', label: 'Iapetus', tone: 'masculina, clara' },
  { id: 'Kore', label: 'Kore', tone: 'feminina, firme' },
  { id: 'Laomedeia', label: 'Laomedeia', tone: 'feminina, animada' },
  { id: 'Leda', label: 'Leda', tone: 'feminina, jovem' },
  { id: 'Orus', label: 'Orus', tone: 'masculina, firme' },
  { id: 'Puck', label: 'Puck', tone: 'masculina, descontraída' },
  { id: 'Pulcherrima', label: 'Pulcherrima', tone: 'feminina, projetada' },
  { id: 'Rasalgethi', label: 'Rasalgethi', tone: 'masculina, informativa' },
  { id: 'Sadachbia', label: 'Sadachbia', tone: 'masculina, viva' },
  { id: 'Sadaltager', label: 'Sadaltager', tone: 'masculina, conhecedora' },
  { id: 'Schedar', label: 'Schedar', tone: 'masculina, equilibrada' },
  { id: 'Sulafat', label: 'Sulafat', tone: 'feminina, calorosa' },
  { id: 'Umbriel', label: 'Umbriel', tone: 'masculina, descontraída' },
  { id: 'Vindemiatrix', label: 'Vindemiatrix', tone: 'feminina, gentil' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'feminina, brilhante' },
  { id: 'Zubenelgenubi', label: 'Zubenelgenubi', tone: 'masculina, casual' }
];
module.exports = { VOICES };
