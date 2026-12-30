// Código do nó "Monta currículo" do workflow do currículo (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Recebe a escolha do Claude pra vaga, confere tudo e monta o HTML do currículo a partir do currículo base.
// O base é o "mestre": guarda muito material verdadeiro, e o Claude é o editor: decide por vaga o que entra, em que ordem, com que
// redação e com quais termos. A confiança vem das regras abaixo, conferidas aqui (nada que o Claude escreve sai sem passar por elas):
//  - título: um dos títulos permitidos. Empresa, cargo, período e formação nunca mudam: vêm sempre do base;
//  - competências: só as do base, ou um nome equivalente que o dono declarou em "termos" (pode deixar de fora as que não têm a
//    ver com a vaga, até 36 no total);
//  - resumo e frase da carta (textos livres): só palavras do base (inclui os termos "usei" e os nomes equivalentes) e palavras
//    comuns de ligação; números só junto da frase original e nada de senioridade, grau ou certificado que o base não tenha;
//  - tópico reescrito ({ de, texto }, até 240 caracteres): o mesmo fato com outras palavras. Só vale palavra dos tópicos da MESMA
//    experiência ou projeto e dos termos declarados pra ela no campo "onde" (e os equivalentes): o Docker do bot de vagas não
//    aparece como se tivesse sido usado num robô de RPA. Número, nível, grau e certificado só os do tópico de origem;
//  - "Em estudo": só termos declarados como nivel "estudo" (hoje, a AWS) e só se a vaga pedir; nunca no resumo, nos tópicos nem na carta;
//  - "estudar": o que a vaga pede e o dono não tem, parecido com algo que ele usa. Não vai pro currículo: vai pra mensagem do Telegram.
//    É um extra: sugestão com problema é descartada, não derruba a candidatura.
// Limite conhecido: conferir por palavras não prova que uma frase reescrita é verdadeira ("implementei a integração entre SAP e
// AWS" usa só palavras conhecidas e pode ser falso). Por isso cada tópico reescrito sai em "reescritas" (tópico de origem + texto
// novo) e vai pra mensagem do Telegram da candidatura, pra conferir no rascunho. O "papel" e os "cuidados" de cada projeto (por
// exemplo, "participei" virar "construí") o código não confere: essa regra está no prompt do Claude.
// Base no formato antigo (sem "termos") funciona como antes: o Claude só escolhe e reordena, e o que ele não cita continua lá.
// Vaga em inglês usa o currículo base em inglês (se existir): currículo, resumo e frase saem em inglês.
// Escolha recusada volta pro Claude com o motivo; sem escolha boa, vai o PDF de sempre do Drive.
// Candidatura vencida (acao 'padrao') passa direto: vai com o PDF de sempre.
const { acao, vaga } = $json;
// a carta traz um marcador onde entra a frase do Claude; sem frase (ou sem Claude), o marcador some
const MARCADOR = /<p>\{\{FRASE\}\}<\/p>\n?/;
if (acao === 'padrao') {
  return { json: { acao, vaga: { ...vaga, corpo: String(vaga.corpo ?? '').replace(MARCADOR, '') }, ok: true, erros: [], html: '' } };
}
const escolha = $json.escolha ?? {};

// o seu currículo base em português e em inglês (a ferramenta curriculo_base mostra pro Claude o mesmo, sem as suas anotações)
const basePt = /*CURRICULO_BASE*/ {};
const baseEn = /*CURRICULO_BASE_EN*/ null;
const base = vaga.idioma === 'en' && baseEn ? baseEn : basePt;
const en = base.idioma === 'en';

