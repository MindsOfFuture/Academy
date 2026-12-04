import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

let papel: "coordenacao" | "bolsista" = "bolsista";
let minhas: string[] = ["videos"];
vi.mock("@/lib/youtube-status", () => ({
  statusDosVideos: async (ids: string[]) => new Map(ids.filter(Boolean).map((i) => [i, i === "bbbbbbbbbbb" ? "indisponivel" : "ok"])),
}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
vi.mock("@/app/gestao/guard", () => ({ exigirMembro: vi.fn(async () => papel) }));
vi.mock("@/app/gestao/videos/actions", () => ({ salvarVideoAction: vi.fn(), moverVideoAction: vi.fn(), removerVideoAction: vi.fn(), desfazerVideoAction: vi.fn() }));
vi.mock("@/lib/api/gestao/permissoes", () => ({
  minhasPermissoes: async () => minhas,
  pode: (p: string, m: string[], x: string) => p === "coordenacao" || (p === "bolsista" && m.includes(x)),
}));
vi.mock("@/lib/api/gestao/treinamentos", () => ({
  listarTreinamentos: async () => [{ id: "t1", numero: 1, titulo: "Pontualidade", youtubeId: "dQw4w9WgXcQ", aberto: false, concluido: false }],
}));
vi.mock("@/lib/api/gestao/videos", () => ({
  listarVideosEtapas: async () => [
    { id: "v0", modulo: 0, posicao: 1, titulo: "Abertura", youtubeId: "Lyl1Rq1OZsY", atualizadoEm: "2026-12-04T21:00:00Z", atualizadoPor: "Equipe" },
    { id: "v1", modulo: 6, posicao: 1, titulo: "Investimento inicial", youtubeId: "aaaaaaaaaaa", atualizadoEm: "2026-12-01T15:00:00Z", atualizadoPor: "Laura" },
    { id: "v2", modulo: 6, posicao: 2, titulo: "Capital de giro", youtubeId: "bbbbbbbbbbb", atualizadoEm: "2026-12-01T15:05:00Z", atualizadoPor: "Cris" },
  ],
  listarAulasVideo: async () => [
    { id: "a1", curso: "Python", cursoStatus: "active", modulo: "Primeiros passos", moduloOrdem: 1, ordem: 1, titulo: "Instalação", link: "https://www.youtube.com/watch?v=python-install", youtubeId: null },
    { id: "a2", curso: "Python", cursoStatus: "active", modulo: "Primeiros passos", moduloOrdem: 1, ordem: 2, titulo: "Olá mundo", link: "https://youtu.be/ccccccccccc", youtubeId: "ccccccccccc" },
  ],
  historicoVideos: async () => [
    { id: "h1", tipo: "aula", local: "Cursos › Python › Primeiros passos", acao: "trocou", tituloAntes: "Olá", linkAntes: "https://youtu.be/ddddddddddd", tituloDepois: "Olá mundo", linkDepois: "https://youtu.be/ccccccccccc", autor: "Laura", em: "2026-12-01T15:10:00Z", podeDesfazer: true },
  ],
}));

import VideosPage from "@/app/gestao/videos/page";

describe("aba Vídeos do site", () => {
  beforeEach(() => { papel = "bolsista"; minhas = ["videos"]; });

  it("bolsista sem a permissão de vídeos recebe 404", async () => {
    minhas = [];
    await expect(VideosPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("mostra cada vídeo com o lugar dele e avisa aula sem vídeo", async () => {
    render(await VideosPage());
    expect(screen.getByRole("heading", { level: 1, name: "Vídeos do site" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Aulas dos cursos (2)" })).toHaveAttribute("href", "#aulas");

    const etapa6 = screen.getByRole("region", { name: /Etapa 6/ });
    expect(within(etapa6).getByText("1. Investimento inicial")).toBeInTheDocument();
    expect(within(etapa6).getByRole("button", { name: "Descer Investimento inicial" })).toBeInTheDocument();
    expect(within(etapa6).queryByRole("button", { name: "Subir Investimento inicial" })).not.toBeInTheDocument();
    // O formulário de troca diz onde e qual vídeo está sendo trocado.
    expect(within(etapa6).getAllByText("Empreenda+ › Etapa 6 › Investimento inicial")).toHaveLength(1);

    // A abertura do app vem antes das etapas, com o mesmo trocar/remover.
    const abertura = screen.getByRole("region", { name: /^Abertura/ });
    expect(within(abertura).getByText("1. Abertura")).toBeInTheDocument();
    expect(within(abertura).getAllByText("Empreenda+ › Abertura › Abertura")).toHaveLength(1);
    expect(abertura.compareDocumentPosition(etapa6) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(screen.getByText("1 aula está sem vídeo de verdade.")).toBeInTheDocument();
    expect(screen.getByText(/Link atual não abre vídeo: .*python-install/)).toBeInTheDocument();
    expect(screen.getByText("Cursos › Python › Primeiros passos › Instalação")).toBeInTheDocument();

    // Vídeo que sumiu do YouTube é marcado e somado no aviso do topo (aula sem link + Capital de giro).
    expect(screen.getByRole("status")).toHaveTextContent("2 vídeos não abrem no YouTube agora");
    expect(within(etapa6).getAllByText("Não abre no YouTube").length).toBeGreaterThan(0);

    const historico = screen.getByRole("region", { name: "Últimas mudanças" });
    expect(within(historico).getByText("Laura")).toBeInTheDocument();
    expect(within(historico).getByRole("button", { name: "Desfazer" })).toBeInTheDocument();
  });
});
