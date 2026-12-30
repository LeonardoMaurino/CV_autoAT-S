// Código do nó "Monta prompt" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda uma vez para cada vaga. Edite o texto do prompt e o título do doc à vontade.
const config = $('Config').first().json;

// alguns textos vêm com código HTML ("QA&#32", "P&amp;D")
const decodifica = (s) => String(s ?? '')
  .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&')
  .trim();
const vaga = { ...$json, title: decodifica($json.title), companyName: decodifica($json.companyName) };

// Compara textos ignorando maiúsculas e acentos, e só vale palavra inteira ("dev" não bate com "devops")
const normaliza = (s) =>
  ` ${String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9#+]+/g, ' ').trim()} `;
const contem = (texto, termos = []) => termos.some((t) => normaliza(t).trim() && texto.includes(normaliza(t)));
const titulo = normaliza(vaga.title);
const textoVaga = normaliza(`${vaga.title} ${vaga.descriptionText ?? ''}`);

// Palavras-chave que o ATS desta vaga deve procurar (lista no nó Config)
const palavrasChave = Object.entries(config.habilidades ?? {})
  .filter(([, termos]) => contem(textoVaga, termos))
  .map(([nome]) => nome);

// Nota de compatibilidade com o seu perfil (nó Config): habilidades 60%, nível 25%, modalidade/cidade 15%.
// O que a vaga não deixa claro (nível, modalidade) vale meio ponto. Sem habilidades no perfil, não tem nota.
const perfil = config.perfil ?? { habilidades: [], niveis: [], modalidades: [], cidades: [] };
const NIVEIS = {
  'estágio': /\b(estagi\w*|intern|internship)\b/,
  'júnior': /\b(jr|junior|trainee|entry)\b/,
  'pleno': /\b(pleno|mid)\b/,
  'sênior': /\b(senior|sr)\b/,
  'especialista': /\b(especialista|lead|lider|principal|staff|head|coordenador\w*|gerente|manager|diretor\w*|director)\b/,
};
// sem nível no título, vale o que o LinkedIn diz ("Mid-Senior level" pode ser pleno ou sênior)
const NIVEIS_DO_LINKEDIN = {
  'Internship': ['estágio'], 'Entry level': ['júnior'], 'Associate': ['júnior', 'pleno'],
  'Mid-Senior level': ['pleno', 'sênior'], 'Director': ['especialista'], 'Executive': ['especialista'],
};
const MODALIDADES = {
  'remoto': /\b(remot[oa]|remote|home office|anywhere)\b/,
  'híbrido': /\b(hibrid[oa]|hybrid)\b/,
  'presencial': /\b(presencial|on site|onsite)\b/,
};
const niveisNoTitulo = Object.keys(NIVEIS).filter((n) => NIVEIS[n].test(titulo));
const niveisDaVaga = niveisNoTitulo.length ? niveisNoTitulo : NIVEIS_DO_LINKEDIN[vaga.seniorityLevel] ?? [];
const modalidadesDaVaga = Object.keys(MODALIDADES).filter((m) => MODALIDADES[m].test(textoVaga));
// o LinkedIn manda "Cidade, Estado, País": só a cidade interessa
const cidadeOk = !perfil.cidades.length || contem(normaliza(String(vaga.location ?? '').split(',')[0]), perfil.cidades);
const tenho = palavrasChave.filter((h) => perfil.habilidades.includes(h));
const faltam = palavrasChave.filter((h) => !perfil.habilidades.includes(h));
// Com poucas habilidades na vaga a conta é mais cautelosa (2 de 2 não é tão certeiro quanto 8 de 8),
// e vaga sem nenhuma habilidade da lista fica com pouco ponto: não dá pra saber se combina.
// A tecnologia que está no título é a principal da vaga ("Desenvolvedor PHP"): se você não tem, a nota cai pela metade
const faltaNoTitulo = faltam.filter((h) => contem(titulo, config.habilidades[h] ?? []) && !['Inglês', 'Espanhol'].includes(h));
const pontoHabilidades = ((tenho.length + 0.25) / (palavrasChave.length + 1)) * (faltaNoTitulo.length ? 0.5 : 1);
const pontoNivel = !niveisDaVaga.length ? 0.5 : niveisDaVaga.some((n) => perfil.niveis.includes(n)) ? 1 : 0;
const pontoLocal = !modalidadesDaVaga.length ? 0.5 : Math.max(...modalidadesDaVaga.map((m) =>
  (perfil.modalidades.includes(m) && (m === 'remoto' || cidadeOk) ? 1 : 0)));
