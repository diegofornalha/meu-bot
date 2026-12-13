/**
 * O nome do computador onde o app roda, para os textos do main que a pessoa lê: "este Mac" no macOS, "este Windows"
 * no Windows. O renderer tem os seus em `src/renderer/lib/plataforma.ts`. Puro: passe a plataforma no teste.
 */
export const esteComputador = (plataforma: string = process.platform): "este Mac" | "este Windows" => (plataforma === "win32" ? "este Windows" : "este Mac");
export const nesteComputador = (plataforma: string = process.platform): string => `n${esteComputador(plataforma)}`;
export const desteComputador = (plataforma: string = process.platform): string => `d${esteComputador(plataforma)}`;
