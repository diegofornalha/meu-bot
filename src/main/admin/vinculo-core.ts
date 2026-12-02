/**
 * Variante: admin. A ligação entre a máquina de uma pessoa do suporte e a conta dela, como fica em cache no pessoas.json
 * (puro, testado). Quem a lê é a página Suporte (por SSH e pela API); quem a usa é a janela Contas, sem SSH nenhum.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ID_CONTA = /^[A-Za-z0-9-]{1,40}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}$/;

/** `maquinaId`: o uuid do maquina.json dela. `contaId` e `email`: a conta que a API achou para a máquina. Cada um pode faltar. */
export interface VinculoDaPessoa { maquinaId: string | null; contaId: string | null; email: string | null }

/** O vínculo lido do disco: campo fora do formato vira null; sem nenhum campo válido, não há vínculo. */
export function parseVinculo(raw: unknown): VinculoDaPessoa | null {
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const v: VinculoDaPessoa = {
    maquinaId: typeof r.maquinaId === "string" && UUID.test(r.maquinaId) ? r.maquinaId : null,
    contaId: typeof r.contaId === "string" && ID_CONTA.test(r.contaId) ? r.contaId : null,
    email: typeof r.email === "string" && EMAIL.test(r.email) ? r.email.toLowerCase() : null,
  };
  return v.maquinaId === null && v.contaId === null && v.email === null ? null : v;
}
/**
 * O que guardar depois de uma leitura: o que foi visto agora vence, e o que não veio (máquina fora do ar, API sem
 * resposta) mantém o que se sabia. Conta diferente da guardada leva o e-mail junto: o e-mail antigo não fica na nova.
 */
export function juntarVinculo(antes: VinculoDaPessoa | null, visto: VinculoDaPessoa): VinculoDaPessoa | null {
  const v = parseVinculo(visto);
  if (v === null) return antes;
  const mudouDeConta = v.contaId !== null && antes?.contaId != null && v.contaId !== antes.contaId;
  return { maquinaId: v.maquinaId ?? antes?.maquinaId ?? null, contaId: v.contaId ?? antes?.contaId ?? null, email: v.email ?? (mudouDeConta ? null : antes?.email ?? null) };
}
