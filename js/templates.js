// Ready-made presets. They use the same format as exported presets, so
// installing one is just an import.

const START = '2026-01-05'; // a Monday
const WEEKDAYS = [1, 2, 3, 4, 5];

const daily = (time, duration) => ({ kind: 'recurring', scope: 'day', freq: 'daily', interval: 1, start: START, time, duration });
const weekly = (weekdays, time, duration, interval = 1) => ({ kind: 'recurring', scope: 'day', freq: 'weekly', interval, weekdays, start: START, time, duration });
const monthDay = (monthDay, interval = 1) => ({ kind: 'recurring', scope: 'day', freq: 'monthly', interval, monthMode: 'day', monthDay, start: START });
const monthNth = (nth, nthWeekday, interval = 1) => ({ kind: 'recurring', scope: 'day', freq: 'monthly', interval, monthMode: 'nth', nth, nthWeekday, start: START });
const weekList = (interval = 1) => ({ kind: 'recurring', scope: 'week', interval, start: START });
/** Month-list task every `interval` months; `offset` staggers the first month. */
const monthList = (interval = 1, offset = 0) => ({ kind: 'recurring', scope: 'month', interval, start: `2026-${String(1 + offset).padStart(2, '0')}-01` });
const INHERIT = { kind: 'inherit' };
const NONE = { kind: 'none' };

function build(prefix, preset, categories, defs) {
  const tasks = [];
  let order = 0;
  for (const d of defs) {
    const id = `${prefix}-${d.id}`;
    tasks.push({
      id, title: d.title, categoryId: d.cat, schedule: d.when || NONE,
      description: d.desc || '', materials: d.materials || [], notes: d.notes || '', order: ++order,
      related: (d.related || []).map((r, i) => ({ id: `${id}-r${i}`, text: r.text, targetId: r.target ? `${prefix}-${r.target}` : null, offsetDays: r.offset || 0 })),
      // Shipped switched off until the user reactivates it.
      pauses: d.paused ? [{ id: `${id}-z`, from: '2026-01-01', until: null }] : [],
    });
    (d.subs || []).forEach((s, i) => {
      const sub = typeof s === 'string' ? { title: s } : s;
      tasks.push({
        id: `${id}-s${i}`, parentId: id, title: sub.title, categoryId: d.cat, schedule: sub.when || INHERIT,
        description: sub.desc || '', materials: sub.materials || [], order: i + 1,
      });
    });
  }
  return { format: 'organizador-preset', version: 1, preset, categories, tasks, files: [] };
}

// ---------------------------------------------------------------------------

