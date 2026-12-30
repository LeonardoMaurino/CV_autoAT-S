// Código do nó "Links de carreira" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Lê a página inicial do site da empresa (nó "Site: página inicial") e escolhe até 2 links do próprio site
// pra abrir em seguida ("Trabalhe conosco", carreiras, contato). Testando 63 sites, chutar caminhos fixos
// (/trabalhe-conosco, /carreiras) não achou nenhum e-mail; seguir os links da página inicial achou.
// Se a empresa recebe currículo pela Gupy ou outro sistema, guarda o link pra mostrar no Telegram.
const html = String($input.first().json.data ?? '');
const base = String($('Monta prompt').first().json.site_url ?? '');

const ATS = /(^|\.)(gupy\.io|inhire\.app|quickin\.io|greenhouse\.io|lever\.co|workable\.com|teamtailor\.com|myworkdayjobs\.com|successfactors\.\w+|vagas\.com\.br|abler\.in|solides\.\w+|kenoby\.com|pandape\.\w+|recrutei\.com\.br)$/i;
const CARREIRA = /trabalhe|carreir|career|vagas|talentos|curr[ií]cul|jobs|oportunidades/i;
const CONTATO = /contato|contact|fale-?conosco/i;
// página de bloqueio (Cloudflare, captcha): não adianta seguir
const bloqueado = /<title>[^<]*(just a moment|attention required|captcha|access denied)/i.test(html);

// o Code node do n8n não tem URL(): o endereço é separado na mão
const partes = (url) => {
  const m = String(url).match(/^(https?):\/\/([^/?#:\s]+)(:\d*)?([^#\s]*)/i);
  return m && { protocolo: m[1].toLowerCase(), host: m[2].toLowerCase(), caminho: m[4] || '/' };
};
const raiz = partes(base);
const semWww = (host) => host.replace(/^www\./, '');
// link relativo ("/carreiras", "vagas.html") vira endereço completo
const completa = (href) => {
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith('//')) return `${raiz.protocolo}:${href}`;
  if (href.startsWith('/')) return `${raiz.protocolo}://${raiz.host}${href}`;
  return `${raiz.protocolo}://${raiz.host}${raiz.caminho.replace(/[^/]*$/, '')}${href}`;
};

const carreira = [];
const contato = [];
let ats = '';
if (raiz && !bloqueado) {
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = ((m[1].match(/href=["']([^"'#]+)/i) ?? [])[1] ?? '').replace(/&amp;/g, '&').trim();
    if (!href || /^[a-z][a-z0-9+.-]*:/i.test(href) && !/^https?:/i.test(href)) continue;
    const url = completa(href);
    const alvo = partes(url);
    if (!alvo) continue;
    if (ATS.test(alvo.host)) {
      ats ||= url;
    } else if (semWww(alvo.host) === semWww(raiz.host) && url !== base) {
      const texto = `${alvo.caminho} ${m[2].replace(/<[^>]+>/g, ' ')}`;
      if (CARREIRA.test(texto)) carreira.push(url);
      else if (CONTATO.test(texto)) contato.push(url);
    }
  }
}
// carreiras primeiro, depois contato; no máximo 2 páginas a mais por empresa
const links = [...new Set([...carreira, ...contato])].slice(0, 2);
const itens = links.length ? links.map((url) => ({ url, ats })) : [{ url: '', ats }];
return itens.map((json) => ({ json, pairedItem: { item: 0 } }));
