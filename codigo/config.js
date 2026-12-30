// Código do nó "Config" do workflow principal (cópia pra facilitar a leitura;
// o que roda no n8n é o que está dentro do JSON em workflows/).
// ================= CONFIG =================
// Cole aqui as URLs de busca do LinkedIn, com os filtros que quiser (cargo, cidade, remoto...).
// O filtro de tempo (f_TPR) e a ordenação (sortBy) são ajustados automaticamente lá embaixo,
// então pode colar o link do jeito que ele aparece no navegador.
const buscas = [
  // 2 buscas com OR. Só funciona sem aspas e sem parênteses: assim o LinkedIn soma os termos
  // (com aspas/parênteses ele mistura tudo e um dos termos some). Ele ordena por relevância,
  // então a busca de RPA vem primeiro pra não ficar sem vaga quando a de dev lotar as 10.
  'https://www.linkedin.com/jobs/search/?keywords=RPA%20OR%20cientista&geoId=105871508',
  'https://www.linkedin.com/jobs/search/?keywords=desenvolvedor%20OR%20IA&geoId=105871508',
  // infra: sem essa busca quase não chega vaga de infra pra marcar quem acompanha infra. Descomente pra ativar:
  // 'https://www.linkedin.com/jobs/search/?keywords=infraestrutura&geoId=105871508',
  // busca booleana que estava na V2 (retirado pois o linkedin mudou o formato de sua pesquisa)

  // 'https://www.linkedin.com/jobs/search/?f_PP=104746682&f_TPR=r1800&geoId=105871508&keywords=(%22Analista%20de%20Dados%22%20OR%20%22Data%20Analyst%22%20OR%20%22Data%20Scientist%22%20OR%20RPA%20OR%20Python%20OR%20%22Machine%20Learning%22%20OR%20Desenvolvedor)&sortBy=R',
];

// Máximo de vagas processadas por rodada, somando todas as buscas.
// Se tiver mais que isso, as buscas do topo da lista têm prioridade.
const maxVagas = 10;

// Quantas vagas o Apify traz por busca (cada vaga trazida é cobrada: US$ 0,002 no plano grátis).
// A rodada das 6h00 pega um pouco mais porque cobre a madrugada inteira.
const vagasPorBusca = 5;
const vagasPorBuscaMadrugada = 10;

