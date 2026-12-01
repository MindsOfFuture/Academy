import { beforeEach, describe, expect, it, vi } from "vitest";

const { usuario, rpc } = vi.hoisted(() => ({ usuario: vi.fn(), rpc: vi.fn() }));
vi.mock("server-only", () => ({}));
const { status } = vi.hoisted(() => ({ status: vi.fn() }));
vi.mock("@/lib/youtube-status", () => ({ statusDosVideos: status }));
vi.mock("@/lib/supabase/server", () => ({
  usuarioDaRequisicao: usuario,
  createClient: async () => ({ rpc }),
}));
import { GET } from "@/app/api/lg2/videos/route";

describe("vídeos da trilha do Empreenda+", () => {
  beforeEach(() => { usuario.mockReset().mockResolvedValue("usuario"); rpc.mockReset(); status.mockReset().mockResolvedValue(new Map()); });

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

  it("esconde da trilha vídeo que não abre mais no YouTube, e a etapa que ficou vazia", async () => {
    rpc.mockResolvedValue({ data: [
      { modulo: 2, titulo: "Apagado", youtube_id: "ddddddddddd" },
      { modulo: 6, titulo: "Ok", youtube_id: "aaaaaaaaaaa" },
      { modulo: 6, titulo: "Sem resposta", youtube_id: "bbbbbbbbbbb" },
    ], error: null });
    status.mockResolvedValue(new Map([["ddddddddddd", "indisponivel"], ["aaaaaaaaaaa", "ok"], ["bbbbbbbbbbb", "desconhecido"]]));
    expect(await (await GET()).json()).toEqual({ videos: { 6: [{ id: "aaaaaaaaaaa", titulo: "Ok" }, { id: "bbbbbbbbbbb", titulo: "Sem resposta" }] } });
  });

  it("erro do banco vira 500 sem detalhe", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const r = await GET();
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("boom");
  });
});
