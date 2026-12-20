/**
 * Conteúdo do plano de 12 semanas (fonte: acompanhamento-12-semanas.xlsx / plano-12-semanas.md).
 * Módulo puro: também é importado pelos testes em Node.
 */

export interface ExerciseDef {
  id: string;
  name: string;
  /** Onde encontrar a máquina/estação na academia. */
  equipment: string;
  muscles: string;
  steps: string[];
  cue: string;
  /** Exercícios sugeridos quando a máquina está ocupada. */
  alternatives: string[];
  videoQuery: string;
}

export interface WorkoutItem {
  exerciseId: string;
  sets: number;
  low: number;
  high: number;
}

export interface WorkoutDef {
  number: number;
  title: string;
  focus: string;
  subtitle: string;
  /** Ordem oficial dos 5 treinos; também define as chaves de progressão. */
  items: WorkoutItem[];
  planB: WorkoutItem[];
}

export const APP_NAME = 'Pedro Treino';
export const PLAN_WEEKS = 12;
export const WORKOUTS_PER_WEEK = 5;
export const HEIGHT_M = 1.75;

const item = (exerciseId: string, sets: number, low: number, high: number): WorkoutItem => ({
  exerciseId,
  sets,
  low,
  high,
});

export const WORKOUTS: WorkoutDef[] = [
  {
    number: 1,
    title: 'Empurrar',
    focus: 'Peito, ombro e tríceps',
    subtitle: 'Treino A',
    items: [
      item('supino-reto-barra', 3, 6, 10),
      item('supino-inclinado-halteres', 3, 8, 12),
      item('desenvolvimento-halteres', 2, 8, 12),
      item('crucifixo-maquina', 2, 12, 15),
      item('elevacao-lateral-halteres', 3, 12, 15),
      item('triceps-polia-corda', 2, 10, 12),
      item('triceps-frances-halter', 2, 10, 12),
    ],
    planB: [
      item('supino-reto-barra', 3, 6, 10),
      item('supino-inclinado-halteres', 2, 8, 12),
      item('desenvolvimento-halteres', 2, 8, 12),
      item('elevacao-lateral-halteres', 2, 12, 15),
      item('triceps-polia-corda', 2, 12, 15),
    ],
  },
  {
    number: 2,
    title: 'Puxar',
    focus: 'Costas, posterior de ombro e bíceps',
    subtitle: 'Treino B',
    items: [
      item('puxada-alta', 3, 8, 12),
      item('remada-curvada-barra', 3, 8, 12),
      item('remada-unilateral-halter', 2, 10, 12),
      item('crucifixo-inverso-maquina', 3, 12, 15),
      item('rosca-direta-barra', 2, 10, 12),
      item('rosca-martelo-halteres', 2, 10, 12),
    ],
    planB: [
      item('puxada-alta', 3, 8, 12),
      item('remada-curvada-barra', 3, 8, 12),
      item('remada-unilateral-halter', 2, 10, 12),
      item('crucifixo-inverso-maquina', 2, 12, 15),
      item('rosca-direta-barra', 2, 12, 15),
    ],
  },
  {
    number: 3,
    title: 'Pernas',
    focus: 'Frente, atrás da coxa, glúteo e panturrilha',
    subtitle: 'Treino C',
    items: [
      item('agachamento-livre-barra', 3, 6, 10),
      item('terra-romeno-barra', 3, 8, 10),
      item('leg-press', 2, 10, 12),
      item('cadeira-extensora', 2, 12, 15),
      item('mesa-flexora', 2, 10, 12),
      item('panturrilha-em-pe', 3, 12, 15),
    ],
    planB: [
      item('agachamento-livre-barra', 3, 6, 10),
      item('terra-romeno-barra', 2, 8, 10),
      item('leg-press', 2, 10, 12),
      item('cadeira-extensora', 2, 12, 15),
      item('panturrilha-em-pe', 2, 15, 20),
    ],
  },
  {
    number: 4,
    title: 'Parte superior',
    focus: 'Peito, costas, ombro, braço e abdômen',
    subtitle: 'Treino D',
    items: [
      item('supino-reto-maquina', 2, 8, 12),
      item('puxada-alta', 2, 8, 12),
      item('remada-baixa-polia', 2, 8, 12),
      item('crucifixo-inverso-maquina', 2, 12, 15),
      item('elevacao-lateral-halteres', 2, 12, 15),
      item('rosca-direta-barra', 2, 10, 12),
      item('triceps-polia-corda', 2, 10, 12),
      item('abdominal-maquina', 3, 10, 15),
    ],
    planB: [
      item('supino-reto-maquina', 3, 8, 12),
      item('puxada-alta', 3, 8, 12),
      item('remada-baixa-polia', 2, 8, 12),
      item('elevacao-lateral-halteres', 2, 12, 15),
      item('rosca-direta-barra', 2, 12, 15),
      item('triceps-polia-corda', 2, 12, 15),
    ],
  },
  {
    number: 5,
    title: 'Parte inferior',
    focus: 'Pernas completas e abdômen',
    subtitle: 'Treino E',
    items: [
      item('agachamento-smith', 2, 8, 12),
      item('agachamento-bulgaro', 2, 8, 12),
      item('stiff-halteres', 2, 10, 12),
      item('cadeira-flexora', 3, 10, 12),
      item('panturrilha-sentada', 3, 12, 15),
      item('elevacao-pernas-barra', 3, 8, 12),
    ],
    planB: [
      item('agachamento-smith', 3, 8, 12),
      item('stiff-halteres', 2, 10, 12),
      item('cadeira-flexora', 3, 10, 12),
      item('agachamento-bulgaro', 2, 10, 12),
      item('panturrilha-sentada', 2, 15, 20),
      item('elevacao-pernas-barra', 2, 12, 15),
    ],
  },
];

