// Código do nó "E-mail do Snov" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Segunda reserva do Hunter (depois do Tomba): conta a busca no limite do mês, guarda a resposta por empresa (90 dias) junto com as do Hunter
// e leva os e-mails genéricos (o nó "Snov" só pede esses) pro "Monta e-mail", que só aceita o do RH.
const { dominio } = $('Monta e-mail').item.json.email;
const memoria = $getWorkflowStaticData('global');
// a busca falhou (sem crédito, chave errada, fora do ar): não conta, não guarda e passa a vez pro próximo serviço
const anterior = $('Monta e-mail').item.json;
if ($json.error || $json.success === false) {
  return { json: { falhou: [...(anterior.falhou ?? []), 'snov'], ats: anterior.ats ?? '' } };
}
const mes = $today.toFormat('yyyy-MM');
memoria.snovMes = { mes, n: (memoria.snovMes?.mes === mes ? memoria.snovMes.n : 0) + 1 };

// mesmo formato da resposta do Hunter
const emails = ($json.emails ?? $json.data ?? [])
  .filter((e) => e.email)
  .map((e) => ({ value: e.email, type: 'generic', ok: e.status === 'verified' }));
const cache = memoria.hunterCache ?? {};
if (!$json.error && $json.success !== false) cache[dominio] = { quando: Date.now(), emails };
memoria.hunterCache = cache;

return { json: { hunter: emails, buscaPor: 'Snov.io', ats: $('Monta e-mail').item.json.ats ?? '' } };