// Habilidades que o ATS costuma procurar. As que aparecem na vaga vão pro prompt do currículo
// e pra mensagem do Telegram (o relatório semanal tem a sua própria lista, em relatorio_semanal.py).
// Cada entrada vale como "a vaga pede X" (nome em português e em inglês, como o ATS escreve) e, se o nome estiver em
// perfil.habilidades, como "você tem X". Entrada nova que você tem precisa entrar nas duas listas.
const habilidades = {
  'Python': ['python'], 'SQL': ['sql'], 'Excel': ['excel'], 'Power BI': ['power bi', 'powerbi'],
  'UiPath': ['uipath'], 'Power Automate': ['power automate'], 'Automation Anywhere': ['automation anywhere'],
  'Blue Prism': ['blue prism'], 'Java': ['java'], 'C#/.NET': ['c#', '.net', 'dotnet'],
  'JavaScript': ['javascript', 'node.js', 'nodejs'], 'TypeScript': ['typescript'], 'React': ['react'],
  'AWS': ['aws'], 'Azure': ['azure'], 'Google Cloud': ['gcp', 'google cloud'], 'Docker': ['docker'],
  'Kubernetes': ['kubernetes', 'k8s'], 'Git': ['git', 'github', 'gitlab'], 'APIs REST': ['api', 'apis', 'restful'],
  'Machine Learning': ['machine learning', 'scikit-learn', 'sklearn'],
  'IA generativa/LLM': ['llm', 'llms', 'genai', 'ia generativa', 'generative ai', 'openai', 'chatgpt', 'gpt', 'gemini', 'anthropic'],
  'Pandas': ['pandas'], 'Spark': ['spark', 'pyspark'], 'Scrum/Ágil': ['scrum', 'ágil', 'agile', 'kanban'],
  'Inglês': ['inglês', 'english'], 'Espanhol': ['espanhol', 'spanish'],
  // stacks que costumam ser o centro da vaga: sem elas na lista, a nota de compatibilidade não vê o que falta
  'Go': ['golang'], 'PHP': ['php', 'laravel'], 'Ruby': ['ruby', 'rails'], 'Kotlin': ['kotlin'], 'Swift': ['swift', 'ios'],
  'Angular': ['angular'], 'Vue': ['vue', 'vue.js', 'vuejs'], 'Flutter': ['flutter', 'dart'],
  'n8n': ['n8n'], 'Selenium': ['selenium'], 'Linux': ['linux'],
  'QA/Testes': ['qa', 'quality assurance', 'testes automatizados', 'teste de software', 'testes de software', 'software testing'],
  'SAP': ['sap', 'abap'], 'Salesforce': ['salesforce', 'apex'], 'Dynamics 365': ['dynamics 365', 'dynamics crm', 'ms dynamics'],
  // IA e LLMs
  'LangChain': ['langchain'], 'LangGraph': ['langgraph'], 'LlamaIndex': ['llamaindex', 'llama index'], 'CrewAI': ['crewai', 'crew ai'],
  'RAG': ['rag', 'retrieval augmented generation', 'geração aumentada por recuperação'],
  'Agentes de IA': ['agentes de ia', 'agente de ia', 'ai agent', 'ai agents', 'agentic', 'agentes autônomos', 'autonomous agents'],
  'NLP': ['nlp', 'processamento de linguagem natural', 'natural language processing'],
  'Hugging Face': ['hugging face', 'huggingface'], 'PyTorch': ['pytorch'], 'TensorFlow': ['tensorflow'],
  'Bancos vetoriais': ['banco vetorial', 'bancos vetoriais', 'vector database', 'vector databases', 'vector store', 'chromadb', 'embeddings'],
  'Engenharia de prompt': ['engenharia de prompt', 'prompt engineering', 'prompt engineer'],
  'MCP': ['mcp', 'model context protocol'],
  // Python
  'FastAPI': ['fastapi'], 'Flask': ['flask'], 'NumPy': ['numpy'], 'pytest': ['pytest'], 'OpenCV': ['opencv'],
  // RPA e automação
  'RPA': ['rpa', 'automação robótica de processos', 'robotic process automation'],
  'Rocketbot': ['rocketbot'], 'Playwright': ['playwright'], 'Cypress': ['cypress'], 'Robot Framework': ['robot framework'],
  'Web scraping': ['web scraping', 'webscraping', 'scraping', 'raspagem de dados', 'crawler', 'beautiful soup', 'beautifulsoup', 'scrapy'],
  'Zapier': ['zapier'], 'OCR': ['ocr', 'tesseract', 'optical character recognition', 'reconhecimento óptico de caracteres'],
  // ERPs e integrações
  'SAP GUI Scripting': ['sap gui', 'sap gui scripting'], 'eSocial': ['esocial'],
  'Swagger/OpenAPI': ['swagger', 'openapi'], 'Postman': ['postman'], 'GLPI': ['glpi'],
  'Microsoft Entra ID': ['entra id', 'microsoft entra', 'azure ad', 'azure active directory'], 'Active Directory': ['active directory'],
  // dados
  'Power Query': ['power query'], 'Tableau': ['tableau'], 'MySQL': ['mysql'], 'PostgreSQL/Supabase': ['postgresql', 'postgres', 'supabase'],
  'SQL Server': ['sql server', 'sqlserver', 'mssql'], 'MongoDB': ['mongodb', 'mongo db', 'mongo'], 'Redis': ['redis'],
  // só "Oracle" pegaria vaga de ERP Oracle (EBS, Fusion, Cloud), que não é banco de dados
  'Oracle Database': ['oracle database', 'oracle db', 'oracle sql', 'banco de dados oracle', 'bancos de dados oracle'],
  'Databricks': ['databricks'],
  'ETL': ['etl', 'elt', 'pipeline de dados', 'pipelines de dados', 'data pipeline', 'data pipelines'],
  // web
  'HTML/CSS': ['html', 'html5', 'css', 'css3'], 'WordPress': ['wordpress'],
  // infraestrutura
  'Windows Server': ['windows server'], 'NGINX': ['nginx'],
  'CI/CD (GitHub Actions)': ['github actions', 'ci/cd', 'cicd', 'continuous integration', 'integração contínua'],
  'Shell script': ['shell script', 'shell scripting', 'bash'], 'PowerShell': ['powershell'],
  'Zabbix': ['zabbix'], 'Grafana': ['grafana'],
  'VMware/VirtualBox': ['vmware', 'virtualbox', 'virtualização', 'virtualization'],
  'Redes (DNS/VPN/firewall)': ['dns', 'vpn', 'firewall'],
  // métodos e escritório
  'Levantamento de requisitos': ['levantamento de requisitos', 'requirements gathering', 'análise de requisitos'],
  'VBA': ['vba'], 'Microsoft 365/Power Apps': ['microsoft 365', 'office 365', 'm365', 'power apps', 'powerapps'],
};

// Áreas: palavras-chave procuradas no TÍTULO da vaga.
// Maiúsculas e acentos não importam, e a palavra tem que aparecer inteira ("dev" não bate com "devops").
// exceto: palavras que tiram a vaga da área.
const palavrasRPA = ['rpa', 'automação de processos', 'hiperautomação', 'hyperautomation', 'uipath',
  'automation anywhere', 'blue prism', 'power automate', 'process automation'];
const palavrasDev = ['desenvolvedor', 'desenvolvedora', 'developer', 'dev', 'programador', 'programadora',
  'desenvolvimento de sistemas', 'desenvolvimento de software', 'analista de sistemas',
  'engenheiro de software', 'engenheira de software', 'software engineer',
  'backend', 'back-end', 'frontend', 'front-end', 'fullstack', 'full stack',
  'engenharia de software', 'software engineering', 'embedded', 'embarcado', 'embarcados', 'firmware',
  // QA de software (o "QA" de fábrica, tipo "Garantia da Qualidade", fica de fora)
  'qa', 'quality assurance', 'analista de testes', 'testes de software', 'test automation'];