export const EXERCISES: Record<string, ExerciseDef> = {
  'supino-reto-barra': {
    id: 'supino-reto-barra',
    name: 'Supino reto com barra',
    equipment: 'Banco reto + barra e anilhas (ou suporte de supino)',
    muscles: 'Peito, ombro anterior e tríceps',
    steps: [
      'Deite no banco com os pés firmes no chão e as mãos um pouco além da largura dos ombros.',
      'Tire a barra do suporte e desça controlado até encostar de leve no peito.',
      'Empurre para cima até esticar os braços, sem travar os cotovelos.',
    ],
    cue: 'Pare com 1–3 repetições sobrando. Nunca vá até a falha no supino.',
    alternatives: ['supino-reto-maquina', 'supino-inclinado-halteres'],
    videoQuery: 'supino reto com barra execução correta',
  },
  'supino-inclinado-halteres': {
    id: 'supino-inclinado-halteres',
    name: 'Supino inclinado com halteres',
    equipment: 'Banco inclinado (30–45°) + par de halteres',
    muscles: 'Peito (porção superior), ombro anterior e tríceps',
    steps: [
      'Ajuste o banco entre 30° e 45° e sente-se com um halter em cada mão apoiado nas coxas.',
      'Deite e leve os halteres na altura do peito, com as palmas viradas para frente.',
      'Empurre para cima sem bater um halter no outro e desça controlado.',
    ],
    cue: 'Mantenha os ombros para trás e os pés firmes no chão.',
    alternatives: ['supino-reto-barra', 'supino-reto-maquina'],
    videoQuery: 'supino inclinado com halteres execução correta',
  },
  'desenvolvimento-halteres': {
    id: 'desenvolvimento-halteres',
    name: 'Desenvolvimento com halteres',
    equipment: 'Banco reto ou inclinado + par de halteres',
    muscles: 'Ombros (deltoides) e tríceps',
    steps: [
      'Sente-se com as costas apoiadas e os halteres na altura dos ombros, palmas para frente.',
      'Empurre os halteres para cima até quase esticar os braços, acima da cabeça.',
      'Desça controlado até a altura dos ombros e repita.',
    ],
    cue: 'Não arqueie a lombar para empurrar. O movimento é dos ombros.',
    alternatives: ['elevacao-lateral-halteres', 'supino-reto-maquina'],
    videoQuery: 'desenvolvimento com halteres sentado execução correta',
  },
  'crucifixo-maquina': {
    id: 'crucifixo-maquina',
    name: 'Crucifixo na máquina',
    equipment: 'Máquina de crucifixo (voador peitoral) ou cross-over na polia',
    muscles: 'Peito',
    steps: [
      'Sente-se com as costas apoiadas e os antebraços ou mãos nos apoios da máquina.',
      'Junte os braços à frente do peito em um abraço, sem esticar demais os cotovelos.',
      'Abra controlado até sentir alongar o peito e volte.',
    ],
    cue: 'Ajuste o assento para que os apoios fiquem na altura do peito.',
    alternatives: ['supino-reto-maquina', 'supino-inclinado-halteres'],
    videoQuery: 'crucifixo na máquina peck deck execução correta',
  },
  'elevacao-lateral-halteres': {
    id: 'elevacao-lateral-halteres',
    name: 'Elevação lateral com halteres',
    equipment: 'Par de halteres (em pé, no espaço livre)',
    muscles: 'Ombros (deltoide lateral)',
    steps: [
      'Em pé, segure um halter em cada mão ao lado do corpo, cotovelos levemente dobrados.',
      'Levante os halteres para os lados até a altura dos ombros, sem encolher os ombros.',
      'Desça controlado e repita.',
    ],
    cue: 'Use carga moderada: o movimento é para os lados, não para frente.',
    alternatives: ['desenvolvimento-halteres', 'crucifixo-inverso-maquina'],
    videoQuery: 'elevação lateral com halteres execução correta',
  },
  'triceps-polia-corda': {
    id: 'triceps-polia-corda',
    name: 'Tríceps na polia (corda)',
    equipment: 'Polia alta com acessório de corda',
    muscles: 'Tríceps',
    steps: [
      'Em pé de frente para a polia, segure a corda com os cotovelos colados ao tronco.',
      'Empurre a corda para baixo até esticar completamente os braços e abra as pontas.',
      'Volte controlado até os antebraços ficarem na horizontal e repita.',
    ],
    cue: 'Os cotovelos ficam parados ao lado do corpo; só os antebraços se movem.',
    alternatives: ['triceps-frances-halter', 'triceps-polia-corda'],
    videoQuery: 'tríceps na polia com corda execução correta',
  },
  'triceps-frances-halter': {
    id: 'triceps-frances-halter',
    name: 'Tríceps francês com halter',
    equipment: 'Banco + um halter (ou halter com as duas mãos)',
    muscles: 'Tríceps',
    steps: [
      'Sente-se no banco, segure o halter com as duas mãos e leve-o acima da cabeça.',
      'Dobre os cotovelos levando o halter para trás da cabeça, mantendo os braços perto do rosto.',
      'Estique os cotovelos para cima até quase travar e desça controlado.',
    ],
    cue: 'Mantenha o tronco firme e os cotovelos apontados para frente.',
    alternatives: ['triceps-polia-corda'],
    videoQuery: 'tríceps francês com halter execução correta',
  },
  'puxada-alta': {
    id: 'puxada-alta',
    name: 'Puxada alta',
    equipment: 'Polia alta com barra ou máquina de puxada (pulldown)',
    muscles: 'Costas (dorsais), bíceps e antebraço',
    steps: [
      'Sente-se, trave as coxas no apoio e segure a barra com as mãos um pouco além dos ombros.',
      'Puxe a barra até a altura do peito, levando os cotovelos para baixo e para trás.',
      'Suba controlado até esticar os braços, sem soltar a barra de repente.',
    ],
    cue: 'Puxe com as costas, não com o corpo para trás. O peito fica aberto.',
    alternatives: ['remada-baixa-polia', 'remada-curvada-barra'],
    videoQuery: 'puxada alta na polia execução correta',
  },
  'remada-curvada-barra': {
    id: 'remada-curvada-barra',
    name: 'Remada curvada com barra',
    equipment: 'Barra e anilhas (ou barra montada)',
    muscles: 'Costas, posterior de ombro e bíceps',
    steps: [
      'Em pé, segure a barra com as mãos um pouco além dos ombros e incline o tronco à frente.',
      'Mantendo as costas retas e os joelhos leves, puxe a barra em direção à barriga.',
      'Desça controlado até esticar os braços e repita.',
    ],
    cue: 'Se as costas começarem a arredondar, a série acabou. Alternativa: remada baixa.',
    alternatives: ['remada-baixa-polia', 'remada-unilateral-halter'],
    videoQuery: 'remada curvada com barra execução correta',
  },
  'remada-unilateral-halter': {
    id: 'remada-unilateral-halter',
    name: 'Remada unilateral com halter',
    equipment: 'Banco + um halter',
    muscles: 'Costas e bíceps',
    steps: [
      'Apoie uma mão e um joelho no banco e segure o halter com a outra mão.',
      'Mantenha as costas retas e puxe o halter em direção ao quadril, com o cotovelo para trás.',
      'Desça controlado e faça todas as repetições; depois troque de lado.',
    ],
    cue: 'Anote a carga de cada lado. Não gire o tronco para puxar.',
    alternatives: ['remada-baixa-polia', 'remada-curvada-barra'],
    videoQuery: 'remada unilateral com halter execução correta',
  },
  'crucifixo-inverso-maquina': {
    id: 'crucifixo-inverso-maquina',
    name: 'Crucifixo inverso na máquina',
    equipment: 'Máquina de crucifixo inverso (voador posterior)',
    muscles: 'Posterior de ombro e parte superior das costas',
    steps: [
      'Sente-se de frente para a máquina e ajuste o assento para que os apoios fiquem na altura dos ombros.',
      'Abra os braços para trás, apertando o posterior do ombro, sem balançar o tronco.',
      'Volte controlado até os braços ficarem à frente e repita.',
    ],
    cue: 'Movimento curto e controlado. Não use impulso com as costas.',
    alternatives: ['remada-unilateral-halter', 'remada-baixa-polia'],
    videoQuery: 'crucifixo inverso na máquina execução correta',
  },
  'rosca-direta-barra': {
    id: 'rosca-direta-barra',
    name: 'Rosca direta com barra',
    equipment: 'Barra reta ou barra W com anilhas',
    muscles: 'Bíceps e antebraço',
    steps: [
      'Em pé, segure a barra com as palmas viradas para cima e os cotovelos junto ao corpo.',
      'Dobre os cotovelos levando a barra até o peito, sem balançar o tronco.',
      'Desça controlado até quase esticar os braços e repita.',
    ],
    cue: 'Se o tronco começar a jogar para trás, reduza a carga.',
    alternatives: ['rosca-martelo-halteres', 'remada-baixa-polia'],
    videoQuery: 'rosca direta com barra execução correta',
  },
  'rosca-martelo-halteres': {
    id: 'rosca-martelo-halteres',
    name: 'Rosca martelo com halteres',
    equipment: 'Par de halteres',
    muscles: 'Bíceps, braquial e antebraço',
    steps: [
      'Em pé, segure os halteres com as palmas viradas para dentro (pega neutra).',
      'Dobre os cotovelos levando os halteres até a altura do peito, sem girar o pulso.',
      'Desça controlado e repita.',
    ],
    cue: 'Cotovelos parados ao lado do corpo; sem balançar os halteres.',
    alternatives: ['rosca-direta-barra', 'remada-unilateral-halter'],
    videoQuery: 'rosca martelo com halteres execução correta',
  },
  'agachamento-livre-barra': {
    id: 'agachamento-livre-barra',
    name: 'Agachamento livre com barra',
    equipment: 'Rack de agachamento + barra e anilhas',
    muscles: 'Quadríceps, glúteos e posterior de coxa',
    steps: [
      'Apoie a barra nos ombros (trapézio), tire do rack e fique em pé com os pés na largura dos ombros.',
      'Desça como se fosse sentar, empurrando o quadril para trás e mantendo o peito aberto.',
      'Suba empurrando o chão com os pés até voltar à posição inicial.',
    ],
    cue: 'Se a técnica cair, use o Smith. Nunca vá até a falha no agachamento.',
    alternatives: ['agachamento-smith', 'leg-press'],
    videoQuery: 'agachamento livre com barra execução correta',
  },
  'terra-romeno-barra': {
    id: 'terra-romeno-barra',
    name: 'Levantamento terra romeno',
    equipment: 'Barra e anilhas (ou barra montada)',
    muscles: 'Posterior de coxa, glúteos e lombar',
    steps: [
      'Em pé, segure a barra na frente das coxas, com os pés na largura do quadril.',
      'Empurre o quadril para trás e desça a barra deslizando perto das pernas, com os joelhos leves.',
      'Sinta alongar atrás da coxa e volte estendendo o quadril, sem arquear a lombar.',
    ],
    cue: 'A barra fica colada nas pernas. Costas retas do início ao fim.',
    alternatives: ['stiff-halteres', 'mesa-flexora'],
    videoQuery: 'levantamento terra romeno execução correta',
  },
  'leg-press': {
    id: 'leg-press',
    name: 'Leg press',
    equipment: 'Máquina leg press (45° ou horizontal)',
    muscles: 'Quadríceps, glúteos e posterior de coxa',
    steps: [
      'Sente-se na máquina com as costas e o quadril apoiados e os pés na plataforma, na largura dos ombros.',
      'Empurre a plataforma até quase esticar os joelhos, sem travar.',
      'Desça controlado até os joelhos chegarem perto do peito e repita.',
    ],
    cue: 'Não deixe o quadril descolar do banco nem trave os joelhos no alto.',
    alternatives: ['agachamento-smith', 'cadeira-extensora'],
    videoQuery: 'leg press 45 execução correta',
  },
  'cadeira-extensora': {
    id: 'cadeira-extensora',
    name: 'Cadeira extensora',
    equipment: 'Cadeira extensora (máquina de quadríceps)',
    muscles: 'Quadríceps',
    steps: [
      'Sente-se com as costas apoiadas e ajuste o rolo na frente do tornozelo, logo acima dos pés.',
      'Estique os joelhos contra a resistência até as pernas ficarem quase retas.',
      'Desça devagar, sem deixar o peso bater, e repita.',
    ],
    cue: 'Ajuste o encosto para o joelho ficar alinhado ao eixo da máquina.',
    alternatives: ['leg-press', 'agachamento-smith'],
    videoQuery: 'cadeira extensora execução correta',
  },
  'mesa-flexora': {
    id: 'mesa-flexora',
    name: 'Mesa flexora',
    equipment: 'Mesa flexora (cadeira de flexão deitada)',
    muscles: 'Posterior de coxa',
    steps: [
      'Deite-se de barriga para baixo com os joelhos para fora da borda e o rolo atrás dos tornozelos.',
      'Segure as alças e dobre os joelhos puxando o peso em direção ao quadril.',
      'Desça controlado até quase esticar as pernas e repita.',
    ],
    cue: 'Não levante o quadril do apoio para conseguir puxar mais.',
    alternatives: ['cadeira-flexora', 'stiff-halteres'],
    videoQuery: 'mesa flexora execução correta',
  },
  'panturrilha-em-pe': {
    id: 'panturrilha-em-pe',
    name: 'Panturrilha em pé',
    equipment: 'Máquina de panturrilha em pé (ou step + halteres)',
    muscles: 'Panturrilhas (gêmeos)',
    steps: [
      'Em pé na máquina, apoie os ombros e deixe os calcanhares livres para subir e descer.',
      'Fique na ponta dos pés o mais alto que conseguir e segure um instante.',
      'Desça bem devagar, sentindo alongar a panturrilha, e repita.',
    ],
    cue: 'Amplitude total e descida lenta valem mais do que carga alta.',
    alternatives: ['panturrilha-sentada', 'leg-press'],
    videoQuery: 'panturrilha em pé na máquina execução correta',
  },
  'supino-reto-maquina': {
    id: 'supino-reto-maquina',
    name: 'Supino reto na máquina',
    equipment: 'Máquina de supino reto (chest press)',
    muscles: 'Peito, ombro anterior e tríceps',
    steps: [
      'Ajuste o assento para que as pegadas fiquem na altura do peito.',
      'Empurre a máquina para frente até esticar os braços, sem travar os cotovelos.',
      'Volte controlado até sentir alongar o peito e repita.',
    ],
    cue: 'Costas e cabeça apoiadas no banco; não empurre com o corpo.',
    alternatives: ['supino-reto-barra', 'supino-inclinado-halteres'],
    videoQuery: 'supino reto na máquina execução correta',
  },
  'remada-baixa-polia': {
    id: 'remada-baixa-polia',
    name: 'Remada baixa na polia',
    equipment: 'Polia baixa com triângulo ou barra curta',
    muscles: 'Costas, posterior de ombro e bíceps',
    steps: [
      'Sente-se com os pés apoiados e os joelhos levemente dobrados, segurando o triângulo.',
      'Puxe o triângulo até a barriga, mantendo as costas retas e os cotovelos junto ao corpo.',
      'Estique os braços controlado, sem deixar o tronco cair para frente, e repita.',
    ],
    cue: 'Peito aberto e ombros longe das orelhas. Não jogue o tronco para trás.',
    alternatives: ['remada-curvada-barra', 'remada-unilateral-halter'],
    videoQuery: 'remada baixa na polia execução correta',
  },
  'abdominal-maquina': {
    id: 'abdominal-maquina',
    name: 'Abdominal na máquina',
    equipment: 'Máquina de abdominal (ou colchonete para prancha)',
    muscles: 'Abdômen',
    steps: [
      'Sente-se na máquina com os pés presos e segure as alças ou apoie os antebraços.',
      'Junte o peito aos joelhos, arredondando a coluna de forma controlada.',
      'Volte devagar até quase esticar o tronco e repita. Alternativa: prancha de 30 a 45 s.',
    ],
    cue: 'Expire ao contrair. Não puxe com o impulso dos braços.',
    alternatives: ['elevacao-pernas-barra'],
    videoQuery: 'abdominal na máquina execução correta',
  },
  'agachamento-smith': {
    id: 'agachamento-smith',
    name: 'Agachamento no Smith',
    equipment: 'Máquina Smith (barra guiada nos trilhos)',
    muscles: 'Quadríceps, glúteos e posterior de coxa',
    steps: [
      'Posicione a barra guiada nos ombros, com os pés um pouco à frente do corpo.',
      'Destrave a barra e desça até a coxa passar da paralela, mantendo o tronco firme.',
      'Empurre o chão para subir e destrave a barra com segurança ao terminar.',
    ],
    cue: 'Use o Smith quando a técnica do agachamento livre cair. Não trave os joelhos no alto.',
    alternatives: ['agachamento-livre-barra', 'leg-press'],
    videoQuery: 'agachamento no smith execução correta',
  },
  'agachamento-bulgaro': {
    id: 'agachamento-bulgaro',
    name: 'Agachamento búlgaro',
    equipment: 'Banco + par de halteres',
    muscles: 'Quadríceps e glúteos',
    steps: [
      'Fique de costas para o banco, apoie o peito do pé de trás no banco e segure os halteres ao lado do corpo.',
      'Desça numa perna só, mantendo o tronco firme e o joelho da frente alinhado ao pé.',
      'Suba empurrando o chão com a perna da frente. Faça todas as repetições e troque de perna.',
    ],
    cue: 'Distância do pé da frente: o suficiente para descer reto, sem dor no joelho.',
    alternatives: ['agachamento-smith', 'leg-press'],
    videoQuery: 'agachamento búlgaro com halteres execução correta',
  },
  'stiff-halteres': {
    id: 'stiff-halteres',
    name: 'Stiff com halteres',
    equipment: 'Par de halteres',
    muscles: 'Posterior de coxa, glúteos e lombar',
    steps: [
      'Em pé, segure os halteres na frente das coxas, com as palmas viradas para dentro e os joelhos leves.',
      'Empurre o quadril para trás e desça os halteres rente às pernas até sentir alongar atrás da coxa.',
      'Volte estendendo o quadril, sem arquear a lombar.',
    ],
    cue: 'O movimento é do quadril para trás, não das costas para baixo.',
    alternatives: ['terra-romeno-barra', 'mesa-flexora'],
    videoQuery: 'stiff com halteres execução correta',
  },
  'cadeira-flexora': {
    id: 'cadeira-flexora',
    name: 'Cadeira flexora',
    equipment: 'Cadeira flexora (flexora sentada ou deitada)',
    muscles: 'Posterior de coxa',
    steps: [
      'Sente-se (ou deite-se) na máquina e ajuste o rolo atrás dos tornozelos.',
      'Dobre os joelhos puxando o peso até onde conseguir, sem tirar as costas do apoio.',
      'Volte controlado até quase esticar as pernas e repita.',
    ],
    cue: 'Se a máquina da academia for a deitada, o movimento é o mesmo da mesa flexora.',
    alternatives: ['mesa-flexora', 'stiff-halteres'],
    videoQuery: 'cadeira flexora sentada execução correta',
  },
  'panturrilha-sentada': {
    id: 'panturrilha-sentada',
    name: 'Panturrilha sentada',
    equipment: 'Máquina de panturrilha sentada',
    muscles: 'Panturrilhas (sóleo)',
    steps: [
      'Sente-se na máquina com os joelhos sob os apoios e a parte da frente dos pés na plataforma.',
      'Suba na ponta dos pés o máximo que conseguir e segure um instante.',
      'Desça devagar até sentir alongar a panturrilha e repita.',
    ],
    cue: 'Não use impulso: suba e desça em amplitude total.',
    alternatives: ['panturrilha-em-pe', 'leg-press'],
    videoQuery: 'panturrilha sentada na máquina execução correta',
  },
  'elevacao-pernas-barra': {
    id: 'elevacao-pernas-barra',
    name: 'Elevação de pernas na barra',
    equipment: 'Barra fixa ou estação de elevação de pernas (com apoio de braços)',
    muscles: 'Abdômen e flexores do quadril',
    steps: [
      'Pendure-se na barra (ou use os apoios de braços) com o corpo firme e as pernas juntas.',
      'Levante os joelhos em direção ao peito, sem balançar o corpo.',
      'Desça controlado até quase esticar as pernas e repita.',
    ],
    cue: 'Se balançar, controle a descida. O abdômen comanda o movimento.',
    alternatives: ['abdominal-maquina'],
    videoQuery: 'elevação de pernas na barra execução correta',
  },
};

