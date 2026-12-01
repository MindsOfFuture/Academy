const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valor do histórico como a pessoa lê: id vira nome; id sem nome conhecido nunca aparece cru. */
export function valorHistorico(valor: unknown, nomes: Map<string, string>): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  if (typeof valor === "string" && nomes.has(valor)) return nomes.get(valor)!;
  if (typeof valor === "string" && UUID.test(valor)) return "uma pessoa que saiu da equipe";
  return String(valor);
}

/** Uma mudança do histórico em uma linha; a foto de comprovação não mostra o caminho do arquivo. */
export function mudancaHistorico(campo: string, rotulo: string, antes: string, depois: string): string {
  if (campo === "foto_comprovacao") return depois === "—" ? "removeu a foto de comprovação" : "enviou a foto de comprovação";
  return `${rotulo}: ${antes} → ${depois}`;
}
