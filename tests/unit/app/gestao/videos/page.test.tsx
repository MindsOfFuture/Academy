import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/gestao/guard", () => ({ exigirMembro: vi.fn(async () => "bolsista") }));
vi.mock("@/app/gestao/videos/actions", () => ({ salvarVideoAction: vi.fn(), moverVideoAction: vi.fn(), removerVideoAction: vi.fn() }));
vi.mock("@/lib/api/gestao/lg2-videos", () => ({
  listarVideosEtapas: async () => [
    { id: "v1", modulo: 6, posicao: 1, titulo: "Investimento inicial", youtubeId: "aaaaaaaaaaa", atualizadoEm: "2026-12-01T15:00:00Z", atualizadoPor: "Laura" },
    { id: "v2", modulo: 6, posicao: 2, titulo: "Capital de giro", youtubeId: "bbbbbbbbbbb", atualizadoEm: "2026-12-01T15:05:00Z", atualizadoPor: "Cris" },
  ],
}));

import VideosEmpreendaPage from "@/app/gestao/videos/page";

describe("aba Vídeos do Empreenda+", () => {
  it("bolsista vê as 10 etapas, inclui, troca, reordena e remove", async () => {
    render(await VideosEmpreendaPage());
    expect(screen.getByRole("heading", { name: "Vídeos do Empreenda+" })).toBeInTheDocument();
    expect(screen.getAllByRole("region")).toHaveLength(10);
    expect(screen.getByText("Incluir vídeo", { selector: "summary *, summary" })).toBeInTheDocument();

    const etapa6 = screen.getByRole("region", { name: /Etapa 6/ });
    expect(within(etapa6).getByText("1. Investimento inicial")).toBeInTheDocument();
    expect(within(etapa6).getAllByText((_, el) => el?.tagName === "P" && /alterado por Laura em 01\/12\/2026,? 12:00/.test(el.textContent ?? ""))).toHaveLength(1);
    expect(within(etapa6).getAllByRole("link", { name: "Ver no YouTube" })[0]).toHaveAttribute("href", "https://youtube.com/shorts/aaaaaaaaaaa");
    // O primeiro só desce, o último só sobe.
    expect(within(etapa6).getByRole("button", { name: "Descer Investimento inicial" })).toBeInTheDocument();
    expect(within(etapa6).queryByRole("button", { name: "Subir Investimento inicial" })).not.toBeInTheDocument();
    expect(within(etapa6).getByRole("button", { name: "Subir Capital de giro" })).toBeInTheDocument();
    expect(within(etapa6).getAllByRole("button", { name: "Remover" })).toHaveLength(2);

    const etapa1 = screen.getByRole("region", { name: /Etapa 1 ·/ });
    expect(within(etapa1).getByText(/Nenhum vídeo/)).toBeInTheDocument();
  });
});
