// Código do nó "Resultado" do workflow do currículo (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda depois do Gmail: o status que vai pra tabela, a mensagem do Telegram (fica guardada na tabela, no campo
// resultado) e o texto que volta pro Claude.
// Com o currículo adaptado, a mensagem traz o registro dos tópicos que o Claude reescreveu (o tópico de origem e o texto novo,
// pra você conferir no rascunho) e o que vale estudar. Conferir por palavras não prova que uma frase reescrita é verdadeira.
const { vaga, acao, reescritas = [], estudar = [] } = $('Monta currículo').item.json;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const corta = (s, limite) => {
  const letras = [...String(s ?? '')];
  return letras.length > limite ? `${letras.slice(0, limite - 1).join('').trimEnd()}…` : letras.join('');
};
const para = `<code>${esc(vaga.para)}</code>`;
const quem = `${esc(vaga.titulo)} na ${esc(vaga.empresa)}`;
// o PDF adaptado só vale se foi gerado (se o Gotenberg falhou, o fluxo caiu no currículo de sempre)
const adaptado = $('Nomeia o PDF').isExecuted;
const qual = adaptado ? 'adaptado pelo Claude'
  : acao === 'enviar' ? 'de sempre (não consegui gerar o PDF adaptado)' : 'de sempre (o Claude não mandou no prazo)';
const oQue = vaga.rascunho ? 'Rascunho da candidatura criado no Gmail' : 'Candidatura enviada';

// o Telegram aceita até 4096 caracteres: o registro entra enquanto couber (e diz quantos ficaram de fora)
const LIMITE_DO_REGISTRO = 3000;
function registroDasReescritas() {
  if (!adaptado || !reescritas.length) return '';
  const linhas = [];
  let tamanho = 0;
  for (const r of reescritas) {
    const bloco = `• ${r.lugar}, tópico ${Number(r.de) + 1}\n  antes: ${corta(r.antes, 110)}\n  agora: ${corta(r.depois, 240)}`;
    if (tamanho + bloco.length > LIMITE_DO_REGISTRO) break;
    linhas.push(bloco);
    tamanho += bloco.length;
  }
  const fora = reescritas.length - linhas.length;
  const texto = [`✏️ Tópicos reescritos (${reescritas.length}), confira no rascunho:`, ...linhas.map(esc)];
  if (fora > 0) texto.push(`… e mais ${fora}: estão no histórico da execução`);
  return `\n${texto.join('\n')}`;
}
const sugestaoDeEstudo = adaptado && estudar.length
  ? `\n📚 Vale estudar: ${estudar.map((e) => `${esc(e.termo)} (parecido com ${esc(e.parecido_com)})`).join('; ')}`
  : '';

if ($json.error) {
  const erro = typeof $json.error === 'string' ? $json.error : $json.error.message ?? JSON.stringify($json.error);
  const motivo = String(erro).replace(/\s*\(item \d+\)\s*$/, '').slice(0, 200);
  return {
    json: {
      vaga_id: vaga.vaga_id,
      status: 'erro',
      resultado: `⚠️ Não consegui ${vaga.rascunho ? 'criar o rascunho' : 'mandar a candidatura'} para ${para} (${quem}): ${esc(motivo)}`,
      texto: `O Gmail falhou (${motivo}). A candidatura ficou com status erro; nada mais a fazer por aqui.`,
    },
  };
}
return {
  json: {
    vaga_id: vaga.vaga_id,
    status: adaptado ? 'adaptado' : 'padrao',
    resultado: `📄 ${oQue} para ${para} com o currículo ${qual}\n${quem}${registroDasReescritas()}${sugestaoDeEstudo}`,
    texto: `${vaga.empresa}: ${oQue.toLowerCase()} para ${vaga.para} com o currículo ${qual}.`,
  },
};
