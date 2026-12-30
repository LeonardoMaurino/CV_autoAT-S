// Código do nó "Buscas da Gupy" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Um item por busca da Gupy (lista "buscas" no nó Config): o nó "Gupy vagas" roda o ator do Apify uma vez pra cada.
// A Gupy não tem busca pública oficial; o ator abotapi/gupy-io-scraper lê o portal público e cobra por vaga entregue
// (a partir de US$ 1 por mil). Sem proxy do Apify (o plano grátis não tem; testei e funciona assim) e sem abrir o
// detalhe de cada vaga (o texto já vem completo).
// Além das buscas por palavra, as empresas da lista "empresas" (nomes das páginas de carreiras na Gupy) entram numa execução
// só: as vagas mais novas dessas empresas, qualquer cargo; o filtro de área e nível fica no nó "Vagas da Gupy".
// (O ator recusa nome que não casa com nenhuma página de carreiras, então confira os nomes antes de pôr na lista.)
const { gupy } = $('Config').first().json;
const base = { sortBy: 'newest', maxPages: 1, fetchDetails: false, proxyConfiguration: { useApifyProxy: false } };
const corpos = gupy.buscas.map((busca) => ({ ...base, mode: 'search', searchTerm: busca, maxItems: gupy.maxPorBusca, pageSize: gupy.maxPorBusca }));
if (gupy.empresas.length) {
  corpos.push({ ...base, mode: 'search', companies: gupy.empresas, maxItems: gupy.maxPorEmpresas, pageSize: gupy.maxPorEmpresas });
}
return corpos.map((corpo) => ({ json: { corpo }, pairedItem: { item: 0 } }));
