// Código do nó "Vagas do Indeed" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Transforma as vagas do Indeed (nó "Indeed vagas") no mesmo formato do scraper do LinkedIn e junta com as que já vinham
// (GitHub, posts, remotas e Gupy, em "extras"). Sai 1 item só. Fica com as da sua área e do seu nível que ainda não apareceram,
// as mais novas primeiro, no máximo "maxPorRodada" do Config.
// Fonte nova nunca pode parar o bot: se algo der errado aqui, o item segue só com as vagas que já vinham.
const { indeed, areas, email, perfil } = $('Config').first().json;
// os extras que já vinham: do GitHub e dos posts e, se rodaram nesta rodada, também das vagas remotas e da Gupy
// (cada uma já traz os extras das anteriores; a do GitHub sempre roda)
const anterior = ['Vagas da Gupy', 'Vagas remotas', 'Vagas do GitHub'].map((nome) => $(nome)).find((no) => no.isExecuted).first().json;

const coleta = () => {
  const vistas = $getWorkflowStaticData('global').vagasVistas ?? {};
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const simplifica = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
  // (palavra inteira, como no "Monta prompt": "ia" não casa com "industrial")
  const normaliza = (s) => ` ${norm(s).replace(/[^a-z0-9#+]+/g, ' ').trim()} `;
  const contem = (texto, termos = []) => termos.some((t) => normaliza(t).trim() && texto.includes(normaliza(t)));
  // vaga que a empresa reserva a pessoas com deficiência: quem não é PcD não pode se candidatar
  const SO_PCD = /(exclusiv[oa]s?|afirmativa)\s+(para|a)\s+(pessoas?\s+com\s+defici|pcd)|\bpcd\b/;
  // título de uma das suas áreas (as de email.areas, com as exceções) e de um nível que você aceita (sem nível no título, vale)
  const daMinhaArea = (t) => email.areas.some((a) => areas[a] && contem(t, areas[a].palavras) && !contem(t, areas[a].exceto));
  const NIVEIS = {
    'estágio': /\b(estagi\w*|intern|internship)\b/, 'júnior': /\b(jr|junior|trainee|entry)\b/, 'pleno': /\b(pleno|mid)\b/,
    'sênior': /\b(senior|sr)\b/,
    'especialista': /\b(especialista|lead|lider|principal|staff|head|coordenador\w*|gerente|manager|diretor\w*|director)\b/,
  };
  const nivelServe = (t) => {
    const achados = Object.keys(NIVEIS).filter((n) => NIVEIS[n].test(t));
    return !achados.length || achados.some((n) => perfil.niveis.includes(n));
  };

  const candidatas = [];
  for (const { json: vaga } of $input.all()) {
    if (!vaga.key || !vaga.title) continue; // item vazio ou erro do Apify: segue sem ele
    const t = normaliza(vaga.title);
    if (!daMinhaArea(t) || !nivelServe(t) || (indeed.ignorarPcd && SO_PCD.test(norm(vaga.title)))) continue;
    const local = vaga.location ?? {};
    candidatas.push({
      fonte: 'indeed',
      id: `indeed:${vaga.key}`,
      link: vaga.url ?? `https://br.indeed.com/viewjob?jk=${vaga.key}`,
      title: vaga.title,
      companyName: vaga.employer?.name ?? '',
      location: [local.city, local.admin1Code].filter(Boolean).join(', '),
      postedAt: vaga.dateOnIndeed ?? vaga.datePublished ?? '',
      descriptionText: typeof vaga.description === 'string' ? vaga.description : vaga.description?.text ?? '',
      applicantsCount: '',
      seniorityLevel: '',
      jobPosterName: '',
      jobPosterProfileUrl: '',
      jobPosterTitle: '',
    });
  }

  // as que ainda não apareceram (antes do limite, senão as mesmas de sempre ocupam as vagas) e sem repetir título + empresa
  const chaveTitulo = (v) => `${simplifica(v.title)}|${simplifica(v.companyName)}`;
  const vistaAntes = (v) => Boolean(vistas[v.id] || (simplifica(v.companyName) && vistas[chaveTitulo(v)]));
  const naFila = new Set();
  return candidatas
    .filter((v) => !vistaAntes(v))
    .filter((v) => {
      const chaves = [v.id, simplifica(v.companyName) && chaveTitulo(v)].filter(Boolean);
      if (chaves.some((c) => naFila.has(c))) return false;
      chaves.forEach((c) => naFila.add(c));
      return true;
    })
    .sort((a, b) => (Date.parse(b.postedAt) || 0) - (Date.parse(a.postedAt) || 0))
    .slice(0, indeed.maxPorRodada);
};

try {
  return [{ json: { ...anterior, extras: [...(anterior.extras ?? []), ...coleta()] }, pairedItem: { item: 0 } }];
} catch (erro) {
  // o motivo fica no item (aparece na execução) e o bot segue com o que já tinha
  return [{ json: { ...anterior, extras: anterior.extras ?? [], falhaIndeed: String(erro?.message ?? erro).slice(0, 300) }, pairedItem: { item: 0 } }];
}
