/** Texto e ação a partir de uma sondagem de máquina. Puro: testável com node --test. */
import type { HostProbe } from "../../shared/ipc";

export type ProbeKind = "ok" | "warn" | "bad";
/**
 * Os fatos de uma máquina pronta, um por campo, para o cartão de detalhe em grade do seletor. O `text` diz o mesmo
 * por extenso e continua sendo o que se copia e o que a vista simples põe na dica.
 */
export interface FatosDaMaquina {
  /** `usuário@host`, como no começo do `text`. */
  quem: string;
  /** HostName do ~/.ssh/config (IP ou DNS) quando difere do alias; null sem ele. */
  endereco: string | null;
  /** A grade, na ordem de leitura. `ponto`: o valor é um estado no ar (ganha a bolinha verde). */
  itens: { rotulo: string; valor: string; ponto?: true }[];
  /** Modelos do backend, um por etiqueta; vazio em "este Mac" e em backend que não informou. */
  modelos: string[];
}
export interface ProbeText {
  kind: ProbeKind;
  text: string;
  /** Só nos estados prontos (`ok`) que o cartão sabe mostrar em grade; sem ele o cartão mostra o `text`. */
  fatos?: FatosDaMaquina;
  /** O que o botão de ação faz; "porta" = "Usar porta N" (o backend da máquina está em outra porta); "wsl" = "Preparar este Windows"; "mac" = instalar o Node e/ou o Claude Code em este Mac (o rótulo vem em `rotulo`). */
  install: "install" | "reinstall" | "statusline" | "transcricao" | "guarda" | "claude" | "porta" | "wsl" | "mac" | null;
  canOpen: boolean;
  /** Rótulo do botão de "mac": diz o que vai ser instalado. */
  rotulo?: string;
  /** Oferecer o botão "Entrar no Claude Code". */
  login?: boolean;
  /** Oferecer o botão "Usar o modo grátis": este Mac sem o Claude Code, onde o modo grátis (Ollama) pode ser instalado. */
  gratis?: boolean;
  /** Porta que a ação usa: a do backend ("porta") ou a livre em que "install" vai instalar. */
  port?: number;
}

let nicknames: Record<string, string> = {};
/** Apelidos ("Renomear" no seletor): a partir daqui, hostLabel mostra o apelido no lugar da chave SSH. */
export const setHostNicknames = (names: Record<string, string>): void => { nicknames = { ...names }; };
/** Apelidos gravados nas próprias máquinas (a sondagem lê): valem quando este Mac não deu um nome seu. */
const apelidosMaquina: Record<string, string> = {};
/** Guarda o apelido que a máquina informou; devolve se o nome mostrado mudou. */
export function setApelidoMaquina(h: string, apelido: string | null): boolean {
  const antes = hostLabel(h);
  if (apelido === null || apelido.trim() === "") delete apelidosMaquina[h]; else apelidosMaquina[h] = apelido.trim();
  return hostLabel(h) !== antes;
}
let aliasWsl: string | null = null;
/** O alias do "Este Windows" (PickerInit.wsl): sem apelido, a lista o chama assim, e não pelo nome SSH. */
export const setAliasWsl = (alias: string | null): void => { aliasWsl = alias; };
export const ROTULO_WSL = "Este Windows";
export const hostLabel = (h: string): string => nicknames[h] ?? apelidosMaquina[h] ?? (h === "local" ? "este Mac" : h === aliasWsl ? ROTULO_WSL : h);

/**
 * O que falta de opcional numa máquina que abre: a status line do Claude (cache de limites) e, com OpenClaw, a
 * transcrição de áudio do agente do WhatsApp. A máquina abre igual; o seletor oferece instalar um por vez.
 */
// Status line e transcrição de áudio não aparecem no seletor (nem aviso nem botão): o admin instala as duas ao criar a
// conta (prepararUsuario; o tutorial 15 da status line ficou oculto em 30 out) e o app liga a transcrição sozinho (3 nov); aqui só repetiam (27 out).
// A guarda também saiu (27 out): o tutorial 8 cuida dela. O seletor não oferece nem avisa nenhum opcional.
const slNote = (_p: HostProbe): string => "";
const slInstall = (_p: HostProbe): null => null;

/**
 * O que vai depois do nome na lista para diferenciar máquinas de mesmo nome: o HostName do ~/.ssh/config (IP ou DNS)
 * e o User, quando o alias não o traz no próprio nome ("agente-root" já diz "root"). "" sem bloco ou sem HostName.
 */
export function enderecoLabel(alias: string, endereco: { hostName: string | null; user: string | null } | undefined): string {
  if (endereco === undefined || endereco.hostName === null || endereco.hostName === alias) return "";
  const user = endereco.user !== null && !alias.toLowerCase().includes(endereco.user.toLowerCase()) ? ` · ${endereco.user}` : "";
  return ` · ${endereco.hostName}${user}`;
}

