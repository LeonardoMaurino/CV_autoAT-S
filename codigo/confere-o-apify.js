// Código do nó "Confere o Apify" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda logo depois da coleta de vagas do LinkedIn ("scraped jobs"). Se algum coletor do Apify falhou nesta rodada
// (sem crédito, limite de uso, token vencido...), o bot segue com o que conseguiu coletar (GitHub, posts, Indeed...)
// e este nó avisa no Telegram, no máximo 1 vez por dia, em vez de o bot inteiro parar e mandar um alerta de erro
// a cada 30 min. Sem falha, não sai nada e o fluxo não muda.
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// item de erro: só tem "error" (vaga, post e resultado do Apify sempre trazem id, key, title ou text)
const erroDe = (itens) => itens.map((i) => i.json ?? {}).find((j) => j.error && !j.id && !j.key && !j.title && !j.text)?.error;
const motivoDe = (e) => String(typeof e === 'string' ? e : e.message ?? e.description ?? JSON.stringify(e)).replace(/\s+/g, ' ').slice(0, 200);
// os outros coletores só rodam em algumas rodadas
const dosOutros = (nome) => ($(nome).isExecuted ? $(nome).all() : []);

const coletores = [
  ['LinkedIn (vagas)', $input.all()],
  ['LinkedIn (posts)', dosOutros('LinkedIn posts')],
  ['Indeed', dosOutros('Indeed vagas')],
  ['Gupy', dosOutros('Gupy vagas')],
];
const falhas = coletores.map(([nome, itens]) => [nome, erroDe(itens)]).filter(([, erro]) => erro);
if (!falhas.length) return [];

const memoria = $getWorkflowStaticData('global');
const hoje = $today.toISODate();
if (memoria.avisoApify === hoje) return [];
memoria.avisoApify = hoje;

const lista = falhas.map(([nome, erro]) => `• ${esc(nome)}: ${esc(motivoDe(erro))}`).join('\n');
return [{
  json: {
    texto: `⚠️ O Apify falhou nesta rodada:\n${lista}\n\nO bot segue com o que conseguiu coletar das outras fontes. `
      + 'Se for crédito, confira em console.apify.com (Billing). Aviso só 1 vez por dia.',
  },
}];
