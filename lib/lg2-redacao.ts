/** Remove padrões comuns de dados pessoais antes do armazenamento. */
export function redigirSugestao(texto: string): string {
  return texto
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, "[documento]")
    .replace(/(?<!\d)(?:\+55\s*)?(?:\(\d{2}\)\s*|\d{2}[\s-]+)?\d{4,5}[\s-]+\d{4}(?!\d)/g, "[telefone]")
    .replace(/\d{8,}/g, "[numero]")
    .slice(0, 500);
}