const palavrasIA = ['ia', 'ai', 'inteligência artificial', 'artificial intelligence', 'machine learning', 'ml',
  'deep learning', 'llm', 'llms', 'genai', 'ia generativa', 'generative ai', 'mlops', 'nlp',
  'visão computacional', 'computer vision', 'prompt engineer', 'prompt engineering', 'agentes de ia', 'ai agents'];
const palavrasDados = ['cientista de dados', 'cientista dados', 'data scientist', 'ciência de dados', 'data science',
  'analista de dados', 'data analyst', 'engenheiro de dados', 'engenheira de dados', 'engenheiro(a) de dados', 'data engineer',
  'power bi', 'business intelligence', 'bi'];

const areas = {
  'RPA': { palavras: palavrasRPA },
  // "Analista de Automação" costuma ser RPA; as exceções tiram automação industrial, de testes e de marketing
  'Automação': {
    palavras: ['automação', 'automation'],
    exceto: ['industrial', 'elétrica', 'mecatrônica', 'clp', 'plc', 'scada', 'predial', 'residencial',
      'teste', 'testes', 'test', 'testing', 'qa', 'marketing'],
  },
  'Infra': {
    palavras: ['infraestrutura', 'infra', 'infrastructure', 'sysadmin', 'administrador de sistemas',
      'system administrator', 'devops', 'sre', 'site reliability', 'cloud', 'linux', 'windows server',
      'datacenter', 'data center', 'noc', 'analista de redes', 'técnico de redes', 'engenheiro de redes',
      'administrador de redes', 'network engineer', 'network administrator', 'suporte técnico',
      'suporte de ti', 'help desk', 'helpdesk', 'service desk'],
    exceto: ['redes sociais', 'social media'],
  },
  // dev, IA e ciência de dados juntos; vaga com RPA no título fica só com o pessoal de RPA
  'Dev / IA / Dados': {
    palavras: [...palavrasDev, ...palavrasIA, ...palavrasDados],
    // "desenvolvedor comercial" / "de negócios" é vaga de vendas
    exceto: [...palavrasRPA, 'comercial', 'negocios', 'vendas', 'business development'],
  },
};

// Quem marcar no Telegram, e em quais áreas.
// telegram: o @username da pessoa ou o ID numérico (ela descobre o dela mandando uma mensagem pro @userinfobot).
//           Vazio = aparece só o nome, sem notificar. A pessoa precisa estar no grupo pra ser notificada.
const interessados = [
  { nome: 'Pessoa de RPA', telegram: '', areas: ['RPA', 'Automação'] },
  { nome: 'Pessoa de infra', telegram: '', areas: ['Infra'] },
  { nome: 'Pessoa de dev', telegram: '', areas: ['Dev / IA / Dados'] },
];

// Avisos no Telegram: o que apita na hora e o que espera pelo resumo.
// Urgente = vaga nova (no ar há até 2 dias), com nota a partir de "notaUrgente" e pouca concorrência (até 25 candidatos no
// LinkedIn; fonte que não mostra esse número vale só pela nota). A vaga urgente vai na hora, assim como a que marca alguém de
// "naHora", a que tem mensagem pronta pro recrutador, a que traz algum aviso ⚠️ e a que está sem nota. As outras ficam guardadas
// e saem juntas num resumo nos horários de "resumoHoras" (na rodada das :30 daquela hora, que já leva o que as buscas por horário
// da rodada das :00 acharam; ou na primeira depois dela se o PC estava desligado). Entre "silencioDe" e "silencioAte" as mensagens
// chegam sem som.
// ativo: false = como antes: toda vaga vai na hora, com som.
const avisos = {
  ativo: false,
  notaUrgente: 75,
  resumoHoras: [9, 13, 18],
  silencioDe: 22,
  silencioAte: 8,
  // nomes da lista "interessados" (a de cima) que querem a vaga marcada na hora, sem esperar o resumo
  naHora: [],
};

// Posts de vaga no LinkedIn: recrutador que posta "mande seu currículo para fulana@empresa.com".
// Usa outro ator do Apify (yugenox/linkedin-post-search), que busca pelo Google sem login e cobra por post
// entregue (US$ 0,004) mais a busca no Google (~US$ 0,0025 por página). O Google leva umas horas pra mostrar
// post novo, então não adianta buscar a cada 30 min: ele roda só nas rodadas destes horários.
// Vem pouco post (no teste, 2 por semana nessas buscas), mas o que vem costuma ter e-mail.
const posts = {
  ativo: false,
  horas: [9, 17],
  maxPorBusca: 10,
  // Todas as palavras precisam aparecer no post; "aspas" é frase exata e OR junta alternativas
  buscas: [
    '"envie seu currículo" desenvolvedor',
    '"envie seu currículo" dados',
    '"envie seu currículo" RPA',
    '"currículo para" vaga python',
  ],
};

// Vagas dos repositórios da comunidade no GitHub (cada vaga é uma issue). Grátis, sem login, e trazem
// e-mail de candidatura bem mais que o LinkedIn. Só entram as abertas nos últimos 2 dias.
const github = {
  ativo: true,
  repos: ['backend-br/vagas', 'frontendbr/vagas', 'react-brasil/vagas', 'qa-brasil/vagas', 'soujava/vagas-java'],
};