const crianca = build('cr', {
  name: 'Semana da criança',
  color: '#f4511e',
  description: 'Rotinas de uma criança em idade escolar: mochila, refeições, escola, treinos, banho e deitar.',
}, [
  { id: 'cat-escola', name: 'Escola', color: '#3f51b5', shape: '■' },
  { id: 'cat-refeicoes', name: 'Refeições', color: '#33b679', shape: '●' },
  { id: 'cat-higiene', name: 'Higiene', color: '#039be5', shape: '◆' },
  { id: 'cat-atividades', name: 'Atividades', color: '#f4511e', shape: '▲' },
  { id: 'cat-rotina', name: 'Rotina', color: '#8e24aa', shape: '★' },
], [
  { id: 'acordar', title: 'Acordar e vestir', cat: 'cat-rotina', when: weekly(WEEKDAYS, '07:15', 15) },
  {
    id: 'peq-almoco', title: 'Preparar e dar o pequeno-almoço', cat: 'cat-refeicoes', when: daily('07:30', 20),
    desc: 'Pequeno-almoço completo: lacticínio, cereal ou pão e uma peça de fruta.',
  },
  {
    id: 'lanches', title: 'Preparar os lanches da escola', cat: 'cat-refeicoes', when: weekly(WEEKDAYS, '07:45', 10),
    materials: ['Lancheira', 'Garrafa de água', 'Fruta', 'Pão ou bolachas', 'Iogurte'],
    subs: ['Lanche da manhã', 'Lanche da tarde', 'Encher a garrafa de água'],
  },
  {
    id: 'mochila', title: 'Preparar a mochila da escola', cat: 'cat-escola', when: weekly(WEEKDAYS, '07:55', 10),
    desc: 'Confirmar o horário do dia e pôr na mochila apenas o que é preciso.',
    materials: ['Mochila', 'Estojo', 'Cadernos e manuais do dia', 'Caderneta do aluno'],
    subs: ['Cadernos e manuais do dia', 'Estojo completo', 'Trabalhos de casa feitos', 'Lancheira e garrafa de água', 'Verificar recados na caderneta', 'Casaco ou impermeável, conforme o tempo'],
  },
  { id: 'levar', title: 'Levar à escola', cat: 'cat-escola', when: weekly(WEEKDAYS, '08:30', 30) },
  { id: 'buscar', title: 'Ir buscar à escola', cat: 'cat-escola', when: weekly(WEEKDAYS, '17:00', 30) },
  {
    id: 'ed-fisica', title: 'Dia de educação física', cat: 'cat-escola', when: weekly([3]),
    related: [{ text: 'Levar equipamento de educação física e sapatilhas', target: 'mochila' }],
  },
  {
    id: 'natacao', title: 'Treino de natação', cat: 'cat-atividades', when: weekly([2, 4], '17:45', 60),
    desc: 'Chegar 10 minutos antes para trocar de roupa. Lanche leve antes do treino.',
    materials: ['Fato de banho', 'Touca', 'Óculos de natação', 'Toalha', 'Chinelos', 'Muda de roupa interior'],
    related: [
      { text: 'Incluir o saco da natação (fato de banho, touca, óculos, toalha, chinelos)', target: 'mochila' },
      { text: 'Pôr o fato de banho e a toalha a secar' },
    ],
  },
  { id: 'tpc', title: 'Acompanhar os trabalhos de casa', cat: 'cat-escola', when: weekly([1, 3, 5], '18:15', 30) },
  { id: 'jantar', title: 'Preparar e dar o jantar', cat: 'cat-refeicoes', when: daily('19:30', 45) },
  { id: 'almoco-fds', title: 'Preparar e dar o almoço', cat: 'cat-refeicoes', when: weekly([6, 0], '13:00', 45) },
  {
    id: 'banho', title: 'Dar banho', cat: 'cat-higiene', when: daily('20:20', 20),
    materials: ['Toalha', 'Gel de banho', 'Pijama', 'Creme hidratante'],
    subs: [
      'Preparar toalha e pijama',
      { title: 'Lavar o cabelo', when: weekly([1, 3, 5, 0]) },
      { title: 'Cortar as unhas', when: weekList() },
    ],
  },
  { id: 'dentes', title: 'Lavar os dentes (manhã e noite)', cat: 'cat-higiene', when: daily(), subs: ['Manhã', 'Noite'] },
  { id: 'roupa-amanha', title: 'Preparar a roupa do dia seguinte', cat: 'cat-rotina', when: weekly([0, 1, 2, 3, 4], '20:45', 10) },
  { id: 'deitar', title: 'História e deitar', cat: 'cat-rotina', when: daily('21:00', 30) },
  { id: 'lancheira', title: 'Lavar a lancheira e a garrafa de água', cat: 'cat-refeicoes', when: weekly(WEEKDAYS) },
  {
    id: 'ementa', title: 'Planear a ementa da semana', cat: 'cat-refeicoes', when: weekly([0]),
    desc: 'Definir pequenos-almoços, lanches e jantares da semana e fazer a lista de compras.',
  },
  { id: 'recados', title: 'Rever a caderneta, testes e recados da escola', cat: 'cat-escola', when: weekList() },
  { id: 'mensalidades', title: 'Pagar mensalidades (escola e atividades)', cat: 'cat-rotina', when: monthDay(5) },
  { id: 'roupa-serve', title: 'Verificar roupa e calçado que deixou de servir', cat: 'cat-rotina', when: monthList(3) },
  { id: 'saude', title: 'Verificar boletim de vacinas e consultas de rotina', cat: 'cat-rotina', when: monthList(6, 2) },
]);

// ---------------------------------------------------------------------------

