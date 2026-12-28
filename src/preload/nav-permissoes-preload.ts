/**
 * Nas páginas do Navegador, `navigator.permissions.query` de microfone, câmera e localização responde "prompt" enquanto a pessoa
 * não escolheu para aquele site. O Electron só sabe dizer sim ou não na consulta, e "ainda não perguntei" saía como
 * "denied": sites que consultam antes de pedir (a voz do claude.ai) desistiam sem o balão aparecer. Responder "sim"
 * não serve: entregaria os nomes dos aparelhos (enumerateDevices) a qualquer site. Registrado por
 * `session.registerPreloadScript`; quem sabe a escolha é o main (canal "nav:permissao-estado", browser.ts).
 */
import { contextBridge, ipcRenderer } from "electron";

const protocolo = (globalThis as unknown as { location?: { protocol?: string } }).location?.protocol;
if (protocolo === "https:" || protocolo === "http:") {
  const semEscolha = (nome: string): Promise<boolean> => ipcRenderer.invoke("nav:permissao-estado", nome).then((r) => r === "perguntar", () => false);
  try {
    contextBridge.executeInMainWorld({
      // Roda no mundo da página: nada daqui de fora existe lá, só o que vem em args.
      func: (perguntar: (nome: string) => Promise<boolean>) => {
        const proto = (globalThis as unknown as { Permissions?: { prototype: { query: (d: { name?: unknown }) => Promise<{ state: string }> } } }).Permissions?.prototype;
        if (proto === undefined) return;
        const nativa = proto.query;
        proto.query = new Proxy(nativa, {
          apply: async (alvo, este, args) => {
            const st = (await Reflect.apply(alvo, este, args)) as { state: string };
            const nome = (args[0] as { name?: unknown } | undefined)?.name;
            if ((nome === "microphone" || nome === "camera" || nome === "geolocation") && st.state === "denied" && (await perguntar(nome))) Object.defineProperty(st, "state", { value: "prompt", configurable: true });
            return st;
          },
        });
      },
      args: [semEscolha],
    });
  } catch { /* a página fica com a resposta do Electron */ }
}
