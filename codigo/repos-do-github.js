// Código do nó "Repos do GitHub" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Um item por repositório de vagas (lista no nó Config), pro nó "GitHub vagas" buscar as issues de cada um.
// A API do GitHub é grátis e sem login (até 60 chamadas por hora: 5 repositórios a cada 30 min dá 10).
const { github } = $('Config').first().json;
const repos = github?.ativo ? github.repos : [];
if (!repos.length) return [{ json: { url: '' }, pairedItem: { item: 0 } }];
return repos.map((repo) => ({
  json: { url: `https://api.github.com/repos/${repo}/issues?state=open&sort=created&direction=desc&per_page=30` },
  pairedItem: { item: 0 },
}));
