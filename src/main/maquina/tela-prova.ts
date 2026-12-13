/**
 * A prova da página Computador num Windows de verdade (o workflow "Windows", `-f tela=true`): com
 * `MEU_BOT_FUMACA_TELA=1` a fumaça prepara o "Este Windows" (a máquina Linux que o runner pode ter por SSH), instala
 * a tela nele com o mesmo código do botão, liga, pede o endereço e abre o noVNC pelo forward. É o caminho inteiro do
 * painel no Windows: comando por SSH, scp dos arquivos, forward de porta e a página respondendo em 127.0.0.1.
 */
import type { WslNaFumaca } from "../app/fumaca-core";
import { installTela } from "./hostProbe";
import { telaAcordar, telaUrl } from "./tela";
import { aliasWsl, prepararWsl } from "./wsl";

export async function provaDaTela(): Promise<WslNaFumaca> {
  const t0 = Date.now();
  const log: string[] = [];
  const fim = (ok: boolean, estado: string, erro: string | null): WslNaFumaca => ({ ok, estado: ok ? "pronto" : estado, alias: "tela", erro, log, ms: Date.now() - t0 });
  const host = aliasWsl();
  if (host === null) return fim(false, "sem-suporte", "este app não tem o Este Windows (caps.hostWsl): a prova precisa de uma máquina por SSH");
  try {
    const prep = await prepararWsl();
    log.push(`este Windows: ${prep.ok ? "pronto" : `parou em ${prep.estado}`} em ${Math.round(prep.ms / 1000)} s`);
    if (!prep.ok) return fim(false, "preparo", `o Este Windows não ficou pronto: ${prep.erro ?? prep.estado}`);
    const inst = await installTela(host, (l) => { log.push(`instalar: ${l}`); });
    if (!inst.ok) return fim(false, "instalar", `o instalador da tela saiu com ${inst.codigo ?? "timeout"}: ${log.slice(-3).join(" | ")}`);
    const st = await telaAcordar(host);
    log.push(`acordar: instalada=${String(st.instalada)} rodando=${String(st.rodando)}${st.erro !== null ? ` erro=${st.erro}` : ""}`);
    if (st.erro !== null || !st.rodando) return fim(false, "acordar", st.erro ?? "a tela não ficou no ar depois de ligada");
    const { url, particao } = await telaUrl(host);
    const u = new URL(url);
    log.push(`endereço: ${u.origin}${u.pathname} (partição ${particao})`);
    if (u.hostname !== "127.0.0.1") return fim(false, "endereco", `o endereço da tela não é local: ${u.hostname}`);
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const corpo = await r.text();
    log.push(`noVNC: HTTP ${r.status}, ${corpo.length} bytes${/noVNC/i.test(corpo) ? ", é a página do noVNC" : ""}`);
    if (r.status !== 200 || !/noVNC/i.test(corpo)) return fim(false, "pagina", `a página da tela respondeu ${r.status} e não parece o noVNC`);
    return fim(true, "pronto", null);
  } catch (e) {
    return fim(false, "falhou", e instanceof Error ? e.message : String(e));
  }
}