// Vagas do Indeed Brasil (ator valig/indeed-jobs-scraper do Apify, ~US$ 0,10 a cada mil vagas + o uso do Apify).
// Roda só nas rodadas da hora cheia destes horários, com as vagas do último dia; as repetidas o "Vagas novas" tira.
// No teste, vaga de tecnologia no Indeed quase não traz e-mail (2%), mas aumenta as vagas no Telegram.
const indeed = {
  ativo: false,
  horas: [8, 10, 12, 14, 16, 18, 20],
  local: 'São Paulo, SP',
  // No máximo tantas vagas do Indeed por passada: é o que você paga pra coletar e o que chega no Telegram (as do Indeed têm
  // limite próprio, não disputam as 10 da rodada). Divide entre as buscas (10 em 6 buscas = 2, 2, 2, 2, 1, 1), as primeiras da
  // lista ficam com 1 a mais quando não dá certo. Só entra vaga da sua área e do seu nível, ainda não vista. Pra ver mais
  // vagas do Indeed é só subir o número (cada vaga a mais custa ~US$ 0,0001, mas vira mais mensagem no Telegram).
  maxPorRodada: 10,
  ignorarPcd: true, // não traz vaga que a empresa reserva a pessoas com deficiência
  buscas: ['desenvolvedor', 'analista de dados', 'rpa', 'cientista de dados', 'inteligência artificial', 'machine learning'],
};

// Vagas remotas de fontes abertas e grátis (sem Apify, sem login): Himalayas e Jobicy (uma busca por palavra de "buscas"),
// RemoteOK (o quadro todo) e os quadros públicos de vagas de empresas no Greenhouse, no Lever e na Ashby (lista "quadros").
// Só entra vaga que aceita candidato do Brasil, é recente, ainda não apareceu e tem no título ou nas tags uma das "palavras".
// Cada site pede pra citar a fonte (a mensagem do Telegram cita) e pra não consultar toda hora (os dados mudam 1 vez por dia):
// roda só na rodada da hora cheia destes horários. A descrição e o e-mail seguem o mesmo caminho das outras vagas.
const remotas = {
  ativo: false,
  horas: [9, 18],
  // Os quadros das empresas são pesados (cada um devolve a descrição de todas as vagas abertas, 1 a 5 MB, e o n8n guarda isso
  // no histórico da execução) e mudam devagar: entram só nas rodadas destes horários (que precisam estar em "horas").
  horasQuadros: [9, 18],
  maxPorFonte: 2, // por rodada, as mais novas de cada site (ou de cada empresa dos quadros)
  maxPorRodada: 8, // e no total
  diasMax: 7, // ignora vaga publicada há mais tempo (Himalayas, Jobicy e RemoteOK)
  // nos quadros de empresas a vaga fica aberta por semanas, então vale uma mais velha. Até 30 dias, que é quanto o bot lembra que
  // já mostrou a vaga (depois disso, uma vaga ainda aberta voltaria como se fosse nova)
  diasMaxQuadros: 30,
  ignorarPcd: true, // não traz vaga que a empresa reserva a pessoas com deficiência (só quem é PcD pode se candidatar)
  himalayas: true,
  jobicy: true,
  remoteok: true,
  buscas: ['rpa', 'automation', 'python', 'ai engineer'],
  palavras: ['rpa', 'automation', 'automacao', 'automate', 'python', 'machine learning', 'ml engineer', 'llm', 'generative ai',
    'ai engineer', 'ai developer', 'ai specialist', 'artificial intelligence', 'inteligencia artificial', 'data engineer',
    'data analyst', 'data scientist', 'data science', 'analytics engineer', 'engenheiro de dados', 'analista de dados',
    'cientista de dados', 'engenheiro de ia', 'power bi', 'bi analyst', 'bi developer', 'analista de bi', 'n8n', 'workflow',
    'scraping', 'chatbot', 'langchain', 'rag', 'uipath', 'power automate'],
  // Quadros de empresas: { site: 'greenhouse', 'lever' ou 'ashby', empresa: 'o apelido na URL do quadro', nome: 'Nome que aparece' }.
  // O apelido é o final do endereço: boards.greenhouse.io/<apelido>, jobs.lever.co/<apelido> ou jobs.ashbyhq.com/<apelido>.
  // estrito: true é pra empresa global (tem escritório no Brasil mas também vagas remotas pros EUA, Índia...): só entra vaga que
  // cita o Brasil, a América Latina ou o mundo todo. Sem isso vale também "Remote" sem país.
  // Pra descobrir quais empresas têm quadro e vaga no Brasil, rode ferramentas/sonda_quadros.py.
  quadros: [],
};

