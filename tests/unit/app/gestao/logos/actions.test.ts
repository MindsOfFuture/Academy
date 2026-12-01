// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { membro, perms, enviar, salvar } = vi.hoisted(() => ({ membro: vi.fn(), perms: vi.fn(), enviar: vi.fn(), salvar: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/api/gestao/auth", () => ({ ensureGestaoMember: membro }));
vi.mock("@/lib/api/gestao/permissoes", () => ({
  minhasPermissoes: perms,
  pode: (p: string, m: string[], x: string) => p === "coordenacao" || (p === "bolsista" && m.includes(x)),
}));
vi.mock("@/lib/api/gestao/marca", async (original) => ({
  ...(await original<typeof import("@/lib/api/gestao/marca")>()),
  enviarImagem: enviar, salvarImagem: salvar,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { trocarLogoAction } from "@/app/gestao/logos/actions";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const arquivo = (bytes: Uint8Array, nome = "logo.png", tipo = "image/png") => new File([bytes], nome, { type: tipo });
const form = (campos: Record<string, string | File>) => { const f = new FormData(); for (const [k, v] of Object.entries(campos)) f.set(k, v); return f; };
const URL_NOVA = "https://x.supabase.co/storage/v1/object/public/site-media/marca/11111111-2222-4333-8444-555555555555.png";

describe("troca de logo", () => {
  beforeEach(() => {
    membro.mockReset().mockResolvedValue("bolsista"); perms.mockReset().mockResolvedValue(["marca"]);
    enviar.mockReset().mockResolvedValue(URL_NOVA); salvar.mockReset();
  });

  it("envia o PNG e guarda o endereço, conferindo a logo que a pessoa viu", async () => {
    const r = await trocarLogoAction(null, form({ chave: "empreenda_logo", esperado: "antiga", arquivo: arquivo(PNG) }));
    expect(r.ok).toBe(true);
    expect(enviar).toHaveBeenCalledWith(expect.any(Uint8Array), "image/png");
    expect(salvar).toHaveBeenCalledWith("empreenda_logo", URL_NOVA, "antiga");
  });

  it("recusa arquivo que não é imagem (mesmo com nome .png), grande demais ou lugar inventado", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.7 conteúdo");
    expect((await trocarLogoAction(null, form({ chave: "empreenda_logo", arquivo: arquivo(pdf) }))).mensagem).toMatch(/não é uma imagem/);
    expect((await trocarLogoAction(null, form({ chave: "empreenda_logo", arquivo: arquivo(new Uint8Array(2 * 1024 * 1024 + 1)) }))).mensagem).toMatch(/2 MB/);
    expect((await trocarLogoAction(null, form({ chave: "home_banner", arquivo: arquivo(PNG) }))).ok).toBe(false);
    expect((await trocarLogoAction(null, form({ chave: "empreenda_logo" }))).mensagem).toMatch(/Escolha o arquivo/);
    expect(enviar).not.toHaveBeenCalled();
  });

  it("voltar ao padrão não envia arquivo", async () => {
    await trocarLogoAction(null, form({ chave: "empreenda_logo", acao: "padrao", esperado: URL_NOVA }));
    expect(salvar).toHaveBeenCalledWith("empreenda_logo", null, URL_NOVA);
    expect(enviar).not.toHaveBeenCalled();
  });

  it("quem só tem a permissão de vídeos não troca logo", async () => {
    perms.mockResolvedValue(["videos"]);
    expect((await trocarLogoAction(null, form({ chave: "empreenda_logo", arquivo: arquivo(PNG) }))).mensagem).toMatch(/permissão de logos/);
    expect(enviar).not.toHaveBeenCalled();
  });
});
