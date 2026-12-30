// Código da ferramenta "curriculo_base" do workflow do currículo (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Mostra pro Claude o currículo base (português e, se existir, inglês) e o formato da escolha que o enviar_candidatura aceita.
// O Claude vê o base SEM as anotações do dono: as chaves que começam com "_" (rascunhos e pendências), "codigo" e "cliente" (nome de
// cliente nunca vai pro currículo). O "papel" e os "cuidados" de cada projeto ele vê e tem que seguir.
const basePt = /*CURRICULO_BASE*/ {};
const baseEn = /*CURRICULO_BASE_EN*/ null;

const PRIVADAS = new Set(['codigo', 'cliente']);
const limpa = (x) => (Array.isArray(x) ? x.map(limpa)
  : x && typeof x === 'object'
    ? Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith('_') && !PRIVADAS.has(k)).map(([k, v]) => [k, limpa(v)]))
    : x);
const mestre = (basePt.termos ?? []).length > 0;

const regraMestre = 'O currículo base é o material completo e verdadeiro do candidato; você é o editor: decide, por vaga, o que entra, '
  + 'em que ordem, com que redação e com quais termos (os da vaga, quando equivalem a algo que o candidato declarou). Nunca invente '
  + 'experiência, ferramenta, curso, número, nível (sênior, pleno...), grau ou certificado, e não junte fatos de lugares diferentes. '
  + 'O n8n confere: só vale fato e termo declarado no base; empresa, cargo, período e formação não mudam. O que não passar volta '
  + 'com o motivo. Reescrever é dizer o MESMO fato com outras palavras.';
const regraAntiga = 'Você só escolhe e reordena o que já está no currículo base. Nunca invente experiência, ferramenta, '
  + 'curso, número, nível (sênior, pleno...), grau ou certificado. O n8n confere e recusa o que não estiver no base.';

