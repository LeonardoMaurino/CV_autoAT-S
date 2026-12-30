// Código do nó "Vencidas" do workflow do currículo (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// A cada 10 min: candidatura que passou do prazo sem o Claude mandar (PC desligado, limite de uso, ponte parada)
// sai com o currículo de sempre. Pega só a mais antiga por rodada: uma por vez não deixa uma candidatura com
// problema travar as outras, e espaça os envios.
const vencidas = $input.all()
  .map((i) => i.json)
  .filter((r) => r.vaga_id && r.status === 'pendente' && Number(r.prazo) < Date.now())
  .sort((a, b) => Number(a.prazo) - Number(b.prazo));
return vencidas.slice(0, 1).map((vaga) => ({ json: { etapa: 'monta', acao: 'padrao', vaga, escolha: null } }));
