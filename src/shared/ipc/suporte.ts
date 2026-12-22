/** Contrato IPC · Suporte e meu-bot-admin: saúde, espelho, auditoria, produtos, backup. Só tipos (nada é emitido); reexportado por src/shared/ipc.ts. */
import type { ClaudeAuthInfo } from "./agente";
import type { LicenseView, PlanName } from "./licenca";
import type { ContaInfo, PreviaDoSegmento, RecadoEnvioResultado, RecadoPedido, RecadosDoAdmin } from "./conta";
import type { HostProbe } from "./maquina";
import type { WhatsappStatus } from "./whatsapp";

/** Suporte (meu-bot-admin), lado da pessoa: estado na máquina desta janela. */
export interface SupportInfo {
  /** Este meu-bot veio com o pacote de suporte e a janela é de uma máquina por SSH. */
  available: boolean;
  /** Nome de quem dá o suporte ("Lucas"). */
  admin: string;
  /** A chave do admin está no authorized_keys da máquina. */
  on: boolean;
  /** Nome que a pessoa deu para si. */
  name: string;
  /** Sugestão para o campo vazio (nome do git ou do usuário do Mac): salvar liga com um clique. */
  suggestedName: string;
  /** Últimas linhas do registro de auditoria da máquina (mais nova primeiro); `tipo` = quem: dono, admin, agente, sistema ou legado. */
  log: { at: string; who: string; what: string; tipo: string }[];
  /** Última entrega do aviso na caixa do admin que deu certo (ISO); null = ainda nenhuma. */
  deliveredAt: string | null;
  /** O que a pessoa deixa o app do admin ver. */
  share: SupportShare;
  /** O admin desligou: o app não religa sozinho; "Ligar o suporte" pede de novo. */
  blockedByAdmin: boolean;
  /** O código gravado na máquina tem o id antigo (só a chave do servidor): o app regrava sozinho. */
  staleId: boolean;
}
/**
 * O que a pessoa escolhe compartilhar com o app do admin: progresso nos tutoriais, WhatsApp (estado e
 * conversas) e registros (journal). O app do admin respeita; o acesso SSH em si continua enquanto o suporte
 * está ligado (desligar o interruptor corta tudo). Fica na máquina dela, em ~/.local/share/meu-bot.
 */
/** `backup`: o admin pode fazer backup completo (sessão do WhatsApp e logins inclusive); padrão desligado. */
export interface SupportShare { progress: boolean; whatsapp: boolean; logs: boolean; chat: boolean; backup: boolean }