// Vagas da Gupy, o sistema de seleção de muitas empresas grandes do Brasil. A Gupy não tem busca pública oficial: usa o ator
// abotapi/gupy-io-scraper do Apify, que lê o portal público e cobra por vaga entregue (a partir de US$ 1 por mil, sem proxy;
// funciona no plano grátis). Uma execução do ator por palavra de "buscas", só nas rodadas da hora cheia destes horários.
// As vagas da Gupy quase nunca trazem e-mail: vão pro Telegram com o link pra se candidatar.
const gupy = {
  ativo: false,
  horas: [9, 18],
  maxPorBusca: 8, // vagas que o ator entrega por palavra (é o que você paga)
  maxPorRodada: 6, // e quantas entram no total, as mais novas
  diasMax: 3, // ignora vaga publicada há mais tempo
  ignorarPcd: true, // não traz vaga que a empresa reserva a pessoas com deficiência
  buscas: ['rpa', 'automação', 'python'],
  // Empresas-alvo: nomes das páginas de carreiras na Gupy, escritos como aparecem lá ('PagBank', 'Itaú Unibanco'). Vira uma
  // execução a mais do ator por passada, com as vagas mais novas dessas empresas (até "maxPorEmpresas", de qualquer cargo, a
  // US$ 0,001 cada); o filtro de área e nível é o mesmo das buscas. Cuidados, medidos no ator: o nome precisa ser o da página
  // (nome incompleto como 'Itaú' ou 'Vivo' traz vagas de outras empresas, e nome que não existe derruba a execução), e junto com
  // uma palavra de busca ele ignora as empresas. Confira cada nome com ferramentas/teste_gupy_empresas.py. Vazio = só as buscas.
  empresas: [],
  maxPorEmpresas: 40,
  // A busca da Gupy é por palavra solta: "automação" traz muita automação industrial. Só entra vaga cujo título é de uma das
  // suas áreas (email.areas, com as exceções delas), de um nível que você aceita (perfil.niveis) e sem estas palavras.
  excluir: ['técnico', 'técnica', 'manutenção', 'mecânico', 'mecânica', 'eletricista', 'operador', 'soldador'],
};

// Hunter.io: quando nem a vaga nem o site da empresa trazem e-mail, procura o e-mail público do RH do domínio
// da empresa (rh@, recrutamento@...). Nunca usa e-mail pessoal de funcionário. Plano grátis: 50 buscas por mês.
// Precisa da credencial "Hunter API" (chave em hunter.io) no nó "Hunter".
const hunter = {
  ativo: false,
  maxPorMes: 45,
  // Se nem o Hunter tiver o e-mail do RH, testa rh@, recrutamento@ e vagas@ no verificador dele
  // (100 verificações por mês no plano grátis, 3 por empresa). Só manda pro endereço que ele confirmar que existe.
  testarEnderecos: true,
  maxVerificacoesPorMes: 90,
};

// Snov.io: segunda reserva do Hunter (depois do Tomba). Mesma regra: só e-mail genérico do RH.
// Plano grátis: 50 créditos por mês. Precisa de uma credencial "OAuth2 API" (client credentials) no nó "Snov".
const snov = {
  ativo: false,
  maxPorMes: 45,
};

// Tomba.io: primeira reserva do Hunter, quando acabam as buscas dele no mês (achou mais e-mail de RH que o Snov).
// Mesma regra: só e-mail genérico do RH.
// Plano grátis: ~25 buscas por mês. Precisa de uma credencial "Custom Auth" com os cabeçalhos
// X-Tomba-Key e X-Tomba-Secret no nó "Tomba".
const tomba = {
  ativo: false,
  maxPorMes: 20,
};

// Skrapp: última opção do verificador (depois da ZeroBounce e do Hunter), pra conferir
// rh@, recrutamento@ e vagas@. Plano grátis: 50 créditos por mês, 1 por endereço.
// Precisa de uma credencial "Header Auth" com o cabeçalho X-Access-Key no nó "Verifica no Skrapp".
const skrapp = {
  ativo: false,
  maxPorMes: 45,
};

// ZeroBounce: primeira opção do verificador (a mais especializada; depois vêm o do Hunter e o do Skrapp). Plano grátis: 100 por mês
// (com conta de e-mail de empresa/faculdade). Precisa de uma credencial "Query Auth" com o parâmetro api_key
// no nó "Verifica na ZeroBounce".
const zerobounce = {
  ativo: false,
  maxPorMes: 90,
};

// Seu perfil: dá a nota de compatibilidade de cada vaga (vai no Telegram e decide o e-mail automático).
// A nota junta habilidades (60%), nível (25%) e modalidade/cidade (15%). Sem habilidades preenchidas, não tem nota.
const perfil = {
  // As habilidades que VOCÊ tem, com os nomes da lista "habilidades" lá de cima.
  // Também entram na carta do e-mail ("Tenho experiência com Python e SQL...").
  habilidades: [],
  // Seu nível nos idiomas da lista (ex.: { 'Inglês': 'fluente' }): quando a vaga pede o idioma, a carta fala dele
  idiomas: {},
  // Níveis que te interessam: 'estágio', 'júnior', 'pleno', 'sênior', 'especialista' (lead, staff, coordenação...)
  niveis: ['júnior', 'pleno', 'sênior'],
  // Modalidades que você aceita: 'remoto', 'híbrido', 'presencial'
  modalidades: ['remoto', 'híbrido', 'presencial'],
  // Cidades onde você topa ir pro escritório (híbrido ou presencial). Vazio = qualquer uma.
  cidades: [],
};