const erros = [];
// o que o Claude manda como lista tem que ser lista: outro tipo vira erro pra ele corrigir, em vez de quebrar o nó
const listaDe = (valor, nome) => {
  if (valor === undefined || valor === null) return undefined;
  if (Array.isArray(valor)) return valor;
  erros.push(`"${nome}" precisa ser uma lista (veio ${typeof valor})`);
  return [];
};
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// palavras sem acento ("c++" e "c#" ficam inteiros); singular/plural contam como a mesma palavra
const palavrasDe = (s) => norm(s).match(/[a-z0-9]+(?:[+#]+)?/g) ?? [];
const ehNumero = (w) => /^\d+$/.test(w);
const singularPt = (w) => (/(oes|aes)$/.test(w) ? `${w.slice(0, -3)}ao` : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
const singularEn = (w) => (/ies$/.test(w) && w.length > 4 ? `${w.slice(0, -3)}y`
  : /(sses|shes|ches|xes|zes)$/.test(w) ? w.slice(0, -2)
    : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const singular = en ? singularEn : singularPt;

// palavras comuns que o texto livre pode usar sem estar no base (ligação e verbos genéricos; nada que afirme um fato novo).
// Pra liberar mais alguma, ponha em "palavras_extras" no currículo base.
const COMUNS_PT = `a o as os um uma uns umas de do da dos das em no na nos nas num numa por pelo pela pelos pelas para pra com sem sob sobre
  entre ate ao aos e ou mas que como se ja tambem mais menos muito muita muitos muitas bem so apenas alem ainda quando onde qual quais
  seu sua seus suas meu minha meus minhas eu me mim ele ela eles elas isso isto esse essa esses essas este esta estes estas aquele aquela
  cada todo toda todos todas outro outra outros outras mesmo mesma proprio propria sou foi era ser sendo estou estar estao tenho tem ter
  tendo ha vou vai posso pode podem busco procuro quero experiencia experiencias atuo atuar atuacao atuando trabalho trabalhar trabalhando
  foco focado focada area areas vaga oportunidade posicao empresa time equipe equipes projeto projetos solucao solucoes desenvolvimento
  desenvolvo desenvolvi desenvolver desenvolvendo crio criei criar criacao construo construi construir implemento implementei implementar
  implementacao automatizo automatizei automatizar automatizando automacao automacoes integro integrei integrar integracao integracoes
  monitoro monitorar mantenho manter manutencao evoluo evoluir analiso analisar analise utilizo utilizar uso usar aplico aplicar
  processos processo rotinas rotina tarefas tarefa dados sistemas sistema ferramentas ferramenta tecnologias tecnologia tecnico tecnica
  conhecimento conhecimentos habilidade habilidades capacidade melhoria melhorias melhorar eficiencia produtividade qualidade resultado
  resultados ambiente ambientes negocio negocios operacao operacoes cliente clientes usuario usuarios
  sao foram fui hoje atualmente atual agora requisito requisitos pede pedem pedido procura procuram exige exigem alinhado alinhada
  alinhados alinha alinham combina combinam aproxima aproximam proximo proxima relacionado relacionada relacionados similar semelhante
  parecido ligado interesse interessado interessada relevante relevantes ajudar ajuda contribuir contribuo entregar entrego entrega
  assim portanto pois porque nesse nessa neste nesta disso dessa desse nisso entao dentro junto juntos forma maneira tipo tipos ponto
  pontos parte partes gero gerei gerar geracao realizo realizei realizar`;
const COMUNS_EN = `a an the and or but nor so yet of in on at to for with without by from as into onto about over under between among
  through during before after above below up down out off than then that this these those there here it its i me my mine we us our ours
  you your he him his she her they them their is am are was were be been being have has had having do does did doing done can could will
  would shall should may might must not no also only just more most less least very much many some any each every all both either neither
  other another such own same too including like experience experiences experienced work works worked working focus focused area areas role
  position opportunity company team teams project projects solution solutions development develop developed developing build built building
  create created creating implement implemented implementing implementation automate automated automating automation integrate integrated
  integrating integration monitor monitored monitoring maintain maintained maintaining maintenance evolve evolved analyze analyzed analyzing
  analysis use used using apply applied applying process processes routine routines task tasks data system systems tool tools technology
  technologies technical knowledge skill skills ability improve improved improving improvement efficiency productivity quality result
  results environment environments business operation operations client clients user users support supported deliver delivered help helped
  looking seek seeking contribute contributed strong solid
  which who whom whose what when where while because since therefore thus currently now today relevant similar aligned matches match
  matching fit fits requirement requirements asks ask asked requires require required close closely related relates relate directly
  part parts way ways kind type types point points bring brings brought add adds added value within across along alongside together
  well able interested interest generate generated generating perform performed performing`;
const comuns = (en ? COMUNS_EN : COMUNS_PT).split(/\s+/).filter(Boolean);
const comunsSet = new Set(comuns.map(singular));
const extras = (base.palavras_extras ?? []).flatMap(palavrasDe);

// palavras que afirmam nível, grau ou título: só valem no mesmo contexto em que já aparecem no base
// (ex.: "ERP Senior" é o nome do sistema e continua valendo; "Desenvolvedor Senior" não)
const SENSIVEIS = new Set((en
  ? ['senior', 'junior', 'mid', 'lead', 'leader', 'manager', 'director', 'head', 'master', 'phd', 'doctorate', 'doctoral',
    'certified', 'certification', 'specialist', 'expert', 'principal', 'staff']
  : ['senior', 'pleno', 'junior', 'especialista', 'lider', 'lead', 'gerente', 'coordenador', 'diretor', 'head', 'mestre',
    'mestrado', 'doutor', 'doutorado', 'phd', 'certificado', 'certificacao', 'certified', 'pos']).map(singular));

// ---------- os termos do dono: o que ele usou ("usei") e o que só está estudando ("estudo") ----------
// (um base sem "termos" funciona como antes: o Claude só escolhe e reordena o que já está lá)
const termos = (base.termos ?? []).map((t) => ({
  nome: String(t?.nome ?? '').trim(),
  equivale: (t?.equivale ?? []).map((x) => String(x).trim()).filter(Boolean),
  nivel: t?.nivel === 'estudo' ? 'estudo' : 'usei',
  onde: (t?.onde ?? []).map(String),
})).filter((t) => t.nome);
const mestre = termos.length > 0;
const usei = termos.filter((t) => t.nivel === 'usei');
const estudo = termos.filter((t) => t.nivel === 'estudo');
const nomesDe = (t) => [t.nome, ...t.equivale];
const seq = (s) => ` ${palavrasDe(s).map(singular).join(' ')} `;
const aparece = (texto, nome) => {
  const n = seq(nome);
  return n.trim() !== '' && seq(texto).includes(n);
};
const citaTermo = (texto, t) => nomesDe(t).some((n) => aparece(texto, n));
const MAX_COMPETENCIAS = 36;

// tudo que o dono escreveu no base (fora contato, links e as anotações _, papel, cuidados, codigo e cliente), mais os nomes dos
// termos "usei" e os equivalentes. Os termos "estudo" ficam de fora de propósito.
const trechos = [base.titulo, ...(base.titulos ?? []), base.resumo,
  ...(base.competencias ?? []).flatMap((g) => [g.rotulo, ...g.itens]),
  ...(base.experiencias ?? []).flatMap((e) => [e.cargo, e.empresa, ...e.itens]),
  ...(base.formacao ?? []).flatMap((f) => [f.curso, f.instituicao]),
  ...(base.projetos ?? []).flatMap((p) => [p.nome, p.detalhe, ...p.itens]),
  ...(base.cursos ?? []).flatMap((c) => [c.rotulo, c.texto]),
  ...usei.flatMap(nomesDe),
].filter(Boolean);
const grams = new Set(); // todas as sequências de 1 a 4 palavras do base
const doBase = [];
for (const t of trechos) {
  const w = palavrasDe(t);
  doBase.push(...w);
  for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= w.length; i++) grams.add(w.slice(i, i + n).join(' '));
}
const vocabGlobal = new Set([...doBase, ...comuns, ...extras].map(singular));

const avisoEstudo = (t, rotulo) => `"${t.nome}" está declarado como "estudo": só pode aparecer na linha "${en ? 'Currently learning' : 'Em estudo'}", nunca em ${rotulo}`;

// texto livre (resumo, frase da carta): só palavras do base e comuns, números só junto da frase original, nível/grau só no
// contexto do base e nada de termo "estudo"
function confereLivre(texto, rotulo) {
  const ws = palavrasDe(texto);
  const desconhecidas = [...new Set(ws.filter((w) => !ehNumero(w) && !vocabGlobal.has(singular(w))))];
  if (desconhecidas.length) {
    erros.push(`${rotulo} usa palavras que não estão no currículo base: ${desconhecidas.slice(0, 15).join(', ')}. `
      + 'Reescreva usando só palavras do currículo base (e palavras comuns de ligação)');
  }
  ws.forEach((w, i) => {
    if (ehNumero(w) && !grams.has(ws.slice(i, i + 4).join(' '))) {
      erros.push(`o número "${w}" (${rotulo}) só pode aparecer junto da frase original do currículo base ("${ws.slice(i, i + 4).join(' ')}" não está lá)`);
    }
    // vale só se a palavra aparece no base ao lado de uma das vizinhas (a anterior ou a seguinte)
    const noContexto = (i > 0 && grams.has(`${ws[i - 1]} ${w}`)) || (i < ws.length - 1 && grams.has(`${w} ${ws[i + 1]}`));
    if (SENSIVEIS.has(singular(w)) && !noContexto) {
      erros.push(`"${w}" (nível, grau ou certificação, ${rotulo}) não aparece assim no currículo base`);
    }
  });
  for (const t of estudo) if (citaTermo(texto, t)) erros.push(avisoEstudo(t, rotulo));
}

// vocabulário de UM lugar (experiência ou projeto): palavras dos tópicos dele, termos declarados pra ele (campo "onde") e os
// equivalentes dos termos que já aparecem ali
function vocabLocal(lugar) {
  const textos = [lugar.cargo, lugar.empresa, lugar.nome, lugar.detalhe, ...(lugar.itens ?? [])].filter(Boolean);
  const set = new Set([...textos.flatMap(palavrasDe), ...comuns, ...extras].map(singular));
  const contexto = textos.join(' | ');
  for (const t of usei) {
    if (citaTermo(contexto, t) || t.onde.includes(lugar.id)) for (const n of nomesDe(t)) palavrasDe(n).forEach((w) => set.add(singular(w)));
  }
  return set;
}
const conteudo = (s) => [...new Set(palavrasDe(s).filter((w) => !ehNumero(w) && w.length > 2).map(singular).filter((w) => !comunsSet.has(w)))];

// tópico reescrito: o mesmo fato com outras palavras
function confereTopico(lugar, d, texto, rotulo) {
  const origem = lugar.itens[d];
  if (texto.length < 15) erros.push(`${rotulo} está curto demais`);
  if (texto.length > 240) erros.push(`${rotulo} tem ${texto.length} caracteres; o máximo é 240`);
  const ws = palavrasDe(texto);
  const vocab = vocabLocal(lugar);
  const desconhecidas = [...new Set(ws.filter((w) => !ehNumero(w) && !vocab.has(singular(w))))];
  if (desconhecidas.length) {
    erros.push(`${rotulo} usa palavras que não estão em ${lugar.empresa ?? lugar.nome}: ${desconhecidas.slice(0, 15).join(', ')}. `
      + 'Use só palavras dos tópicos dessa experiência ou projeto (ou termos declarados pra ela no campo "onde")');
  }
  const numerosOrigem = new Set(palavrasDe(origem).filter(ehNumero));
  for (const w of ws) if (ehNumero(w) && !numerosOrigem.has(w)) erros.push(`o número "${w}" (${rotulo}) não está no tópico de origem`);
  const sensOrigem = new Set(palavrasDe(origem).map(singular).filter((w) => SENSIVEIS.has(w)));
  for (const w of ws) {
    if (SENSIVEIS.has(singular(w)) && !sensOrigem.has(singular(w))) erros.push(`"${w}" (nível, grau ou certificação, ${rotulo}) não está no tópico de origem`);
  }
  for (const t of estudo) if (citaTermo(texto, t)) erros.push(avisoEstudo(t, rotulo));
  const cOrigem = conteudo(origem);
  const cNovo = new Set(conteudo(texto));
  if (cOrigem.filter((w) => cNovo.has(w)).length < Math.min(3, cOrigem.length)) {
    erros.push(`${rotulo} não parece o mesmo fato do tópico de origem ("${origem.slice(0, 60)}..."): mantenha as palavras principais dele`);
  }
}

// ---------- título: um dos permitidos ----------
const titulos = [...new Set([base.titulo, ...(base.titulos ?? [])])];
const pedidoTitulo = String(escolha.titulo ?? base.titulo).trim();
const titulo = titulos.find((t) => norm(t) === norm(pedidoTitulo));
if (!titulo) erros.push(`o título "${pedidoTitulo.slice(0, 80)}" não é um dos títulos permitidos: ${titulos.join(' | ')}`);

// ---------- resumo: texto livre, mas só com o que o base sustenta ----------
const resumo = String(escolha.resumo ?? base.resumo).replace(/\s+/g, ' ').trim() || base.resumo;
if (resumo.length > 900) erros.push(`o resumo tem ${resumo.length} caracteres; o máximo é 900`);
confereLivre(resumo, 'o resumo');

// ---------- frase da carta: 1 ou 2 frases curtas ligando a vaga a algo do base (opcional) ----------
const frase = String(escolha.frase_carta ?? '').replace(/\s+/g, ' ').trim();
if (frase) {
  if (frase.length > 320 || (frase.match(/[.!?](\s|$)/g) ?? []).length > 2) {
    erros.push('a frase da carta deve ter no máximo 2 frases e 320 caracteres');
  }
  confereLivre(frase, 'a frase da carta');
}
// (função de troca, não texto: o texto da frase pode ter "$&" ou "$`", que o replace trataria como comando)
const corpo = String(vaga.corpo ?? '').replace(MARCADOR, () => (frase ? `<p>${esc(frase)}</p>\n` : ''));

// ---------- competências: itens só do base (ou um nome equivalente declarado) ----------
// base mestre: o Claude escolhe o que fica (pode tirar o que não tem a ver com a vaga, até 36 no total);
// base antigo: nada some, o que ele não cita entra depois, na ordem do base
const nomeBase = (x) => norm(String(x).replace(/\s*\(.*$/, '')).trim();
const grupos = new Map((base.competencias ?? []).map((g) => [g.id, g]));
// "Python" vale pra "Python (Pandas, NumPy)"; "automação robótica de processos" vale pra "RPA" se o dono declarou o equivalente.
// Sai sempre o texto do base ou o equivalente declarado
const resolveItem = (g, i) => {
  const q = norm(i).trim();
  const exato = g.itens.find((x) => norm(x) === q || nomeBase(x) === q);
  if (exato) return exato;
  for (const t of usei) {
    const alias = t.equivale.find((a) => norm(a).trim() === q);
    if (alias && g.itens.some((x) => nomeBase(x) === norm(t.nome).trim())) return alias;
  }
  return null;
};
const usados = new Set();
const competencias = [];
const noGrupoErrado = new Map();
const pedCompetencias = listaDe(escolha.competencias, 'competencias');
if (mestre && !pedCompetencias?.length) {
  erros.push('faltou "competencias": os grupos e itens que valem pra essa vaga, os mais relevantes primeiro');
}
for (const c of pedCompetencias ?? []) {
  const g = grupos.get(c?.id);
  if (!g) { erros.push(`competência "${c?.id}" não existe`); continue; }
  if (usados.has(g.id)) {
    if (mestre) erros.push(`o grupo "${c.id}" apareceu duas vezes`);
    continue;
  }
  usados.add(g.id);
  const itens = [];
  for (const i of listaDe(c.itens, `competencias.${g.id}.itens`) ?? []) {
    const texto = resolveItem(g, i);
    if (texto) { if (!itens.includes(texto)) itens.push(texto); continue; }
    // base mestre: item que existe no base mas o Claude pôs no grupo errado não vale uma recusa (gasta uma das 3 tentativas à toa):
    // ele sai no grupo a que pertence
    const dono = mestre ? (base.competencias ?? []).find((outro) => outro.id !== g.id && resolveItem(outro, i)) : null;
    if (dono) { if (!noGrupoErrado.has(dono.id)) noGrupoErrado.set(dono.id, []); noGrupoErrado.get(dono.id).push(resolveItem(dono, i)); continue; }
    erros.push(`"${i}" não está em ${g.rotulo} (itens: ${g.itens.join('; ')})`);
  }
  if (mestre) {
    if (itens.length) competencias.push({ rotulo: g.rotulo, itens });
  } else {
    // nunca esconde o que a pessoa sabe: os que faltaram entram depois dos escolhidos
    competencias.push({ rotulo: g.rotulo, itens: [...itens, ...g.itens.filter((x) => !itens.includes(x))] });
  }
}
if (!mestre) for (const g of base.competencias ?? []) if (!usados.has(g.id)) competencias.push({ rotulo: g.rotulo, itens: g.itens });
for (const [id, itensDoGrupo] of noGrupoErrado) {
  const g = grupos.get(id);
  const saida = competencias.find((x) => x.rotulo === g.rotulo) ?? (competencias.push({ rotulo: g.rotulo, itens: [] }), competencias.at(-1));
  for (const x of itensDoGrupo) if (!saida.itens.includes(x)) saida.itens.push(x);
}
const totalCompetencias = competencias.reduce((s, g) => s + g.itens.length, 0);
if (mestre && totalCompetencias > MAX_COMPETENCIAS) {
  erros.push(`são ${totalCompetencias} competências; o máximo é ${MAX_COMPETENCIAS}. Tire as que não têm a ver com a vaga`);
}

// ---------- tópicos (de experiência ou de projeto): o índice do base, ou { de, texto } reescrito ----------
const reescritas = [];
function topicos(lugar, lista) {
  const rotulo = lugar.empresa ?? lugar.nome;
  const saida = [];
  const jaUsados = new Set();
  for (const t of lista ?? []) {
    if (typeof t === 'number' || (typeof t === 'string' && /^\d+$/.test(t.trim()))) {
      const n = Number(t);
      if (!Number.isInteger(n) || n < 0 || n >= lugar.itens.length) erros.push(`tópico ${t} não existe em ${rotulo}`);
      else if (!jaUsados.has(n)) { jaUsados.add(n); saida.push(lugar.itens[n]); }
    } else if (t && typeof t === 'object') {
      const n = typeof t.de === 'number' || (typeof t.de === 'string' && /^\d+$/.test(t.de.trim())) ? Number(t.de) : NaN;
      const texto = String(t.texto ?? '').replace(/\s+/g, ' ').trim();
      if (!Number.isInteger(n) || n < 0 || n >= lugar.itens.length) {
        erros.push(`tópico reescrito de ${rotulo}: "de" precisa ser o índice de um tópico do base (0 a ${lugar.itens.length - 1})`);
        continue;
      }
      confereTopico(lugar, n, texto, `o tópico reescrito de ${rotulo}`);
      saida.push(texto);
      reescritas.push({ onde: lugar.id, lugar: rotulo, de: n, antes: lugar.itens[n], depois: texto });
    } else {
      erros.push(`tópico inválido em ${rotulo}: use o índice (0, 1, ...) ou { "de": índice, "texto": "nova redação" }`);
    }
  }
  if (!saida.length) {
    if (mestre) erros.push(`${rotulo}: escolha pelo menos um tópico`);
    else return lugar.itens; // base antigo: sem tópico válido, ficam todos
  }
  return saida;
}

// ---------- experiências: todas continuam (ordem do base, a cronológica); o Claude escolhe os tópicos ----------
const porExp = new Map((listaDe(escolha.experiencias, 'experiencias') ?? []).map((x) => [x?.id, x]));
for (const id of porExp.keys()) if (!(base.experiencias ?? []).some((x) => x.id === id)) erros.push(`experiência "${id}" não existe`);
const experiencias = [];
for (const x of base.experiencias ?? []) {
  const pedido = porExp.get(x.id);
  if (!pedido) {
    if (mestre) erros.push(`faltou a experiência "${x.id}" (${x.empresa}): escolha os tópicos dela`);
    else experiencias.push(x);
    continue;
  }
  experiencias.push({ ...x, itens: topicos(x, listaDe(pedido.itens, `experiencias.${x.id}.itens`)) });
}

// ---------- projetos: ordem do Claude, só os do base; "id" ou { id, itens } ----------
const projetos = [];
for (const p of listaDe(escolha.projetos, 'projetos') ?? (base.projetos ?? []).map((x) => x.id)) {
  const id = typeof p === 'string' ? p : p?.id;
  const proj = (base.projetos ?? []).find((x) => x.id === id);
  if (!proj) { erros.push(`projeto "${id}" não existe`); continue; }
  projetos.push({ ...proj, itens: p && typeof p === 'object' && p.itens ? topicos(proj, listaDe(p.itens, `projetos.${proj.id}.itens`)) : proj.itens });
}

// ---------- "Em estudo": só o que o dono declarou como "estudo" e só se a vaga pedir ----------
const textoDaVaga = `${vaga.titulo ?? ''} ${vaga.descricao ?? ''}`;
const emEstudo = [];
for (const n of listaDe(escolha.em_estudo, 'em_estudo') ?? []) {
  const q = norm(n).trim();
  const t = estudo.find((x) => nomesDe(x).some((a) => norm(a).trim() === q));
  if (!t) erros.push(`"${n}" não está declarado como "estudo" no currículo base, então não pode ir em "Em estudo"`);
  else if (textoDaVaga.trim() && !citaTermo(textoDaVaga, t)) erros.push(`"${t.nome}" não aparece na vaga: só ponha em "Em estudo" o que a vaga pede`);
  else if (!emEstudo.includes(t.nome)) emEstudo.push(t.nome);
}
if (emEstudo.length > 4) erros.push('no máximo 4 termos em "Em estudo"');

// ---------- "estudar": o que a vaga pede e o dono não tem, parecido com algo que ele usa (vai pro Telegram, não pro currículo) ----------
const meusNomes = new Map(); // nome sem acento -> como está no base (o que o dono usa)
for (const n of [...usei.flatMap(nomesDe), ...(base.competencias ?? []).flatMap((g) => g.itens.flatMap((x) => [x, x.replace(/\s*\(.*$/, '')]))]) {
  if (!meusNomes.has(norm(n).trim())) meusNomes.set(norm(n).trim(), n.replace(/\s*\(.*$/, '').trim());
}
// "estudar" é um extra (não vai pro currículo): sugestão com problema é DESCARTADA, não recusa a candidatura inteira
const estudar = [];
const estudarDescartados = [];
const pedidosDeEstudo = Array.isArray(escolha.estudar) ? escolha.estudar : [];
const palavrasDaVaga = new Set(palavrasDe(textoDaVaga).map(singular));
const naVaga = (termo) => aparece(textoDaVaga, termo) || conteudo(termo).every((w) => palavrasDaVaga.has(w));
pedidosDeEstudo.slice(0, 3).forEach((p) => {
  const termo = String(p?.termo ?? '').replace(/\s+/g, ' ').trim();
  const parecido = meusNomes.get(norm(p?.parecido_com).trim());
  const descarta = (motivo) => estudarDescartados.push({ termo: termo.slice(0, 50), motivo });
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .+#/&()'-]{0,38}$/u.test(termo) || /https?:|www\.|@|\.(com|net|org|io|br|ru|cn|xyz|top)\b/i.test(termo)) {
    descarta('não é um nome de ferramenta ou assunto (até 40 caracteres, sem endereço)');
  } else if (meusNomes.has(norm(termo).trim())) {
    descarta('o dono já usa (está no currículo base)');
  } else if (estudo.some((t) => nomesDe(t).some((a) => norm(a).trim() === norm(termo).trim()))) {
    descarta('já está em estudo (use em_estudo)');
  } else if (!parecido) {
    descarta('"parecido_com" não é algo que o dono usa, escrito como no currículo base');
  } else if (textoDaVaga.trim() && !naVaga(termo)) {
    descarta('não aparece na vaga');
  } else if (!estudar.some((x) => norm(x.termo) === norm(termo))) {
    estudar.push({ termo, parecido_com: parecido });
  }
});

// ---------- cursos: por padrão saem todos; o Claude pode escolher quais ficam (índices dentro de cada linha) ou tirar a seção ----------
const cursoLinhas = (base.cursos ?? []).map((c) => ({ rotulo: c.rotulo, lista: String(c.texto ?? '').split(';').map((s) => s.trim()).filter(Boolean) }));
let cursos = (base.cursos ?? []).map((c) => ({ rotulo: c.rotulo, texto: c.texto }));
const pedCursos = listaDe(escolha.cursos, 'cursos');
if (pedCursos) {
  cursos = [];
  for (const p of pedCursos) {
    const linhaDeCursos = cursoLinhas.find((l) => norm(l.rotulo) === norm(p?.rotulo));
    if (!linhaDeCursos) { erros.push(`curso "${p?.rotulo}" não existe (linhas: ${cursoLinhas.map((l) => l.rotulo).join(', ')})`); continue; }
    const idx = (listaDe(p.itens, `cursos.${linhaDeCursos.rotulo}.itens`) ?? []).map(Number).filter((n, i, a) => Number.isInteger(n) && a.indexOf(n) === i);
    const fora = idx.filter((n) => n < 0 || n >= linhaDeCursos.lista.length);
    if (fora.length) { erros.push(`curso ${fora.join(', ')} não existe em ${linhaDeCursos.rotulo} (0 a ${linhaDeCursos.lista.length - 1})`); continue; }
    if (idx.length) cursos.push({ rotulo: linhaDeCursos.rotulo, texto: idx.map((n) => linhaDeCursos.lista[n]).join('; ') });
  }
}

// ---------- o HTML ----------
const ROT = en
  ? { lang: 'en', resumo: 'Professional Summary', competencias: 'Technical Skills', estudo: 'Currently learning', experiencia: 'Professional Experience',
    formacao: 'Education', projetos: 'Projects &amp; Awards', cursos: 'Courses &amp; Certifications' }
  : { lang: 'pt-BR', resumo: 'Resumo profissional', competencias: 'Competências técnicas', estudo: 'Em estudo', experiencia: 'Experiência profissional',
    formacao: 'Formação acadêmica', projetos: 'Projetos e prêmios', cursos: 'Cursos e certificados' };
const secao = (nome, conteudoDaSecao) => `<h2>${nome}</h2>${conteudoDaSecao}`;
const linha = (esq, dir) => `<div class="linha"><div>${esq}</div><div class="data">${esc(dir)}</div></div>`;
const lista = (itens) => `<ul>${itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
const linhasCompetencias = competencias.map((g) => `<div><b>${esc(g.rotulo)}:</b> ${g.itens.map(esc).join(', ')}</div>`);
if (emEstudo.length) linhasCompetencias.push(`<div><b>${ROT.estudo}:</b> ${emEstudo.map(esc).join(', ')}</div>`);
const blocos = [
  secao(ROT.resumo, `<p>${esc(resumo)}</p>`),
  secao(ROT.competencias, linhasCompetencias.join('')),
  secao(ROT.experiencia, experiencias.map((e) => linha(`<b>${esc(e.cargo)}</b> &nbsp;|&nbsp; ${esc(e.empresa)}`, e.periodo) + lista(e.itens)).join('')),
  secao(ROT.formacao, (base.formacao ?? []).map((f) => linha(`<b>${esc(f.curso)}</b> &nbsp;|&nbsp; ${esc(f.instituicao)}`, f.periodo)).join('')),
  projetos.length ? secao(ROT.projetos, projetos.map((p) => linha(`<b>${esc(p.nome)}</b> &nbsp;|&nbsp; ${esc(p.detalhe)}`, p.periodo) + lista(p.itens)).join('')) : '',
  cursos.length ? secao(ROT.cursos, cursos.map((c) => `<div><b>${esc(c.rotulo)}:</b> ${esc(c.texto)}</div>`).join('')) : '',
].filter(Boolean);
const html = `<!doctype html><html lang="${ROT.lang}"><head><meta charset="utf-8"><title>${esc(base.nome)}</title><style>
@page { size: A4; margin: 10mm 13mm 9mm; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; color: #111; line-height: 1.24; margin: 0; }
h1 { color: #1f3a68; font-size: 20pt; margin: 0; }
.titulo { font-weight: bold; font-size: 11pt; margin: 1px 0 3px; }
.contato { color: #555; font-size: 9pt; }
h2 { color: #1f3a68; font-size: 10.5pt; text-transform: uppercase; border-bottom: 1px solid #1f3a68; margin: 8px 0 4px; padding-bottom: 1px; }
p { margin: 0; }
.linha { display: flex; justify-content: space-between; gap: 12px; margin-top: 3px; }
.data { white-space: nowrap; }
ul { margin: 1px 0 0; padding-left: 15px; }
li { margin: 0; }
</style></head><body>
<h1>${esc(base.nome)}</h1>
<div class="titulo">${esc(titulo ?? base.titulo)}</div>
<div class="contato">${(base.contato ?? []).map(esc).join(' &nbsp;|&nbsp; ')}<br>${(base.links ?? []).map(esc).join(' &nbsp;|&nbsp; ')}</div>
${blocos.join('\n')}
</body></html>`;

// o que o currículo tem hoje: se o PDF passar de 1 página, o fluxo devolve isto ao Claude pra ele saber o que tirar
const contagem = {
  competencias: competencias.reduce((s, g) => s + g.itens.length, 0),
  projetos: projetos.length,
  topicosDeProjetos: projetos.reduce((s, p) => s + p.itens.length, 0),
  topicosDeExperiencias: experiencias.reduce((s, e) => s + e.itens.length, 0),
  cursos: cursos.length,
};

// o PDF em inglês vai como "Resume - Nome.pdf" (o de português segue "CV - Nome.pdf")
const nomeDoPdf = en ? String(vaga.nome_anexo ?? '').replace(/^CV\b/, 'Resume') : vaga.nome_anexo;
return { json: { acao, vaga: { ...vaga, corpo }, ok: erros.length === 0, erros, html, nomeDoPdf, reescritas, estudar, estudarDescartados, emEstudo, contagem } };