/** Suporte, lado do admin: uma pessoa (uma máquina) que entregou ou colou o código. */
export interface SupportPerson {
  /** Alias no ~/.ssh do admin (`suporte-<nome>-<4 hex>`): é o "host" da janela. */
  alias: string;
  /** Apelido do admin, se deu; senão o nome que ela escreveu. */
  name: string;
  /** Apelido que a pessoa usa para a máquina no ~/.ssh/config dela ("colima"); null em códigos antigos. */
  machine: string | null;
  hostname: string;
  port: number;
  /** Endereço local (127.0.0.1/localhost): só alcançável do próprio Mac onde a pessoa está (teste com VM). */
  local: boolean;
  /** A pessoa deixou o suporte ligado (desligado = sem acesso). */
  on: boolean;
  /** Última entrega na caixa (ISO): o "visto há". */
  seenAt: string;
  source: "caixa" | "colado";
  /** O admin tirou da lista (continua com suporte; o interruptor "arquivadas" mostra de volta). */
  archived: boolean;
  /** Último plano visto da conta (cache, para o selo no seletor); null = ainda desconhecido. */
  plan: PlanName | null;
  /** O e-mail da conta que a página Suporte achou para esta máquina (cache); null = ainda não vista ou sem conta. */
  conta: string | null;
  /** Box suspensa na máquina (conta expirada), pelo que o root disse na última leitura: fica fora da lista e ninguém tenta entrar nela. */
  suspensa: boolean;
}
/** Variante: admin. "Nova VPS" no seletor: o pedido do formulário (validado em vps-nova-core.ts). */
export interface VpsNovaPedido { endereco: string; nome: string; usuario: string; porta: number; dominio: string; chromium: boolean; primeiroUsuario: boolean; reinstalada: boolean }
/** Um passo do job "Nova VPS", como a tela mostra: feito, pendente, ou humano (fica para o admin). */
export interface PassoVps { id: "acesso" | "alias" | "pessoa" | "preparar" | "usuario" | "modelo"; titulo: string; estado: "feito" | "pendente" | "humano"; detalhe: string }
/** O resultado do job "Nova VPS": aliases, o plano e o recado final; `blocoModelo` é o bloco sugerido para config/ssh-hosts.conf. */
export interface VpsNovaResultado { nome: string; aliasRoot: string; suporteAlias: string | null; aliasBox: string | null; plano: PassoVps[]; texto: string; blocoModelo: string }
/** Uma conversa da pessoa com o meu-bot, vista pela transcrição do Claude Code na máquina dela (meu-bot-admin). */
export interface BotChat {
  /** Sessão do Claude Code (nome do .jsonl) ou, com `source: "app"`, o id da conversa do app (diário do backend). */
  sessionId: string;
  /** Pasta do projeto em ~/.claude/projects (diz o modo: agent-workspace = agente, chat-workspace = chat); "conversas" no diário. */
  project: string;
  title: string;
  updatedAt: string;
  /** Quantas respostas o meu-bot deu. */
  replies: number;
  /** De onde vem: transcrição do Claude Code, ou o diário que o backend grava para os provedores fora do Claude Code (~/.local/share/meu-bot/conversas). */
  source: "claude" | "app";
  /** Último provedor que respondeu (só no diário): "ollama-local"… */
  provider?: string;
}
/** Quem escreveu a mensagem do suporte, só para o registro: a pessoa sempre vê "Suporte Claude". */
export type SuporteVia = "admin" | "mcp";
/** Mensagem do suporte para o chat da pessoa (suporte-mensagens.jsonl na máquina dela). */
export interface SuporteMensagem {
  id: string;
  /** Conversa do app (ou "_recente": a mais recente da máquina, quando o admin não achou a conversa). */
  conv: string;
  /** Sessão do Claude Code de onde o admin escreveu (o espelho mostra a mensagem nela). */
  sessao?: string;
  via: SuporteVia;
  texto: string;
  em: string;
  /** Quando o app da pessoa a recebeu; ausente = ainda não chegou. */
  entregueEm?: string;
}
export interface BotMessage { role: "person" | "agent" | "tool"; text: string; at: string; /** Quem respondeu (só no diário). */ provider?: string }
/** Saúde da máquina da pessoa; `whatsapp` e `progress` vêm null quando ela não compartilha (ver `share`). */
export interface AdminHealth { probe: HostProbe; whatsapp: WhatsappStatus | null; progress: SupportProgress | null; share: SupportShare; /** Licença e devices da conta; null = máquina fora do ar ou backend antigo sem a rota. */ license: LicenseView | null; /** Aberturas recentes do app nesta máquina (aberturas.jsonl, mais nova primeiro); null = sem registro (backend antigo ou ninguém abriu ainda). */ aberturas?: Abertura[] | null; /** Só no "este Mac": o backend de cada app meu-bot deste Mac (cada um sobe o seu ao abrir), no lugar do backend de VM. */ appsDoMac?: { nome: string; porta: number; noAr: boolean }[]; /** A conta meu-bot da pessoa, lida da API como o console a mostra (GET /admin/conta); ausente em main antigo. */ conta?: ContaDaPessoa }
/** Add-on pago da conta e até quando vale (das assinaturas em andamento). */
export interface ContaAddonPago { produto: string; valeAte: string | null }
/**
 * A conta da pessoa para a página Suporte. `achadaPor` é a pista que ligou a máquina à conta, da mais forte para a
 * mais fraca: "maquina" (a API conhece o uuid do maquina.json), "id" (a licença assinada pela API guardada na
 * máquina), "email" (só o que o app da pessoa declarou ao abrir: conta provável, não certa). Sem pista nenhuma:
 * "sem-ligacao". Com pista e sem conta na API: "nao-achada". API fora ou sessão sem valer: "sem-resposta".
 */
export type ContaDaPessoa =
  | { estado: "ok"; conta: ContaInfo; maquinaExtras: number; /** Quantas vagas de máquina são cortesia do suporte. */ maquinaCortesias: number; addonsPagos: ContaAddonPago[]; achadaPor: "maquina" | "id" | "email"; lidaEm: string; /** O admin atribuiu esta máquina à conta (não é a licença da conta que roda nela). */ atribuida?: boolean }
  | { estado: "sem-ligacao" }
  | { estado: "nao-achada" }
  | { estado: "sem-resposta"; motivo: string };
/** Uma abertura do app na máquina: quando, qual app (meu-bot = produção, meu-bot-staging = staging), versão e Mac. */
export interface Abertura { em: string; produto: string; versao: string; mac: string; user: string; /** Conta meu-bot logada no app (e-mail); "" em registro antigo. */ conta: string }
/** Progresso da pessoa nos tutoriais (o meu-bot dela grava na máquina com o suporte ligado). */
export interface SupportProgress {
  at: string;
  tour: "done" | "skipped" | "pending";
  tutorials: { id: string; title: string; done: number; total: number; current: string | null; finished: boolean; comingSoon: boolean }[];
}
/** Ações do admin na máquina da pessoa. "support-off" tira o próprio acesso (ex.: deixou de pagar); só o admin desliga. "support-on" só existe no "este Mac" (o Mac do admin): religa o que ele desligou. */
export type AdminAction = "install-backend" | "restart-gateway" | "restart-backend" | "transcription" | "transcription-off" | "support-off" | "support-on";