const limpeza = build('lc', {
  name: 'Limpeza da casa',
  color: '#039be5',
  description: 'Fichas de limpeza diária, semanal, mensal e limpezas profundas trimestrais e semestrais.',
}, [
  { id: 'cat-cozinha', name: 'Cozinha', color: '#f6bf26', shape: '●' },
  { id: 'cat-wc', name: 'Casas de banho', color: '#039be5', shape: '◆' },
  { id: 'cat-quartos', name: 'Quartos', color: '#7986cb', shape: '■' },
  { id: 'cat-comuns', name: 'Sala e zonas comuns', color: '#33b679', shape: '▲' },
  { id: 'cat-roupa', name: 'Roupa', color: '#ad1457', shape: '★' },
  { id: 'cat-profunda', name: 'Limpeza profunda', color: '#795548', shape: '✚' },
], [
  {
    id: 'cozinha-dia', title: 'Cozinha: limpeza diária', cat: 'cat-cozinha', when: daily(),
    materials: ['Detergente da loiça', 'Esponja', 'Pano de microfibra', 'Spray multiusos'],
    subs: ['Lavar a loiça ou pôr a máquina a lavar', 'Limpar bancadas e placa', 'Limpar o lava-loiça', 'Varrer o chão', 'Despejar o lixo'],
  },
  { id: 'camas', title: 'Fazer as camas e arejar os quartos', cat: 'cat-quartos', when: daily() },
  { id: 'arrumar', title: 'Arrumação rápida da casa (15 minutos)', cat: 'cat-comuns', when: daily() },
  {
    id: 'cozinha-sem', title: 'Cozinha: limpeza semanal', cat: 'cat-cozinha', when: weekly([6]),
    materials: ['Desengordurante', 'Panos de microfibra', 'Esfregona e balde', 'Detergente do chão'],
    subs: ['Limpar as frentes dos armários', 'Limpar o exterior dos eletrodomésticos', 'Desengordurar a placa e os azulejos', 'Limpar e desinfetar o caixote do lixo', 'Lavar o chão', 'Trocar panos da loiça e esfregões'],
  },
  {
    id: 'wc', title: 'Casas de banho: limpeza', cat: 'cat-wc', when: weekly([3, 6]),
    desc: 'Trabalhar de cima para baixo e do mais limpo para o mais sujo. Deixar os produtos atuar alguns minutos antes de esfregar.',
    materials: ['Luvas', 'Detergente de casa de banho', 'Limpa-vidros', 'Desinfetante de sanita', 'Piaçaba', 'Panos (cor exclusiva para WC)'],
    subs: ['Sanita (interior, tampo e exterior)', 'Lavatório e torneiras', 'Duche ou banheira', 'Espelhos', 'Chão', 'Repor papel higiénico e sabonete', 'Despejar o lixo'],
  },
  { id: 'toalhas-maos', title: 'Mudar as toalhas de mãos', cat: 'cat-wc', when: weekly([1, 4]) },
  { id: 'toalhas-banho', title: 'Mudar as toalhas de banho', cat: 'cat-wc', when: weekly([6]) },
  { id: 'tapetes-wc', title: 'Lavar os tapetes das casas de banho', cat: 'cat-wc', when: weekList(2) },
  {
    id: 'quartos', title: 'Quartos: limpeza', cat: 'cat-quartos', when: weekly([5]),
    materials: ['Pano do pó', 'Aspirador', 'Lençóis lavados'],
    subs: [
      'Limpar o pó de móveis e mesas de cabeceira',
      'Aspirar o chão e debaixo da cama',
      'Arrumar roupa e objetos fora do lugar',
      { title: 'Mudar os lençóis', when: weekList() },
      { title: 'Aspirar o colchão', when: monthList() },
      { title: 'Virar ou rodar o colchão', when: monthList(3), desc: 'Rodar o colchão 180° (cabeça para os pés). Se for de duas faces, virar também.' },
      { title: 'Lavar edredões, protetores e almofadas', when: monthList(6, 3) },
    ],
  },
  { id: 'aspirar', title: 'Aspirar a casa', cat: 'cat-comuns', when: weekly([2, 6]) },
  { id: 'chao', title: 'Lavar o chão da casa', cat: 'cat-comuns', when: weekly([6]) },
  { id: 'po', title: 'Limpar o pó da sala e zonas comuns', cat: 'cat-comuns', when: weekList() },
  { id: 'roupa-lavar', title: 'Lavar e estender a roupa', cat: 'cat-roupa', when: weekly([1, 3, 6]), subs: ['Separar por cores e tecidos', 'Pôr a máquina a lavar', 'Estender ou secar', 'Dobrar e arrumar'] },
  { id: 'roupa-ferro', title: 'Passar a ferro', cat: 'cat-roupa', when: weekList() },
  { id: 'reciclagem', title: 'Levar a reciclagem ao ecoponto', cat: 'cat-comuns', when: weekList() },
  { id: 'vidros', title: 'Limpar vidros e janelas', cat: 'cat-comuns', when: monthNth(1, 6), materials: ['Limpa-vidros', 'Rodo', 'Pano de microfibra'] },
  { id: 'rodapes', title: 'Limpar rodapés, portas e interruptores', cat: 'cat-comuns', when: monthList() },
  { id: 'tetos', title: 'Limpar candeeiros e teias dos tetos', cat: 'cat-comuns', when: monthList() },
  { id: 'caixotes', title: 'Lavar e desinfetar os caixotes do lixo', cat: 'cat-cozinha', when: monthList() },
  {
    id: 'trimestral', title: 'Limpeza profunda trimestral', cat: 'cat-profunda', when: monthList(3),
    subs: ['Lavar cortinas e limpar estores', 'Limpar atrás e debaixo dos móveis', 'Limpar o interior dos armários da cozinha', 'Limpar as juntas dos azulejos', 'Lavar capas de sofá e almofadas decorativas', 'Limpar o interior dos caixilhos das janelas'],
  },
  {
    id: 'semestral', title: 'Limpeza profunda semestral', cat: 'cat-profunda', when: monthList(6, 3),
    subs: ['Organizar roupeiros (troca de estação)', 'Lavar paredes e portas onde for necessário', 'Limpar varandas e zonas exteriores', 'Rever a despensa e deitar fora o que está fora de prazo', 'Lavar tapetes e carpetes', 'Limpar estrados e debaixo das camas'],
  },
]);

