// Código do nó "Monta e-mail" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda uma vez para cada vaga. Procura na descrição um e-mail pra mandar o currículo
// ("envie seu currículo para rh@empresa.com"), decide se manda e monta a carta de apresentação.
// As configurações ficam no nó Config; o texto da carta fica lá embaixo, edite à vontade.
const cfg = $('Config').first().json.email;
if (!cfg) throw new Error('Monta e-mail: o nó Config não tem a parte do e-mail (veja codigo/config.js no repositório)');
const vaga = $('Monta prompt').item.json;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Compara textos ignorando maiúsculas e acentos, e só vale palavra inteira (igual ao "Monta prompt")
const normaliza = (s) =>
  ` ${String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9#+]+/g, ' ').trim()} `;
const contem = (texto, termos = []) => termos.some((t) => normaliza(t).trim() && texto.includes(normaliza(t)));

// ---------- 1. o e-mail da vaga ----------
// Nem todo e-mail da descrição é do RH: muitas vagas trazem o de privacidade (LGPD, DPO) ou o de acessibilidade.
// Só vale o e-mail cuja frase (ou a frase anterior) fala de currículo ou candidatura, sem nada disso junto.
const PEDE_CURRICULO = new RegExp([
  'curricul', '\\bcv\\b', 'resume', 'candidat', 'inscrev', 'inscric', 'interessad', 'apply', 'envi[ae]', 'encaminh', 'mande',
  '\\bsend\\b', 'trabalhe conosco', 'banco de talentos', 'faca parte',
].join('|'));
const NAO_E_DO_RH = new RegExp([
  'privac', 'dados pessoais', 'personal data', 'data subject', 'titular d', 'encarregad', '\\bdpo\\b', 'lgpd', 'gdpr',
  'protecao de dados', 'data protection', 'acomodac', 'accommodat', 'disabilit', 'acessib', 'accessib', 'denuncia',
  'ouvidoria', '\\betica\\b', 'ethics', 'golpe', 'scam', 'manual review',
].join('|'));
// "Dúvidas: rh@..." só vale se a própria frase falar de currículo
const DUVIDAS = /duvida|question|informac/;
// vaga que avisa que não aceita currículo por e-mail não recebe nada
const RECUSA_EMAIL = new RegExp([
  'nao (aceitamos|recebemos|aceitaremos|receberemos|consideramos|consideraremos) (o |os )?(curricul|cv)',
  'nao (envie|enviar|mande|mandar|encaminhe) (o |os |seu |seus |sua )?(curricul|cv)',
  'nao (e necessario|precisa) (enviar|mandar)', 'curricul\\w* (enviados? )?(por|via) e ?mail (nao|sem)',
  'do not (send|email|e mail) (your |us )?(resume|cv)', 'don t (send|email|e mail) (your |us )?(resume|cv)',
  '(resumes?|cvs?) (sent )?(by|via) e ?mail will not',
].join('|'));
const ENDERECO_DE_FORA = new RegExp([
  'privac', 'dpo', 'lgpd', 'gdpr', 'compliance', 'ouvidoria', 'etica', 'ethics', 'denuncia', 'no-?reply', 'do-?not-?reply',
  'nao-?responda', 'accommodat', 'acessib', 'accessib', 'disabilit',
  // comuns no site da empresa e nunca são de RH
  '^(vendas|comercial|sales|suporte|support|sac|imprensa|press|marketing|financeiro|cobranca|billing)\\b',
].join('|'));
const DOMINIO_DE_EXEMPLO = /(^|\.)(example|exemplo|test|invalid|localhost)(\.[a-z]{2,3})?$|^(sua)?empresa\.com(\.br)?$|^dominio\.com(\.br)?$/;

// "rh [at] empresa [dot] com" vira "rh@empresa.com"
const desofusca = (s) => String(s ?? '')
  .replace(/\s*[[(]\s*(?:at|arroba)\s*[\])]\s*/gi, '@')
  .replace(/\s*[[(]\s*(?:dot|ponto)\s*[\])]\s*/gi, '.');
