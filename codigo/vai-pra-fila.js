// Código do nó "Vai pra fila" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Com o currículo adaptado ligado (curriculo no Config), a candidatura não sai daqui: vira uma linha na tabela
// "candidaturas" com tudo que o workflow do currículo precisa pra mandar depois (a carta já pronta, o assunto,
// o endereço). Quem adapta o currículo e manda é o Claude, pelo MCP; se ele não mandar até o prazo, o workflow
// do currículo manda com o PDF de sempre.
const { email } = $('Monta e-mail').item.json;
const vaga = $('Monta prompt').item.json;
const cfg = $('Config').first().json;
const id = String(vaga.id ?? vaga.link ?? '').split('?')[0];
// vaga em inglês com PDF em inglês no Config (email.curriculoEn): esse é o PDF de sempre dela
const comPdfEmIngles = email.idioma === 'en' && Boolean(cfg.email.curriculoIdEn);

return {
  json: {
    vaga_id: id,
    titulo: String(vaga.title ?? ''),
    empresa: String(vaga.companyName ?? ''),
    link: String(vaga.link ?? ''),
    // a descrição vai pro Claude ler; corta pra não estourar a conversa
    descricao: String(vaga.descriptionText ?? '').slice(0, 8000),
    para: email.para,
    assunto: email.assunto,
    corpo: email.corpo,
    nome_anexo: comPdfEmIngles ? cfg.email.nomeDoAnexoEn : cfg.email.nomeDoAnexo,
    curriculo_id: comPdfEmIngles ? cfg.email.curriculoIdEn : cfg.email.curriculoId,
    rascunho: email.rascunho !== false,
    status: 'pendente',
    prazo: Date.now() + cfg.curriculo.prazoMinutos * 60 * 1000,
    resultado: '',
    idioma: email.idioma,
  },
};