return JSON.stringify({
  curriculos_base: limpa(baseEn ? { pt: basePt, en: baseEn } : { pt: basePt }),
  como_escolher: {
    regra: mestre ? regraMestre : regraAntiga,
    idioma: baseEn
      ? 'Use o currículo do idioma da vaga (idioma_da_carta em detalhes_da_vaga): "en" usa curriculos_base.en e tudo sai em inglês '
        + '(título, resumo, tópicos, frase da carta); "pt" usa curriculos_base.pt e tudo em português. Os ids (grupos, experiências, '
        + 'projetos) são os mesmos nos dois, mas os textos dos itens mudam: copie do currículo do idioma certo.'
      : 'Só existe o currículo em português: use-o em qualquer vaga.',
    ...(mestre ? {
      termos: 'Cada termo tem "nome", "equivale" (outros nomes pro mesmo assunto, como a vaga pode escrever), "nivel" e "onde" (os ids das '
        + 'experiências e projetos em que o candidato usou). nivel "usei": pode usar o nome ou um equivalente no resumo, na frase da carta, '
        + 'nas competências e, num tópico reescrito, só nos lugares listados em "onde". nivel "estudo" (hoje, só a AWS): o candidato '
        + 'está estudando, ainda não usou: só pode ir em "em_estudo", nunca no resumo, nos tópicos nem na carta.',
      projetos: 'Cada projeto tem "papel" (como o candidato quer ser descrito) e, às vezes, "cuidados" (o que NÃO dizer). Siga à risca: '
        + 'se o papel é "participei", escreva "participei"; se está em desenvolvimento, nunca escreva que está pronto ou em produção; '
        + 'ferramenta "prevista" não foi usada; não atribua ao candidato o que "cuidados" manda não atribuir.',
      dica_de_edicao: 'O sistema de triagem da empresa procura as palavras da vaga. Quando a vaga usa outro nome pra algo que o candidato '
        + 'declarou (um "equivale" do termo), escreva o nome da vaga nas competências, no resumo e na frase da carta. Reescreva alguns '
        + 'tópicos de experiência ou projeto ({ "de", "texto" }) pra falar a língua da vaga, sempre o mesmo fato com outras palavras '
        + '(ex.: o base diz "RPA" e a vaga diz "automação robótica de processos": os dois valem). O n8n só confere as palavras, não o '
        + 'sentido: cada frase reescrita tem que continuar verdadeira.',
    } : {}),
    formato_da_escolha: {
      titulo: 'exatamente um dos "titulos" do currículo base do idioma da vaga (o que melhor descreve a vaga)',
      resumo: mestre
        ? 'até 900 caracteres, em primeira pessoa, no idioma da vaga. Reescreva o resumo do base voltado pra vaga. É texto livre, mas só '
          + 'pode usar palavras do currículo base (inclui os termos "usei" e os equivalentes) e palavras comuns de ligação (de, com, em, '
          + 'e, para... / of, with, in, and...). Números só junto da frase original (ex.: "mais de 5 anos como freelancer"). Nada de '
          + 'empresa, ferramenta, curso ou nível que o base não tenha. Se a resposta disser quais palavras foram recusadas, troque por outras do base'
        : 'até 900 caracteres, em primeira pessoa, no idioma da vaga. É texto livre, e só pode usar palavras que já aparecem no currículo '
          + 'base desse idioma (mais palavras comuns de ligação: de, com, em, e, para... / of, with, in, and...). Dica: reescreva e '
          + 'reordene as frases do resumo e das experiências do base destacando o que a vaga pede. Números só junto da frase original '
          + '(ex.: "mais de 5 anos como freelancer em análise de dados e suporte de TI"). Nada de nome de empresa, ferramenta, curso ou '
          + 'nível que o base não tenha. Se a resposta disser quais palavras foram recusadas, troque por outras do base',
      frase_carta: '(opcional, recomendado) 1 ou 2 frases curtas (até 320 caracteres) pra carta de apresentação, no idioma da vaga, '
        + 'ligando o que a vaga pede a algo que o candidato já fez no currículo base (ex.: "Automatizo processos com Python e Rocketbot '
        + 'e crio soluções com LLMs, o que se aproxima do que a vaga pede." / "I automate processes with Python and Rocketbot and '
        + 'build LLM solutions, which is close to what the role asks."). Mesma regra de palavras do resumo; sem nome da empresa',
      competencias: mestre
        ? '[{ "id": "<id do grupo>", "itens": ["<itens do grupo, exatamente como no base ou um nome equivalente do termo, os mais relevantes primeiro>"] }] '
          + '— só os grupos e itens ligados à vaga, na ordem de relevância; no máximo 36 itens no total. O que você não citar fica de fora. '
          + 'Se a vaga cita um idioma (inglês, espanhol...), mantenha o grupo de idiomas: o sistema de triagem procura a palavra'
        : '[{ "id": "<id do grupo>", "itens": ["<itens do grupo, exatamente como no base, os mais relevantes primeiro>"] }] '
          + '— os grupos na ordem de relevância; o que você não citar entra depois, nada some',
      experiencias: mestre
        ? '[{ "id": "<id da experiência>", "itens": [<índice (0, 1, ...) do tópico, ou { "de": <índice do tópico de origem>, "texto": "<nova redação>" }>] }] '
          + '— todas as experiências continuam (empresa, cargo e período não mudam) e você escolhe os tópicos, na ordem que devem aparecer. '
          + 'Tópico reescrito: o mesmo fato com outras palavras (até 240 caracteres), só com palavras dos tópicos dessa experiência e dos '
          + 'termos que o base põe nela ("onde"); número, nível, grau e certificado só os do tópico de origem'
        : '[{ "id": "<id da experiência>", "itens": [<índices (0, 1, ...) dos tópicos, na ordem que devem aparecer>] }] '
          + '— todas as experiências continuam no currículo; você escolhe só a ordem e quais tópicos aparecem',
      projetos: mestre
        ? '["<id do projeto>" ou { "id": "<id>", "itens": [índice ou { "de", "texto" }] }] — os 2 a 4 mais ligados à vaga, na ordem, com os tópicos que valem; '
          + 'siga o "papel" e os "cuidados" de cada um'
        : '["<ids dos projetos, na ordem>"] — pode deixar de fora projeto sem relação com a vaga',
      cursos: '(opcional) [{ "rotulo": "<linha, ex.: Udemy>", "itens": [índices dos cursos que ficam, na ordem; os cursos de cada linha são os '
        + 'separados por ";"] }] — só os ligados à vaga; [] tira a seção; sem este campo saem todos',
      ...(mestre ? {
        em_estudo: '(opcional) ["<termo de nivel estudo que a vaga pede>"] — até 4; sai como última linha de "Competências técnicas" ("Em estudo"). '
          + 'Só termo de nivel "estudo" e só se a vaga pedir',
        estudar: '(opcional) [{ "termo": "<nome curto do que a vaga pede e o candidato não tem, como a vaga escreve>", "parecido_com": "<nome de uma competência ou termo do base que ele usa, copiado igual>" }] — até 3. '
          + 'Não vai pro currículo: aparece na mensagem do Telegram ("vale estudar X, parecido com Y"). Sugestão fora desse formato é descartada, sem recusar o currículo',
      } : {}),
    },
    tamanho: 'O currículo precisa caber em 1 página: prefira poucos tópicos fortes a muitos. Se o PDF passar disso, a resposta de '
      + 'enviar_candidatura diz o que tirar.',
  },
});
