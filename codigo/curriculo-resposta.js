// Código do nó "Resposta" do workflow do currículo (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// O último nó: o que ele devolve é a resposta da ferramenta pro Claude. (Nas rodadas de 10 em 10 min ninguém lê.)
const itens = $input.all().map((i) => i.json);
const primeiro = itens[0] ?? {};
if (primeiro.etapa === 'responde') return [{ json: { resposta: primeiro.resposta } }];
if (primeiro.ok === false) {
  return [{
    json: {
      resposta: 'Currículo recusado, nada foi enviado. Corrija e chame enviar_candidatura de novo. Problemas: '
        + primeiro.erros.join('; '),
    },
  }];
}
const linhas = $('Resultado').isExecuted ? $('Resultado').all().map((i) => i.json.texto) : [];
return [{ json: { resposta: linhas.join('\n') || 'Feito.' } }];
