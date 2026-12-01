import { beforeEach, describe, expect, it, vi } from "vitest";

const { usuario, rpc } = vi.hoisted(() => ({ usuario: vi.fn(), rpc: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  usuarioDaRequisicao: usuario,
  createClient: async () => ({ rpc }),
}));
import { GET } from "@/app/api/lg2/videos/route";

describe("vídeos da trilha do Empreenda+", () => {
  beforeEach(() => { usuario.mockReset().mockResolvedValue("usuario"); rpc.mockReset(); });

  it("exige login", async () => {
    usuario.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("agrupa por etapa, na ordem que o banco devolve, sem cache", async () => {
    rpc.mockResolvedValue({ data: [
      { modulo: 6, titulo: "Capital de giro", youtube_id: "bbbbbbbbbbb" },
      { modulo: 6, titulo: "Investimento inicial", youtube_id: "aaaaaaaaaaa" },
      { modulo: 1, titulo: "Perfil", youtube_id: "ccccccccccc" },
    ], error: null });
    const r = await GET();
    expect(rpc).toHaveBeenCalledWith("lg2_videos");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(await r.json()).toEqual({ videos: {
      1: [{ id: "ccccccccccc", titulo: "Perfil" }],
      6: [{ id: "bbbbbbbbbbb", titulo: "Capital de giro" }, { id: "aaaaaaaaaaa", titulo: "Investimento inicial" }],
    } });
  });

  it("erro do banco vira 500 sem detalhe", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const r = await GET();
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("boom");
  });
});
