/**
 * Os menus nativos do app (o da aba da conversa, o do WhatsApp, o dos grupos) não estão no DOM: o controle externo não
 * os via nem escolhia nada neles. Aqui o molde do menu vira uma lista plana com o caminho de cada item. Puro, testado.
 */
export interface ItemDoMolde { label?: string; enabled?: boolean; type?: string; submenu?: unknown; click?: unknown }
export interface ItemPlano { rotulo: string; habilitado: boolean; clicar: (() => void) | null }

/** "Exportar › Markdown (.md)": o caminho pelos submenus; separador não entra; item sem `click` (título) não se escolhe. */
export function achatar(molde: readonly ItemDoMolde[], prefixo = ""): ItemPlano[] {
  const out: ItemPlano[] = [];
  for (const i of molde) {
    if (i.type === "separator" || typeof i.label !== "string") continue;
    const rotulo = prefixo === "" ? i.label : `${prefixo} › ${i.label}`;
    if (Array.isArray(i.submenu)) { out.push(...achatar(i.submenu as ItemDoMolde[], rotulo)); continue; }
    out.push({ rotulo, habilitado: i.enabled !== false, clicar: typeof i.click === "function" ? () => { (i.click as () => void)(); } : null });
  }
  return out;
}

/** O item pedido: pelo rótulo inteiro, ou pelo fim dele ("Markdown (.md)"), sem diferenciar maiúsculas. */
export function acharItem(itens: readonly ItemPlano[], rotulo: string): ItemPlano {
  const q = rotulo.trim().toLowerCase();
  const i = itens.find((x) => x.rotulo.toLowerCase() === q) ?? itens.find((x) => x.rotulo.toLowerCase().endsWith(`› ${q}`));
  if (i === undefined) throw new Error(`o menu aberto não tem "${rotulo}": ${itens.map((x) => x.rotulo).join("; ")}`);
  if (!i.habilitado || i.clicar === null) throw new Error(`"${i.rotulo}" está desligado neste menu`);
  return i;
}

/**
 * Onde abrir o menu, quando a página pede um lugar (o ⋯ do cartão da conversa, que fica aberto ao lado): o ponto vem em
 * px da página e o menu nativo quer px da janela, que mudam com o zoom. Sem ponto válido, undefined: o menu abre onde
 * o ponteiro está, como no clique direito.
 */
export function pontoDoMenu(bruto: unknown, zoom: number): { x: number; y: number } | undefined {
  const p = bruto as { x?: unknown; y?: unknown } | null | undefined;
  if (typeof p?.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return undefined;
  const z = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return { x: Math.max(0, Math.round(p.x * z)), y: Math.max(0, Math.round(p.y * z)) };
}