export const EXERCISE_LIST: ExerciseDef[] = Object.values(EXERCISES);

export function exerciseById(id: string): ExerciseDef {
  return (
    EXERCISES[id] ?? {
      id,
      name: id,
      equipment: 'Equipamento da academia',
      muscles: '',
      steps: [],
      cue: '',
      alternatives: [],
      videoQuery: id,
    }
  );
}

export function workoutByNumber(n: number): WorkoutDef {
  return WORKOUTS.find((w) => w.number === n) ?? WORKOUTS[0];
}

export function canonicalItem(workoutNumber: number, exerciseId: string): WorkoutItem | undefined {
  return workoutByNumber(workoutNumber).items.find((i) => i.exerciseId === exerciseId);
}

/** Séries efetivas conforme a fase do plano (espelha as regras do plano em texto). */
export function effectiveSets(planned: number, week: number): number {
  if (week <= 2) return Math.min(planned, 2);
  if (week === 7) return Math.max(1, Math.ceil(planned / 2));
  return planned;
}

export interface PhaseInfo {
  key: 'base' | 'volume' | 'deload' | 'intense' | 'extra';
  label: string;
  short: string;
  rir: string;
  note: string;
}

export function phaseForWeek(week: number): PhaseInfo {
  if (week <= 2) {
    return {
      key: 'base',
      label: 'Semanas 1–2 · Base',
      short: 'Base',
      rir: 'RIR 3–4',
      note: '2 séries por exercício, parando com 3–4 repetições sobrando. Sem pressa de bater a lista inteira.',
    };
  }
  if (week === 7) {
    return {
      key: 'deload',
      label: 'Semana 7 · Deload',
      short: 'Deload',
      rir: 'RIR 3',
      note: 'Semana leve: mesma carga, metade das séries. Aproveite para medir a barriga e tirar fotos novas.',
    };
  }
  if (week >= 8 && week <= 12) {
    return {
      key: 'intense',
      label: 'Semanas 8–12 · Apertar',
      short: 'Apertar',
      rir: 'RIR 1–2',
      note: 'Volume completo. Pare com 1–2 repetições sobrando, capriche na execução e ajuste as calorias se o peso travar.',
    };
  }
  if (week > 12) {
    return {
      key: 'extra',
      label: 'Depois das 12 semanas',
      short: 'Manutenção',
      rir: 'RIR 1–2',
      note: 'Continue treinando em ciclos de 5 treinos. Mantenha a técnica e a progressão de carga.',
    };
  }
  return {
    key: 'volume',
    label: 'Semanas 3–6 · Volume completo',
    short: 'Volume',
    rir: 'RIR 2',
    note: 'Volume completo da tabela. Pare com 2 repetições sobrando e comece a subir carga.',
  };
}

