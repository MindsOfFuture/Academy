import { beforeEach, describe, expect, it, vi } from "vitest";

const { usuario, inserir } = vi.hoisted(() => ({ usuario: vi.fn(), inserir: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  usuarioDaRequisicao: usuario,
  createClient: async () => ({ from: () => ({ insert: inserir }) }),
}));
import { POST } from "@/app/api/lg2/sugestao/route";

const pedido = (corpo: unknown) => new Request("http://localhost/api/lg2/sugestao", { method: "POST", body: JSON.stringify(corpo) });
describe("sugestões", () => {
  beforeEach(() => { usuario.mockReset().mockResolvedValue("usuario"); inserir.mockReset().mockResolvedValue({ error: null }); });
  it("exige autenticação", async () => { usuario.mockResolvedValue(null); expect((await POST(pedido({}))).status).toBe(401); });
  it("valida e redige antes de inserir", async () => {
    expect((await POST(pedido({ modulo: 0, texto: "x" }))).status).toBe(400);
    expect((await POST(pedido({ modulo: 1, texto: " contato a@exemplo.com " }))).status).toBe(200);
    expect(inserir).toHaveBeenCalledWith({ user_id: "usuario", modulo: 1, texto: "contato [email]" });
  });
  it("recusa duplicação diária", async () => {
    inserir.mockResolvedValue({ error: { code: "23505" } });
    expect((await POST(pedido({ modulo: 1, texto: "x" }))).status).toBe(429);
  });
});
