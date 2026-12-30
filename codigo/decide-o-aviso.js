// Código do nó "Decide o aviso" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Roda uma vez para cada vaga, depois do "Wait" e antes do Telegram: decide se ela vai pro grupo agora ou fica guardada pro resumo
// (bloco "avisos" do nó Config). Vai agora: a vaga urgente, a que marca quem pediu pra receber na hora ("naHora"), a que traz uma
// mensagem pronta pro recrutador, a que traz algum aviso ⚠️ (tipo o Gmail desconectado) e a que está sem nota (sem nota não dá
// pra julgar). As outras entram na lista do resumo, nos dados estáticos do workflow, e o nó "Resumo das vagas" manda tudo junto
// nos horários. "silencioso": entre silencioDe e silencioAte a mensagem chega sem som. Com os avisos desligados tudo vai agora.
const cfg = $('Config').first().json.avisos;
const vaga = $('Monta prompt').item.json;
const linha = String($json.linha_email ?? '');

const hora = $now.hour;
const silencioso = cfg.silencioDe === cfg.silencioAte ? false
  : cfg.silencioDe > cfg.silencioAte ? hora >= cfg.silencioDe || hora < cfg.silencioAte
    : hora >= cfg.silencioDe && hora < cfg.silencioAte;

const motivo = !cfg.ativo ? 'avisos desligados'
  : vaga.nota === null || vaga.nota === undefined ? 'sem nota'
    : vaga.urgente ? 'urgente'
      : (vaga.marcados ?? []).some((nome) => cfg.naHora.includes(nome)) ? 'marca quem recebe na hora'
        : vaga.tem_convite ? 'mensagem pronta pro recrutador'
          : linha.includes('⚠️') ? 'aviso ⚠️'
            : '';
if (motivo) return { json: { ...$json, avisar: true, silencioso, motivo_aviso: motivo } };

// vai pro resumo: guarda só o que o resumo mostra (a vaga completa já está na planilha)
const semTags = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const corta = (s, limite) => {
  const letras = [...String(s ?? '')];
  return letras.length > limite ? `${letras.slice(0, limite - 1).join('').trimEnd()}…` : letras.join('');
};
let doc = '';
try { doc = String($('Create a document').item.json.id ?? ''); } catch { /* sem o documento do prompt, o resumo segue sem o link */ }

const memoria = $getWorkflowStaticData('global');
const agora = Date.now();
const DOIS_DIAS = 2 * 24 * 60 * 60 * 1000;
const chave = String(vaga.id ?? vaga.link_vaga ?? vaga.title);
const entrada = {
  chave, em: agora, nota: vaga.nota, titulo: corta(vaga.title, 120), empresa: corta(vaga.companyName, 60), link: String(vaga.link_vaga ?? ''),
  fonte: String(vaga.fonte_rotulo ?? ''), area: Boolean(vaga.da_minha_area), tenho: (vaga.habilidades_tenho ?? []).slice(0, 8),
  faltam: (vaga.habilidades_faltam ?? []).slice(0, 8), linha: corta(semTags(linha), 110), doc,
};
// a mesma vaga não entra duas vezes, as de mais de 2 dias saem, e a lista nunca passa de 120 (as mais antigas saem primeiro)
memoria.resumoItens = [...(memoria.resumoItens ?? []).filter((e) => e.chave !== chave && agora - e.em <= DOIS_DIAS), entrada].slice(-120);
return { json: { ...$json, avisar: false, silencioso, motivo_aviso: 'vai pro resumo' } };
