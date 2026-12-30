// Código do nó "Cabe em 1 página?" do workflow do currículo (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda antes de reservar a candidatura, com a resposta do Gotenberg ao pedido de metadados do PDF de prévia (o currículo montado
// pelo "Monta currículo"). Se o PDF passou de 1 página, devolve a escolha como recusada, com o que tirar, e a resposta de
// enviar_candidatura leva isso pro Claude. Se não deu pra contar as páginas (Gotenberg fora do ar...), segue como está: o PDF
// final tem o seu próprio plano B (o currículo de sempre do Drive).
const montado = $('Monta currículo').item.json;
// a resposta traz um objeto por arquivo, com o número de páginas em "PageCount"
const metadados = Object.values($json ?? {}).find((v) => v && typeof v === 'object' && 'PageCount' in v);
const paginas = Number(metadados?.PageCount);
if (!Number.isFinite(paginas) || paginas <= 1) return { json: montado };

const c = montado.contagem ?? {};
return {
  json: {
    ...montado,
    ok: false,
    erros: [
      `O currículo não coube em 1 página (o PDF saiu com ${paginas}). Hoje ele tem ${c.competencias ?? '?'} competências, `
      + `${c.projetos ?? '?'} projetos (${c.topicosDeProjetos ?? '?'} tópicos) e ${c.topicosDeExperiencias ?? '?'} tópicos de experiência. `
      + 'Tire conteúdo e chame enviar_candidatura de novo: comece pelas competências e pelos tópicos menos ligados à vaga e, se '
      + 'precisar, tire um projeto inteiro. Mantenha pelo menos um tópico em cada experiência',
    ],
  },
};