/** O que o renderer vê em `window.picker`: os três grupos juntos (o main recusa o que não é da variante). */
/** Uma ação no registro central de uma máquina, já com o texto da tela. */
export interface AuditoriaLinhaView {
  em: string; quemTipo: string; quemNome: string; app: string; acao: string; texto: string; detalhe: string;
  /** Quem entregou à central (carimbado pela chave SSH lá): "admin Fulano", "maquina pessoas"… */
  via: string; recebidoEm: string;
  /** false = a central tem e a máquina não tem mais (apagada lá); null = a máquina não foi lida. */
  naMaquina: boolean | null;
  /** O super admin limpou a tela depois desta linha: ela só vem quando ele pede para ver as arquivadas. */
  arquivada: boolean;
}
/**
 * O que o cgroup da fatia do usuário diz agora (cgroup v2; null = máquina sem isso): memória total (com cache) e só a
 * anônima (a que o kernel não solta), pico, swap, quantas vezes bateu no high/max e quantos processos o OOM matou,
 * pressão (PSI "some" avg10/avg60, em %) de memória e CPU, e a cota de CPU (períodos, estrangulados, µs parados).
 */
export interface PressaoBox { usoKb: number; anonKb: number; picoKb: number | null; swapKb: number; evHigh: number; evMax: number; oomKill: number; psiMem10: number; psiMem60: number; psiCpu60: number; cpuPeriodos: number; cpuEstrangulados: number; cpuEstranguladoUsec: number }
/** A leitura da pressão para quem não pensa: folgada, apertada ou estrangulada, por quê e o que fazer. */
export interface Pressao {
  estado: "folgada" | "apertada" | "estrangulada"; motivo: string; dica: string;
  /** Tetos sugeridos para aliviar (MB e % de um núcleo), já dentro do que a máquina comporta; null = nada a sugerir. */
  sugestao: { ramMaxMb: number | null; cpuPct: number | null };
}
/** Quantas boxes cabem na RAM com o teto padrão por box, e quanta CPU já está prometida. */
export interface Capacidade { boxes: number; cabem: number; capMb: number; padraoMb: number; reservaAplicada: boolean; cpuNucleos: number | null; cpuPrometidoPct: number }
/**
 * Histórico de recursos (medidor de root, src/main/admin/medidor-core.ts): o que cada usuário usou nos últimos dias.
 * Memória "própria" é a anônima (a que o kernel não solta); MB; null = sem dado (sem teto, máquina sem o arquivo).
 */