const nota = perfil.habilidades.length
  ? Math.round(100 * (0.6 * pontoHabilidades + 0.25 * pontoNivel + 0.15 * pontoLocal))
  : null;

const prompt =`Gere o currículo e a carta para esta vaga:

Cargo: ${vaga.title}
Empresa: ${vaga.companyName}
${palavrasChave.length ? `Palavras-chave que o ATS desta vaga deve procurar: ${palavrasChave.join(', ')}
(use esses termos exatamente assim no currículo e na carta, mas só os que eu realmente tenho)
` : ''}Descrição: ${vaga.descriptionText}`;

const titulo_cv = `CV - Seu Nome - ${vaga.companyName}`;

// Concorrência: o LinkedIn mostra "seja um dos 25 primeiros" (vem como 25) e para de contar em 200
const bruto = String(vaga.applicantsCount ?? '').replace(/\D/g, '');
const nCandidatos = bruto === '' ? null : Number(bruto);
const candidatos = nCandidatos === null ? null
  : nCandidatos <= 25 ? 'até 25 candidatos 🟢'
  : `${nCandidatos}${nCandidatos >= 200 ? '+' : ''} candidatos ${nCandidatos < 100 ? '🟡' : '🔴'}`;

// Urgente = vaga nova (no ar há até 2 dias), com nota a partir de avisos.notaUrgente e pouca concorrência. Fonte que não mostra
// o número de candidatos (GitHub, remotas...) vale só pela nota. Quem decide se a vaga vai agora ou pro resumo é o nó "Decide o aviso".
const avisos = config.avisos ?? { ativo: false };
const noArDesde = Date.parse(String(vaga.postedAt ?? ''));
const vagaNova = !Number.isFinite(noArDesde) || Date.now() - noArDesde <= 48 * 3600 * 1000;
const urgente = Boolean(avisos.ativo && nota !== null && nota >= avisos.notaUrgente
  && (nCandidatos === null || nCandidatos <= 25) && vagaNova);

// Mensagem do Telegram em HTML: só &, < e > precisam de escape
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const local = [vaga.location, vaga.companyAddress?.streetAddress].filter(Boolean).join(', ');
// (o link do Indeed precisa do "?jk=...", os outros ficam sem os parâmetros de rastreio)
const linkVaga = vaga.fonte === 'indeed' ? String(vaga.link ?? '') : String(vaga.link ?? '').split('?')[0];
// corta texto longo sem quebrar emoji no meio
const corta = (s, limite) => {
  const letras = [...String(s ?? '').trim()];
  return letras.length > limite ? `${letras.slice(0, limite - 1).join('').trimEnd()}…` : letras.join('');
};
// Quem abriu a vaga (o LinkedIn só mostra em parte das vagas). O cargo é o título do perfil, que pode ser enorme.
const recrutador = vaga.jobPosterName && [
  vaga.jobPosterProfileUrl
    ? `<a href="${esc(vaga.jobPosterProfileUrl)}">${esc(vaga.jobPosterName)}</a>`
    : esc(vaga.jobPosterName),
  vaga.jobPosterTitle && esc(corta(vaga.jobPosterTitle, 70)),
].filter(Boolean).join(' · ');
const marca = (ponto) => (ponto === 1 ? '✓' : ponto === 0 ? '✗' : '?');
// "Por que essa nota?": o que da vaga casa com o seu perfil e o que ela pede que o seu perfil não tem
const compatibilidade = nota !== null && [
  [
    `📊 Compatibilidade <b>${nota}%</b>`,
    palavrasChave.length ? `${tenho.length} de ${palavrasChave.length} habilidades` : 'nenhuma habilidade da lista',
    `nível ${marca(pontoNivel)}`,
    `${modalidadesDaVaga.join('/') || 'modalidade'} ${marca(pontoLocal)}`,
  ].join(' · '),
  tenho.length > 0 && `✅ Casa com você: ${esc(tenho.join(' · '))}`,
  faltam.length > 0 && `⚠️ A vaga pede e você não tem: ${esc(faltam.join(' · '))}`,
  faltaNoTitulo.length > 0 && `🔻 A vaga é de ${esc(faltaNoTitulo.join(', '))}, que você não tem: os pontos de habilidades caem pela metade`,
].filter(Boolean).join('\n');

