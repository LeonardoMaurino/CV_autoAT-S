// Código do nó "Vagas novas" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Deixa passar só as vagas novas de verdade:
// 1. postadas hoje (ou desde ontem, na rodada das 6h00, que cobre a madrugada).
//    O Apify completa o resultado com vagas antigas quando a busca não tem vagas suficientes;
// 2. que ainda não foram processadas: a mesma vaga pode aparecer em duas buscas
//    ou em duas rodadas seguidas, por causa da folga de 5 min;
// 3. no máximo `maxVagas` por rodada (definido no nó Config).
// Os IDs ficam guardados nos dados estáticos do workflow por 30 dias.
// Obs.: o n8n só grava esses dados em execuções automáticas (workflow ativo),
// então em testes manuais as vagas não ficam marcadas como vistas.
const { maxVagas } = $('Config').first().json;
const primeiraDoDia = $now.hour === 6 && $now.minute < 30;
const desde = (primeiraDoDia ? $today.minus({ days: 1 }) : $today).toISODate();

const memoria = $getWorkflowStaticData('global');
const vistas = memoria.vagasVistas ?? {};
const agora = Date.now();
const TRINTA_DIAS = 30 * 24 * 60 * 60 * 1000;

for (const [id, quando] of Object.entries(vistas)) {
  if (agora - quando > TRINTA_DIAS) delete vistas[id];
}

// Os posts de vaga (só em algumas rodadas) e as vagas do GitHub chegam juntos pelo nó "Vagas do GitHub"
// e entram depois das vagas do LinkedIn, dentro do mesmo limite.
// Post não passa pelo filtro de data: o ator só devolve post que ainda não tinha mandado.
// (nas rodadas do Indeed, o nó "Vagas do Indeed" junta as dele aos extras)
// (na ordem do fluxo: GitHub, remotas, Gupy e Indeed; o último que rodou já traz os extras dos anteriores)
const juntou = ['Vagas do Indeed', 'Vagas da Gupy', 'Vagas remotas', 'Vagas do GitHub'].find((n) => $(n).isExecuted);
const extras = juntou ? $(juntou).first().json.extras ?? [] : [];
const itens = [
  ...$input.all().map((item, i) => ({ json: item.json, pairedItem: { item: i } })),
  ...extras.map((json) => ({ json, pairedItem: { item: 0 } })),
];

// As vagas remotas, da Gupy e do Indeed só chegam nas rodadas dos horários do Config e já vêm limitadas pelo "maxPorRodada" de
// cada uma, então não entram na conta do limite da rodada (senão elas é que ficariam de fora, atrás das do LinkedIn: no primeiro
// teste real as remotas ocuparam as vagas e a Gupy não entrou; e o Indeed coletava ~58 por passada pra mostrar ~10).
const COM_LIMITE_PROPRIO = ['remoto', 'gupy', 'indeed'];
let contadas = 0; // vagas da rodada que contam no limite (as de limite próprio não contam)
const novas = [];
itens.forEach((item) => {
  const id = String(item.json.id ?? String(item.json.link ?? '').split('?')[0]);
  const postada = String(item.json.postedAt ?? '');
  // se a data vier num formato inesperado, não descarta (melhor uma vaga a mais que zero vagas)
  // posts, vagas remotas, da Gupy e do Indeed já chegam filtrados por data (o Indeed pede só as das últimas 24 h) e só aparecem
  // uma vez, então não passam pelo filtro de hoje/ontem (que cortava as postadas ontem à noite)
  const antiga = !['post', 'remoto', 'gupy', 'indeed'].includes(item.json.fonte) && /^\d{4}-\d{2}-\d{2}/.test(postada) && postada.slice(0, 10) < desde;
  // a mesma vaga às vezes vem com 2 IDs no LinkedIn: título + empresa também contam como "já vista"
  const simplifica = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const titulo = simplifica(item.json.title);
  const empresa = simplifica(item.json.companyName);
  // sem empresa não dá pra comparar: "Desenvolvedor Python|" juntaria vagas de empresas diferentes
  const igual = titulo && empresa && `${titulo}|${empresa}`;
  const limitePropio = COM_LIMITE_PROPRIO.includes(item.json.fonte);
  if ((!limitePropio && contadas >= maxVagas) || !id || antiga || vistas[id] || (igual && vistas[igual])) return;
  vistas[id] = agora;
  if (igual) vistas[igual] = agora;
  if (!limitePropio) contadas += 1;
  novas.push(item);
});

memoria.vagasVistas = vistas;
return novas;
