// Código do nó "Junta o site" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// Junta a página inicial e as páginas de carreira que o bot abriu num item só, já em texto,
// pro "Monta e-mail" procurar o e-mail do RH nelas. Página que deu erro fica de fora.
// Leva junto o link da Gupy (ou outro sistema de vagas), se o site tiver.

// o Cloudflare esconde e-mails ("email-protection#..."): o primeiro byte é a chave do XOR
const cloudflare = (hex) => {
  const chave = parseInt(hex.slice(0, 2), 16);
  let email = '';
  for (let i = 2; i < hex.length; i += 2) email += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ chave);
  return email;
};
const entidades = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#64': '@', '#46': '.' };
const paraTexto = (html) => String(html)
  .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
  // e-mail de link (mailto:) e do Cloudflare entra no texto, no lugar onde estava
  .replace(/<a\b[^>]*href=["']mailto:([^"'?]+)[^>]*>/gi, ' $1 ')
  .replace(/<[^>]*(?:email-protection#|data-cfemail=["'])([0-9a-f]{6,})[^>]*>(?:[^<]*<\/(?:a|span)>)?/gi,
    (_, hex) => ` ${cloudflare(hex)} `)
  .replace(/<\/(p|div|li|h[1-6]|section|article|footer|header|tr|br)\s*>|<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&(#?\w+);/g, (todo, nome) => entidades[nome.toLowerCase()] ?? (nome.startsWith('#') && /^\d+$/.test(nome.slice(1))
    ? String.fromCodePoint(Number(nome.slice(1))) : todo))
  .replace(/[ \t]+/g, ' ')
  .replace(/\n\s*\n+/g, '\n')
  .trim()
  .slice(0, 100000);

const inicial = { url: $('Monta prompt').first().json.site_url, html: $('Site: página inicial').first().json.data };
const outras = $input.all().map((p, i) => ({ url: $('Links de carreira').itemMatching(i)?.json.url ?? '', html: p.json.data }));
const paginas_do_site = [inicial, ...outras]
  .filter((p) => typeof p.html === 'string' && p.html.length > 0)
  .map((p) => ({ url: p.url, texto: paraTexto(p.html) }));

return [{ json: { paginas_do_site, ats: $('Links de carreira').first().json.ats ?? '' }, pairedItem: { item: 0 } }];
