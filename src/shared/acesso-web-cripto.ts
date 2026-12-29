/**
 * "Acesso pela web": a conversa cifrada entre o navegador e o app. O servidor no meio (conta-api/src/remoto/sala.ts) só
 * repassa. WebCrypto puro e nenhum import: o mesmo código serve ao app (Node) e à página do celular.
 *
 * O aperto de mão, em três pacotes, a cada conexão:
 *  1. navegador → `h1.`: só o resumo (SHA-256) do que ele vai mostrar no terceiro. Prende a chave dele antes de ver a outra.
 *  2. computador → `h2.`: a chave fixa dele, uma chave só desta conexão e um número sorteado.
 *  3. navegador → `h3.`: a chave fixa dele, a desta conexão e o número sorteado.
 * O código de 6 números sai do resumo dos três. Quem estiver no meio precisa se prender no passo 1 ou 2 sem conhecer o
 * sorteio do outro lado, então acerta o mesmo código nas duas telas uma vez em um milhão por tentativa. Isto só vale com
 * poucas tentativas, e quem usa estas funções é que limita: no computador, `TetoDeApertos` (acesso-web-core.ts); na
 * página, um código por toque da pessoa, sem tentar de novo sozinha enquanto o navegador não foi aprovado.
 * As chaves da conversa juntam três trocas ECDH P-256: a desta conexão (o que passou não se abre depois) e as duas
 * fixas (cada lado prova que é quem diz). Cada direção tem a sua chave AES-GCM e conta os pacotes: repetido, fora de
 * ordem, faltando ou mexido não abre, e a conexão cai.
 */
type Bytes = Uint8Array<ArrayBuffer>;
/** Os tipos do WebCrypto têm nome só no DOM; aqui saem da própria função, para valer também no app. */
type Chave = Awaited<ReturnType<typeof crypto.subtle.importKey>>;
interface Par { publicKey: Chave; privateKey: Chave }
interface Jwk { kty: string; crv: string; x: string; y: string; d: string }
export interface Identidade { par: Par; publica: string }
export interface Sessao { cifrar(texto: string): Promise<string[]>; decifrar(pacote: string): Promise<string | null> }

/** Cada pedaço cifrado, em bytes: com o base64 e o envelope da sala, cabe no pacote de 64 mil caracteres. */
export const PEDACO = 40_000;
/** Uma mensagem inteira, em bytes, depois de juntar os pedaços. */
export const MENSAGEM_MAX = 2_000_000;
const CURVA = { name: "ECDH", namedCurve: "P-256" } as const;
const enc = new TextEncoder(), dec = new TextDecoder("utf-8", { fatal: true });

export function paraB64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function deB64(s: string): Bytes {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("base64 fora do formato");
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/")), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function juntar(...partes: Uint8Array[]): Bytes {
  const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) { out.set(p, i); i += p.length; }
  return out;
}
const resumo = async (b: Bytes): Promise<Bytes> => new Uint8Array(await crypto.subtle.digest("SHA-256", b));
const iguais = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.reduce((d, x, i) => d | (x ^ b[i]!), 0) === 0;

/** Um par novo. `exportavel` só para a chave fixa do computador, que o app guarda cifrada pelo sistema. */
export async function novaIdentidade(exportavel = false): Promise<Identidade> {
  return identidadeDe(await crypto.subtle.generateKey(CURVA, exportavel, ["deriveBits"]) as Par);
}
export async function identidadeDe(par: Par): Promise<Identidade> {
  return { par, publica: paraB64(new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey))) };
}
/** A chave fixa do computador, para guardar e ler de volta (JWK em JSON). Quem chama cifra o texto. */
export const exportarIdentidade = async (i: Identidade): Promise<string> => JSON.stringify(await crypto.subtle.exportKey("jwk", i.par.privateKey));
export async function importarIdentidade(texto: string): Promise<Identidade> {
  const j = JSON.parse(texto) as Jwk;
  const publica = { kty: j.kty, crv: j.crv, x: j.x, y: j.y };
  return identidadeDe({
    privateKey: await crypto.subtle.importKey("jwk", { ...publica, d: j.d }, CURVA, false, ["deriveBits"]),
    publicKey: await crypto.subtle.importKey("jwk", publica, CURVA, true, []),
  });
}
/** Chave pública: 65 bytes (ponto sem compressão). O importKey recusa um ponto fora da curva. */
const PUBLICA_RE = /^B[A-Za-z0-9_-]{86}$/;
export const publicaValida = (s: unknown): s is string => typeof s === "string" && PUBLICA_RE.test(s);
async function dh(minha: Chave, deles: string): Promise<Bytes> {
  const k = await crypto.subtle.importKey("raw", deB64(deles), CURVA, false, []);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: k }, minha, 256));
}