// E-mail automático: quando a descrição da vaga pede o currículo por e-mail ("envie seu currículo para
// rh@empresa.com"), o bot manda uma carta de apresentação com o seu currículo em anexo e o link do seu GitHub.
// O LinkedIn não mostra o e-mail de quem abriu a vaga, então só dá pra mandar quando ele está na descrição.
const email = {
  // 'enviar': manda na hora | 'rascunho': cria um rascunho no Gmail pra você revisar e mandar
  // 'desligado': não manda nada, só mostra no Telegram o e-mail que achou na vaga.
  // Rodando o workflow na mão (teste), nunca manda: sempre vira rascunho.
  modo: 'desligado',
  nome: 'Seu Nome',
  github: 'https://github.com/seu-usuario',
  linkedin: '', // opcional: vai na assinatura
  telefone: '', // opcional: vai na assinatura
  // Link do PDF do currículo no Google Drive (ou só o ID do arquivo). Vai em anexo como "CV - <nome>.pdf".
  curriculo: '',
  // Opcional: PDF do currículo em inglês no Drive. Vai em anexo (como "Resume - <nome>.pdf") nas vagas em inglês quando o
  // Claude não adapta o currículo. Vazio = vaga em inglês usa o PDF em português.
  curriculoEn: '',
  // Vai na carta só quando a vaga pede pretensão salarial (ex.: 'R$ 5.000'). Vazio = não fala de salário.
  pretensaoSalarial: '',
  // Só manda pras vagas destas áreas (as de cima). Vaga que não é de nenhuma área nunca recebe e-mail.
  areas: ['RPA', 'Automação', 'Dev / IA / Dados'],
  // Só manda pra vaga com nota de compatibilidade a partir disso (0 = não olha a nota).
  notaMinima: 60,
  // Vaga sua sem e-mail na descrição: procura o e-mail do RH no site da empresa ("Trabalhe conosco", carreiras...)
  procurarNoSite: true,
  // Palavras no título que barram o envio (ex.: 'estágio', 'sênior').
  excetoTitulo: [],
  // Máximo de e-mails por dia, e quantos dias esperar pra mandar de novo pro mesmo endereço
  // (vagas diferentes que pedem o currículo no mesmo e-mail).
  maxPorDia: 10,
  diasSemRepetir: 7,
};

// Currículo adaptado pra cada vaga pelo Claude (o seu, pelo Claude Code: não usa a API).
// Em vez de anexar o PDF de sempre, a candidatura vai pra uma fila; a ponte (pasta ponte/) acorda o Claude Code,
// que lê a vaga pelo MCP do workflow "currículo", escolhe o que destacar do seu currículo base e manda.
// Se o Claude não mandar em prazoMinutos (PC desligado, limite de uso), vai com o currículo de sempre.
// Precisa do workflow "CV_autoAT-S - currículo" ativo e da ponte rodando. Veja o README.
const curriculo = {
  ativo: false,
  ponte: 'http://host.docker.internal:8787/acorda',
  prazoMinutos: 60,
};
// ==========================================

// O workflow roda a cada 30 min, das 6h00 às 22h30, e pega só vagas dos últimos 30 min (menos concorrência).
// A rodada das 6h00 cobre a madrugada (22h30 -> 6h00); as outras cobrem 30 min + 5 min de folga.
// As vagas repetidas por causa da folga são descartadas no nó "Vagas novas".
const primeiraDoDia = $now.hour === 6 && $now.minute < 30;
const janelaSegundos = primeiraDoDia ? 7.5 * 3600 + 300 : 30 * 60 + 300;
const limitePorBusca = primeiraDoDia ? vagasPorBuscaMadrugada : vagasPorBusca;

const urls = buscas.map((u) => {
  const [base, query = ''] = u.split('?');
  const params = query.split('&').filter((p) => p && !/^(f_TPR|sortBy)=/.test(p));
  params.push(`f_TPR=r${janelaSegundos}`, 'sortBy=DD');
  return `${base}?${params.join('&')}`;
});

// Monta a marcação de cada pessoa já no formato HTML que o Telegram entende
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pessoas = interessados.map(({ nome, telegram = '', areas: suasAreas = [] }) => {
  const errada = suasAreas.find((a) => !areas[a]);
  if (errada) throw new Error(`Config: a área "${errada}" de ${nome} não existe. As áreas são: ${Object.keys(areas).join(', ')}`);
  const t = telegram.trim();
  let mencao;
  if (!t) mencao = `<b>${esc(nome)}</b>`;
  else if (/^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(t)) mencao = t;
  else if (/^\d+$/.test(t)) mencao = `<a href="tg://user?id=${t}">${esc(nome)}</a>`;
  else throw new Error(`Config: o telegram de ${nome} precisa ser um @username ou um ID numérico (veio "${telegram}")`);
  return { nome, mencao, areas: suasAreas };
});

// Confere o perfil
const habilidadeErrada = perfil.habilidades.find((h) => !habilidades[h]);
if (habilidadeErrada) {
  throw new Error(`Config: a habilidade "${habilidadeErrada}" do perfil não está na lista de habilidades. As habilidades são: ${Object.keys(habilidades).join(', ')}`);
}
const niveis = ['estágio', 'júnior', 'pleno', 'sênior', 'especialista'];
const nivelErrado = perfil.niveis.find((n) => !niveis.includes(n));
if (nivelErrado) throw new Error(`Config: o nível "${nivelErrado}" do perfil não existe. Os níveis são: ${niveis.join(', ')}`);
const modalidades = ['remoto', 'híbrido', 'presencial'];
const modalidadeErrada = perfil.modalidades.find((m) => !modalidades.includes(m));
if (modalidadeErrada) throw new Error(`Config: a modalidade "${modalidadeErrada}" do perfil não existe. As modalidades são: ${modalidades.join(', ')}`);