// ---------------------------------------------------------------------------

const MANUAL = 'Confirme sempre os produtos e procedimentos recomendados no manual do fabricante.';

const eletro = build('el', {
  name: 'Manutenção de eletrodomésticos',
  color: '#0b8043',
  description: 'Rotinas de limpeza e manutenção dos eletrodomésticos da casa, cada um com a sua periodicidade.',
}, [
  { id: 'cat-cozinha', name: 'Eletrodomésticos de cozinha', color: '#f4511e', shape: '●' },
  { id: 'cat-roupa', name: 'Tratamento de roupa', color: '#3f51b5', shape: '■' },
  { id: 'cat-clima', name: 'Climatização', color: '#039be5', shape: '▲' },
  { id: 'cat-limpeza', name: 'Equipamento de limpeza', color: '#8e24aa', shape: '◆' },
  { id: 'cat-exterior', name: 'Exterior', color: '#795548', shape: '★' },
], [
  {
    id: 'cafe', title: 'Máquina de café', cat: 'cat-cozinha', notes: MANUAL,
    desc: 'Manutenção regular para manter o sabor do café e prolongar a vida da máquina.',
    materials: ['Descalcificante próprio', 'Pano macio', 'Escovilhão pequeno', 'Filtro de água de substituição'],
    subs: [
      { title: 'Esvaziar a gaveta de borras e o tabuleiro de pingos', when: daily() },
      { title: 'Lavar o depósito de água e encher com água fresca', when: weekList() },
      { title: 'Lavar o grupo de infusão em água corrente', when: weekList(), desc: 'Retirar o grupo com a máquina desligada, passar por água morna sem detergente e deixar secar ao ar.' },
      { title: 'Limpar o bico de vapor e o sistema de leite', when: weekList() },
      { title: 'Correr um ciclo de descalcificação', when: monthList(2), desc: 'Encher o depósito com água e descalcificante na dose indicada, iniciar o programa de descalcificação e, no fim, enxaguar com dois depósitos de água limpa.' },
      { title: 'Substituir o filtro de água', when: monthList(2, 1) },
    ],
  },
  {
    id: 'lavar-roupa', title: 'Máquina de lavar roupa', cat: 'cat-roupa', notes: MANUAL,
    materials: ['Pano', 'Vinagre branco ou produto de limpeza de máquinas', 'Recipiente raso', 'Escova de dentes velha'],
    subs: [
      { title: 'Limpar a borracha da porta e deixar a porta entreaberta', when: weekList() },
      { title: 'Lavar a gaveta do detergente', when: monthList() },
      { title: 'Correr um ciclo de limpeza do tambor (60–90 °C, sem roupa)', when: monthList() },
      { title: 'Limpar o filtro da bomba de escoamento', when: monthList(3), desc: 'Colocar um recipiente raso e um pano por baixo, abrir o filtro devagar para escoar a água, retirar cotão e objetos e voltar a apertar bem.' },
      { title: 'Verificar mangueiras de entrada e de escoamento', when: monthList(6, 1) },
    ],
  },
  {
    id: 'lavar-loica', title: 'Máquina de lavar loiça', cat: 'cat-cozinha', notes: MANUAL,
    materials: ['Sal regenerador', 'Abrilhantador', 'Produto de limpeza de máquinas', 'Escova pequena'],
    subs: [
      { title: 'Limpar o filtro do fundo', when: weekList() },
      { title: 'Verificar os níveis de sal e de abrilhantador', when: monthList() },
      { title: 'Limpar os braços aspersores (desentupir os orifícios)', when: monthList() },
      { title: 'Limpar as borrachas e as arestas da porta', when: monthList() },
      { title: 'Correr um ciclo de limpeza a quente com produto próprio', when: monthList(2) },
    ],
  },
  {
    id: 'secar-roupa', title: 'Máquina de secar roupa', cat: 'cat-roupa', notes: MANUAL,
    materials: ['Aspirador', 'Pano húmido'],
    subs: [
      { title: 'Limpar o filtro de cotão (após cada utilização)', when: weekList() },
      { title: 'Esvaziar o depósito de água de condensação', when: weekList() },
      { title: 'Limpar o condensador ou o filtro da bomba de calor', when: monthList() },
      { title: 'Limpar os sensores de humidade no tambor', when: monthList(3, 1) },
      { title: 'Aspirar as grelhas de ventilação', when: monthList(6, 2) },
    ],
  },
  {
    id: 'grelhador', title: 'Grelhador a gás', cat: 'cat-exterior', notes: MANUAL,
    materials: ['Escova de arame', 'Desengordurante', 'Água com sabão (teste de fugas)', 'Luvas'],
    subs: [
      { title: 'Escovar as grelhas (após cada utilização)', when: weekList() },
      { title: 'Esvaziar e lavar o tabuleiro de gordura', when: monthList() },
      { title: 'Limpar os queimadores e desobstruir os orifícios', when: monthList(3) },
      { title: 'Testar fugas na mangueira e no redutor com água e sabão', when: monthList(6, 3), desc: 'Com o gás aberto e os queimadores fechados, pincelar as ligações com água e sabão. Se surgirem bolhas, fechar o gás e substituir a peça.' },
      { title: 'Limpeza profunda do interior e verificação da validade da mangueira', when: monthList(12, 3) },
    ],
  },
  {
    id: 'ac', title: 'Ar condicionado', cat: 'cat-clima', notes: MANUAL,
    materials: ['Aspirador', 'Água morna com detergente neutro', 'Pano macio'],
    subs: [
      { title: 'Lavar os filtros da unidade interior', when: monthList(), desc: 'Desligar o aparelho, retirar os filtros, aspirar o pó, lavar com água morna e deixar secar à sombra antes de montar.' },
      { title: 'Limpar as grelhas e a carcaça da unidade interior', when: monthList(3) },
      { title: 'Desobstruir e limpar a unidade exterior', when: monthList(6, 4) },
      { title: 'Marcar a revisão técnica anual (gás e desinfeção)', when: monthList(12, 4) },
    ],
  },
  {
    id: 'microondas', title: 'Micro-ondas', cat: 'cat-cozinha', notes: MANUAL,
    materials: ['Taça com água e limão', 'Pano de microfibra'],
    subs: [
      { title: 'Limpar o interior e a porta', when: weekList() },
      { title: 'Lavar o prato giratório e o suporte', when: weekList() },
      { title: 'Desodorizar com vapor de água e limão', when: monthList(), desc: 'Aquecer uma taça com água e rodelas de limão durante 3 minutos, deixar repousar 5 minutos com a porta fechada e limpar com um pano.' },
    ],
  },
  {
    id: 'forno', title: 'Forno elétrico', cat: 'cat-cozinha', notes: MANUAL,
    materials: ['Desengordurante de forno', 'Esponja não abrasiva', 'Luvas', 'Bicarbonato de sódio'],
    subs: [
      { title: 'Limpar salpicos e derrames', when: weekList() },
      { title: 'Lavar grelhas e tabuleiros', when: monthList() },
      { title: 'Limpar o vidro da porta', when: monthList() },
      { title: 'Limpeza profunda do interior (ou programa de pirólise)', when: monthList(3, 2) },
      { title: 'Verificar a borracha de vedação da porta', when: monthList(6, 2) },
    ],
  },
  {
    id: 'frigorifico', title: 'Frigorífico', cat: 'cat-cozinha', notes: MANUAL,
    materials: ['Água morna com bicarbonato de sódio', 'Pano de microfibra', 'Aspirador'],
    subs: [
      { title: 'Verificar validades e limpar derrames', when: weekList() },
      { title: 'Lavar prateleiras e gavetas', when: monthList() },
      { title: 'Limpar as borrachas das portas', when: monthList(3, 1) },
      { title: 'Desentupir o orifício de drenagem', when: monthList(3, 1) },
      { title: 'Aspirar a grelha traseira ou o condensador', when: monthList(6, 5) },
    ],
  },
  {
    id: 'congelador', title: 'Congelador ou arca congeladora', cat: 'cat-cozinha', notes: MANUAL,
    materials: ['Caixas térmicas', 'Toalhas', 'Espátula de plástico', 'Etiquetas e marcador'],
    subs: [
      { title: 'Organizar e atualizar o inventário', when: monthList(3, 2) },
      { title: 'Descongelar e limpar o interior', when: monthList(6, 2), desc: 'Passar os alimentos para caixas térmicas, desligar o aparelho, deixar o gelo derreter com a porta aberta (nunca usar objetos metálicos), limpar, secar e voltar a ligar.' },
      { title: 'Limpar as borrachas da porta', when: monthList(6, 2) },
    ],
  },
  {
    id: 'exaustor', title: 'Exaustor', cat: 'cat-cozinha', notes: MANUAL,
    materials: ['Desengordurante', 'Água quente', 'Filtro de carvão de substituição'],
    subs: [
      { title: 'Limpar o exterior e os comandos', when: weekList() },
      { title: 'Lavar os filtros metálicos de gordura', when: monthList(), desc: 'Deixar de molho em água quente com desengordurante ou lavar na máquina da loiça, e secar bem antes de montar.' },
      { title: 'Substituir o filtro de carvão ativado', when: monthList(6, 1) },
    ],
  },
  {
    id: 'aspirador', title: 'Aspirador', cat: 'cat-limpeza', notes: MANUAL,
    materials: ['Tesoura', 'Pano seco', 'Saco ou filtro de substituição'],
    subs: [
      { title: 'Esvaziar o depósito ou substituir o saco', when: weekList() },
      { title: 'Lavar ou sacudir os filtros e deixar secar 24 horas', when: monthList() },
      { title: 'Retirar cabelos e fios das escovas e dos rolos', when: monthList() },
      { title: 'Verificar obstruções no tubo e nas juntas', when: monthList(3) },
    ],
  },
]);

