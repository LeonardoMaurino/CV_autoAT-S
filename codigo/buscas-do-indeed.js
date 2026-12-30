// Código do nó "Buscas do Indeed" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Um item por busca do Indeed (lista no nó Config): o nó "Indeed vagas" roda o ator do Apify uma vez pra cada.
// O total coletado é o "maxPorRodada" do Config (10) dividido entre as buscas: com 6 buscas, as 4 primeiras pedem 2 vagas e as
// 2 últimas pedem 1. Busca que fica sem vaga (mais buscas que vagas) não roda, então nunca passa do máximo.
const { indeed } = $('Config').first().json;
const base = Math.floor(indeed.maxPorRodada / indeed.buscas.length);
const sobra = indeed.maxPorRodada % indeed.buscas.length;
return indeed.buscas
  .map((busca, i) => ({ busca, limite: base + (i < sobra ? 1 : 0) }))
  .filter(({ limite }) => limite > 0)
  .map(({ busca, limite }) => ({
    json: { corpo: { country: 'br', title: busca, location: indeed.local, limit: limite, datePosted: '1' } },
    pairedItem: { item: 0 },
  }));
