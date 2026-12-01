import { beforeEach, describe, expect, it, vi } from "vitest";

const { membro, salvar, mover, remover } = vi.hoisted(() => ({ membro: vi.fn(), salvar: vi.fn(), mover: vi.fn(), remover: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/api/gestao/auth", () => ({ ensureGestaoMember: membro }));
vi.mock("@/lib/api/gestao/lg2-videos", () => ({ salvarVideoEtapa: salvar, moverVideoEtapa: mover, removerVideoEtapa: remover }));

import { moverVideoAction, removerVideoAction, salvarVideoAction } from "@/app/gestao/videos/actions";

const ID = "11111111-2222-4333-8444-555555555555";
const form = (campos: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(campos)) f.set(k, v); return f; };

describe("ações dos vídeos do Empreenda+", () => {
  beforeEach(() => { membro.mockReset().mockResolvedValue("bolsista"); salvar.mockReset(); mover.mockReset(); remover.mockReset(); });

  it("bolsista inclui a partir do link do Shorts", async () => {
    const r = await salvarVideoAction(null, form({ modulo: "6", titulo: " Capital de giro ", link: "https://youtube.com/shorts/8bS-fC-D7O8?si=abc" }));
    expect(r.ok).toBe(true);
    expect(salvar).toHaveBeenCalledWith(null, 6, "Capital de giro", "8bS-fC-D7O8");
  });

  it("troca o vídeo existente pelo id", async () => {
    await salvarVideoAction(null, form({ id: ID, modulo: "6", titulo: "Capital de giro", link: "https://youtu.be/dQw4w9WgXcQ" }));
    expect(salvar).toHaveBeenCalledWith(ID, 6, "Capital de giro", "dQw4w9WgXcQ");
  });

  it("recusa etapa, título, link ou id inválidos sem chamar o banco", async () => {
    for (const campos of [
      { modulo: "11", titulo: "Ok título", link: "dQw4w9WgXcQ" },
      { modulo: "1", titulo: "x", link: "dQw4w9WgXcQ" },
      { modulo: "1", titulo: "Ok título", link: "https://vimeo.com/123" },
      { id: "nao-e-uuid", modulo: "1", titulo: "Ok título", link: "dQw4w9WgXcQ" },
    ] as Record<string, string>[]) expect((await salvarVideoAction(null, form(campos))).ok).toBe(false);
    expect(salvar).not.toHaveBeenCalled();
  });

  it("quem não é da equipe não salva, não move e não remove", async () => {
    membro.mockRejectedValue(new Error("Acesso negado."));
    expect((await salvarVideoAction(null, form({ modulo: "1", titulo: "Ok título", link: "dQw4w9WgXcQ" }))).ok).toBe(false);
    expect((await moverVideoAction(null, form({ id: ID, direcao: "subir" }))).ok).toBe(false);
    expect((await removerVideoAction(null, form({ id: ID }))).ok).toBe(false);
    expect(salvar).not.toHaveBeenCalled(); expect(mover).not.toHaveBeenCalled(); expect(remover).not.toHaveBeenCalled();
  });

  it("move e remove pelo id", async () => {
    await moverVideoAction(null, form({ id: ID, direcao: "subir" }));
    await moverVideoAction(null, form({ id: ID, direcao: "descer" }));
    expect(mover.mock.calls).toEqual([[ID, true], [ID, false]]);
    expect((await removerVideoAction(null, form({ id: ID }))).ok).toBe(true);
    expect(remover).toHaveBeenCalledWith(ID);
  });
});