// ---------------------------------------------------------------------------

const PEDIATRA = 'Orientações gerais: siga sempre as indicações do pediatra ou do enfermeiro de família.';
const everyDays = (interval, time, duration) => ({ kind: 'recurring', scope: 'day', freq: 'daily', interval, start: START, time, duration });

const bebe = build('bb', {
  name: 'Pais recentes: rotinas do bebé',
  color: '#ad1457',
  description: 'Mamadas ou biberões, fraldas, banho, extração de leite, consultas e vacinas, e introdução alimentar. Ajuste os horários ao ritmo do bebé.',
}, [
  { id: 'cat-alimentacao', name: 'Alimentação do bebé', color: '#33b679', shape: '●' },
  { id: 'cat-higiene', name: 'Higiene', color: '#039be5', shape: '◆' },
  { id: 'cat-saude', name: 'Saúde', color: '#d93025', shape: '✚' },
  { id: 'cat-sono', name: 'Sono e desenvolvimento', color: '#7986cb', shape: '★' },
  { id: 'cat-logistica', name: 'Logística do bebé', color: '#795548', shape: '■' },
  { id: 'cat-pais', name: 'Cuidar dos pais', color: '#8e24aa', shape: '▲' },
], [
  {
    id: 'mamadas', title: 'Amamentação ou biberão (de 3 em 3 horas)', cat: 'cat-alimentacao', when: daily(), notes: PEDIATRA,
    desc: 'Assinale cada mamada ou biberão. Edite as subtarefas para ajustar o número e as horas ao ritmo do bebé; em livre demanda, use-as como registo.\nSe quiser, anote ao lado a mama usada ou a quantidade de leite.',
    materials: ['Almofada de amamentação', 'Fraldas de pano', 'Biberão e leite preparado (se aplicável)', 'Água para quem amamenta'],
    subs: ['06h00', '09h00', '12h00', '15h00', '18h00', '21h00', '00h00', '03h00'],
  },
  {
    id: 'fraldas', title: 'Mudar a fralda (de 3 em 3 horas)', cat: 'cat-higiene', when: daily(),
    desc: 'Mudar a cada mamada e sempre que estiver suja. Limpar da frente para trás, secar bem as pregas e aplicar creme barreira se a pele estiver vermelha.',
    materials: ['Fraldas', 'Toalhitas ou compressas com água', 'Creme barreira', 'Muda de roupa', 'Resguardo'],
    subs: ['06h00', '09h00', '12h00', '15h00', '18h00', '21h00', '00h00', '03h00'],
  },
  {
    id: 'banho', title: 'Dar banho ao bebé', cat: 'cat-higiene', when: everyDays(3, '19:00', 30),
    desc: 'Preparar tudo antes de despir o bebé. Água a cerca de 37 °C e divisão aquecida. Nunca deixar o bebé sozinho na banheira.',
    materials: ['Banheira', 'Termómetro de banho', 'Toalha com capuz', 'Produto de lavagem suave', 'Fralda e roupa limpas', 'Creme hidratante'],
    subs: ['Preparar a roupa, a fralda e a toalha', 'Verificar a temperatura da água', 'Lavar, secar bem as pregas e hidratar', { title: 'Cortar as unhas', when: weekList() }],
  },
  { id: 'higiene-diaria', title: 'Higiene diária: rosto, olhos, nariz e pregas', cat: 'cat-higiene', when: daily(), materials: ['Compressas', 'Soro fisiológico'] },
  {
    id: 'extrair', title: 'Extrair leite', cat: 'cat-alimentacao', when: daily(), notes: PEDIATRA,
    desc: 'Lavar as mãos antes de cada extração. Etiquetar cada recipiente com a data e a hora e guardar logo no frigorífico ou no congelador.',
    materials: ['Bomba de extração', 'Recipientes ou sacos de conservação', 'Etiquetas e caneta'],
    subs: ['Manhã', 'Tarde', 'Noite', 'Etiquetar e guardar o leite'],
  },
  {
    id: 'esterilizar', title: 'Lavar e esterilizar biberões, tetinas e bomba', cat: 'cat-alimentacao', when: daily('21:30', 20),
    materials: ['Escovilhão', 'Detergente', 'Esterilizador'],
  },
  { id: 'vitamina', title: 'Dar a vitamina D (se prescrita)', cat: 'cat-saude', when: daily('09:00', 5) },
  { id: 'barriga', title: 'Tempo de barriga para baixo (acordado e vigiado)', cat: 'cat-sono', when: daily(), desc: 'Vários períodos curtos ao longo do dia, sempre com o bebé acordado e com um adulto ao lado.' },
  { id: 'deitar', title: 'Rotina de deitar', cat: 'cat-sono', when: daily('20:00', 30), subs: ['Baixar a luz e o ruído', 'Última mamada ou biberão', 'Deitar de barriga para cima'] },
  { id: 'peso', title: 'Registar o peso e as medidas no boletim', cat: 'cat-saude', when: weekList() },
  { id: 'roupa', title: 'Lavar a roupa do bebé', cat: 'cat-logistica', when: weekly([2, 5]) },
  { id: 'berco', title: 'Mudar os lençóis do berço', cat: 'cat-logistica', when: weekList() },
  { id: 'stock', title: 'Repor o stock: fraldas, toalhitas, soro e leite', cat: 'cat-logistica', when: weekList() },
  { id: 'saco', title: 'Rever e repor o saco de passeio', cat: 'cat-logistica', when: weekList(), materials: ['Fraldas', 'Toalhitas', 'Resguardo', 'Muda de roupa', 'Fralda de pano', 'Biberão ou leite (se aplicável)'] },
  { id: 'roupa-serve', title: 'Separar a roupa que deixou de servir', cat: 'cat-logistica', when: monthList() },
  {
    id: 'consultas', title: 'Consultas e vacinas do bebé', cat: 'cat-saude', notes: PEDIATRA,
    desc: 'Idades habituais das consultas de vigilância e das vacinas do programa nacional. Confirme sempre as datas no boletim de saúde e no centro de saúde.\nPara cada consulta marcada, edite a subtarefa correspondente: escolha «Pontual», a data e a hora, e ela passa a aparecer no calendário.',
    materials: ['Boletim de saúde infantil', 'Boletim de vacinas', 'Lista de dúvidas para a consulta'],
    subs: [
      { title: 'Confirmar no boletim as próximas consultas e vacinas', when: monthList() },
      ...['Consulta da 1.ª semana de vida', 'Consulta do 1.º mês', 'Consulta e vacinas dos 2 meses', 'Consulta e vacinas dos 4 meses', 'Consulta e vacinas dos 6 meses', 'Consulta dos 9 meses', 'Consulta e vacinas dos 12 meses', 'Consulta dos 15 meses', 'Consulta e vacinas dos 18 meses'].map((title) => ({ title, when: NONE })),
    ],
  },
  {
    id: 'intro', title: 'Introdução alimentar', cat: 'cat-alimentacao', paused: true, notes: PEDIATRA,
    desc: 'Este grupo vem desativado: reative-o quando o pediatra indicar o início da diversificação alimentar (habitualmente entre os 4 e os 6 meses).\nIntroduzir um alimento novo de cada vez e manter alguns dias antes do seguinte, para identificar reações. O leite continua a ser o alimento principal.',
    materials: ['Cadeira de refeição', 'Colher macia', 'Babete', 'Tigela'],
    subs: [
      { title: 'Refeição de sólidos (sopa, papa ou fruta)', when: daily('12:30', 30) },
      { title: 'Introduzir um alimento novo e registar a reação', when: weekList() },
      { title: 'Planear e preparar as sopas e papas da semana', when: weekList() },
      { title: 'Rever com o pediatra os alimentos seguintes', when: monthList() },
    ],
  },
  { id: 'descanso', title: 'Descansar enquanto o bebé dorme', cat: 'cat-pais', when: daily() },
  { id: 'refeicoes-pais', title: 'Refeições e água para quem cuida', cat: 'cat-pais', when: daily() },
  { id: 'turnos', title: 'Combinar os turnos da noite e as tarefas da semana', cat: 'cat-pais', when: weekly([0]) },
  { id: 'pos-parto', title: 'Marcar ou confirmar a consulta de revisão pós-parto', cat: 'cat-pais', when: { kind: 'once', scope: 'month', date: START } },
]);

export const TEMPLATES = [
  { id: 'crianca', icon: 'backpack', data: crianca },
  { id: 'limpeza', icon: 'broom', data: limpeza },
  { id: 'eletro', icon: 'plug', data: eletro },
  { id: 'bebe', icon: 'bottle', data: bebe },
];