// vaga que veio de um post de recrutador (nó "Posts de vaga"), e não da busca de vagas do LinkedIn
const doPost = vaga.fonte === 'post';
const msg = [
  urgente && `⚡ <b>Urgente</b> · vaga nova com nota alta${nCandidatos === null ? '' : ' e poucos candidatos'}`,
  `🎯 <b>${esc(vaga.title)}</b>`,
  doPost && '📣 Achei num post do LinkedIn',
  vaga.fonte === 'github' && `🐙 Vaga do GitHub (${esc(vaga.repo)})`,
  vaga.fonte === 'indeed' && '🔎 Vaga do Indeed',
  vaga.fonte === 'remoto' && (vaga.quadro ? '📋 Direto do quadro de vagas da empresa' : `🌐 Vaga remota via ${esc(vaga.fonteNome)}`),
  vaga.fonte === 'gupy' && '🟣 Vaga da Gupy',
  vaga.companyName && `🏢 ${esc(vaga.companyName)}`,
  recrutador && `👤 ${recrutador}`,
  candidatos && `👥 ${candidatos}`,
  local && `📍 ${esc(local)}`,
  // com nota, as habilidades já aparecem no "Casa com você" e no "A vaga pede" da compatibilidade
  nota === null && palavrasChave.length && `🧩 ${esc(palavrasChave.join(' · '))}`,
  compatibilidade,
  linkVaga && `📶 <a href="${esc(linkVaga)}">Ver ${doPost ? 'post' : 'vaga'} ${vaga.fonte === 'remoto' ? `em ${esc(vaga.fonteNome)}` : `no ${{ github: 'GitHub', indeed: 'Indeed', gupy: 'Gupy' }[vaga.fonte] ?? 'LinkedIn'}`}</a>`,
].filter(Boolean).join('\n\n');

// Quem marcar: descobre as áreas da vaga pelo título (palavras-chave do nó Config)
// e marca quem acompanha alguma delas.
const areasDaVaga = Object.keys(config.areas)
  .filter((a) => contem(titulo, config.areas[a].palavras) && !contem(titulo, config.areas[a].exceto));
const marcados = config.interessados.filter((p) => p.areas.some((a) => areasDaVaga.includes(a)));
const mencoes = [...new Set(marcados.map((p) => p.mencao))];

// Vaga pra você (das áreas e com a nota do e-mail automático) e sem e-mail na descrição:
// vale procurar o e-mail do RH no site da empresa (nós "Procura no site?" e "Site da empresa").
const email = config.email ?? {};
const praMim = email.modo !== undefined && email.modo !== 'desligado'
  && areasDaVaga.some((a) => (email.areas ?? []).includes(a))
  && (nota === null || !(email.notaMinima > 0) || nota >= email.notaMinima);
