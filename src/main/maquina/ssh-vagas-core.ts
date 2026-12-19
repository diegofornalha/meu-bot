/**
 * Vagas para conexões SSH novas, por endereço (puro, testado). O sshd só deixa um punhado de conexões em
 * autenticação ao mesmo tempo (`MaxStartups 10:30:100` de fábrica: a partir de 10 ele descarta 30% das que chegam,
 * e quem foi descartado lê "Connection closed/reset by … port 22"). Numa máquina com muitas boxes, o app abria mais
 * de 25 de uma vez no mesmo endereço (o túnel de cada box na subida, a sondagem de cada linha do seletor, as leituras
 * do admin), e as sobras apareciam como máquina inacessível (19 dez 2026).
 *
 * A vaga vale só enquanto a conexão se apresenta: quem a pega solta assim que a conexão provou que entrou (a primeira
 * saída do comando, ou o master que voltou) ou terminou. Comando longo não segura a fila: `soltaEmMs` devolve a vaga
 * de quem ficou calado. Quem não acha vaga espera na ordem em que chegou.
 */
export interface OpcoesDeVagas {
  /** Quantas conexões novas ao mesmo tempo por chave. */
  max: number;
  /** A vaga volta sozinha depois deste tempo (o comando calado já passou da autenticação). */
  soltaEmMs: number;
  /** Relógio trocável no teste: agenda `fn` e devolve como cancelar. */
  agendar?: (fn: () => void, ms: number) => () => void;
}

export interface Vagas {
  /** Espera uma vaga da chave e devolve como soltá-la (chamar mais de uma vez não solta duas). */
  entrar: (chave: string) => Promise<() => void>;
  /** Quantas vagas da chave estão ocupadas e quantos pedidos esperam. */
  estado: (chave: string) => { emCurso: number; naFila: number };
}

const agendarDeVerdade = (fn: () => void, ms: number): (() => void) => {
  const t = setTimeout(fn, ms);
  // Não segura o processo aberto só por causa de uma vaga esquecida.
  (t as { unref?: () => void }).unref?.();
  return () => clearTimeout(t);
};

export function criarVagas(o: OpcoesDeVagas): Vagas {
  const max = Math.max(1, Math.floor(o.max));
  const agendar = o.agendar ?? agendarDeVerdade;
  const porChave = new Map<string, { emCurso: number; fila: (() => void)[] }>();

  const ocupar = (chave: string): (() => void) => {
    const e = porChave.get(chave)!;
    e.emCurso += 1;
    let solta = false;
    const soltar = (): void => {
      if (solta) return;
      solta = true;
      cancelar();
      e.emCurso -= 1;
      const proximo = e.fila.shift();
      if (proximo !== undefined) proximo();
      else if (e.emCurso === 0) porChave.delete(chave);
    };
    const cancelar = agendar(soltar, o.soltaEmMs);
    return soltar;
  };

  return {
    entrar(chave) {
      let e = porChave.get(chave);
      if (e === undefined) { e = { emCurso: 0, fila: [] }; porChave.set(chave, e); }
      if (e.emCurso < max) return Promise.resolve(ocupar(chave));
      const fila = e.fila;
      return new Promise((resolve) => { fila.push(() => resolve(ocupar(chave))); });
    },
    estado(chave) {
      const e = porChave.get(chave);
      return { emCurso: e?.emCurso ?? 0, naFila: e?.fila.length ?? 0 };
    },
  };
}

/**
 * A chave das vagas de um alias: o endereço para onde ele liga (HostName do ~/.ssh/config), porque o limite é do sshd
 * da máquina e as boxes de uma máquina são aliases diferentes do mesmo endereço. Alias sem bloco (ou `user@host` cru)
 * vale por si.
 */
export function chaveDoEndereco(alias: string, hostName: string | null): string {
  const cru = (hostName ?? alias).trim();
  const semUsuario = cru.includes("@") ? cru.slice(cru.lastIndexOf("@") + 1) : cru;
  return semUsuario.toLowerCase();
}

/**
 * O alias a que um `ssh`/`scp` montado pelo app se liga, lido dos argumentos (todos terminam as opções com `--`):
 * no ssh é o que vem logo depois; no scp é o `host:` de quem tem um (uma letra só é unidade do Windows, não host).
 * Outro comando (o bash deste Mac) ou formato desconhecido: null, sem vaga.
 */
export function hostDoComando(cmd: string, args: readonly string[]): string | null {
  const i = args.indexOf("--");
  if (i < 0) return null;
  const resto = args.slice(i + 1);
  if (cmd === "ssh") return resto[0] !== undefined && resto[0] !== "" ? resto[0] : null;
  if (cmd === "scp") {
    for (const a of [...resto].reverse()) {
      const m = /^([^/\\:]{2,}):/.exec(a);
      if (m !== null) return m[1]!;
    }
  }
  return null;
}