/** O que cada lado mostra: a chave fixa, a desta conexão e o sorteio. */
interface Mostra { fixa: string; vez: string; sorteio: string }
const SORTEIO_RE = /^[A-Za-z0-9_-]{43}$/;
function lerMostra(pacote: string, prefixo: string): Mostra {
  if (!pacote.startsWith(prefixo) || pacote.length > 1024) throw new Error("aperto de mão fora de ordem");
  const j = JSON.parse(dec.decode(deB64(pacote.slice(prefixo.length)))) as Partial<Mostra> | null;
  if (j === null || typeof j !== "object" || !publicaValida(j.fixa) || !publicaValida(j.vez) || typeof j.sorteio !== "string" || !SORTEIO_RE.test(j.sorteio)) throw new Error("aperto de mão fora do formato");
  return { fixa: j.fixa, vez: j.vez, sorteio: j.sorteio };
}
const texto = (m: Mostra): Bytes => enc.encode(JSON.stringify({ fixa: m.fixa, vez: m.vez, sorteio: m.sorteio }));
async function minhaMostra(eu: Identidade): Promise<{ vez: Par; mostra: Mostra }> {
  const vez = await novaIdentidade(), sorteio = crypto.getRandomValues(new Uint8Array(32));
  return { vez: vez.par, mostra: { fixa: eu.publica, vez: vez.publica, sorteio: paraB64(sorteio) } };
}
const compromisso = (m: Mostra): Promise<Bytes> => resumo(juntar(enc.encode("meu-bot acesso-web compromisso\0"), texto(m)));

/** O resumo dos três pacotes mais o `lugar` (computador e app): o mesmo aperto de mão não serve em outra sala. */
const transcrito = async (lugar: string, prometido: Bytes, pc: Mostra, nav: Mostra): Promise<Bytes> =>
  resumo(juntar(enc.encode(`meu-bot acesso-web v1\0${lugar}\0`), prometido, await resumo(texto(pc)), await resumo(texto(nav))));
/** Os 6 números que as duas telas mostram. */
async function codigoDe(t: Bytes): Promise<string> {
  const r = await resumo(juntar(enc.encode("codigo\0"), t));
  return String(new DataView(r.buffer).getUint32(0) % 1_000_000).padStart(6, "0");
}
async function sessaoDe(t: Bytes, segredos: Bytes, souNavegador: boolean): Promise<Sessao> {
  const base = await crypto.subtle.importKey("raw", segredos, "HKDF", false, ["deriveKey"]);
  const chave = (sentido: string, uso: "encrypt" | "decrypt"): Promise<Chave> =>
    crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: t, info: enc.encode(`meu-bot acesso-web ${sentido}`) }, base, { name: "AES-GCM", length: 256 }, false, [uso]);
  const [ida, volta] = souNavegador ? ["navegador-computador", "computador-navegador"] : ["computador-navegador", "navegador-computador"];
  return criarSessao(await chave(ida!, "encrypt"), await chave(volta!, "decrypt"));
}
const contador = (n: number): Bytes => { const iv = new Uint8Array(12); new DataView(iv.buffer).setBigUint64(4, BigInt(n)); return iv; };

