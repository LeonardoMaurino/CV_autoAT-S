// Código do nó "Vagas remotas" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Transforma as respostas das fontes de vagas remotas (nó "Quadros remotos") em vagas no mesmo formato do scraper do
// LinkedIn e junta com as que já vinham (GitHub e posts) em "extras". Só fica com vaga que aceita candidato do Brasil, é
// recente, ainda não apareceu e tem no título ou nas tags uma das palavras do Config; no máximo "maxPorFonte" de cada
// fonte e "maxPorRodada" no total (as mais novas primeiro). O "Vagas novas" tira as repetidas e dá o limite final.
// Fonte nova nunca pode parar o bot: se algo der errado aqui, o item segue só com as vagas que já vinham.
const { remotas, perfil } = $('Config').first().json;
const anterior = $('Vagas do GitHub').first().json;

const coleta = () => {
  const pedidos = $('Buscas remotas').all().map((i) => i.json);
  const respostas = $input.all().map((i) => i.json);
  const agora = Date.now();
  const DIA = 24 * 60 * 60 * 1000;
  const vistas = $getWorkflowStaticData('global').vagasVistas ?? {};

  const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const simplifica = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
  const escapaRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const PALAVRAS = remotas.palavras.map((p) => new RegExp(`(^|[^a-z0-9])${escapaRegex(norm(p).trim())}($|[^a-z0-9])`));
  // "Engenheiro(a) de Dados" e "Engenheira de Dados" valem como "engenheiro de dados"
  const comoTexto = (s) => norm(s).replace(/\((a|o|as|os)\)/g, '').replace(/engenheira/g, 'engenheiro').replace(/desenvolvedora/g, 'desenvolvedor');
  const combina = (texto) => { const t = ` ${comoTexto(texto)} `; return PALAVRAS.some((re) => re.test(t)); };
  // vaga que a empresa reserva a pessoas com deficiência: quem não é PcD não pode se candidatar
  const SO_PCD = /(exclusiv[oa]s?|afirmativa)\s+(para|a)\s+(pessoas?\s+com\s+defici|pcd)|\bpcd\b/;
  // nível do título: o mesmo que o "Monta prompt" enxerga (sem nível no título, vale). "Staff", "Principal", "Head" e estágio
  // ficam de fora quando o seu perfil (perfil.niveis) não os aceita
  const NIVEIS = {
    'estágio': /\b(estagi\w*|intern|internship)\b/, 'júnior': /\b(jr|junior|trainee|entry)\b/, 'pleno': /\b(pleno|mid)\b/,
    'sênior': /\b(senior|sr)\b/,
    'especialista': /\b(especialista|lead|lider|principal|staff|head|coordenador\w*|gerente|manager|diretor\w*|director)\b/,
  };
  const nivelServe = (titulo) => {
    const t = norm(titulo);
    const achados = Object.keys(NIVEIS).filter((n) => NIVEIS[n].test(t));
    return !achados.length || achados.some((n) => perfil.niveis.includes(n));
  };
  // vaga sem local, remota "do mundo todo", da América Latina ou do Brasil serve pra quem mora aqui
  const aceitaLocal = (s) => !String(s ?? '').trim()
    || /anywhere|worldwide|world wide|latam|latin america|south america|americas|brazil|brasil|global|remote|remoto|s[aã]o paulo/i.test(s);
  // quadro "estrito" (empresa global, tipo Brex ou UiPath): "Remote - USA" não serve, só o local que cita o Brasil, a América
  // Latina ou o mundo todo (no quadro da Coinbase, 192 de 232 vagas passavam no filtro solto e só 3 eram do Brasil)
  const aceitaLocalQuadro = (s, pedido) => (pedido.estrito
    ? /anywhere|worldwide|world wide|latam|latin america|south america|brazil|brasil|s[aã]o paulo/i.test(s) : aceitaLocal(s));
  // modalidade que o quadro informa (ou que o local sugere), pra nota de compatibilidade enxergar; vazio = o quadro não diz
  const modalidadeDe = (...textos) => {
    const t = norm(textos.filter(Boolean).join(' '));
    return /\b(remote|remoto|remota|home office|anywhere)\b/.test(t) ? 'Remoto' : /\b(hybrid|hibrido|hibrida)\b/.test(t) ? 'Híbrido'
      : /\b(on[ -]?site|presencial|in[ -]office)\b/.test(t) ? 'Presencial' : '';
  };

  const ENTIDADES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&#39;': "'" };
  const decodifica = (s) => s.replace(/&(nbsp|amp|lt|gt|quot|apos|#39);/g, (m) => ENTIDADES[m] ?? m);
  // descrição em HTML vira texto (o Greenhouse manda o HTML escapado, então decodifica antes)
  const texto = (html, escapado = false) => {
    const cru = escapado ? decodifica(String(html ?? '')) : String(html ?? '');
    return decodifica(cru.replace(/<\s*(br|\/p|\/li|\/div|\/h[1-6]|\/tr)\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '• ').replace(/<[^>]+>/g, ' '))
      .replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  };
  const lista = (x) => [].concat(x ?? []).filter(Boolean);

  const candidatas = [];
  respostas.forEach((resposta, i) => {
    const pedido = pedidos[i] ?? {};
    let dados;
    try { dados = JSON.parse(resposta.data); } catch { return; } // pedido que falhou (ou o item vazio): segue sem ele
    if (pedido.fonte === 'himalayas') {
      for (const j of dados.jobs ?? []) {
        const paises = j.locationRestrictions ?? [];
        if (paises.length && !paises.some((p) => /brazil|brasil|latin america|latam|south america|americas/i.test(p))) continue;
        candidatas.push({
          nome: 'Himalayas', id: `himalayas:${j.guid}`, link: j.applicationLink, title: j.title, empresa: j.companyName,
          local: paises.length ? 'Remoto (aceita candidato do Brasil)' : 'Remoto (qualquer país)', data: Number(j.pubDate) * 1000,
          nivel: lista(j.seniority).join(', '), tags: [...lista(j.categories), j.employmentType], desc: texto(j.description),
        });
      }
    } else if (pedido.fonte === 'jobicy') {
      for (const j of dados.jobs ?? []) {
        if (!aceitaLocal(j.jobGeo)) continue;
        candidatas.push({
          nome: 'Jobicy', id: `jobicy:${j.id}`, link: j.url, title: j.jobTitle, empresa: j.companyName, local: j.jobGeo,
          data: Date.parse(j.pubDate), nivel: j.jobLevel && j.jobLevel !== 'Any' ? j.jobLevel : '',
          tags: [...lista(j.jobIndustry), ...lista(j.jobType)], desc: texto(j.jobDescription || j.jobExcerpt),
        });
      }
    } else if (pedido.fonte === 'remoteok') {
      // o primeiro item da lista é o aviso legal da API
      for (const j of Array.isArray(dados) ? dados.slice(1) : []) {
        if (!j.position || !aceitaLocal(j.location)) continue;
        candidatas.push({
          nome: 'RemoteOK', id: `remoteok:${j.id}`, link: j.url ?? j.apply_url, title: j.position, empresa: j.company,
          local: j.location, data: (Number(j.epoch) || Date.parse(j.date) / 1000) * 1000, nivel: '', tags: lista(j.tags),
          desc: texto(j.description),
        });
      }
    } else if (pedido.fonte === 'greenhouse') {
      for (const j of dados.jobs ?? []) {
        const local = j.location?.name ?? '';
        if (!aceitaLocalQuadro(local, pedido)) continue;
        candidatas.push({
          quadro: true, nome: pedido.nome || j.company_name || pedido.empresa, id: `greenhouse:${pedido.empresa}:${j.id}`, link: j.absolute_url,
          title: j.title, empresa: pedido.nome || j.company_name || pedido.empresa, local, modalidade: modalidadeDe(local, j.title),
          data: Date.parse(j.first_published ?? j.updated_at), nivel: '', tags: lista(j.departments).map((d) => d.name),
          desc: texto(j.content, true),
        });
      }
    } else if (pedido.fonte === 'lever') {
      for (const j of Array.isArray(dados) ? dados : []) {
        const local = j.categories?.location ?? '';
        const locais = [local, ...lista(j.categories?.allLocations)].join(' | ');
        if (!(pedido.estrito ? aceitaLocalQuadro(locais, pedido) : aceitaLocal(local) || j.workplaceType === 'remote')) continue;
        candidatas.push({
          quadro: true, nome: pedido.nome || pedido.empresa, id: `lever:${pedido.empresa}:${j.id}`, link: j.hostedUrl, title: j.text,
          empresa: pedido.nome || pedido.empresa, local, modalidade: modalidadeDe(j.workplaceType, local), data: Number(j.createdAt),
          nivel: j.categories?.commitment ?? '', tags: lista(j.categories?.team), desc: j.descriptionPlain || texto(j.description),
        });
      }
    } else if (pedido.fonte === 'ashby') {
      // quadro da Ashby: o local principal e os outros (secondaryLocations) valem, e o país do endereço também
      for (const j of dados.jobs ?? []) {
        if (j.isListed === false) continue;
        const locais = [j.location, ...lista(j.secondaryLocations).map((s) => s.location)].filter(Boolean);
        const pais = j.address?.postalAddress?.addressCountry;
        const servem = [...locais, pais].filter(Boolean).filter((l) => aceitaLocalQuadro(l, pedido));
        if (!servem.length && !(locais.length === 0 && !pais && aceitaLocalQuadro('', pedido))) continue;
        candidatas.push({
          quadro: true, nome: pedido.nome || pedido.empresa, id: `ashby:${pedido.empresa}:${j.id}`, link: j.jobUrl, title: j.title,
          empresa: pedido.nome || pedido.empresa, local: servem.find((l) => l !== pais) ?? servem[0] ?? '',
          modalidade: modalidadeDe(j.workplaceType, servem.join(' ')), data: Date.parse(j.publishedAt), nivel: j.employmentType ?? '',
          tags: [...new Set([j.department, j.team].filter(Boolean))], desc: j.descriptionPlain || texto(j.descriptionHtml),
        });
      }
    }
  });

  // recentes, que combinam com o que você procura e que ainda não apareceram (nem com outro ID: mesmo título e empresa)
  const chaveTitulo = (v) => `${simplifica(v.title)}|${simplifica(v.empresa)}`;
  const vistaAntes = (v) => Boolean(vistas[v.id] || (simplifica(v.empresa) && vistas[chaveTitulo(v)]));
  const naFila = new Set();
  const boas = candidatas
    .filter((v) => v.id && v.link && v.title)
    // os quadros de empresas listam vagas ABERTAS (não só as novas), então aceitam vaga mais velha
    .filter((v) => !Number.isFinite(v.data) || agora - v.data <= (v.quadro ? remotas.diasMaxQuadros : remotas.diasMax) * DIA)
    .filter((v) => !(remotas.ignorarPcd && SO_PCD.test(norm(v.title))))
    .filter((v) => nivelServe(v.title))
    .filter((v) => combina(`${v.title} ${v.tags.join(' ')}`))
    .filter((v) => !vistaAntes(v))
    .filter((v) => {
      const chaves = [v.id, simplifica(v.empresa) && chaveTitulo(v)].filter(Boolean);
      if (chaves.some((c) => naFila.has(c))) return false;
      chaves.forEach((c) => naFila.add(c));
      return true;
    })
    .sort((a, b) => (b.data || 0) - (a.data || 0));

  const porFonte = new Map();
  const escolhidas = [];
  for (const v of boas) {
    const n = porFonte.get(v.nome) ?? 0;
    if (n >= remotas.maxPorFonte || escolhidas.length >= remotas.maxPorRodada) continue;
    porFonte.set(v.nome, n + 1);
    escolhidas.push(v);
  }

  return escolhidas.map((v) => ({
    fonte: 'remoto',
    fonteNome: v.nome,
    // vaga do quadro de uma empresa (a mensagem do Telegram diz "do quadro de vagas da empresa", e não "vaga remota")
    quadro: Boolean(v.quadro),
    id: v.id,
    link: v.link,
    title: v.title,
    companyName: v.empresa ?? '',
    location: v.local || v.modalidade || (v.quadro ? 'Brasil' : 'Remoto'),
    postedAt: Number.isFinite(v.data) ? new Date(v.data).toISOString() : '',
    // a modalidade ("Remoto", "Híbrido"...) e as etiquetas entram no texto pra nota de compatibilidade enxergar. As fontes só de
    // vagas remotas são "Remoto"; nos quadros de empresas vale o que o quadro diz (banco com vaga presencial não vira "remoto ✓")
    descriptionText: `${v.modalidade === '' ? '' : `${v.modalidade ?? 'Remoto'} · `}${v.tags.filter(Boolean).join(' · ')}\n\n${v.desc}`.slice(0, 12000),
    applicantsCount: '',
    seniorityLevel: v.nivel ?? '',
    jobPosterName: '',
    jobPosterProfileUrl: '',
    jobPosterTitle: '',
  }));
};

try {
  return [{ json: { ...anterior, extras: [...(anterior.extras ?? []), ...coleta()] }, pairedItem: { item: 0 } }];
} catch (erro) {
  // o motivo fica no item (aparece na execução) e o bot segue com o que já tinha
  return [{ json: { ...anterior, extras: anterior.extras ?? [], falhaRemotas: String(erro?.message ?? erro).slice(0, 300) }, pairedItem: { item: 0 } }];
}
