// Código do nó "Resultado do e-mail" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda uma vez para cada e-mail mandado (ou rascunho criado), depois do Gmail.
// Guarda o envio na memória do workflow (pra não repetir o endereço nem passar do limite por dia)
// e monta a linha que vai no fim da mensagem do Telegram.
const { email } = $('Monta e-mail').item.json;
const cfg = $('Config').first().json.email;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const para = `<code>${esc(email.para)}</code>`;

// Currículo adaptado: a candidatura foi pra fila (o $json aqui é a resposta da ponte, que pode estar desligada:
// tudo bem, no prazo o workflow do currículo manda com o PDF de sempre)
const naFila = email.adaptar && !$('Fila do currículo').item.json.error;
if (email.adaptar && !naFila) {
  return { json: { linha_email: `\n\n⚠️ Não consegui pôr a candidatura para ${para} na fila do currículo (a tabela "candidaturas" existe?)` } };
}

// O Gmail falhou (credencial vencida, limite de envio...): avisa no Telegram e segue pras outras vagas.
// (Se o Drive falhar, o workflow para e o alerta de erro avisa, igual aos outros nós do Google.)
if (!naFila && $json.error) {
  const erro = typeof $json.error === 'string' ? $json.error : $json.error.message ?? JSON.stringify($json.error);
  const acao = email.rascunho ? 'criar o rascunho' : 'mandar o e-mail';
  // o Gmail termina a mensagem com " (item 0)"
  const motivo = String(erro).replace(/\s*\(item \d+\)\s*$/, '').slice(0, 200);
  return { json: { linha_email: `\n\n⚠️ Não consegui ${acao} para ${para}: ${esc(motivo)}` } };
}

const memoria = $getWorkflowStaticData('global');
const agora = Date.now();
const DIA = 24 * 60 * 60 * 1000;
const enviados = memoria.emailsEnviados ?? {};
for (const [endereco, quando] of Object.entries(enviados)) {
  if (agora - quando > Math.max(30, cfg.diasSemRepetir) * DIA) delete enviados[endereco];
}
enviados[email.para] = agora;
memoria.emailsEnviados = enviados;
const hoje = $today.toISODate();
memoria.emailsHoje = { dia: hoje, n: (memoria.emailsHoje?.dia === hoje ? memoria.emailsHoje.n : 0) + 1 };

const prazo = $('Config').first().json.curriculo?.prazoMinutos;
const saida = email.rascunho ? 'como rascunho' : 'enviada';
// a ponte (o nó "Acorda o Claude") não respondeu: o Claude não vai ser acordado, então no prazo sai com o PDF de sempre
const ponteFora = naFila && Boolean($json.error);
const linha = ponteFora ? `⚠️ A ponte do Claude não respondeu (está ligada?): a candidatura para ${para} vai com o currículo de sempre`
  + ` (${saida}) em até ${prazo} min`
  : naFila ? `🤖 O Claude está adaptando o currículo para esta vaga; a candidatura vai para ${para} (${saida}) em até ${prazo} min`
  : email.teste ? `📝 Teste manual: rascunho da candidatura criado no Gmail, para ${para}`
  : email.rascunho ? `📝 Rascunho da candidatura criado no Gmail, para ${para}`
  : `📧 Candidatura enviada para ${para} ✅`;
// o e-mail não veio da descrição da vaga: conta de onde saiu
const origem = email.de && email.de !== 'na vaga' ? ` (e-mail ${email.de})` : '';
return { json: { linha_email: `\n\n${linha}${origem}` } };