const NOME_DO_GATEWAY = { hermes: "Hermes", openclaw: "OpenClaw", picoclaw: "PicoClaw" } as const;

/** Sistema, arquitetura e "computador do Grok Bot": o começo da grade de qualquer máquina pronta. */
function fatosDeBase(p: HostProbe): FatosDaMaquina {
  const itens: FatosDaMaquina["itens"] = [];
  if (p.os) itens.push({ rotulo: "Sistema", valor: p.os });
  if (p.arch) itens.push({ rotulo: "Arquitetura", valor: p.arch });
  if (p.grokPod) itens.push({ rotulo: "Tipo", valor: "computador do Grok Bot" });
  return { quem: `${p.user ?? "?"}@${p.host === "local" ? "mac" : p.host}`, endereco: p.hostName !== null && p.hostName !== p.host ? p.hostName : null, itens, modelos: [] };
}

export function describeProbe(p: HostProbe): ProbeText {
  const endereco = p.hostName !== null && p.hostName !== p.host ? ` (${p.hostName})` : "";
  const who = `${p.user ?? "?"}@${p.host === "local" ? "mac" : p.host}${endereco}${p.os ? ` · ${p.os}` : ""}${p.arch ? ` · ${p.arch}` : ""}${p.grokPod ? " · computador do Grok Bot" : ""}${p.gateway === "openclaw" ? " · OpenClaw" : p.gateway === "hermes" ? " · Hermes" : p.gateway === "picoclaw" ? " · PicoClaw" : ""}`;
  if (p.host === "local") {
    if (p.error !== null || p.claudePath === null || !p.claudeLoggedIn) {
      const why = p.error ?? (p.claudePath === null ? "Claude Code não encontrado" : "Claude Code não está logado");
      const login = p.claudePath !== null && !p.claudeLoggedIn;
      // Sem o Claude Code a pessoa não fica presa: o backend local sobe só com o modo grátis (Ollama, tutorial 16).
      if (p.error === null && p.modoGratis === "instalado") return { kind: "ok", text: `✓ ${who} · Node ${p.node ?? "?"} · modo grátis instalado (Ollama): quem responde é o modelo deste Mac · ${why} · backend sobe com a janela${p.backendListening ? " (no ar agora)" : ""}`, install: null, canOpen: true, login };
      // Falta o Node (o único erro da sondagem local) ou o Claude Code: um clique instala na pasta da pessoa, sem Terminal.
      const semNode = p.error !== null; const semClaude = p.claudePath === null;
      const rotulo = semNode && semClaude ? "Instalar Node e Claude Code" : semNode ? "Instalar Node" : "Instalar Claude Code";
      const instalar = semNode || semClaude ? { install: "mac" as const, rotulo } : { install: null };
      const comoInstala = semNode && semClaude ? ` "${rotulo}" baixa os dois para a sua pasta, sem senha de administrador.` : semNode ? ` "${rotulo}" baixa o Node para a sua pasta, sem senha de administrador.` : semClaude ? ` "${rotulo}" instala em ~/.local/bin, sem senha de administrador.` : "";
      const oQue = semNode && semClaude ? "faltam o Node.js e o Claude Code." : semNode ? `falta o Node.js${login ? " (e o Claude Code não está logado)" : ""}.` : semClaude ? `${why}.` : why;
      if (p.error === null && p.modoGratis === "possivel") return { kind: "bad", text: `✗ este Mac · ${why}.${comoInstala} Sem assinatura de IA? "Usar o modo grátis" instala um modelo que roda neste Mac.`, ...instalar, canOpen: false, login, gratis: true };
      return { kind: "bad", text: `✗ este Mac · ${oQue}${comoInstala}`, ...instalar, canOpen: false, login };
    }
    const f = fatosDeBase(p);
    f.itens.push({ rotulo: "Node", valor: p.node ?? "?" }, { rotulo: "Claude Code", valor: "logado" }, p.backendListening ? { rotulo: "Backend", valor: "no ar agora", ponto: true } : { rotulo: "Backend", valor: "sobe com a janela" });
    return { kind: "ok", text: `✓ ${who} · Node ${p.node ?? "?"} · Claude Code logado · backend sobe com a janela${p.backendListening ? " (no ar agora)" : ""}${slNote(p)}`, install: slInstall(p), canOpen: true, fatos: f };
  }
  if (!p.reachable && p.tailscaleCheck) return { kind: "warn", text: `⚠ ${p.host}: o Tailscale SSH pede uma verificação extra no navegador. Clique em "Aprovar verificação do Tailscale": o link abre e a máquina entra quando você aprovar.`, install: null, canOpen: false };
  if (!p.reachable && p.hostKeyChanged) return { kind: "bad", text: `✗ ${p.host}${endereco}: a chave SSH da máquina mudou. Ou o sistema foi reinstalado, ou outra máquina responde nesse endereço. Confira no painel da hospedagem; se for esperado, rode no Terminal: ssh-keygen -R ${p.hostName ?? p.host}`, install: null, canOpen: false };
  if (!p.reachable) return { kind: "bad", text: `✗ ${p.host}${endereco} inacessível por SSH: ${p.error ?? "sem detalhes"}`, install: null, canOpen: false };
  // O serviço meu-bot-backend está no ar, mas os arquivos sumiram do disco (pasta apagada; o node antigo roda de memória).
  // Sem este ramo a sondagem lia "porta ocupada por outro programa" e o seletor instalava um segundo backend ao lado.
  if (p.backendSumiu) {
    const porta = p.backendUnitPort ?? p.appPort;
    return { kind: "warn", text: `⚠ ${who} · o serviço meu-bot-backend está rodando, mas os arquivos do backend sumiram do disco (a pasta foi apagada; o processo antigo ainda responde na porta ${porta}). "Reinstalar backend" grava os arquivos de novo e sobe o serviço na mesma porta.`, install: "reinstall", port: porta, canOpen: false };
  }
  // O backend desta conta está em outra porta (duas contas na mesma máquina, por exemplo): o app apontaria para
  // a porta errada. Um clique grava a porta certa só para esta máquina.
  if (p.backendInstalled && p.backendPort !== null && p.backendPort !== p.appPort) {
    return { kind: "warn", text: `⚠ ${who} · o backend desta máquina está na porta ${p.backendPort}, mas o app usa a ${p.appPort}. "Usar porta ${p.backendPort}" ajusta só esta máquina; as outras continuam como estão.`, install: "porta", port: p.backendPort, canOpen: false };
  }
  if (p.backendInstalled && p.backendListening) {
    // Backend no ar mas Claude deslogado: dá para abrir (outro modelo da máquina pode responder), mas avisa e oferece o login.
    if (p.claudePath !== null && !p.claudeLoggedIn) return { kind: "warn", text: `⚠ ${who} · backend no ar, mas o Claude Code está deslogado nesta máquina. "Entrar no Claude Code" abre a janela já no login.`, install: null, canOpen: true, login: true };
    // Com agente de WhatsApp na máquina, o rótulo é o nome dele (o backend é o que o atende); sem, "Backend".
    const f = fatosDeBase(p);
    f.itens.push(p.gateway !== null && p.gateway !== undefined ? { rotulo: NOME_DO_GATEWAY[p.gateway], valor: "backend instalado e ouvindo", ponto: true } : { rotulo: "Backend", valor: "instalado e ouvindo", ponto: true });
    f.modelos = [...p.models];
    return { kind: "ok", text: `✓ ${who} · backend instalado e ouvindo${p.models.length > 0 ? ` · modelos: ${p.models.join(", ")}` : ""}${slNote(p)}`, install: slInstall(p), canOpen: true, fatos: f };
  }
  if (p.backendInstalled) return { kind: "warn", text: `⚠ ${who} · backend instalado mas parado. Reinstalar sobe o serviço de novo.`, install: "reinstall", canOpen: true };
  // Conta sem Claude Code (outro usuário da mesma máquina, por exemplo): o seletor instala; depois vêm o login e o backend.
  if (p.claudePath === null) return { kind: "bad", text: `✗ ${who} · sem backend e sem Claude Code nesta conta. "Instalar Claude Code" instala em ~/.local/bin; depois é "Entrar no Claude Code" e "Instalar backend".`, install: "claude", canOpen: false };
  if (!p.claudeLoggedIn) {
    return { kind: "bad", text: `✗ ${who} · sem backend; Claude Code existe mas não está logado. Use "Entrar no Claude Code" e depois instale o backend.`, install: null, canOpen: false, login: true };
  }
  const nodeNote = p.node ? ` Node ${p.node} presente.` : " Node será baixado.";
  // A porta do app já tem dono nesta máquina (outra conta com o próprio backend, outro programa): instalar nela
  // falharia. "Instalar backend" usa a primeira livre e grava a porta só para esta máquina.
  if (p.portBusy) {
    if (p.freePort === null) return { kind: "bad", text: `✗ ${who} · sem backend, e a porta ${p.appPort} já está ocupada nesta máquina (outra conta ou outro programa); nenhuma livre entre ${p.appPort + 1} e ${p.appPort + 30}. Troque a porta em Configurações e tente de novo.`, install: null, canOpen: false };
    const quem = p.backendForeign ? "é do backend de outro agente desta máquina (o do WhatsApp), que fica como está" : "já está ocupada nesta máquina (outra conta ou outro programa)";
    return { kind: "warn", text: `⚠ ${who} · Claude Code logado, mas sem o backend do meu-bot. A porta ${p.appPort} ${quem}: "Instalar backend" instala na ${p.freePort} e grava essa porta só para esta máquina.${nodeNote}`, install: "install", port: p.freePort, canOpen: false };
  }
  return { kind: "warn", text: `⚠ ${who} · Claude Code logado, mas sem o backend do meu-bot.${nodeNote}`, install: "install", canOpen: false };
}
