// Código do nó "Vagas da Gupy" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Transforma as vagas da Gupy (nó "Gupy vagas", ator do Apify) em vagas no mesmo formato do scraper do LinkedIn e junta
// com as que já vinham (GitHub, posts e remotas) em "extras". Fica com as publicadas há poucos dias, ainda abertas, que
// ainda não apareceram, no máximo "maxPorRodada" (as mais novas primeiro). O "Vagas novas" tira as repetidas e dá o
// limite final da rodada. As vagas da Gupy quase nunca trazem e-mail: o caminho delas é o Telegram, com o link da vaga.
// Fonte nova nunca pode parar o bot: se algo der errado aqui, o item segue só com as vagas que já vinham.
const { gupy, areas, email, perfil } = $('Config').first().json;
const anterior = ($('Vagas remotas').isExecuted ? $('Vagas remotas') : $('Vagas do GitHub')).first().json;

const coleta = () => {
  const agora = Date.now();
  const DIA = 24 * 60 * 60 * 1000;
  const vistas = $getWorkflowStaticData('global').vagasVistas ?? {};

  const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const simplifica = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
  // vaga que a empresa reserva a pessoas com deficiência (o selo "aceita PcD" da Gupy vem em todas, então só vale o título)
  const SO_PCD = /(exclusiv[oa]s?|afirmativa)\s+(para|a)\s+(pessoas?\s+com\s+defici|pcd)|\bpcd\b/;
  const MODALIDADE = { remote: 'Remoto', hybrid: 'Híbrido', 'on-site': 'Presencial' };
  const semHtml = (s) => String(s ?? '').replace(/<\s*(br|\/p|\/li|\/div|\/h[1-6])\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  // título de uma das suas áreas (as de email.areas, com as exceções), de um nível que você aceita e sem as palavras de "excluir"
  // (palavra inteira, como no "Monta prompt": "ia" não casa com "industrial")
  const normaliza = (s) => ` ${norm(s).replace(/[^a-z0-9#+]+/g, ' ').trim()} `;
  const contem = (texto, termos = []) => termos.some((t) => normaliza(t).trim() && texto.includes(normaliza(t)));
  const daMinhaArea = (t) => email.areas.some((a) => areas[a] && contem(t, areas[a].palavras) && !contem(t, areas[a].exceto));
  // mesmos níveis que o "Monta prompt" enxerga no título (sem nível no título, vale)
  const NIVEIS = {
    'estágio': /\b(estagi\w*|intern|internship)\b/, 'júnior': /\b(jr|junior|trainee|entry)\b/, 'pleno': /\b(pleno|mid)\b/,
    'sênior': /\b(senior|sr)\b/,
    'especialista': /\b(especialista|lead|lider|principal|staff|head|coordenador\w*|gerente|manager|diretor\w*|director)\b/,
  };
  const nivelServe = (t) => {
    const achados = Object.keys(NIVEIS).filter((n) => NIVEIS[n].test(t));
    return !achados.length || achados.some((n) => perfil.niveis.includes(n));
  };
  const serve = (titulo) => {
    const t = normaliza(titulo);
    return daMinhaArea(t) && !contem(t, gupy.excluir) && nivelServe(t);
  };

  const candidatas = [];
  for (const { json: j } of $input.all()) {
    if (!j.id || !j.name || !j.jobUrl) continue; // item vazio ou erro do Apify: segue sem ele
    if (!serve(j.name)) continue;
    const publicada = Date.parse(j.publishedAt ?? j.publishedDate);
    const prazo = Date.parse(j.applicationDeadline);
    if (Number.isFinite(prazo) && prazo < agora) continue; // inscrições encerradas
    if (Number.isFinite(publicada) && agora - publicada > gupy.diasMax * DIA) continue;
    if (gupy.ignorarPcd && SO_PCD.test(norm(j.name))) continue;
    const modalidade = MODALIDADE[j.workplaceType] ?? (j.isRemoteWork ? 'Remoto' : '');
    candidatas.push({
      id: `gupy:${j.id}`,
      link: j.jobUrl,
      title: String(j.name).trim(),
      empresa: j.careerPageDisplayName || j.careerPageName || '',
      local: [j.city, j.stateCode ?? j.state].filter(Boolean).join(', ') || modalidade || 'Brasil',
      data: publicada,
      // a modalidade entra no texto pra nota de compatibilidade enxergar (remoto, híbrido, presencial)
      texto: `${modalidade ? `${modalidade} · ` : ''}${[j.careerPageDisplayName || j.careerPageName].filter(Boolean).join('')}\n\n`
        + (j.descriptionPlainText || semHtml(j.description) || ''),
    });
  }

  const chaveTitulo = (v) => `${simplifica(v.title)}|${simplifica(v.empresa)}`;
  const vistaAntes = (v) => Boolean(vistas[v.id] || (simplifica(v.empresa) && vistas[chaveTitulo(v)]));
  const naFila = new Set();
  const escolhidas = candidatas
    .filter((v) => !vistaAntes(v))
    .filter((v) => {
      const chaves = [v.id, simplifica(v.empresa) && chaveTitulo(v)].filter(Boolean);
      if (chaves.some((c) => naFila.has(c))) return false;
      chaves.forEach((c) => naFila.add(c));
      return true;
    })
    .sort((a, b) => (b.data || 0) - (a.data || 0))
    .slice(0, gupy.maxPorRodada);

  return escolhidas.map((v) => ({
    fonte: 'gupy',
    id: v.id,
    link: v.link,
    title: v.title,
    companyName: v.empresa,
    location: v.local,
    postedAt: Number.isFinite(v.data) ? new Date(v.data).toISOString() : '',
    descriptionText: v.texto.slice(0, 12000),
    applicantsCount: '',
    seniorityLevel: '',
    jobPosterName: '',
    jobPosterProfileUrl: '',
    jobPosterTitle: '',
  }));
};

try {
  return [{ json: { ...anterior, extras: [...(anterior.extras ?? []), ...coleta()] }, pairedItem: { item: 0 } }];
} catch (erro) {
  // o motivo fica no item (aparece na execução) e o bot segue com o que já tinha
  return [{ json: { ...anterior, extras: anterior.extras ?? [], falhaGupy: String(erro?.message ?? erro).slice(0, 300) }, pairedItem: { item: 0 } }];
}
