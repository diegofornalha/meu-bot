/**
 * Atalhos na área de trabalho, a parte pura: o nome do arquivo por plataforma, a marca que diz "este atalho é nosso"
 * e o contêiner .ico do Windows. Testável com node --test.
 */

/** A marca de um atalho criado pelo app: só o que a tem é substituído ou removido. */
export const MARCA_DO_ATALHO = "meu-bot-shortcut-v1";

/** O arquivo na mesa: um applet no macOS ("agente-box.app"), um atalho no Windows ("agente-box.lnk"). */
export const arquivoDoAtalho = (nome: string, plataforma: string): string => `${nome}.${plataforma === "win32" ? "lnk" : "app"}`;

/** A descrição gravada no .lnk do Windows: é por ela que o app reconhece o atalho como dele. */
export const descricaoDoAtalho = (nome: string): string => `${MARCA_DO_ATALHO} ${nome}`;

/** O arquivo de marca (macOS: dentro do applet; Windows: ao lado do ícone). Linha 1: marca e nome; linha 2: o emoji. */
export const textoDaMarca = (nome: string, emoji: string): string => `${descricaoDoAtalho(nome)}\n${emoji}\n`;
export function lerMarca(texto: string, nome: string): { ok: boolean; emoji: string | null } {
  const [primeira, segunda] = texto.split("\n");
  return { ok: primeira?.trim() === descricaoDoAtalho(nome), emoji: segunda?.trim() || null };
}

/** Nome de arquivo seguro para o ícone e a marca de um atalho ("aliviar agente-box" tem espaço). */
export const arquivoSeguro = (nome: string): string => nome.replace(/[^A-Za-z0-9._-]/g, "_");

/**
 * O arquivo do ícone de um atalho do Windows: `<nome>-<carimbo>.ico`, com o carimbo em base 36 (um arquivo novo a cada
 * criação: o Explorador guarda o ícone pelo caminho).
 */
export const arquivoDoIcone = (nome: string, carimbo: number): string => `${arquivoSeguro(nome)}-${Math.trunc(carimbo).toString(36)}.ico`;
/**
 * Este arquivo é um ícone do atalho `nome`? Casa o formato inteiro, não só o começo: nome de máquina costuma ter
 * hífen, e pelo prefixo o atalho "agente" levaria junto os ícones de "agente-box".
 */
export function ehIconeDoAtalho(arquivo: string, nome: string): boolean {
  const base = `${arquivoSeguro(nome)}-`;
  return arquivo.startsWith(base) && /^[0-9a-z]+\.ico$/.test(arquivo.slice(base.length));
}

/** Os tamanhos do ícone do Windows: do menu (16) ao ícone grande da Área de Trabalho (256). */
export const TAMANHOS_DO_ICO = [16, 24, 32, 48, 64, 256] as const;

/**
 * Um .ico com as imagens PNG dentro (o Windows lê PNG no .ico desde o Vista): cabeçalho de 6 bytes, uma entrada de
 * 16 bytes por imagem e os PNG em seguida. Largura e altura 256 são gravadas como 0, como o formato pede.
 */
export function pngsParaIco(imagens: readonly { px: number; png: Uint8Array }[]): Buffer {
  if (imagens.length === 0) throw new Error("um .ico precisa de pelo menos uma imagem");
  for (const i of imagens) if (!Number.isInteger(i.px) || i.px < 1 || i.px > 256) throw new Error(`tamanho de ícone inválido: ${i.px}`);
  const cabecalho = Buffer.alloc(6 + 16 * imagens.length);
  cabecalho.writeUInt16LE(0, 0); cabecalho.writeUInt16LE(1, 2); cabecalho.writeUInt16LE(imagens.length, 4);
  let posicao = cabecalho.length;
  imagens.forEach((img, n) => {
    const e = 6 + 16 * n;
    cabecalho.writeUInt8(img.px === 256 ? 0 : img.px, e); cabecalho.writeUInt8(img.px === 256 ? 0 : img.px, e + 1);
    cabecalho.writeUInt8(0, e + 2); cabecalho.writeUInt8(0, e + 3);
    cabecalho.writeUInt16LE(1, e + 4); cabecalho.writeUInt16LE(32, e + 6);
    cabecalho.writeUInt32LE(img.png.length, e + 8); cabecalho.writeUInt32LE(posicao, e + 12);
    posicao += img.png.length;
  });
  return Buffer.concat([cabecalho, ...imagens.map((i) => Buffer.from(i.png))]);
}

/** Quantas imagens um .ico diz ter, ou null se o cabeçalho não é de .ico (a prova do Windows confere o arquivo gravado). */
export function imagensDoIco(dados: Uint8Array): number | null {
  if (dados.length < 6) return null;
  const b = Buffer.from(dados.buffer, dados.byteOffset, dados.byteLength);
  if (b.readUInt16LE(0) !== 0 || b.readUInt16LE(2) !== 1) return null;
  const n = b.readUInt16LE(4);
  return n > 0 && dados.length >= 6 + 16 * n ? n : null;
}

/** A maior imagem (PNG) de um .ico gravado por `pngsParaIco`, para conferir o desenho; null se o arquivo não é um .ico. */
export function maiorPngDoIco(dados: Uint8Array): Buffer | null {
  const n = imagensDoIco(dados);
  if (n === null) return null;
  const b = Buffer.from(dados.buffer, dados.byteOffset, dados.byteLength);
  let melhor: { tam: number; pos: number } | null = null;
  for (let i = 0; i < n; i++) {
    const e = 6 + 16 * i;
    const tam = b.readUInt32LE(e + 8), pos = b.readUInt32LE(e + 12);
    if (pos + tam <= b.length && (melhor === null || tam > melhor.tam)) melhor = { tam, pos };
  }
  return melhor === null ? null : Buffer.from(b.subarray(melhor.pos, melhor.pos + melhor.tam));
}