export interface MedidorDaBox {
  nome: string; leituras: number; propriaP50Mb: number | null; propriaP95Mb: number | null; propriaMaxMb: number | null;
  /** Teto e aperto em vigor na última leitura (null = sem teto). */ tetoMb: number | null; apertoMb: number | null;
  /** Maior espera por memória e por processador (% de um minuto com processo parado esperando). */ esperaMemMax: number | null; esperaCpuMax: number | null;
  /** Leituras (≈ minutos) com espera por memória de 10% ou mais, ou a memória própria a 85% do aperto. */ minutosApertada: number;
  /** % do período em que o kernel segurou o processador dele pela cota. */ estranguladoPct: number | null;
  bateuNoTeto: number; mortes: number; /** Mais respostas do agente ao mesmo tempo. */ conversasMax: number | null;
  /** MB a mais por conversa a mais (null = sem leituras ou sem variação para estimar). */ mbPorConversa: number | null;
  /** Maior memória própria por hora nas últimas 24 h, e a cada 6 h nos últimos 7 dias (null = sem leitura no intervalo). */ serie24h: (number | null)[]; serie7d: (number | null)[];
}
export interface MedidorResumo {
  /** ok; sem-medidor (ainda não instalado nesta máquina); vazio (instalado, sem leitura no período). */ estado: "ok" | "sem-medidor" | "vazio";
  /** Primeira e última leitura do período (ms) e quantas foram. */ desde: number | null; ate: number | null; leituras: number;
  maquina: { totalMb: number | null; /** Teto de todos os usuários juntos (user.slice); null = sem a reserva aplicada. */ tetoUsuariosMb: number | null; propriaP50Mb: number | null; propriaP95Mb: number | null; propriaMaxMb: number | null; disponivelMinMb: number | null; esperaMemMax: number | null; esperaCpuP95: number | null; cargaP95: number | null; nucleos: number | null } | null;
  boxes: MedidorDaBox[];
}
/** Onde a máquina aperta primeiro, pelo uso medido (gargaloDe em medidor-core.ts). */
export interface GargaloVisao {
  recurso: "ram" | "cpu"; usoPct: number; nivel: "ok" | "aviso" | "erro"; itens: { recurso: "ram" | "cpu"; usoPct: number; texto: string }[];
  /** Uso típico (p95) de um usuário ativo, e quantos como ele ainda cabem na RAM; null sem medida para estimar. */ tipicoMb: number | null; cabemMais: number | null;
  /** Usuários que ficaram apertados ou tiveram processo morto por memória no período. */ apertadas: string[];
  desde: number | null; ate: number | null; leituras: number;
}
/** O que o canal `admin:medidor` devolve: null para quem não é o super admin (o histórico é só dele, como a Auditoria). */
export interface MedidorVisao { resumo: MedidorResumo; gargalo: GargaloVisao | null; /** A memória elástica desta máquina; null = o medidor instalado ainda não a tem. */ elastica: ElasticaVisao | null }
/** Como o teto elástico age: desligado, simulação (só registra o que faria, nada muda na máquina) ou ligado. */
export type ElasticaModo = "desligado" | "simulacao" | "ligado";
/** Uma linha do registro do teto elástico: sobe, desce, cede (a máquina apertou), ajuste (o teto estava fora da faixa) ou erro. */
export interface ElasticaMudanca { quando: number; deMb: number | null; paraMb: number; tipo: "sobe" | "desce" | "cede" | "ajuste" | "erro"; modo: ElasticaModo; motivo: string }
/** Uma box marcada como elástica (só o super admin marca): a faixa, o teto que teria na simulação, os pedidos de subida negados em 24 h e a última mudança. */
export interface ElasticaDaBox { nome: string; baseMb: number; maxMb: number; simuladoMb: number | null; negados24h: number; ultima: ElasticaMudanca | null }
export interface ElasticaVisao { modo: ElasticaModo; boxes: ElasticaDaBox[] }
/** Aba "Usuários" do admin (máquina em que se entra como root): um usuário Linux de login. */
export interface UsuarioMaquina { nome: string; uid: number; home: string; shell: string; sudo: boolean; meuBot: boolean; chave: boolean; /** Conta expirada na máquina (é como o provisionador suspende uma box): o sshd a recusa até com a chave certa, então o admin não tenta entrar nela. */ suspensa: boolean; /** Disco usado e limite macio (KB), pela cota; null = cota desligada (usado) ou sem limite (limite). `hardKb` = limite duro (folga de 7 dias); null = máquina antiga. */ usadoKb: number | null; limiteKb: number | null; hardKb: number | null; /** RAM dos processos dele agora (KB). */ ramKb: number; /** Tetos do systemd: RAM (MB) e CPU (% de um núcleo); null = sem teto. */ ramMaxMb: number | null; cpuMaxPct: number | null; /** Isolamento (systemd): swap máxima (MB; null = sem teto), memória protegida (MB) e peso de CPU; null = nunca aplicado / máquina antiga. */ swapMaxMb: number | null; lowMb: number | null; cpuWeight: number | null; /** O cgroup dele agora e a leitura; null = sem cgroup v2 / máquina antiga. */ box: PressaoBox | null; pressao: Pressao | null; /** Nome de exibição (descrição do usuário no Linux); "" = sem. */ apelido: string; /** Linger: o agente dele segue rodando sem ele conectado e volta ao reiniciar. */ ligado: boolean; /** A conta passou pelo onboarding: backend do meu-bot instalado e o Hermes como agente do WhatsApp. */ pronto: boolean; /** Backend do meu-bot na pasta própria dela (~/.local/share/meu-bot/backend) e a versão gravada; null = instalado antes do VERSION (conta como antigo). */ backendInstalado: boolean; backendVersao: string | null }
/** A lista e como este Mac chega à máquina (para mostrar `ssh nome@endereço`). */
/** Hermes na máquina: `global` (em /opt/hermes, para todos), `root` (só na pasta do root: os outros não alcançam) ou `nenhum`. */
/** Claude Code Global (admin): uma conta do rodízio do root, como a tela mostra. */
export interface CgConta { id: string; /** Número fixo ("Conta 3"), o mesmo que os usuários veem; null em instalação de antes. */ numero?: number | null; rotulo: string; email: string | null; /** O usuário da máquina que pôs esta conta no rodízio (Claude Code Compartilhado); null = conta do admin. */ dono?: string | null; logada: boolean; ativa: boolean; estado: string; motivo: string | null; ate: number | null; sessaoPct: number | null; semanalPct: number | null }
/** Um usuário da máquina no Claude Code Global: ligado (tem chave) e quanto usou. */
export interface CgUsuario { nome: string; ligado: boolean; chamadas: number; ultima: number | null; limites: number; /** O que ele gastou das contas do root nos últimos 7 dias; null = sem nada medido (ou o intermediário ainda não mede). */ semana: CgUsoSemana | null; /** Claude Code Compartilhado: a regra que a conta mandou para ele (exigido, ou em cortesia até a data); null = sem regra (nunca é exigido). */ regra?: CgRegra | null; /** Quantas contas ele pôs no rodízio, e quantas delas valem agora (ligadas, logadas e não bloqueadas). */ contasSuas?: number; contasValidas?: number; /** Tira contas do rodízio pelo app: `tiraPelaConta` = a conta mandou a marca do super admin para a box dele; `tiraPeloAdmin` = o admin o marcou nesta máquina. */ tiraPelaConta?: boolean; tiraPeloAdmin?: boolean }
/** A regra da conta própria no rodízio para um usuário (exigencia.json, gravado pelo provisionador). */
export interface CgRegra { exige: boolean; cortesiaAte: string | null }
/**
 * Uso das contas do root por um usuário num período, medido pelo intermediário (só quantidades). `peso` é a estimativa
 * de quanto pesou no limite da assinatura (tokens na proporção dos preços públicos da API; ver claude-global-uso.js);
 * `semLeitura` são conversas que passaram sem dar para ler os tokens.
 */