const descricao = desofusca(vaga.descriptionText);

// Onde procurar: a descrição (ou o texto do post) e, quando o bot visitou o site da empresa
// (nós "Procura no site?" até "Junta o site"), a página inicial e as de carreira dele.
const fontes = [
  { de: vaga.fonte === 'post' ? 'no post' : 'na vaga', texto: descricao },
  ...($json.paginas_do_site ?? []).map((p) => ({ de: 'no site da empresa', texto: desofusca(p.texto), doSite: true })),
];
// No site, endereço com cara de RH vale mesmo sem a frase pedir currículo; "contato@" e afins não.
// endereço de RH é feito só de palavras de RH (rh@, rh.vagas@, talentos-br@); rh.maria@ é de uma pessoa
const PALAVRA_DE_RH = /^(rh|recrutamento|recruta|curriculos?|cv|vagas?|talentos?|carreiras?|jobs?|careers?|selecao|pessoas|gente|people|hr|br|brasil|sp|ti|tech|\d+)$/;
const DO_RH = {
  test: (usuario) => usuario.split(/[._-]+/).every((p) => PALAVRA_DE_RH.test(p)) && !/^(br|brasil|sp|ti|tech|\d+)$/.test(usuario),
};
const GENERICO = /^(contato|contact|faleconosco|fale|atendimento|info|ola|hello|oi)\b/;
const achaEmail = (texto, doSite) => {
  for (const m of texto.matchAll(/[a-z0-9][\w.%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi)) {
    const [usuario, dominio] = m[0].toLowerCase().split('@');
    if (ENDERECO_DE_FORA.test(usuario) || DOMINIO_DE_EXEMPLO.test(dominio)) continue;
    if (doSite && GENERICO.test(usuario)) continue;
    // a frase do e-mail (até o fim dela, depois do e-mail) e a frase anterior
    const fim = m.index + m[0].length;
    const frases = texto.slice(Math.max(0, m.index - 250), m.index).split(/\n+|(?<=[.!?;])\s+/);
    const daFrase = normaliza(`${frases.at(-1)} ${texto.slice(fim, fim + 150).split(/\n|(?<=[.!?;])\s/)[0]}`);
    const anterior = normaliza(frases.at(-2));
    // privacidade/LGPD na frase anterior também barra, se a frase do e-mail não fala de currículo de verdade
    const falaDeCurriculo = /curricul|\bcv\b|resume/.test(daFrase);
    const vale = PEDE_CURRICULO.test(daFrase)
      ? !NAO_E_DO_RH.test(daFrase) && (falaDeCurriculo || !NAO_E_DO_RH.test(anterior))
      : (PEDE_CURRICULO.test(anterior) || (doSite && DO_RH.test(usuario)))
        && !DUVIDAS.test(daFrase) && !NAO_E_DO_RH.test(`${anterior} ${daFrase}`);
    if (vale) return `${usuario}@${dominio}`;
  }
  return '';
};

let para = '';
let de = '';
// vaga que diz que não aceita currículo por e-mail não recebe nada, nem pelo site
if (!RECUSA_EMAIL.test(normaliza(descricao))) {
  for (const fonte of fontes) {
    para = achaEmail(fonte.texto, fonte.doSite);
    if (para) {
      de = fonte.de;
      break;
    }
  }
}
// Hunter (nós "Tenta o Hunter?" e "Hunter"): só e-mail genérico do RH do domínio, nunca o pessoal de alguém.
// O que o Hunter respondeu fica guardado por empresa durante 90 dias (outra vaga dela não gasta crédito).
const cfgHunter = $('Config').first().json.hunter ?? {};
const memoriaHunter = $getWorkflowStaticData('global');
const dominio = ((String(vaga.site_url ?? '').match(/^https?:\/\/(?:www\.)?([^/?#:\s]+)/i) ?? [])[1] ?? '').toLowerCase();
const dominioDaVaga = dominio;
const guardado = (memoriaHunter.hunterCache ?? {})[dominio];
const guardadoOk = Boolean(guardado && Date.now() - guardado.quando < 90 * 24 * 60 * 60 * 1000);
const doHunter = Array.isArray($json.hunter) ? $json.hunter : guardadoOk ? guardado.emails : null;
// endereço do RH que um verificador confirmou que existe ('' = já testado e nenhum existia)
const verificado = $json.verificado ?? (guardadoOk ? guardado.verificado : undefined);
const recusa = RECUSA_EMAIL.test(normaliza(descricao));
const mes = $today.toFormat('yyyy-MM');
const usadas = (chave) => (memoriaHunter[chave]?.mes === mes ? memoriaHunter[chave].n : 0);
// Quem confere endereços: a ZeroBounce (a mais especializada) e, quando acaba a cota dela no mês,
// o verificador do Hunter e depois o do Skrapp
const cfgZero = $('Config').first().json.zerobounce ?? {};
const cfgSkrapp = $('Config').first().json.skrapp ?? {};
const verificador = !cfgHunter.testarEnderecos ? ''
  : cfgZero.ativo && usadas('zerobounceMes') + 3 <= cfgZero.maxPorMes ? 'zerobounce'
  : usadas('verificacoesMes') + 3 <= cfgHunter.maxVerificacoesPorMes ? 'hunter'
  : cfgSkrapp.ativo && usadas('skrappMes') + 3 <= cfgSkrapp.maxPorMes ? 'skrapp' : '';
// endereços pra conferir antes de mandar (nós "Testa endereços?" até "Endereço verificado")
let candidatos = ['rh', 'recrutamento', 'vagas'].map((u) => `${u}@${dominio}`);
if (!para && verificado && !recusa) {
  para = verificado;
  de = `do RH, confirmado no ${$json.verificadoPor ?? 'Hunter'}`;
}
if (!para && doHunter && !recusa) {
  const doRh = doHunter.find((e) => {
    const [usuario = '', dominio = ''] = String(e.value ?? '').toLowerCase().split('@');
    // só e-mail do domínio da empresa (ou de um subdomínio dele)
    const daEmpresa = dominio === dominioDaVaga || dominio.endsWith(`.${dominioDaVaga}`);
    return daEmpresa && e.type === 'generic' && (e.department === 'hr' || DO_RH.test(usuario))
      && !ENDERECO_DE_FORA.test(usuario) && !GENERICO.test(usuario) && !DOMINIO_DE_EXEMPLO.test(dominio);
  });
  const endereco = doRh && String(doRh.value).toLowerCase();
  // E-mail que a busca não confirmou (o Tomba, por exemplo, manda sem verificar) passa antes pelo verificador.
  // Se já foi testado e não existia, não manda; se não tem verificador com cota no mês, manda como antes.
  if (doRh && (doRh.ok || (verificado === undefined && !verificador))) {
    para = endereco;
    de = `do RH no ${$json.buscaPor ?? 'Hunter'}`;
  } else if (doRh && verificado === undefined) {
    candidatos = [...new Set([endereco, ...candidatos])].slice(0, 3);
  }
}
if (!para) {
  // sem e-mail, mas o site da empresa leva pra Gupy (ou outro sistema de vagas): mostra o link
  const [ats, hostAts] = String($json.ats ?? '').match(/^https?:\/\/([^/?#:\s]+)[^\s"<>]*$/i) ?? [];
  const linha = ats ? `\n\n🔗 Sem e-mail, mas a empresa recebe currículo por aqui: <a href="${esc(ats)}">${esc(hostAts)}</a>` : '';
  // vaga sua cujo site já foi visitado e não tinha e-mail: pergunta ao Hunter (uma vez só) e, se ele também
  // não tiver o do RH confirmado, confere os endereços no verificador
  // Vaga que seria recusada de qualquer jeito (envio desligado, título barrado, limite do dia) não gasta crédito.
  // Execução manual também não: o n8n não guarda a contagem nem a memória dos testes.
  const jaHoje = memoriaHunter.emailsHoje?.dia === $today.toISODate() ? memoriaHunter.emailsHoje.n : 0;
  const seriaRecusada = cfg.modo === 'desligado' || jaHoje >= cfg.maxPorDia
    || cfg.excetoTitulo.some((p) => contem(normaliza(vaga.title), [p]));
  const emTeste = $execution.mode !== 'production';
  // serviço que falhou nesta vaga (sem crédito, fora do ar) passa a vez pro próximo
  const falhou = $json.falhou ?? [];
  const pode = Boolean(cfgHunter.ativo && dominio && !ats && !recusa && !seriaRecusada && !emTeste);
  const hunter = pode && !doHunter && !falhou.includes('hunter') && usadas('hunterMes') < cfgHunter.maxPorMes;
  // acabaram as buscas do Hunter no mês: o Tomba (nó "Tomba") faz a mesma busca, como primeira reserva
  const cfgTomba = $('Config').first().json.tomba ?? {};
  const tomba = pode && !doHunter && !hunter && !falhou.includes('tomba') && Boolean(cfgTomba.ativo)
    && usadas('tombaMes') < cfgTomba.maxPorMes;
  // acabaram também as do Tomba: o Snov.io (nó "Snov") é a segunda reserva
  const cfgSnov = $('Config').first().json.snov ?? {};
  const snov = pode && !doHunter && !hunter && !tomba && !falhou.includes('snov') && Boolean(cfgSnov.ativo)
    && usadas('snovMes') < cfgSnov.maxPorMes;
  const verificar = pode && Boolean(doHunter) && verificado === undefined && Boolean(verificador);
  return {
    json: {
      email: { mandar: false, hunter, snov, tomba, verificar, verificador, candidatos, dominio },
      linha_email: linha, ats: $json.ats ?? '', hunter: doHunter ?? undefined, falhou,
    },
  };
}

// ---------- 2. manda ou não manda ----------
const memoria = $getWorkflowStaticData('global');
const ultimoEnvio = (memoria.emailsEnviados ?? {})[para];
const hoje = $today.toISODate();
const enviadosHoje = memoria.emailsHoje?.dia === hoje ? memoria.emailsHoje.n : 0;
const DIA = 24 * 60 * 60 * 1000;
const areasDaVaga = String(vaga.areas_da_vaga ?? '').split(', ').filter(Boolean);
const barrada = cfg.excetoTitulo.find((p) => contem(normaliza(vaga.title), [p]));

let naoManda = '';
if (cfg.modo === 'desligado') naoManda = 'desligado';
else if (!areasDaVaga.some((a) => cfg.areas.includes(a))) naoManda = 'a vaga não é das suas áreas';
else if (cfg.notaMinima > 0 && vaga.nota !== null && vaga.nota < cfg.notaMinima) {
  naoManda = `compatibilidade de ${vaga.nota}%, abaixo dos ${cfg.notaMinima}% do Config`;
}
else if (barrada) naoManda = `"${barrada}" no título`;
else if (ultimoEnvio && Date.now() - ultimoEnvio < cfg.diasSemRepetir * DIA) {
  naoManda = `já mandei para esse e-mail em ${new Date(ultimoEnvio).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`;
} else if (enviadosHoje >= cfg.maxPorDia) {
  naoManda = `${enviadosHoje === 1 ? 'já foi 1 e-mail' : `já foram ${enviadosHoje} e-mails`} hoje, o limite do Config`;
}

if (naoManda) {
  const motivo = naoManda === 'desligado' ? '' : ` (não mandei: ${esc(naoManda)})`;
  return { json: { email: { para, de, mandar: false, motivo: naoManda }, linha_email: `\n\n📧 E-mail ${de}: <code>${esc(para)}</code>${motivo}` } };
}

// Rodando o workflow na mão, o n8n não guarda a memória do workflow (não dá pra evitar e-mail repetido): vira rascunho
const teste = $execution.mode !== 'production';
const rascunho = cfg.modo === 'rascunho' || teste;

// ---------- 3. a carta ----------
// vaga escrita em inglês recebe a carta em inglês
const palavras = normaliza(descricao).split(' ');
const conta = (lista) => palavras.filter((p) => lista.includes(p)).length;
const ingles = conta(['the', 'and', 'with', 'you', 'your', 'our', 'we', 'will', 'are', 'for', 'experience', 'team', 'skills'])
  > conta(['de', 'que', 'com', 'para', 'voce', 'experiencia', 'equipe', 'nossa', 'nosso', 'sao', 'uma', 'conhecimento', 'vaga']);

// Primeiro nome de quem abriu a vaga ("aDRIana santos" vira "Adriana"). Se o e-mail é de outra pessoa
// (joao.silva@...), a carta não chama ninguém pelo nome.
const [primeiro = ''] = String(vaga.jobPosterName ?? '').trim().split(/\s+/);
const usuario = para.split('@')[0];
const deOutraPessoa = /^[a-z]+[._][a-z]+$/.test(usuario)
  && !/rh|hr|recrut|vaga|selec|talent|people|career|job|curricul|contato|contact/.test(usuario)
  && !usuario.includes(normaliza(primeiro).trim().split(' ')[0]);
const nomeRecrutador = /^\p{L}[\p{L}'-]*\p{L}$/u.test(primeiro) && !deOutraPessoa
  ? primeiro.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('-')
  : '';

// As habilidades que a vaga pede e você tem; idioma entra no fim da lista com o nível do Config ("inglês fluente")
const IDIOMAS = ['Inglês', 'Espanhol'];
const EM_INGLES = {
  'Scrum/Ágil': 'Scrum/Agile', 'IA generativa/LLM': 'generative AI/LLMs', 'APIs REST': 'REST APIs', 'Agentes de IA': 'AI agents',
  'Bancos vetoriais': 'vector databases', 'Engenharia de prompt': 'prompt engineering', 'Levantamento de requisitos': 'requirements gathering',
  'Redes (DNS/VPN/firewall)': 'networking (DNS/VPN/firewall)',
};
const NIVEL_EN = { 'básico': 'basic', 'intermediário': 'intermediate', 'avançado': 'advanced', 'fluente': 'fluent' };
const IDIOMA_EN = { 'Inglês': 'English', 'Espanhol': 'Spanish' };
const minhas = $('Config').first().json.perfil?.habilidades ?? [];
const meusIdiomas = $('Config').first().json.perfil?.idiomas ?? {};
const pedidas = String(vaga.palavras_chave ?? '').split(', ');
const idioma = (i) => {
  const nivel = meusIdiomas[i] ?? '';
  return ingles ? [NIVEL_EN[nivel] ?? nivel, IDIOMA_EN[i] ?? i].filter(Boolean).join(' ') : [i.toLowerCase(), nivel].filter(Boolean).join(' ');
};
const habilidades = [
  ...pedidas.filter((h) => minhas.includes(h) && !IDIOMAS.includes(h)).slice(0, 5)
    .map((h) => (ingles ? EM_INGLES[h] ?? h : h)),
  ...pedidas.filter((h) => IDIOMAS.includes(h) && (minhas.includes(h) || meusIdiomas[h])).map(idioma),
].map(esc);
const lista = (itens, e) => (itens.length > 1 ? `${itens.slice(0, -1).join(', ')} ${e} ${itens.at(-1)}` : itens.join(''));

// A vaga pode pedir um assunto, tipo: com o assunto "Data Science - [Seu Nome]"
const nome = cfg.nome.trim();
const cargo = String(vaga.title ?? '').replace(/^vaga\s+(?:de|para)\s+/i, '').trim();
const assuntoPedido = (descricao.match(/(?:assunto|subject)[\p{L}\s:–-]{0,25}?["“‘«]([^"”’»\n]{3,150})["”’»]/iu)?.[1] ?? '')
  .replace(/[[(<{]\s*(?:(?:seu|sua|your)\s+)?(?:nome|name)(?:\s+completo)?\s*[\])>}]/gi, nome)
  .replace(/\b(?:seu|your)\s+(?:full\s+)?(?:nome|name)(?:\s+completo)?\b/gi, nome)
  .trim();
const assunto = assuntoPedido || `${ingles ? 'Application' : 'Candidatura'}: ${cargo} - ${nome}`;

const pedePretensao = /pretens[aã]o salarial|expectativa salarial|salary expectation|salary requirement|expected salary|desired salary/i
  .test(descricao);
const pretensao = pedePretensao && cfg.pretensaoSalarial.trim();

const link = (url) => `<a href="${esc(url)}">${esc(url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`;
const assinatura = [esc(nome), esc(cfg.telefone.trim()), cfg.linkedin.trim() && link(cfg.linkedin.trim())]
  .filter(Boolean).join('<br>');
const empresa = esc(vaga.companyName);
// onde a vaga foi vista (as vagas remotas trazem o nome do site, ex.: Himalayas)
const nomeDaFonte = vaga.fonte === 'indeed' ? 'Indeed' : vaga.fonte === 'gupy' ? 'Gupy' : vaga.fonte === 'remoto' ? esc(vaga.fonteNome) : 'LinkedIn';
// vaga de post (nó "Posts de vaga") pode vir sem empresa
const ondeVi =vaga.fonte === 'post'
  ? (ingles ? `your LinkedIn post about the ${esc(cargo)} opening${empresa ? ` at ${empresa}` : ''}`
    : `o seu post no LinkedIn sobre a vaga de ${esc(cargo)}${empresa ? ` na ${empresa}` : ''}`)
  : vaga.fonte === 'github'
    ? (ingles ? `the ${esc(cargo)} opening${empresa ? ` at ${empresa}` : ''} on GitHub (${esc(vaga.repo)})`
      : `no GitHub (${esc(vaga.repo)}) a vaga de ${esc(cargo)}${empresa ? ` na ${empresa}` : ''}`)
    : (ingles ? `the ${esc(cargo)} opening at ${empresa} on ${nomeDaFonte}`
      : `no ${nomeDaFonte} a vaga de ${esc(cargo)} na ${empresa}`);

// currículo adaptado pelo Claude: a candidatura vai pra fila e quem manda é o workflow do currículo.
// O marcador {{FRASE}} é onde entra a frase que o Claude escreve (ou some, se ele não escrever)
const adaptar = Boolean($('Config').first().json.curriculo?.ativo);

const paragrafos = ingles ? [
  nomeRecrutador ? `Hi ${esc(nomeRecrutador)},` : 'Hello,',
  `I saw ${ondeVi} and I'm very interested in applying.`,
  habilidades.length && `I have experience with ${lista(habilidades, 'and')}, `
    + `${habilidades.length > 1 ? 'which are among the requirements' : 'which is one of the requirements'} for the role.`,
  adaptar && '{{FRASE}}',
  `My resume is attached, and you can see some of my projects on GitHub: ${link(cfg.github)}`,
  pretensao && `My salary expectation is ${esc(pretensao)}.`,
  'I would be glad to talk whenever it suits you.',
  `Best regards,<br>${assinatura}`,
] : [
  nomeRecrutador ? `Olá, ${esc(nomeRecrutador)}, tudo bem?` : 'Olá, tudo bem?',
  `Vi ${ondeVi} e tenho muito interesse em participar do processo seletivo.`,
  habilidades.length && `Tenho experiência com ${lista(habilidades, 'e')}, `
    + `${habilidades.length > 1 ? 'que estão entre os requisitos' : 'que está entre os requisitos'} da vaga.`,
  adaptar && '{{FRASE}}',
  `Envio meu currículo em anexo. No meu GitHub dá para ver alguns dos meus projetos: ${link(cfg.github)}`,
  pretensao && `Minha pretensão salarial é de ${esc(pretensao)}.`,
  'Fico à disposição para conversarmos!',
  `Atenciosamente,<br>${assinatura}`,
];

return {
  json: {
    email: {
      para, de, mandar: true, rascunho, teste, assunto,
      corpo: paragrafos.filter(Boolean).map((p) => `<p>${p}</p>`).join('\n'),
      idioma: ingles ? 'en' : 'pt',
      adaptar,
    },
    // a linha do Telegram sai do nó "Resultado do e-mail", depois do Gmail
    linha_email: '',
  },
};
