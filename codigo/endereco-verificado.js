// Código do nó "Endereço verificado" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Fica com o primeiro endereço que o verificador (do Hunter, do Skrapp ou da ZeroBounce, nessa ordem de cota)
// confirmou que existe ("valid"). Domínio que aceita qualquer endereço ("accept_all" / "catch-all") não conta:
// não dá pra saber se alguém lê, e é aí que vem bounce.
// Guarda o resultado junto da resposta do Hunter (90 dias) e volta pro "Monta e-mail".
const { dominio, verificador } = $('Monta e-mail').first().json.email;
// Hunter: { status, email } | Skrapp: { email_status, email } | ZeroBounce: { status, address }
const respostas = $input.all().map((i) => i.json.data ?? i.json)
  .map((r) => ({ email: r.email ?? r.address, status: r.status ?? r.email_status }));
const ok = respostas.find((r) => r.status === 'valid' && r.email);

const memoria = $getWorkflowStaticData('global');
const mes = $today.toFormat('yyyy-MM');
const testadas = respostas.filter((r) => r.status).length;
const chave = { skrapp: 'skrappMes', zerobounce: 'zerobounceMes' }[verificador] ?? 'verificacoesMes';
memoria[chave] = { mes, n: (memoria[chave]?.mes === mes ? memoria[chave].n : 0) + testadas };
const cache = memoria.hunterCache ?? {};
// se o verificador falhou (sem cota), não guarda: tenta de novo numa próxima vaga
if (testadas && cache[dominio]) cache[dominio].verificado = ok ? ok.email.toLowerCase() : '';
memoria.hunterCache = cache;

return [{
  json: { verificado: ok ? ok.email.toLowerCase() : '', verificadoPor: { skrapp: 'Skrapp', zerobounce: 'ZeroBounce' }[verificador] ?? 'Hunter', hunter: cache[dominio]?.emails ?? [], ats: $('Monta e-mail').first().json.ats ?? '' },
  pairedItem: { item: 0 },
}];
