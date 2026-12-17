/**
 * Túnel de volta (`ssh -R`), a parte pura: para onde ele aponta neste computador e como a máquina prova que o caminho
 * inteiro está de pé. Dois destinos: um socket Unix com um serviço HTTP atrás (Navegador e Gmail do agente, sonda
 * por uma rota) e uma porta TCP local (a ponte local, src/main/ponte-local: um sshd do usuário, sonda pela saudação;
 * o controle do app no "Permitir suporte", src/main/suporte-remoto: HTTP, sonda por uma rota).
 * Sem Electron: testável com node --test.
 */

/** O que alguém pede a `setReverseWanted`: o caminho de um socket Unix, ou uma porta TCP de 127.0.0.1 deste computador. */
export type AlvoReverso = string | { porta: number };

/**
 * Como saber que o `-R` chegou ao destino. "http": uma rota que responde 200/404/400. "tcp": a porta remota aceita a
 * conexão e o serviço do outro lado se apresenta com `saudacao` (ex.: "SSH-"). Só "a porta abriu" não serve: a escuta
 * do `-R` existe na máquina mesmo com o destino local fora do ar, e a conexão fecha logo depois de aceita.
 */
export type SondaReversa = { tipo: "http"; rota: string } | { tipo: "tcp"; saudacao: string };

export interface ReversoPedido { destino: string; sonda: SondaReversa }

const SAUDACAO_RE = /^[A-Za-z0-9._-]{1,16}$/;
const ROTA_RE = /^\/[A-Za-z0-9/_-]{0,60}$/;
const portaValida = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1024 && n <= 65535;

/**
 * Normaliza o pedido: `sonda` em texto é a rota HTTP de sempre (padrão "/abas", a do Navegador); para porta TCP o
 * padrão é a saudação do SSH. O socket e a rota passam como vieram (quem pede é o próprio app); a porta e a saudação,
 * novas, são conferidas, porque entram no comando que a máquina roda.
 */
export function pedidoReverso(alvo: AlvoReverso, sonda?: string | SondaReversa): ReversoPedido {
  if (typeof alvo === "string") {
    const s: SondaReversa = sonda === undefined ? { tipo: "http", rota: "/abas" } : typeof sonda === "string" ? { tipo: "http", rota: sonda } : sonda;
    if (s.tipo !== "http") throw new Error("túnel de volta: socket Unix pede sonda por rota HTTP");
    return { destino: alvo, sonda: s };
  }
  if (!portaValida(alvo.porta)) throw new Error(`túnel de volta: porta local inválida (${String(alvo.porta)})`);
  const s: SondaReversa = sonda === undefined ? { tipo: "tcp", saudacao: "SSH-" } : typeof sonda === "string" ? { tipo: "tcp", saudacao: sonda } : sonda;
  // Porta com um serviço HTTP atrás (o controle do app, no "Permitir suporte"): sonda por rota, que entra no comando
  // da máquina e por isso só pode ter letras, dígitos, barra, hífen e sublinhado.
  if (s.tipo === "http") {
    if (!ROTA_RE.test(s.rota)) throw new Error(`túnel de volta: rota de sonda inválida (${JSON.stringify(s.rota)})`);
    return { destino: `127.0.0.1:${alvo.porta}`, sonda: s };
  }
  if (!SAUDACAO_RE.test(s.saudacao)) throw new Error(`túnel de volta: saudação de sonda inválida (${JSON.stringify(s.saudacao)})`);
  return { destino: `127.0.0.1:${alvo.porta}`, sonda: s };
}

/**
 * Este computador consegue abrir o `-R` pedido? Socket Unix só com conexão compartilhada (ControlMaster: macOS e Linux).
 * Porta TCP vale em qualquer um: o `ssh -N -R` dela é um processo próprio, sem master, como no Windows (a ponte local
 * do Windows aponta para o sshd da distro WSL dela em 127.0.0.1).
 */
export const reversoPossivel = (compartilha: boolean, alvo: AlvoReverso): boolean => compartilha || typeof alvo !== "string";

/** O argumento do `-R` (e do `-O cancel -R`): a máquina escuta em 127.0.0.1:<remota> e entrega no destino local. */
export const especReversa = (portaRemota: number, destino: string): string => `127.0.0.1:${portaRemota}:${destino}`;

/** O comando que a máquina roda para provar o caminho, e como ler a resposta dele. */
export function sondaReversa(portaRemota: number, sonda: SondaReversa): { comando: string; pronto: (stdout: string) => boolean } {
  if (!portaValida(portaRemota)) throw new Error(`túnel de volta: porta remota inválida (${String(portaRemota)})`);
  if (sonda.tipo === "http") {
    const url = `http://127.0.0.1:${portaRemota}${sonda.rota}`;
    return {
      comando: `curl -s -m 2 -o /dev/null -w '%{http_code}' ${url} 2>/dev/null || python3 -c 'import urllib.request;print(urllib.request.urlopen("${url}",timeout=2).status)' 2>/dev/null`,
      pronto: (stdout) => /^(200|404|400)$/.test(stdout.trim()),
    };
  }
  // /dev/tcp é do bash (o shell de login da máquina pode ser outro): lê só o começo do que o serviço diz ao conectar.
  const n = sonda.saudacao.length;
  return {
    comando: `timeout 4 bash -c 'exec 3<>/dev/tcp/127.0.0.1/${portaRemota} && head -c ${n} <&3' 2>/dev/null`,
    pronto: (stdout) => stdout.startsWith(sonda.saudacao),
  };
}

/**
 * Porta remota de reserva do `-R`, para quando a máquina não soube indicar uma livre (sem python3): 19000 a 19999,
 * tirada do nome da máquina, do que o túnel serve (`chave`) e de `semente`, um valor próprio DESTE computador e deste
 * app. Só com máquina e chave, dois clientes que usam o mesmo nome para a mesma máquina fixa caíam sempre na mesma
 * porta, e o segundo `ssh -R` morria com "remote port forwarding failed". A conta é a mesma a cada tentativa: a porta
 * de um cliente não muda entre reconexões.
 */
export function portaReservaReversa(host: string, chave: string, semente: string): number {
  let h = 0;
  for (const ch of `${host}/${chave}/${semente}`) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return 19000 + (h % 1000);
}

/**
 * Uma abertura por vez para cada túnel de volta (máquina e chave). Dois caminhos reabrem um `-R` que caiu: o que
 * espera um segundo depois da queda e o reconcile (o vigia, ou o túnel principal voltando a "ready"). Depois de o
 * computador acordar os dois corriam juntos: subiam dois `ssh -R` para a mesma chave, cada um com a sua porta, o
 * segundo tomava o lugar do primeiro no registro e o primeiro ficava rodando sem dono (14 dez 2026: o "Este
 * computador" gravou duas portas na máquina no mesmo segundo). Quem não pega a vaga desiste: o outro avisa o fim.
 */
export function vagasDeReverso(): { pegar: (host: string, chave: string) => boolean; soltar: (host: string, chave: string) => void } {
  const abrindo = new Set<string>();
  const k = (host: string, chave: string): string => `${host}\u0000${chave}`;
  return {
    pegar: (host, chave) => { if (abrindo.has(k(host, chave))) return false; abrindo.add(k(host, chave)); return true; },
    soltar: (host, chave) => { abrindo.delete(k(host, chave)); },
  };
}
