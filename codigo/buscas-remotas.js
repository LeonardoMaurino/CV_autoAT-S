// Código do nó "Buscas remotas" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Um item por pedido às fontes de vagas remotas e aos quadros de vagas de empresas (lista no nó Config), pro nó
// "Quadros remotos" buscar cada um. Todas são APIs abertas e grátis, sem login: Himalayas e Jobicy (uma busca por
// palavra de "buscas"), RemoteOK (o quadro inteiro) e os quadros públicos de vagas do Greenhouse, do Lever e da Ashby.
// Os quadros das empresas são pesados (cada um devolve a descrição de todas as vagas abertas, 1 a 5 MB) e mudam devagar:
// só entram nas rodadas de "horasQuadros" do Config ("quadrosAgora"), o resto do dia só as fontes remotas.
const { remotas } = $('Config').first().json;
const enc = encodeURIComponent;
const pedidos = [];
if (remotas.himalayas) {
  for (const q of remotas.buscas) {
    pedidos.push({ fonte: 'himalayas', url: `https://himalayas.app/jobs/api/search?q=${enc(q)}&country=BR&sort=recent&page=1` });
  }
}
if (remotas.jobicy) {
  for (const q of remotas.buscas) pedidos.push({ fonte: 'jobicy', url: `https://jobicy.com/api/v2/remote-jobs?count=20&tag=${enc(q)}` });
}
if (remotas.remoteok) pedidos.push({ fonte: 'remoteok', url: 'https://remoteok.com/api' });
for (const { site, empresa, nome, estrito } of remotas.quadrosAgora === false ? [] : remotas.quadros) {
  // estrito: empresa global, só vale vaga que cita o Brasil, a América Latina ou o mundo todo (veja "Vagas remotas")
  const marca = estrito ? { estrito: true } : {};
  pedidos.push(site === 'lever'
    ? { fonte: 'lever', empresa, nome, ...marca, url: `https://api.lever.co/v0/postings/${enc(empresa)}?mode=json` }
    : site === 'ashby'
      ? { fonte: 'ashby', empresa, nome, ...marca, url: `https://api.ashbyhq.com/posting-api/job-board/${enc(empresa)}` }
      : { fonte: 'greenhouse', empresa, nome, ...marca, url: `https://boards-api.greenhouse.io/v1/boards/${enc(empresa)}/jobs?content=true` });
}
// sem pedido nenhum sai um item vazio: o fluxo não pode parar aqui
return (pedidos.length ? pedidos : [{ fonte: '', url: '' }]).map((json) => ({ json, pairedItem: { item: 0 } }));