export interface CgUsoSemana { peso: number; pedidos: number; entrada: number; cacheEscrita: number; cacheLeitura: number; saida: number; limites: number; semLeitura: number; ultima: number | null }
/** Estado do Claude Code Global da máquina: o intermediário do root, a conta do root, o rodízio e os usuários. */
export interface CgEstado { instalado: boolean; ativo: boolean; porta: number | null; login: boolean; email: string | null; plano: string | null; contas: CgConta[]; /** Limiares do rodízio do root (os do tutorial 2); null = ainda não instalado. */ limiares: { sessao: number; semanal: number } | null; usuarios: CgUsuario[]; /** O intermediário instalado mede tokens por dia? (false = versão anterior: atualizar para medir). */ medindo: boolean; /** Peso dos últimos 7 dias de todos os usuários, inclusive os que já saíram da máquina: é o total sobre o qual a fatia de cada um é calculada. */ pesoSemana: number; /** Claude Code Compartilhado: o intermediário instalado sabe receber contas de usuários (false = é de antes; atualize-o). */ contasDeUsuarios?: boolean; /** A máquina aceita contas de usuários no rodízio. */ contribuicao?: boolean; /** A máquina exige a conta própria de quem a regra manda. */ exigirConta?: boolean; /** O intermediário instalado obedece à marca do admin de quem tira contas do rodízio (false = é de antes; atualize-o). */ marcaQuemTira?: boolean }
/** Um item no ar no link de um usuário: `pagina` = pasta com index.html (um .md publicado), `pasta` = pasta sem índice. */
export interface LpItem { nome: string; tipo: "arquivo" | "pasta" | "pagina"; bytes: number | null; mtime: number }
/** O que o agente do usuário tem do link, comparado com os modelos de /etc/meu-bot-link-publico: a skill do Hermes e o bloco do CLAUDE.md. */
export interface LpAgente { skill: "ok" | "antiga" | "faltando" | "sem-hermes"; claudeMd: "ok" | "antigo" | "faltando" | "sem-workspace" }
/** O que o ligar não conseguiu gravar na conta (sem ~/.hermes a skill não vai; sem ~/agent-workspace o CLAUDE.md não é tocado). */
export type LpAviso = "sem-hermes" | "sem-workspace";
/** Link Público Global: um usuário da máquina e o link dele (`link` = o subdomínio que ele usa; null = desligado); `itens` = até 50 do primeiro nível, mais novos primeiro; `agente` null = desligado. */
export interface LpUsuario { nome: string; ligado: boolean; link: string | null; arquivos: number; itens: LpItem[]; agente: LpAgente | null }
/**
 * Link Público Global (admin): nginx e cloudflared instalados com o domínio; `login` = o root entrou na Cloudflare
 * (cert.pem); `loginUrl` = um login está aberto esperando a autorização; `tunel` = id do túnel criado; `servico` = o
 * cloudflared está no ar; `rota` = `*.<domínio>` resolve no DNS.
 */
