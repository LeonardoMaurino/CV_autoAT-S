// Código do nó "Resumo das vagas" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda no começo de toda rodada (depois do "Config"). Se já chegou a hora de um resumo do dia (avisos.resumoHoras) e ele ainda não
// saiu, monta o resumo com as vagas que o nó "Decide o aviso" deixou guardadas: o "Manda o resumo" envia e o "Limpa o resumo" tira da
// lista só o que foi mesmo enviado (se o Telegram falhar, as vagas esperam o próximo resumo). O resumo das 9h sai na rodada das 9:30
// e não na das 9:00: as buscas por horário (quadros, Gupy, Indeed...) rodam na das :00 e a vaga que elas acham só entra na lista no
// fim daquela rodada, então um resumo das :00 deixaria todas pro horário seguinte. PC desligado? O resumo sai na primeira rodada
// depois, uma vez só. Sem nada a mandar, este nó não devolve item e o fluxo segue sem ele.
const cfg = $('Config').first().json.avisos;
if (!cfg.ativo) return [];

const memoria = $getWorkflowStaticData('global');
const hoje = $today.toISODate();
const hora = $now.hour;
const feitos = memoria.resumoHorarios?.dia === hoje ? memoria.resumoHorarios.horas : [];
const chegou = (h) => h < hora || (h === hora && $now.minute >= 30);
const devidos = cfg.resumoHoras.filter((h) => chegou(h) && !feitos.includes(h));
if (!devidos.length) return [];
// os horários vencidos contam como feitos mesmo sem nada pra mandar: o resumo não sai duas vezes por causa de uma rodada atrasada
memoria.resumoHorarios = { dia: hoje, horas: [...feitos, ...devidos] };

const agora = Date.now();
const DOIS_DIAS = 2 * 24 * 60 * 60 * 1000;
const itens = (memoria.resumoItens ?? []).filter((e) => agora - e.em <= DOIS_DIAS);
memoria.resumoItens = itens;
if (!itens.length) return [];

const silencioso = cfg.silencioDe === cfg.silencioAte ? false
  : cfg.silencioDe > cfg.silencioAte ? hora >= cfg.silencioDe || hora < cfg.silencioAte
    : hora >= cfg.silencioDe && hora < cfg.silencioAte;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const corta = (s, limite) => {
  const letras = [...String(s ?? '')];
  return letras.length > limite ? `${letras.slice(0, limite - 1).join('').trimEnd()}…` : letras.join('');
};
// as vagas das suas áreas vêm antes das outras; em cada grupo, a maior nota primeiro (sem nota por último; empate: a mais nova)
const ordenadas = [...itens].sort((a, b) => (b.area === true) - (a.area === true)
  || (Number.isFinite(b.nota) ? b.nota : -1) - (Number.isFinite(a.nota) ? a.nota : -1) || b.em - a.em);
const doisGrupos = ordenadas.some((e) => e.area === true) && ordenadas.some((e) => e.area !== true);

const bloco = (e, n) => {
  const nota = Number.isFinite(e.nota) ? `<b>${e.nota}%</b> · ` : '';
  const titulo = esc(corta(e.titulo, 90));
  const nome = e.link ? `<a href="${esc(e.link)}">${titulo}</a>` : titulo;
  const onde = [e.empresa && esc(corta(e.empresa, 40)), e.fonte && esc(e.fonte)].filter(Boolean).join(' · ');
  const prompt = e.doc ? ` · <a href="https://docs.google.com/document/d/${esc(e.doc)}/edit">😺</a>` : '';
  const sobre = [e.tenho?.length && `✅ ${esc(e.tenho.join(', '))}`, e.faltam?.length && `⚠️ falta ${esc(e.faltam.join(', '))}`]
    .filter(Boolean).join('   ');
  return [`${n}. ${nota}${nome}${onde ? ` · ${onde}` : ''}${prompt}`, sobre && `     ${sobre}`, e.linha && `     ${esc(e.linha)}`]
    .filter(Boolean).join('\n');
};
const TITULO_GRUPO = { true: '🎯 <b>Das suas áreas</b>', false: '📎 <b>Outras vagas</b>' };
// o Telegram aceita até 4096 caracteres por mensagem DEPOIS de tirar as tags e os endereços dos links, então é o texto que se vê
// que conta (os links do LinkedIn são enormes e não entram). O resumo grande vira várias mensagens, na mesma ordem
const visivel = (html) => html.replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot);/g, '_').length;
const LIMITE = 3500;
const partes = [];
let atual = { blocos: [], chaves: [], tamanho: 0, grupo: null };
ordenadas.forEach((e, i) => {
  const grupo = e.area === true;
  let texto = bloco(e, i + 1);
  const mudouDeGrupo = doisGrupos && grupo !== atual.grupo;
  let extra = mudouDeGrupo ? `${TITULO_GRUPO[grupo]}\n\n` : '';
  if (atual.blocos.length && atual.tamanho + visivel(extra + texto) + 2 > LIMITE) {
    partes.push(atual);
    atual = { blocos: [], chaves: [], tamanho: 0, grupo: null };
    extra = doisGrupos ? `${TITULO_GRUPO[grupo]}\n\n` : '';
  }
  texto = extra + texto;
  atual.blocos.push(texto);
  atual.chaves.push(e.chave);
  atual.tamanho += visivel(texto) + 2;
  atual.grupo = grupo;
});
partes.push(atual);

return partes.map((parte, i) => ({
  json: {
    texto: `📋 <b>Resumo das vagas</b> · ${itens.length} desde o último resumo${partes.length > 1 ? ` (parte ${i + 1} de ${partes.length})` : ''}\n\n`
      + parte.blocos.join('\n\n'),
    silencioso,
    chaves: parte.chaves,
  },
  pairedItem: { item: 0 },
}));
