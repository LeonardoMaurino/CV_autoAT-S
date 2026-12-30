// Código do nó "Presas" do workflow do currículo (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Candidatura "enviando" há mais de 30 min ficou presa (o n8n reiniciou ou caiu no meio do envio).
// Não manda de novo sozinho: pode já ter saído. Marca como "travada" e avisa no Telegram pra você conferir.
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TRINTA_MIN = 30 * 60 * 1000;
return $input.all()
  .map((i) => i.json)
  .filter((r) => r.vaga_id && r.status === 'enviando'
    && Date.now() - Number(String(r.resultado).match(/(\d{10,})/)?.[1] ?? 0) > TRINTA_MIN)
  .map((r) => ({
    json: {
      vaga_id: r.vaga_id,
      status: 'travada',
      resultado: `⚠️ A candidatura para <code>${esc(r.para)}</code> (${esc(r.titulo)} na ${esc(r.empresa)}) ficou presa em "enviando" `
        + 'há mais de 30 min (o n8n pode ter reiniciado no meio). Confira o Gmail (Enviados e Rascunhos) antes de mandar de novo.',
    },
  }));