export const PLAN_NOTES = {
  warmup: '5 min de bike ou esteira + 1 a 2 séries leves no primeiro exercício do dia.',
  rest: '2 a 2,5 min nos exercícios grandes; 1 min nos pequenos (braço, panturrilha, abdômen).',
  failure: 'Pare com 1 a 3 repetições sobrando. Só na última série dos exercícios pequenos você pode chegar perto da falha. Nunca vá à falha em agachamento, supino, remada ou terra.',
  progression:
    'Quando fizer todas as séries no topo da faixa, aumente 2,5 kg e volte para o número de baixo. Enquanto não conseguir, mantenha a carga e tente 1 repetição a mais.',
  planB: 'Plano B (30 min): nunca corte o primeiro exercício — corte séries e exercícios do fim da lista. 15 minutos também contam: faça os 2 primeiros exercícios com 2 séries.',
  sleep: 'Dormiu menos de 6 h? Mantenha o treino, tire 1 série dos exercícios pequenos e não aumente carga nesse dia.',
  superset: 'Braço, panturrilha e abdômen podem ser feitos em supersérie (um seguido do outro) para ganhar tempo.',
  order: 'A ordem é o que vale: cumpra os 5 treinos na sequência, sem dia fixo. Descanse 1 dia após o 3º e após o 5º treino.',
};

export const ATTRIBUTION = {
  dataset: 'Open Exercises Dataset',
  author: 'Laurent Wu',
  license: 'CC BY 4.0',
  repoUrl: 'https://github.com/laurentwu/open-exercises-dataset',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  note: 'As animações e os quadros de referência foram adaptados: recortados e convertidos para WebP. As imagens de referência são quadros das animações, não fotos da sua academia.',
};
