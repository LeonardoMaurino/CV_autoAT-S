// Código do nó "Limpa o resumo" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda depois do "Manda o resumo": tira da lista do resumo (dados estáticos do workflow) só as vagas das mensagens que o Telegram
// aceitou. A resposta do Telegram não traz o texto enviado, então cada resposta é casada com a sua mensagem pela posição.
// Mensagem que o Telegram recusou continua na lista e sai no próximo resumo.
const memoria = $getWorkflowStaticData('global');
const mensagens = $('Resumo das vagas').all();
const enviadas = new Set();
$input.all().forEach((item, i) => {
  const aceitou = item.json?.ok === true || Boolean(item.json?.result?.message_id);
  const origem = mensagens[item.pairedItem?.item ?? i];
  if (aceitou && origem) (origem.json.chaves ?? []).forEach((chave) => enviadas.add(chave));
});
memoria.resumoItens = (memoria.resumoItens ?? []).filter((e) => !enviadas.has(e.chave));
return [{ json: { enviadas: enviadas.size, restantes: memoria.resumoItens.length } }];