export interface LpEstado { instalado: boolean; nginx: boolean; login: boolean; loginUrl: string | null; tunel: string | null; servico: boolean; rota: boolean; dominio: string | null; usuarios: LpUsuario[] }
/** "sem-transcritor" = Hermes global sem o /opt/transcriber (máquina de antes do padrão): falta completar. */
/** O agente do WhatsApp com que um usuário novo nasce: o sistema é agnóstico, o admin escolhe por conta. */
export type MotorNovoUsuario = "hermes" | "openclaw";
export type HermesNaMaquina = "global" | "sem-transcritor" | "root" | "nenhum";
/** Onde está o OpenClaw na máquina: de todos (/opt/openclaw), só do root, ou nenhum. */
export type OpenclawNaMaquina = "global" | "root" | "nenhum";
export interface UsuariosVisao { usuarios: UsuarioMaquina[]; /** Box suspensa cujo atalho o admin não conseguiu tirar do ~/.ssh/config deste Mac (o meu-bot daqui ainda tentaria entrar nela); null = nada a dizer. */ avisoSuspensas: string | null; hostname: string | null; port: string | null; /** Chave privada deste Mac que entra nos usuários criados (~/.ssh/…). */ chave: string | null; /** Tamanho do disco principal (KB) e se a cota de usuário está ligada nele. */ discoKb: number | null; cota: boolean; /** A menor % do disco que dá o que a conta padrão precisa (3 GB); é o limite já preenchido ao criar. null = disco não lido. */ pctMinimo: number | null; /** Onde está o Hermes (null = máquina antiga que não informou). */ hermes: HermesNaMaquina | null; /** O OpenClaw da máquina: de todos, só do root ou nenhum (null = não lido). */ openclaw: OpenclawNaMaquina | null; /** RAM da máquina: total, em uso e quanto é do root (KB); null = não leu. */ ram: { totalKb: number; usoKb: number; rootKb: number; swapKb: number; swapUsoKb: number } | null; /** O user.slice (todos os usuários juntos): teto (null = sem teto), uso com cache, só anônimo e o protegido (KB); null = sem cgroup v2. */ userSlice: { maxKb: number | null; usoKb: number; anonKb: number; lowKb: number } | null; /** Núcleos da máquina; null = não leu. */ cpus: number | null; /** Quantas boxes cabem com o teto padrão; null = sem RAM lida. */ capacidade: Capacidade | null; /** O que falta da governança: a reserva do user.slice e as boxes ainda sem isolamento. */ governanca: { reserva: boolean; semIsolamento: string[] }; /** Versão do backend que este app traz (backend-colima/VERSION); null = app sem ela. A coluna "Backend" compara com `backendVersao`. */ backendDoApp: string | null; /** Só na resposta de "Atualizar todas": o que aconteceu com cada box desatualizada. */ atualizacao?: { nome: string; estado: "atualizada" | "pulada" | "falhou"; motivo: string }[]; /** Só na resposta de criar: o nome no seletor do meu-bot e o aviso se o do admin falhou. */ seletores?: { alias: string; aviso: string | null }; /** Só na resposta de criar: null = conta preparada (backend, Hermes, transcrição); texto = onde o preparo parou. */ preparo?: string | null; /** Só na resposta de criar: a conta já responde pelo Claude Code Global (sem login próprio). */ global?: boolean }
/** Variante: admin. "Preparar máquina": um item do checklist do root. */
/** De quem é uma chave SSH de uma conta: deste Mac, de um admin inscrito, do cliente (app dele), de entrega (caixa, ponte, auditoria) ou de ninguém que o app conheça. Cliente e entrega saem do comentário da linha, que não é prova. */
export type ClasseChave = "voce" | "admin" | "cliente" | "entrega" | "desconhecida";
/** Uma chave que entra numa conta. `origem`: "root" = autorização do super admin (arquivo do root, a conta não muda); "conta" = authorized_keys da própria conta. */
export interface ChaveDeAcesso { impressao: string; comentario: string; origem: "root" | "conta"; classe: ClasseChave; /** Nome do admin inscrito (só na classe "admin"). */ admin: string | null; /** Qual chave deste Mac (só na classe "voce"): a do app admin (~/.ssh/meu-bot-admin) ou uma pessoal (~/.ssh/id_…). */ desteMac: "app" | "pessoal" | null }
/** "Quem entra" na aba Usuários: as chaves de cada conta (root primeiro) e os admins que o super admin pode autorizar. */
export interface AcessosVisao { /** Este app é o do super admin (só ele autoriza, revoga e remove). */ superAdmin: boolean; /** O sshd já consulta o arquivo do root de cada conta. */ ligado: boolean; /** O SSH aceita senha (null = não leu). */ senha: boolean | null; admins: { nome: string; impressao: string }[]; contas: { conta: string; chaves: ChaveDeAcesso[] }[] }
export type PrepararId = "swap" | "cota" | "governanca" | "llmnr" | "pacotes" | "gh" | "hermes" | "transcritor" | "openclaw" | "openclaw-leve" | "claude-global" | "ollama" | "voz" | "contexto" | "link-publico" | "chromium" | "ssh-chave" | "acessos-vigia" | "medidor";
/** ok; falta (o botão aplica); humano (login do root, domínio: resolve na aba apontada por `pagina`). */
export type PrepararEstado = "ok" | "falta" | "humano";
export interface ItemPreparar { id: PrepararId; titulo: string; estado: PrepararEstado; /** O que falta ou o que a pessoa precisa fazer. */ detalhe: string; /** Desligado por padrão no "aplicar" a não ser que o admin marque (Chromium). */ opcional: boolean; /** Passo humano que se resolve em outra aba do admin. */ pagina?: "claude-global" | "link-publico" }
export interface PrepararVisao { root: boolean; itens: ItemPreparar[]; /** Ids em falta que o botão aplica (sem opcionais, sem link público), na ordem de dependência. */ faltam: PrepararId[]; /** Só na resposta de aplicar: o que falhou e por quê (o resto seguiu). */ falhas?: { id: PrepararId; motivo: string }[] }
export interface AuditoriaVisao {
  maquina: string; nome: string | null; linhas: AuditoriaLinhaView[];
  /** Quantos registros a limpeza tirou da tela (continuam na central e na máquina) e quando foi; 0 e null = nunca limpou. */
  arquivadas: number; arquivadoEm: string | null;
  /** Corrente da central: null = íntegra; senão o nº do primeiro registro adulterado. */
  centralQuebraEm: number | null;
  /** A cópia da máquina: lida (suporte ligado) ou não, e onde a corrente dela quebra. */
  maquinaLida: boolean; maquinaQuebraEm: number | null; faltamNaMaquina: number; maquinaErro: string | null;
}
/** Menu "…" de uma conversa dela com o meu-bot no espelho do admin. */
export type BotMenuAction = "copy-ref" | "delete";

/** Variante: admin. Só o meu-bot-admin: a página "Suporte" da máquina da pessoa. */
/** Variante: admin. Um MVP de produto derivado do meu-bot (meu-bot-fit, meu-bot-vendas…) registrado no meu-bot-admin. */
export type ProdutoStatus = "ideia" | "mvp" | "beta" | "lancado";
export interface ProdutoMvp {
  /** meu-bot-<slug>. */
  nome: string;
  vertical: string;
  pitch: string;
  publico: string;
  modulos: { chat: boolean; whatsapp: boolean; navegador: boolean; crm: boolean; extras: string };
  pipeline: { etapas: string[]; campos: { nome: string; tipo: "TEXT" | "NUMBER" | "DATE" | "DROPDOWN" | "TAG" | "CHECKBOX" }[] };
  status: ProdutoStatus;
  notas: string;
  proximos: string;
  createdAt: string;
  updatedAt: string;
}
export type ProdutoMvpPatch = { nome: string } & Partial<Omit<ProdutoMvp, "nome" | "createdAt" | "updatedAt">>;