// Testando 63 sites, só empresa pequena ou média publicava e-mail pra currículo; as grandes mandam pra Gupy e afins.
// O endereço vem do LinkedIn, então só vale site de verdade (nada de IP, localhost ou porta).
const ATS = /(^|\.)(gupy\.io|inhire\.app|quickin\.io|greenhouse\.io|lever\.co|workable\.com|teamtailor\.com|myworkdayjobs\.com|successfactors\.\w+|vagas\.com\.br|abler\.in|solides\.\w+|kenoby\.com|pandape\.\w+|recrutei\.com\.br|linktr\.ee|bit\.ly|lnkd\.in)$/i;
// (o Code node do n8n não tem URL(): o endereço é separado na mão)
const endereco = String(vaga.companyWebsite ?? '').trim();
const [, protocolo, host, porta, caminho] = (/^[a-z][a-z0-9+.-]*:/i.test(endereco) ? endereco : `https://${endereco}`)
  .match(/^(https?):\/\/([^/?#:\s]+)(:\d*)?([^#\s]*)/i) ?? [];
const siteOk = Boolean(host && !porta && /\.[a-z]{2,}$/i.test(host) && !/^\d+(\.\d+){3}$/.test(host)
  // nip.io e afins apontam qualquer nome pra qualquer IP (127.0.0.1.nip.io = localhost)
  && !/(^|\.)(localhost|local|internal|nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me)$/i.test(host) && !ATS.test(host));
const site = siteOk ? { href: `${protocolo.toLowerCase()}://${host.toLowerCase()}${caminho || '/'}` } : null;
const empresaGrande = Number(vaga.companyEmployeesCount) > 3000;
const procurar_no_site = Boolean(praMim && email.procurarNoSite && siteOk && !empresaGrande && !doPost
  && !/@/.test(vaga.descriptionText ?? ''));

// Mensagem pronta pra quem abriu a vaga, pra você mandar no LinkedIn (convite de conexão ou mensagem).
// O bot só escreve: automatizar mensagens no LinkedIn é contra as regras deles e pode bloquear a conta.
// O convite com nota da conta grátis aceita 200 caracteres.
const LIMITE_CONVITE = 200;
const palavras = textoVaga.split(' ');
const conta = (lista) => palavras.filter((p) => lista.includes(p)).length;
const ingles = conta(['the', 'and', 'with', 'you', 'your', 'our', 'we', 'will', 'are', 'for', 'experience', 'team', 'skills'])
  > conta(['de', 'que', 'com', 'para', 'voce', 'experiencia', 'equipe', 'nossa', 'nosso', 'sao', 'uma', 'conhecimento', 'vaga']);
const [primeiroNome = ''] = String(vaga.jobPosterName ?? '').trim().split(/\s+/);
const nomeRecrutador = /^\p{L}[\p{L}'-]*\p{L}$/u.test(primeiroNome)
  ? primeiroNome.charAt(0).toUpperCase() + primeiroNome.slice(1).toLowerCase() : '';
const github = /github\.com\/(?!seu-usuario)/.test(email.github ?? '') ? email.github.replace(/^https?:\/\/(www\.)?/, '') : '';
const montaConvite = (minhas, cargo, comGithub) => {
  const lista = minhas.length > 1 ? `${minhas.slice(0, -1).join(', ')} ${ingles ? 'and' : 'e'} ${minhas.at(-1)}` : minhas.join('');
  // post de recrutador pode vir sem empresa
  const empresa = vaga.companyName ? (ingles ? ` at ${vaga.companyName}` : ` na ${vaga.companyName}`) : '';
  const vi = ingles
    ? (doPost ? `I saw your post about the ${cargo} role${empresa}` : `I saw the ${cargo} role${empresa}`)
    : (doPost ? `Vi seu post sobre a vaga de ${cargo}${empresa}` : `Vi a vaga de ${cargo}${empresa}`);
  return (ingles
    ? `Hi${nomeRecrutador ? ` ${nomeRecrutador}` : ''}! ${vi} and I'm interested: I work with ${lista}. Could I send you my resume?`
    : `Olá${nomeRecrutador ? `, ${nomeRecrutador}` : ''}! ${vi} e me interessei: trabalho com ${lista}. Posso te mandar meu currículo?`)
    + (comGithub && github ? ` ${github}` : '');
};
let convite = '';
const EM_INGLES = {
  'Scrum/Ágil': 'Scrum/Agile', 'IA generativa/LLM': 'generative AI/LLMs', 'APIs REST': 'REST APIs', 'Agentes de IA': 'AI agents',
  'Bancos vetoriais': 'vector databases', 'Engenharia de prompt': 'prompt engineering', 'Levantamento de requisitos': 'requirements gathering',
  'Redes (DNS/VPN/firewall)': 'networking (DNS/VPN/firewall)',
};
const minhasNaVaga = tenho.filter((h) => !['Inglês', 'Espanhol'].includes(h)).map((h) => (ingles ? EM_INGLES[h] ?? h : h));
if (praMim && vaga.jobPosterProfileUrl && minhasNaVaga.length) {
  // cabe no limite: tira o GitHub, depois habilidades, e por último encurta o cargo
  for (const comGithub of [true, false]) {
    for (let n = Math.min(3, minhasNaVaga.length); n >= 1 && !convite; n--) {
      const tentativa = montaConvite(minhasNaVaga.slice(0, n), vaga.title, comGithub);
      if ([...tentativa].length <= LIMITE_CONVITE) convite = tentativa;
    }
    if (convite) break;
  }
  if (!convite) {
    const base = [...montaConvite(minhasNaVaga.slice(0, 1), '', false)].length;
    convite = corta(montaConvite(minhasNaVaga.slice(0, 1), corta(vaga.title, Math.max(10, LIMITE_CONVITE - base)), false), LIMITE_CONVITE);
  }
}
const msgComConvite = convite
  ? `${msg}\n\n💬 Mensagem pra ${esc(nomeRecrutador || 'quem abriu a vaga')} (toque pra copiar):\n<code>${esc(convite)}</code>`
  : msg;

return {
  json: {
    ...vaga,
    // o Apify manda o salário em "salary" (quase nunca preenchido no Brasil)
    salario: String(vaga.salary ?? '').trim() || (vaga.salaryInfo ?? []).filter(Boolean).join(' – '),
    palavras_chave: palavrasChave.join(', '),
    // nota de compatibilidade (0 a 100), ou null quando o perfil não tem habilidades
    nota,
    prompt,
    titulo_cv,
    msg: msgComConvite,
    convite,
    areas_da_vaga: areasDaVaga.join(', '),
    // pro nó "Decide o aviso" (vai agora ou pro resumo) e pro texto do resumo
    urgente,
    marcados: marcados.map((p) => p.nome),
    // a vaga é de uma das áreas do e-mail automático (as suas): no resumo ela vem antes das outras
    da_minha_area: areasDaVaga.some((a) => (email.areas ?? []).includes(a)),
    tem_convite: Boolean(convite),
    habilidades_tenho: tenho,
    habilidades_faltam: faltam,
    link_vaga: linkVaga,
    fonte_rotulo: doPost ? 'post do LinkedIn' : vaga.fonte === 'remoto' ? String(vaga.fonteNome ?? 'vaga remota')
      : { github: 'GitHub', indeed: 'Indeed', gupy: 'Gupy' }[vaga.fonte] ?? 'LinkedIn',
    procurar_no_site,
    site_url: procurar_no_site ? site.href : '',
    // vai no fim da mensagem do Telegram; vazio quando a vaga não é de nenhuma área
    marcar: mencoes.length ? `\n\n🔔 ${mencoes.join(' ')}` : '',
  },
};
