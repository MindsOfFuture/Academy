import type { LinhaTreinamento } from "./treinamentos";
export function agregarTreinamentos(linhas: LinhaTreinamento[]) {
  const pessoas = new Map<
    string,
    { nome: string; email: string; abertos: number; concluidos: number; ultimo: string | null }
  >();
  for (const l of linhas) {
    const p = pessoas.get(l.email) ?? { nome: l.nome, email: l.email, abertos: 0, concluidos: 0, ultimo: null };
    if (l.abertoEm) p.abertos++;
    if (l.concluidoEm) p.concluidos++;
    if (l.ultimoAcessoEm && (!p.ultimo || l.ultimoAcessoEm > p.ultimo)) p.ultimo = l.ultimoAcessoEm;
    pessoas.set(l.email, p);
  }
  return [...pessoas.values()].sort((a, b) => b.abertos - a.abertos || a.nome.localeCompare(b.nome, "pt-BR"));
}
