// Código do nó "E-mail do Tomba" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Primeira reserva do Hunter: conta a busca no limite do mês, guarda a resposta por empresa (90 dias)
// e leva os e-mails genéricos (o nó "Tomba" só pede esses) pro "Monta e-mail", que só aceita o do RH.
const { dominio } = $('Monta e-mail').item.json.email;
const memoria = $getWorkflowStaticData('global');
// a busca falhou (sem crédito, chave errada, fora do ar): não conta, não guarda e passa a vez pro próximo serviço
const anterior = $('Monta e-mail').item.json;
if ($json.error || $json.success === false) {
  return { json: { falhou: [...(anterior.falhou ?? []), 'tomba'], ats: anterior.ats ?? '' } };
}
const mes = $today.toFormat('yyyy-MM');
memoria.tombaMes = { mes, n: (memoria.tombaMes?.mes === mes ? memoria.tombaMes.n : 0) + 1 };

// mesmo formato da resposta do Hunter
const emails = ($json.data?.emails ?? [])
  .filter((e) => e.email)
  .map((e) => ({ value: e.email, type: e.type ?? 'generic', department: e.department || undefined, ok: e.verification?.status === 'valid' }));
const cache = memoria.hunterCache ?? {};
if (!$json.error) cache[dominio] = { quando: Date.now(), emails };
memoria.hunterCache = cache;

return { json: { hunter: emails, buscaPor: 'Tomba', ats: $('Monta e-mail').item.json.ats ?? '' } };