// Confere as fontes e os serviços: um erro de digitação aqui faria o fluxo gastar crédito ou pular a fonte calado
for (const [nome, op] of Object.entries({ posts, github, indeed, remotas, gupy, hunter, snov, tomba, skrapp, zerobounce, curriculo, avisos })) {
  if (typeof op.ativo !== 'boolean') throw new Error(`Config: ${nome}.ativo precisa ser true ou false (veio "${op.ativo}")`);
  if ('maxPorMes' in op && !(Number.isFinite(op.maxPorMes) && op.maxPorMes >= 0)) {
    throw new Error(`Config: ${nome}.maxPorMes precisa ser um número (veio "${op.maxPorMes}")`);
  }
  if ('horas' in op && !(Array.isArray(op.horas) && op.horas.every((h) => Number.isInteger(h) && h >= 0 && h <= 23))) {
    throw new Error(`Config: ${nome}.horas precisa ser uma lista de horas de 0 a 23 (veio "${op.horas}")`);
  }
  if ('buscas' in op && !(Array.isArray(op.buscas) && op.buscas.every((b) => typeof b === 'string' && b.trim()))) {
    throw new Error(`Config: ${nome}.buscas precisa ser uma lista de textos`);
  }
}
for (const [nome, op] of Object.entries({ indeed, remotas, gupy })) {
  if (typeof op.ignorarPcd !== 'boolean') throw new Error(`Config: ${nome}.ignorarPcd precisa ser true ou false (veio "${op.ignorarPcd}")`);
}
if (!(Number.isInteger(indeed.maxPorRodada) && indeed.maxPorRodada > 0)) {
  throw new Error(`Config: indeed.maxPorRodada precisa ser um número inteiro maior que 0 (veio "${indeed.maxPorRodada}")`);
}
for (const campo of ['maxPorBusca', 'maxPorRodada', 'diasMax', 'maxPorEmpresas']) {
  if (!(Number.isInteger(gupy[campo]) && gupy[campo] > 0)) throw new Error(`Config: gupy.${campo} precisa ser um número inteiro maior que 0 (veio "${gupy[campo]}")`);
}
if (gupy.maxPorEmpresas > 100) throw new Error(`Config: gupy.maxPorEmpresas é no máximo 100, o tamanho da página do ator (veio "${gupy.maxPorEmpresas}")`);
if (!(Array.isArray(gupy.excluir) && gupy.excluir.every((p) => typeof p === 'string'))) throw new Error('Config: gupy.excluir precisa ser uma lista de textos');
for (const campo of ['maxPorFonte', 'maxPorRodada', 'diasMax', 'diasMaxQuadros']) {
  if (!(Number.isInteger(remotas[campo]) && remotas[campo] > 0)) throw new Error(`Config: remotas.${campo} precisa ser um número inteiro maior que 0 (veio "${remotas[campo]}")`);
}
if (!(Array.isArray(remotas.palavras) && remotas.palavras.every((p) => typeof p === 'string' && p.trim()))) {
  throw new Error('Config: remotas.palavras precisa ser uma lista de textos');
}
const quadroErrado = remotas.quadros.find((q) => !['greenhouse', 'lever', 'ashby'].includes(q.site) || !/^[\w.-]+$/.test(String(q.empresa ?? ''))
  || ('estrito' in q && typeof q.estrito !== 'boolean'));
if (quadroErrado) {
  throw new Error(`Config: o quadro ${JSON.stringify(quadroErrado)} de remotas.quadros precisa de site "greenhouse", "lever" ou "ashby", do apelido da empresa na URL e, se tiver "estrito", true ou false`);
}
// avisos: a nota de corte, os horários do resumo, o silêncio da noite e quem recebe na hora
const horaValida = (h) => Number.isInteger(h) && h >= 0 && h <= 23;
if (!(Number.isInteger(avisos.notaUrgente) && avisos.notaUrgente >= 0 && avisos.notaUrgente <= 100)) {
  throw new Error(`Config: avisos.notaUrgente precisa ser um número inteiro de 0 a 100 (veio "${avisos.notaUrgente}")`);
}
if (!(Array.isArray(avisos.resumoHoras) && avisos.resumoHoras.length > 0 && avisos.resumoHoras.every(horaValida))) {
  throw new Error(`Config: avisos.resumoHoras precisa ser uma lista de horas de 0 a 23, com pelo menos uma (veio "${avisos.resumoHoras}")`);
}
if (!(Array.isArray(remotas.horasQuadros) && remotas.horasQuadros.every(horaValida))) {
  throw new Error(`Config: remotas.horasQuadros precisa ser uma lista de horas de 0 a 23 (veio "${remotas.horasQuadros}")`);
}
if (!horaValida(avisos.silencioDe) || !horaValida(avisos.silencioAte)) {
  throw new Error(`Config: avisos.silencioDe e avisos.silencioAte precisam ser horas de 0 a 23 (vieram "${avisos.silencioDe}" e "${avisos.silencioAte}")`);
}
const naHoraErrado = Array.isArray(avisos.naHora) ? avisos.naHora.find((n) => !pessoas.some((p) => p.nome === n)) : null;
if (!Array.isArray(avisos.naHora) || naHoraErrado !== undefined) {
  throw new Error(`Config: avisos.naHora precisa ser uma lista de nomes da lista "interessados" (${pessoas.map((p) => p.nome).join(', ')}); veio "${naHoraErrado ?? avisos.naHora}"`);
}
if (!(Array.isArray(gupy.empresas) && gupy.empresas.every((e) => typeof e === 'string' && e.trim()))) {
  throw new Error('Config: gupy.empresas precisa ser uma lista de textos (nomes da página de carreiras na Gupy)');
}
const repoErrado = (github.repos ?? []).find((r) => !/^[\w.-]+\/[\w.-]+$/.test(String(r)));
if (repoErrado !== undefined) throw new Error(`Config: o repositório "${repoErrado}" do github precisa ser dono/nome`);
const nivelDeIdioma = Object.entries(perfil.idiomas ?? {}).find(([i, n]) => !String(i).trim() || typeof n !== 'string' || !n.trim());
if (nivelDeIdioma) throw new Error(`Config: o idioma "${nivelDeIdioma[0]}" do perfil precisa de um nível em texto (tipo 'fluente')`);

