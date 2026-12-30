// Ponte entre o n8n (no Docker) e o Claude Code (no Windows/Mac/Linux, com o seu login do Claude).
// O n8n chama POST /acorda quando põe uma candidatura na fila; a ponte responde na hora e roda
// `claude -p` com o prompt de prompt.md. O Claude lê a fila pelo MCP do workflow "currículo" e manda as candidaturas.
// Sem dependências: só Node 18+.  Uso: node ponte.js   (configuração em ponte.config.json, veja o exemplo)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

const DIR = __dirname;
const cfg = JSON.parse(fs.readFileSync(path.join(DIR, 'ponte.config.json'), 'utf8'));
const PORTA = cfg.porta ?? 8787;
const MINUTOS = cfg.limiteMinutos ?? 10;
const CLAUDE = cfg.claude || path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
const LOG = path.join(DIR, 'ponte.log');
// o token do MCP fica num arquivo só seu (pasta do usuário), não na pasta do projeto, e some quando a ponte fecha
const PASTA_MCP = path.join(os.homedir(), '.cv-autoats-ponte');
const MCP = path.join(PASTA_MCP, 'mcp.json');
const FERRAMENTAS = ['vagas_pendentes', 'detalhes_da_vaga', 'curriculo_base', 'enviar_candidatura'];

if (!cfg.segredo || cfg.segredo.length < 20) throw new Error('ponte.config.json: "segredo" precisa ter 20+ caracteres');
if (!cfg.mcp?.url || !cfg.mcp?.token) throw new Error('ponte.config.json: preencha mcp.url e mcp.token');

const log = (...a) => {
  const linha = `[${new Date().toISOString()}] ${a.join(' ')}\n`;
  fs.appendFileSync(LOG, linha);
  process.stdout.write(linha);
};

fs.mkdirSync(PASTA_MCP, { recursive: true, mode: 0o700 });
fs.writeFileSync(MCP, JSON.stringify({
  mcpServers: { n8n: { type: 'http', url: cfg.mcp.url, headers: { Authorization: `Bearer ${cfg.mcp.token}` } } },
}, null, 2), { mode: 0o600 });
const limpa = () => { try { fs.rmSync(MCP, { force: true }); } catch { /* já foi */ } };
process.on('exit', limpa);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(0));

// comparação em tempo constante (não vaza o segredo pelo tempo de resposta)
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();
const segredoCerto = (recebido) => crypto.timingSafeEqual(hash(recebido ?? ''), hash(cfg.segredo));

// só rede local, Docker ou o próprio PC; o que vier da internet nem chega ao segredo
const redePrivada = (ip) => {
  const v4 = String(ip).replace(/^::ffff:/, '');
  return v4 === '::1' || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(v4) || /^f[cd]/i.test(v4) || /^fe80/i.test(v4);
};

// pedido ruim vira no máximo 1 linha de log por minuto (senão alguém enchia o disco)
let ultimoAviso = 0;
let recusados = 0;
const recusa = (motivo, ip) => {
  recusados++;
  if (Date.now() - ultimoAviso < 60 * 1000) return;
  ultimoAviso = Date.now();
  log(`${motivo} (de ${ip}; ${recusados} pedidos recusados desde o último aviso)`);
  recusados = 0;
};

// Uma rodada do Claude por vez. Se chegar outro pedido no meio, roda mais uma vez no fim
// (o Claude sempre pega todas as pendentes, então não precisa de uma rodada por vaga).
let rodando = false;
let deNovo = false;
const corta = (s, n) => (s.length > n ? s.slice(-n) : s);

function rodaClaude() {
  if (rodando) { deNovo = true; return; }
  rodando = true;
  deNovo = false;
  const prompt = fs.readFileSync(path.join(DIR, 'prompt.md'), 'utf8');
  const args = ['-p', '--output-format', 'json',
    '--mcp-config', MCP, '--strict-mcp-config',
    // só as ferramentas do currículo: sem terminal, sem internet. O Read existe só pra uma coisa: quando a resposta de uma
    // ferramenta passa de ~50 KB (o currículo base mestre tem ~58 KB), o Claude Code guarda a resposta num arquivo e mostra
    // só o começo; o Read fica liberado apenas na pasta onde o Claude Code guarda esses resultados desta ponte.
    '--tools', 'Read',
    '--allowedTools', [...FERRAMENTAS.map((f) => `mcp__n8n__${f}`), `Read(~/.claude/projects/${DIR.replace(/[^a-zA-Z0-9]/g, '-')}/**)`].join(','),
    '--permission-mode', 'dontAsk',
    '--no-session-persistence',
    '--model', cfg.modelo || 'sonnet'];
  // sem ANTHROPIC_API_KEY o Claude Code usa o seu login (a assinatura), não a API
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  const inicio = Date.now();
  log('rodando o Claude');
  const filho = spawn(CLAUDE, args, { cwd: DIR, env, windowsHide: true });
  let saida = '';
  let erro = '';
  filho.stdout.on('data', (d) => { saida = corta(saida + d, 200000); });
  filho.stderr.on('data', (d) => { erro = corta(erro + d, 20000); });
  const limite = setTimeout(() => {
    log(`passou de ${MINUTOS} min, parando`);
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(filho.pid), '/T', '/F']);
    else filho.kill('SIGKILL');
  }, MINUTOS * 60 * 1000);
  const fim = (resumo) => {
    clearTimeout(limite);
    log(resumo);
    rodando = false;
    if (deNovo) rodaClaude();
  };
  filho.on('error', (e) => fim(`não consegui abrir o Claude (${CLAUDE}): ${e.message}`));
  filho.on('close', (codigo) => {
    let r = {};
    try { r = JSON.parse(saida); } catch { r = { result: saida.slice(-1500) }; }
    const texto = String(r.result ?? '').replace(/\s+/g, ' ').slice(0, 1500);
    fim(`Claude terminou (código ${codigo}, ${Math.round((Date.now() - inicio) / 1000)}s${r.is_error ? ', com erro' : ''}): ${texto}`
      + (erro ? ` | stderr: ${erro.replace(/\s+/g, ' ').slice(-500)}` : ''));
  });
  filho.stdin.end(prompt);
}

const servidor = http.createServer((req, res) => {
  const responde = (status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(obj));
  };
  const ip = req.socket.remoteAddress;
  if (!redePrivada(ip)) { recusa('pedido de fora da rede local', ip); return responde(403, { erro: 'não' }); }
  if (!segredoCerto(req.headers['x-ponte-segredo'])) { recusa('pedido sem o segredo certo', ip); return responde(401, { erro: 'segredo errado' }); }
  if (Number(req.headers['content-length'] ?? 0) > 4096) return responde(413, { erro: 'grande demais' });
  if (req.method === 'GET' && req.url === '/saude') return responde(200, { ok: true, rodando });
  if (req.method !== 'POST' || req.url !== '/acorda') return responde(404, { erro: 'não existe' });
  req.resume(); // o corpo não importa: o Claude lê a fila inteira
  req.on('end', () => {
    responde(202, { ok: true, jaRodando: rodando });
    rodaClaude();
  });
});
servidor.requestTimeout = 10000;
servidor.headersTimeout = 10000;
servidor.listen(PORTA, cfg.endereco ?? '0.0.0.0', () => log(`ponte ouvindo na porta ${PORTA}`));
