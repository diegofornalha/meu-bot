// Acesso pela web, a parte pura da página: nomes, datas, ordem e o que a conversa aberta mostra. Testada em Node.

/** "Safari no iPhone": é o que o computador mostra ao perguntar se pode. */
export function nomeDoNavegador(ua) {
  const onde = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Macintosh/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : null;
  const qual = /Edg(e|A|iOS)?\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /OPR\//.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Navegador";
  return onde === null ? qual : `${qual} no ${onde}`;
}

/** "agora há pouco", "há 12 min", "hoje, 14:02" ou "28/12, 09:30". */
export function quando(em, agora = Date.now()) {
  const t = typeof em === "number" ? em : Date.parse(em ?? "");
  if (Number.isNaN(t)) return "";
  const min = Math.floor((agora - t) / 60_000), d = new Date(t), hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  return d.toDateString() === new Date(agora).toDateString() ? `hoje, ${hora}` : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${hora}`;
}

/** Cada escolha possível: um app num computador. O nome do app só entra quando o computador tem mais de um. */
export function escolhas(computadores) {
  return computadores.flatMap((c) => c.apps.map((a) => ({ device: c.device, app: a.app, nome: c.nome, detalhe: c.apps.length > 1 ? a.app : null, noAr: a.noAr, vistoEm: a.vistoEm })))
    .sort((a, b) => Number(b.noAr) - Number(a.noAr) || (b.vistoEm ?? 0) - (a.vistoEm ?? 0));
}
export const lugarDe = (e) => `${e.device}:${e.app}`;
export const nomeDaMaquina = (m) => (m === "local" ? "Este computador" : m);
export const porData = (conversas) => [...conversas].sort((a, b) => Date.parse(b.atualizadaEm) - Date.parse(a.atualizadaEm));
export const codigoLegivel = (c) => `${c.slice(0, 3)} ${c.slice(3)}`;

/** O endereço de uma conversa: `/remoto/<id do .jsonl>`. Sem .jsonl ainda (ou com app antigo), vale o id da conversa. */
export const enderecoDe = (c) => `/remoto/${encodeURIComponent(c.sessao ?? c.id)}`;
export const doEndereco = (caminho) => /^\/remoto\/([\w-]{1,100})\/?$/.exec(caminho)?.[1] ?? null;
export const acharConversa = (conversas, id) => conversas.find((c) => c.sessao === id || c.id === id || c.sessoesAntigas?.includes(id)) ?? null;

/** Quanto esperar para ligar de novo: dobra até 30 s. */
export const esperaMs = (tentativa) => Math.min(30_000, 1500 * 2 ** Math.min(tentativa, 5));

/** A conversa aberta: o que veio do computador, o que está chegando agora e os avisos deste turno. */
export const conversaAberta = (id) => ({ id, sessao: null, titulo: "", mensagens: [], total: 0, ocupada: false, vivo: null, avisos: [], acabou: false });
export function comLeitura(c, lida) {
  // O computador avisa que a resposta acabou um instante antes de soltar a conversa: o aviso vale mais que a leitura.
  const ocupada = lida.ocupada && !c.acabou;
  return { ...c, sessao: lida.sessao ?? c.sessao, titulo: lida.titulo, mensagens: lida.ultimas, total: lida.mensagens, ocupada, vivo: ocupada ? c.vivo : null };
}
/** Um sinal ao vivo. `reler` = a mensagem não saiu desta página, ou o turno acabou: vale pedir a conversa de novo. */
export function comSinal(c, s, minha) {
  if (s.conversa !== c.id) return { c, reler: false };
  switch (s.s) {
    case "inicio": return { c: { ...c, ocupada: true, acabou: false, vivo: "", avisos: [] }, reler: !minha };
    case "texto": return { c: { ...c, ocupada: true, vivo: (c.vivo ?? "") + s.texto }, reler: false };
    case "aviso": return { c: { ...c, avisos: [...c.avisos, { ruim: false, texto: s.texto }] }, reler: false };
    case "erro": return { c: { ...c, ocupada: false, acabou: true, avisos: [...c.avisos, { ruim: true, texto: s.texto }] }, reler: true };
    case "fim": return { c: { ...c, ocupada: false, acabou: true, avisos: s.motivo === "cancelled" ? [...c.avisos, { ruim: false, texto: "Resposta interrompida." }] : c.avisos }, reler: true };
    default: return { c, reler: false };
  }
}
