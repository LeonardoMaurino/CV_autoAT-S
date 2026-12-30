// Código do nó "E-mail do Hunter" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Conta a busca no limite do mês, guarda a resposta por empresa (90 dias, pra outra vaga dela não gastar crédito)
// e leva os e-mails genéricos que o Hunter achou (nó "Hunter") de volta pro "Monta e-mail", que só aceita o do RH.
// Se o Hunter falhar (sem créditos, chave errada), segue sem e-mail.
const { dominio } = $('Monta e-mail').item.json.email;
const memoria = $getWorkflowStaticData('global');
// a busca falhou (sem crédito, chave errada, fora do ar): não conta, não guarda e passa a vez pro próximo serviço
const anterior = $('Monta e-mail').item.json;
if ($json.error || $json.success === false) {
  return { json: { falhou: [...(anterior.falhou ?? []), 'hunter'], ats: anterior.ats ?? '' } };
}
const mes = $today.toFormat('yyyy-MM');
memoria.hunterMes = { mes, n: (memoria.hunterMes?.mes === mes ? memoria.hunterMes.n : 0) + 1 };

const emails = ($json.emails ?? $json.data?.emails ?? [])
  .map((e) => ({ value: e.value, type: e.type, department: e.department, ok: e.verification?.status === 'valid' }));
const NOVENTA_DIAS = 90 * 24 * 60 * 60 * 1000;
const cache = memoria.hunterCache ?? {};
for (const [d, c] of Object.entries(cache)) if (Date.now() - c.quando > NOVENTA_DIAS) delete cache[d];
// resposta com erro não fica guardada: na próxima vaga da empresa tenta de novo
if (!$json.error) cache[dominio] = { quando: Date.now(), emails };
memoria.hunterCache = cache;

return { json: { hunter: emails, ats: $('Monta e-mail').item.json.ats ?? '' } };
