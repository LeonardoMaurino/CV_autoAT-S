// Código do nó "Posts de vaga" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Transforma os posts do LinkedIn (nó "LinkedIn posts") em vagas no mesmo formato do scraper de vagas,
// e fica só com os que têm cara de vaga e um e-mail no texto. Quem decide se o e-mail é pra mandar
// currículo é o "Monta e-mail", igual nas outras vagas.
// Sai 1 item só (o do Config, com os posts em "postsDeVaga"), pro scraper de vagas rodar uma vez só.
const config = $('Config').first().json;

const normaliza = (s) =>
  ` ${String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9#+]+/g, ' ').trim()} `;
const TEM_EMAIL = /[a-z0-9][\w.%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const E_VAGA = /\b(vagas?|contratando|hiring|recrutando|selecionando|oportunidade|estamos buscando|procuramos)\b/;
// gente procurando emprego também posta e-mail ("#opentowork, meu contato: ...")
const PROCURA_EMPREGO = new RegExp([
  'open ?to ?work', 'em busca de (uma )?(nova )?(oportunidade|recolocacao)', 'estou (a )?procura', 'procuro (uma )?(nova )?oportunidade',
  'busco (uma )?(nova )?oportunidade', 'me candidat', 'disponivel para (novos )?(projetos|oportunidades|trabalho)',
].join('|'));

// título: o do card de vaga do post ou a primeira linha do texto, sem emoji, hashtag e "vaga aberta para"
const tituloDoTexto = (texto) => {
  const linha = texto.split('\n').map((l) => l.replace(/[^\p{L}\p{N}\s()/&+.,–-]/gu, ' ').replace(/\s+/g, ' ').trim())
    .find((l) => /\p{L}{3}/u.test(l)) ?? '';
  const titulo = linha.replace(/^(temos\s+)?(nova\s+)?vagas?\s*(aberta|dispon[ií]vel)?\s*(de|para|pra)?\s*[:–-]?\s*/i, '');
  return [...(titulo || linha)].slice(0, 90).join('').trim();
};

const postsDeVaga = [];
for (const { json: post } of $input.all()) {
  const texto = String(post.text ?? '');
  if (!texto || (post.dataQuality && post.dataQuality !== 'full')) continue;
  const n = normaliza(texto);
  if (!TEM_EMAIL.test(texto) || !E_VAGA.test(n) || PROCURA_EMPREGO.test(n)) continue;
  const pessoa = post.authorType !== 'company';
  postsDeVaga.push({
    fonte: 'post',
    id: `post:${post.activityUrn ?? post.postUrl}`,
    link: post.postUrl ?? post.shareUrl ?? '',
    title: post.job?.title || tituloDoTexto(texto) || 'Vaga',
    companyName: post.job?.company || (pessoa ? '' : String(post.author ?? '')),
    location: post.job?.location ?? '',
    postedAt: post.postedAt ?? '',
    descriptionText: texto,
    applicantsCount: '',
    seniorityLevel: '',
    jobPosterName: pessoa ? post.author ?? '' : '',
    jobPosterProfileUrl: pessoa ? post.profileUrl ?? '' : '',
    jobPosterTitle: pessoa ? post.authorHeadline ?? '' : '',
  });
}

return [{ json: { ...config, postsDeVaga }, pairedItem: { item: 0 } }];