/** Um backup no Mac do admin (sem segredos: o pacote fica cifrado). */
export interface BackupIndiceView { arquivo: string; pessoa: string; maquina: string; criadoEm: string; tamanho: number; por: string; usuario: string; whatsapp: boolean; arquivos: number }
/** Pré-voo da restauração num destino: o que impede, o que pede atenção. */
export interface BackupRestauracao { bloqueios: string[]; avisos: string[]; podeRestaurar: boolean; destinoUsuario: string; whatsappNoDestino: boolean }

/** O que já sai deste código (tabela de produtos e add-ons em src/main/app/variant-core.ts), para a janela Produtos. */
export interface ProdutosCatalogo {
  apps: { nome: string; canal: "estavel" | "staging"; descricao: string }[];
  addons: { nome: string; rotulo: string; descricao: string }[];
  /**
   * Versões para situar: a última publicada em cada canal (releases do GitHub; null = nenhuma, ou sem internet) e a
   * deste admin (build local sai sem sufixo e conta como mais nova que qualquer publicada).
   */
  versoes: { estavel: string | null; staging: string | null; local: string };
}
/** A janela Produtos do meu-bot-admin (window.produtos): o registro de MVPs e o catálogo. */
export interface ProdutosJanelaApi {
  listar(): Promise<ProdutoMvp[]>;
  salvar(patch: ProdutoMvpPatch): Promise<ProdutoMvp[]>;
  remover(nome: string): Promise<ProdutoMvp[]>;
  exportar(nome: string): Promise<{ json: string; checklist: string[] }>;
  catalogo(): Promise<ProdutosCatalogo>;
}
/** Um computador onde a pessoa abre o app com a conta, como a janela Contas do admin o mostra. `apps`: "meu-bot 1.3.0, …". */
/** O resumo do último diagnóstico que o app de um computador mandou à conta (o que a lista mostra sem abrir o conteúdo). */
export interface DiagnosticoResumo { em: string | null; app: string; versao: string; /** Estado do "Este Windows"; null fora do Windows. */ wsl: string | null; /** O último preparo terminou bem; null = nunca rodou. */ preparoOk: boolean | null; erros: number }
/** O conteúdo de um diagnóstico (GET /admin/contas/:id/devices/:device/diagnostico), já reduzido a texto curto. */
export interface DiagnosticoLido {
  app: string; em: string | null; versao: string; commit: string; origem: string; plataforma: string; arch: string; so: string; empacotado: boolean;
  wsl: { estado: string; texto: string; preparo: { ok: boolean; estado: string; erro: string | null; log: string[] } | null } | null;
  /** A ponte "Este computador"; null = app de antes dela, ou sem a ponte. */
  ponte: { fase: string; acesso: "pasta" | "completo"; pasta: boolean; detalhe: string; erro: string | null; log: string[] } | null;
  atualizacao: string | null; erros: string[];
  /** Rede e sono: erros com causa fora do app, que o app manda à parte. Vazio em diagnóstico de app antigo. */
  ambiente: string[];
}
export type DiagnosticosDoDevice = { estado: "ok"; diagnosticos: DiagnosticoLido[] } | { estado: "sem-resposta"; motivo: string };
/** `diagnostico`: null = o app daquele computador nunca mandou (versão antiga, dados de uso desligados, ou API de antes dele). */
export interface ContaAdminDevice { id: string; name: string; platform: string; user: string; status: "active" | "pending"; lastSeen: string | null; apps: string; diagnostico: DiagnosticoResumo | null }
/**
 * Uma conta na janela Contas do meu-bot-admin-gestao (GET /admin/visao, reduzida ao que a tela usa). `maquinas`: quantas
 * máquinas do agente usam a licença dela; `maquinasIds`: os uuids das vinculadas e das vistas/atribuídas (vazio numa API
 * publicada antes deles); `deviceLimit` null = sem limite (super admin).
 */
