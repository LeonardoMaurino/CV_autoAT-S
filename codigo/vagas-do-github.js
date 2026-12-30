// Código do nó "Vagas do GitHub" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Transforma as issues dos repositórios de vagas da comunidade (nó "GitHub vagas") em vagas no mesmo formato
// do scraper do LinkedIn, e junta com os posts de vaga (se rodaram nesta rodada) num item só, em "extras".
// O "Vagas novas" junta os extras com as vagas do LinkedIn, tira as repetidas e as antigas.
const config = $('Config').first().json;
const posts = $('Posts de vaga').isExecuted ? $('Posts de vaga').first().json.postsDeVaga ?? [] : [];
const DOIS_DIAS = 2 * 24 * 60 * 60 * 1000;

// "[Remoto] [São Paulo] Full Stack Developer Pleno - Rothaia" -> cargo, empresa e etiquetas
const separaTitulo = (bruto) => {
  const etiquetas = [...bruto.matchAll(/\[([^\]]+)\]|\(([^)]*remot[^)]*)\)/gi)].map((m) => m[1] ?? m[2]);
  const limpo = bruto.replace(/\[[^\]]*\]|\((?:full[- ]?)?remot[^)]*\)/gi, ' ').replace(/\s+/g, ' ')
    .replace(/\s+(na|no|at|em|-|–|\|)\s*$/i, '').trim();
  // "... na Empresa" / "... - Empresa", desde que o pedaço tenha cara de empresa (sem salário, cidade, parênteses)
  const m = limpo.match(/^(.+?)\s+(?:-|–|\||@|na|at)\s+([^-–|@()$]{2,30})$/i);
  const ehEmpresa = m && !/\d|\b(remoto|h[ií]brido|presencial|clt|pj|rj|sp|mg|rio de janeiro|s[aã]o paulo|brasil|brazil|usd|j[uú]nior|pleno|s[eê]nior)\b/i.test(m[2]);
  return { cargo: (ehEmpresa ? m[1] : limpo).trim(), empresa: ehEmpresa ? m[2].trim() : '', etiquetas };
};

const githubVagas = [];
for (const { json: issue } of $input.all()) {
  if (!issue.html_url || !issue.title || issue.pull_request) continue;
  if (Date.now() - Date.parse(issue.created_at) > DOIS_DIAS) continue;
  const labels = (issue.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name)).filter(Boolean);
  // issue que não é vaga (pergunta, aviso) não tem etiqueta nem [tag] no título
  if (!labels.length && !/^\s*[[(]/.test(issue.title)) continue;
  const { cargo, empresa, etiquetas } = separaTitulo(issue.title);
  const repo = String(issue.repository_url ?? '').split('/repos/')[1] ?? '';
  githubVagas.push({
    fonte: 'github',
    repo,
    id: `gh:${issue.html_url}`,
    link: issue.html_url,
    title: cargo || issue.title,
    companyName: empresa,
    location: etiquetas.filter((e) => !/remot|h[ií]brid|presencial/i.test(e)).join(', '),
    postedAt: issue.created_at,
    // etiquetas (Remoto, Pleno, CLT...) entram no texto pra nota de compatibilidade enxergar
    descriptionText: `${[...etiquetas, ...labels].join(' · ')}\n\n${issue.body ?? ''}`,
    applicantsCount: '',
    seniorityLevel: '',
    jobPosterName: '',
    jobPosterProfileUrl: '',
    jobPosterTitle: '',
  });
}

return [{ json: { ...config, extras: [...posts, ...githubVagas] }, pairedItem: { item: 0 } }];