function criarSessao(ida: Chave, volta: Chave): Sessao {
  let mandei = 0, recebi = 0, quebrada = false, partes: Uint8Array[] = [], tamanho = 0;
  // Um de cada vez, na ordem em que foram pedidos: os pacotes têm de sair e abrir na ordem do contador.
  let filaIda: Promise<unknown> = Promise.resolve(), filaVolta: Promise<unknown> = Promise.resolve();
  const naFila = <T>(fila: Promise<unknown>, f: () => Promise<T>): Promise<T> => fila.then(f, f);
  return {
    cifrar(mensagem) {
      const r = naFila(filaIda, async () => {
        const b = enc.encode(mensagem), pacotes: string[] = [];
        if (b.length > MENSAGEM_MAX) throw new Error("mensagem grande demais");
        for (let i = 0; i === 0 || i < b.length; i += PEDACO) {
          // O primeiro byte diz se há mais pedaços desta mensagem.
          const claro = juntar(new Uint8Array([i + PEDACO < b.length ? 1 : 0]), b.subarray(i, i + PEDACO));
          pacotes.push(`c.${paraB64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: contador(mandei++) }, ida, claro)))}`);
        }
        return pacotes;
      });
      filaIda = r.catch(() => undefined);
      return r;
    },
    decifrar(pacote) {
      const r = naFila(filaVolta, async () => {
        if (quebrada) throw new Error("sessão encerrada");
        try {
          if (!pacote.startsWith("c.")) throw new Error("pacote fora do formato");
          const claro = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: contador(recebi++) }, volta, deB64(pacote.slice(2))));
          if (claro.length === 0 || claro[0]! > 1) throw new Error("pacote fora do formato");
          partes.push(claro.subarray(1)); tamanho += claro.length - 1;
          if (tamanho > MENSAGEM_MAX) throw new Error("mensagem grande demais");
          if (claro[0] === 1) return null;
          const inteira = juntar(...partes); partes = []; tamanho = 0;
          return dec.decode(inteira);
        } catch (e) { quebrada = true; partes = []; throw e; }
      });
      filaVolta = r.catch(() => undefined);
      return r;
    },
  };
}

export interface Aperto { sessao: Sessao; /** Os 6 números para a pessoa comparar. */ codigo: string; /** A chave fixa do outro lado. */ outro: string }

/** O lado do navegador. `fixada`: a chave do computador guardada quando ele foi aprovado; outra chave é recusada. */
export async function apertoDoNavegador(eu: Identidade, lugar: string, fixada: string | null): Promise<{ h1: string; receber(h2: string): Promise<Aperto & { h3: string }> }> {
  const { vez, mostra } = await minhaMostra(eu), prometido = await compromisso(mostra);
  return {
    h1: `h1.${paraB64(prometido)}`,
    async receber(h2) {
      const pc = lerMostra(h2, "h2.");
      if (fixada !== null && pc.fixa !== fixada) throw new Error("a chave deste computador mudou");
      const t = await transcrito(lugar, prometido, pc, mostra);
      const segredos = juntar(await dh(vez.privateKey, pc.vez), await dh(eu.par.privateKey, pc.vez), await dh(vez.privateKey, pc.fixa));
      return { h3: `h3.${paraB64(texto(mostra))}`, sessao: await sessaoDe(t, segredos, true), codigo: await codigoDe(t), outro: pc.fixa };
    },
  };
}
/** O lado do computador, a partir do primeiro pacote do navegador. */
export async function apertoDoComputador(eu: Identidade, lugar: string, h1: string): Promise<{ h2: string; receber(h3: string): Promise<Aperto> }> {
  if (!/^h1\.[A-Za-z0-9_-]{43}$/.test(h1)) throw new Error("aperto de mão fora do formato");
  const prometido = deB64(h1.slice(3)), { vez, mostra } = await minhaMostra(eu);
  return {
    h2: `h2.${paraB64(texto(mostra))}`,
    async receber(h3) {
      const nav = lerMostra(h3, "h3.");
      if (!iguais(await compromisso(nav), prometido)) throw new Error("o navegador mostrou outra chave");
      const t = await transcrito(lugar, prometido, mostra, nav);
      const segredos = juntar(await dh(vez.privateKey, nav.vez), await dh(vez.privateKey, nav.fixa), await dh(eu.par.privateKey, nav.vez));
      return { sessao: await sessaoDe(t, segredos, false), codigo: await codigoDe(t), outro: nav.fixa };
    },
  };
}