export interface ContaAdminResumo { id: string; email: string; nome: string | null; plano: string; admin: "super" | "admin" | null; criadaEm: string; devices: ContaAdminDevice[]; deviceLimit: number | null; maquinas: number; maquinasIds: string[]; pedidos: number }
/** `ambiente`: de qual API a lista veio. O admin estável lê a produção; as contas de quem usa um app de staging ficam na de teste. */
/** Uma pessoa da lista de suporte, para a janela Contas casar com as contas: pelo id da conta ou pelo uuid da máquina. */
export interface PessoaDoSuporte { alias: string; nome: string; on: boolean; maquinaId: string | null; contaId: string | null }
export type VisaoContasAdmin = { estado: "ok"; contas: ContaAdminResumo[]; lidaEm: string; ambiente: "estavel" | "staging"; /** As pessoas da lista de suporte deste admin (não arquivadas), com o vínculo em cache. */ pessoas: PessoaDoSuporte[] } | { estado: "sem-resposta"; motivo: string };
/** De qual API a janela Contas lê: a de produção (a sessão do próprio app) ou a de staging (uma segunda sessão, só de leitura). */
export type AmbienteContas = "estavel" | "staging";
/** A sessão de staging do admin (conta-staging.ts): `admin` false = entrou com uma conta que não é admin no ambiente de teste. */
export interface StagingDoAdmin { situacao: "dentro" | "entrando" | "fora"; email: string | null; admin: boolean; erro: string | null }
/** Somas de uso do compartilhado: pedidos (conversas), os quatro tipos de token e o peso no limite (micro-US$ a preço de tabela). */
export interface UsoSoma { pedidos: number; entrada: number; cacheEscrita: number; cacheLeitura: number; saida: number; peso: number }
/** Uma conta do Claude do root, como a máquina a viu por último. Percentual null = a máquina não soube ler. */
export interface UsoContaClaude { id: string; rotulo: string; sessaoPct: number | null; semanalPct: number | null; estado: string; vistoEm: string | null; /** O número fixo da conta no rodízio ("Conta 4"); null em máquina de antes. */ numero: number | null; /** O e-mail da conta do Claude; null quando a máquina não o manda. */ email: string | null; /** Ligada no rodízio; null em máquina de antes. */ ativa: boolean | null }
export interface UsoDetalhe extends UsoSoma { dia: string; contaClaude: string; modelo: string }
/** Um cliente do Compartilhado (o usuário da máquina que tem acesso de uma conta) no período. `fatia`: 0 a 1 do peso da máquina inteira. */
export interface UsoCliente extends UsoSoma {
  usuario: string; estado: string; conta: { id: string; nome: string | null; email: string } | null;
  fatia: number; limites: number; semLeitura: number; ultimaEm: string | null;
  porDia: { dia: string; peso: number; pedidos: number }[]; detalhe: UsoDetalhe[];
}
/**
 * O uso do compartilhado de uma máquina num período (GET /admin/uso-compartilhado, só super admin): as contas do Claude
 * do root, os clientes do maior peso para o menor e os outros usuários da máquina somados. `recebidoEm` null = a
 * máquina ainda não mandou nada.
 */
export interface UsoCompartilhado {
  maquina: string; dias: number; desde: string; ate: string; recebidoEm: string | null;
  contas: UsoContaClaude[];
  total: UsoSoma & { limites: number; semLeitura: number };
  clientes: UsoCliente[];
  outros: UsoSoma & { usuarios: number; fatia: number; limites: number; semLeitura: number; ultimaEm: string | null };
}
export type UsoCompartilhadoLido = { estado: "ok"; uso: UsoCompartilhado; lidoEm: string } | { estado: "sem-resposta"; motivo: string };
/** A janela Contas do meu-bot-admin (window.contasAdmin): lê a lista e abre a ficha de uma conta no console. */
export interface ContasJanelaApi {
  listar(ambiente: AmbienteContas): Promise<VisaoContasAdmin>;
  abrirConsole(contaId: string, ambiente: AmbienteContas): Promise<void>;
  /** Abre a janela de suporte de uma pessoa da lista (pelo alias), como o "Abrir" do seletor. */
  abrirMaquina(alias: string): Promise<void>;
  /** O que o app de um computador da conta contou por último (versão, sistema, "Este Windows", erros). */
  lerDiagnostico(contaId: string, deviceId: string, ambiente: AmbienteContas): Promise<DiagnosticosDoDevice>;
  /** Quem mais pesa nas contas do Claude que os clientes dividem, em 1, 7 ou 30 dias. Só o super admin lê. */
  lerUsoCompartilhado(dias: number, ambiente: AmbienteContas): Promise<UsoCompartilhadoLido>;
  /** Recados do meu-bot enviados (todos, ou os que chegaram a uma conta), com as contagens. Só na produção. */
  recados(conta: string | null, ambiente: AmbienteContas): Promise<RecadosDoAdmin>;
  /** Quantas contas um segmento pegaria agora (só o super admin). */
  recadoPrevia(segmento: string, versao: string | null, ambiente: AmbienteContas): Promise<PreviaDoSegmento>;
  /** Manda um recado para uma conta (admin) ou para um segmento (só o super admin). */
  recadoEnviar(pedido: RecadoPedido, ambiente: AmbienteContas): Promise<RecadoEnvioResultado>;
  /** Tira o recado do app de quem ainda não dispensou. */
  recadoCancelar(id: string, ambiente: AmbienteContas): Promise<RecadoEnvioResultado>;
  /** A sessão de staging deste admin: as contas de quem usa um app de staging (hoje, todo o Windows) ficam lá. */
  staging(): Promise<StagingDoAdmin>;
  /** Abre o login do ambiente de teste no navegador; a sessão chega pelo retorno ao app. */
  entrarNoStaging(): Promise<StagingDoAdmin>;
  sairDoStaging(): Promise<StagingDoAdmin>;
  /** O main avisa quando a sessão de staging muda (o login termina no navegador, fora da janela). */
  aoMudarStaging(cb: () => void): void;
}
/** Resultado de atribuir (ou desfazer) uma máquina a uma conta pela gestão. `conta`: a conta que a API achou pelo e-mail. */
export type AtribuirMaquinaResultado = { ok: true; conta: { email: string; nome: string | null } | null } | { ok: false; erro: string };