// Confere o e-mail automático antes de começar: melhor parar aqui do que mandar e-mail errado pra recrutador
const modos = ['enviar', 'rascunho', 'desligado'];
if (!modos.includes(email.modo)) throw new Error(`Config: o modo do e-mail precisa ser ${modos.join(', ')} (veio "${email.modo}")`);
// aceita o link do Drive (.../file/d/<ID>/view, ...?id=<ID>) ou só o ID
const idDoDrive = (s) => (String(s ?? '').match(/\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})|^\s*([\w-]{20,})\s*$/) ?? [])
  .slice(1).find(Boolean) ?? '';
const curriculoId = idDoDrive(email.curriculo);
const curriculoIdEn = idDoDrive(email.curriculoEn);
if (String(email.curriculoEn ?? '').trim() && !curriculoIdEn) {
  throw new Error('Config: email.curriculoEn precisa ser o link (ou o ID) do PDF do currículo em inglês no Google Drive, ou ficar vazio');
}
if (email.modo !== 'desligado') {
  if (!email.nome.trim() || email.nome === 'Seu Nome') throw new Error('Config: preencha o seu nome no e-mail (email.nome)');
  // vírgula e afins quebram o remetente do e-mail ("Silva, João" chega só como "João")
  if (/[,;<>"@]/.test(email.nome)) throw new Error(`Config: o nome do e-mail não pode ter vírgula, ponto e vírgula, < > " ou @ (veio "${email.nome}")`);
  if (!/^https:\/\/github\.com\/[\w.-]+(\/[\w.-]+)?\/?$/.test(email.github) || email.github.includes('seu-usuario')) {
    throw new Error(`Config: email.github precisa ser o link do seu GitHub, tipo https://github.com/seu-usuario (veio "${email.github}")`);
  }
  if (!curriculoId) throw new Error('Config: email.curriculo precisa ser o link (ou o ID) do PDF do currículo no Google Drive');
  const areaErrada = email.areas.find((a) => !areas[a]);
  if (areaErrada) throw new Error(`Config: a área "${areaErrada}" do e-mail não existe. As áreas são: ${Object.keys(areas).join(', ')}`);
  if (email.notaMinima > 0 && !perfil.habilidades.length) {
    throw new Error('Config: preencha perfil.habilidades (a nota de compatibilidade usa) ou deixe email.notaMinima em 0');
  }
}

return [{
  json: {
    urls, maxVagas, limitePorBusca, areas, interessados: pessoas, habilidades, perfil, avisos,
    // "agora": esta rodada busca os posts (a da hora cheia de um dos horários)
    github,
    hunter,
    snov,
    tomba,
    skrapp,
    zerobounce,
    indeed: { ...indeed, agora: indeed.ativo && indeed.buscas.length > 0 && indeed.horas.includes($now.hour) && $now.minute < 30 },
    posts: { ...posts, agora: posts.ativo && posts.horas.includes($now.hour) && $now.minute < 30 },
    remotas: {
      ...remotas,
      agora: remotas.ativo && remotas.horas.includes($now.hour) && $now.minute < 30,
      // "agora" e é hora dos quadros das empresas (os pesados)
      quadrosAgora: remotas.ativo && remotas.horas.includes($now.hour) && $now.minute < 30 && remotas.horasQuadros.includes($now.hour),
    },
    gupy: { ...gupy, agora: gupy.ativo && gupy.buscas.length > 0 && gupy.horas.includes($now.hour) && $now.minute < 30 },
    curriculo,
    email: {
      ...email, curriculoId, curriculoIdEn,
      nomeDoAnexo: `CV - ${email.nome.trim()}.pdf`, nomeDoAnexoEn: `Resume - ${email.nome.trim()}.pdf`,
    },
  },
}];
