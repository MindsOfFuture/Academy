/**
 * Catálogo das permissões extras da gestão (sem dependência de servidor: a tela
 * de equipe usa no navegador). Para criar uma nova: acrescente aqui e no `check`
 * de `gestao.permissao_membro` (migration nova), e confira com `public.gestao_pode`.
 */
export const PERMISSOES = {
  videos: { rotulo: "Vídeos do site", descricao: "Trocar os vídeos das aulas, do Empreenda+ e dos treinamentos" },
  marca: { rotulo: "Logos do site", descricao: "Trocar a logo do Empreenda+ (a bolinha do Minds continua junto)" },
} as const;
export type Permissao = keyof typeof PERMISSOES;
export const LISTA_PERMISSOES = Object.keys(PERMISSOES) as Permissao[];

export function ehPermissao(valor: unknown): valor is Permissao {
  return typeof valor === "string" && Object.prototype.hasOwnProperty.call(PERMISSOES, valor);
}
