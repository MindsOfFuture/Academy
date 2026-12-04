import { beforeEach, describe, expect, it, vi } from "vitest";

const { membro, perms, salvar, mover, remover, aula, desfazer, treino } = vi.hoisted(() => ({
  membro: vi.fn(), perms: vi.fn(), salvar: vi.fn(), mover: vi.fn(), remover: vi.fn(), aula: vi.fn(), desfazer: vi.fn(), treino: vi.fn(),
}));
const { status } = vi.hoisted(() => ({ status: vi.fn() }));
vi.mock("@/lib/youtube-status", () => ({ statusVideo: status }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/api/gestao/auth", () => ({ ensureGestaoMember: membro }));
vi.mock("@/lib/api/gestao/permissoes", () => ({
  minhasPermissoes: perms,
  pode: (papel: string, minhas: string[], p: string) => papel === "coordenacao" || (papel === "bolsista" && minhas.includes(p)),
}));
vi.mock("@/lib/api/gestao/treinamentos", () => ({ salvarTreinamento: treino }));
vi.mock("@/lib/api/gestao/videos", () => ({
  salvarVideoEtapa: salvar, moverVideoEtapa: mover, removerVideoEtapa: remover, trocarVideoAula: aula, desfazerAlteracao: desfazer,
}));

import { desfazerVideoAction, moverVideoAction, removerVideoAction, salvarVideoAction } from "@/app/gestao/videos/actions";

const ID = "11111111-2222-4333-8444-555555555555";
const form = (campos: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(campos)) f.set(k, v); return f; };

describe("ações dos vídeos do site", () => {
  beforeEach(() => {
    membro.mockReset().mockResolvedValue("bolsista"); perms.mockReset().mockResolvedValue(["videos"]);
    for (const f of [salvar, mover, remover, aula, desfazer, treino]) f.mockReset();
    status.mockReset().mockResolvedValue("ok");
  });

  it("Empreenda+: inclui pelo link do Shorts e troca pelo id", async () => {
    expect((await salvarVideoAction(null, form({ tipo: "empreenda", modulo: "6", titulo: " Capital de giro ", link: "https://youtube.com/shorts/8bS-fC-D7O8?si=abc" }))).ok).toBe(true);
    await salvarVideoAction(null, form({ tipo: "empreenda", id: ID, modulo: "6", titulo: "Capital de giro", link: "https://youtu.be/dQw4w9WgXcQ" }));
    expect(salvar.mock.calls).toEqual([[null, 6, "Capital de giro", "8bS-fC-D7O8", null], [ID, 6, "Capital de giro", "dQw4w9WgXcQ", null]]);
  });

  it("Empreenda+: a abertura do app é o lugar 0; sem escolher o lugar não vira abertura", async () => {
    const r = await salvarVideoAction(null, form({ tipo: "empreenda", modulo: "0", titulo: "Abertura", link: "https://youtube.com/shorts/Lyl1Rq1OZsY" }));
    expect(r).toMatchObject({ ok: true, mensagem: "Vídeo incluído na abertura do Empreenda+." });
    expect(salvar).toHaveBeenCalledWith(null, 0, "Abertura", "Lyl1Rq1OZsY", null);
    salvar.mockReset();
    for (const modulo of ["", "-1"]) {
      expect(await salvarVideoAction(null, form({ tipo: "empreenda", modulo, titulo: "Abertura", link: "Lyl1Rq1OZsY" }))).toMatchObject({ ok: false });
    }
    expect(await salvarVideoAction(null, form({ tipo: "empreenda", titulo: "Abertura", link: "Lyl1Rq1OZsY" }))).toMatchObject({ ok: false });
    expect(salvar).not.toHaveBeenCalled();
  });

  it("aula e treinamento vão cada um para o seu lugar", async () => {
    await salvarVideoAction(null, form({ tipo: "aula", id: ID, titulo: "Instalando o Python", link: "dQw4w9WgXcQ" }));
    await salvarVideoAction(null, form({ tipo: "treinamento", numero: "3", titulo: "Pontualidade", link: "dQw4w9WgXcQ" }));
    expect(aula).toHaveBeenCalledWith(ID, "Instalando o Python", "dQw4w9WgXcQ", null);
    expect(treino).toHaveBeenCalledWith(3, "Pontualidade", "dQw4w9WgXcQ", null);
    expect(salvar).not.toHaveBeenCalled();
  });

  it("recusa lugar, título, link ou id inválidos sem chamar o banco", async () => {
    for (const campos of [
      { tipo: "empreenda", modulo: "11", titulo: "Ok título", link: "dQw4w9WgXcQ" },
      { tipo: "empreenda", modulo: "1", titulo: "x", link: "dQw4w9WgXcQ" },
      { tipo: "empreenda", modulo: "1", titulo: "Ok título", link: "https://vimeo.com/123" },
      { tipo: "aula", id: "nao-e-uuid", titulo: "Ok título", link: "dQw4w9WgXcQ" },
      { tipo: "outro", titulo: "Ok título", link: "dQw4w9WgXcQ" },
    ] as Record<string, string>[]) expect((await salvarVideoAction(null, form(campos))).ok).toBe(false);
    expect(salvar).not.toHaveBeenCalled(); expect(aula).not.toHaveBeenCalled();
  });

  it("erros comuns de quem troca: vídeo privado/apagado, mesmo vídeo de agora, YouTube fora do ar", async () => {
    status.mockResolvedValue("indisponivel");
    const privado = await salvarVideoAction(null, form({ tipo: "aula", id: ID, titulo: "Aula", link: "dQw4w9WgXcQ", esperado: "https://www.youtube.com/watch?v=aaaaaaaaaaa" }));
    expect(privado).toMatchObject({ ok: false, mensagem: expect.stringMatching(/não abre no YouTube.*Privado/) });

    status.mockResolvedValue("ok");
    const igual = await salvarVideoAction(null, form({ tipo: "aula", id: ID, titulo: "Aula", link: "https://youtu.be/aaaaaaaaaaa", esperado: "https://www.youtube.com/watch?v=aaaaaaaaaaa" }));
    expect(igual).toMatchObject({ ok: false, mensagem: expect.stringMatching(/já é o vídeo de agora/) });
    expect(aula).not.toHaveBeenCalled();

    // Sem resposta do YouTube não trava ninguém; e o link que a pessoa viu vai junto para o banco conferir.
    status.mockResolvedValue("desconhecido");
    await salvarVideoAction(null, form({ tipo: "aula", id: ID, titulo: "Aula", link: "dQw4w9WgXcQ", esperado: "https://www.youtube.com/watch?v=aaaaaaaaaaa" }));
    expect(aula).toHaveBeenCalledWith(ID, "Aula", "dQw4w9WgXcQ", "https://www.youtube.com/watch?v=aaaaaaaaaaa");
  });

  it("mensagem do banco (troca simultânea) chega como veio", async () => {
    aula.mockRejectedValue(new Error("Outra pessoa trocou esse vídeo enquanto você editava. Recarregue a página e confira."));
    const r = await salvarVideoAction(null, form({ tipo: "aula", id: ID, titulo: "Aula", link: "dQw4w9WgXcQ", esperado: "x" }));
    expect(r).toMatchObject({ ok: false, mensagem: expect.stringMatching(/Outra pessoa trocou/) });
    // Erro técnico não vaza para a tela.
    aula.mockRejectedValue(new Error("connection reset by peer"));
    const t = await salvarVideoAction(null, form({ tipo: "aula", id: ID, titulo: "Aula", link: "dQw4w9WgXcQ", esperado: "x" }));
    expect(t.ok).toBe(false);
    expect(t.mensagem).not.toMatch(/connection/);
  });

  it("bolsista sem a permissão de vídeos não mexe em nada", async () => {
    perms.mockResolvedValue([]);
    const r = await salvarVideoAction(null, form({ tipo: "empreenda", modulo: "1", titulo: "Ok título", link: "dQw4w9WgXcQ" }));
    expect(r).toMatchObject({ ok: false, mensagem: expect.stringMatching(/permissão de vídeos/) });
    expect((await moverVideoAction(null, form({ id: ID, direcao: "subir" }))).ok).toBe(false);
    expect((await removerVideoAction(null, form({ id: ID }))).ok).toBe(false);
    expect((await desfazerVideoAction(null, form({ id: ID }))).ok).toBe(false);
    for (const f of [salvar, mover, remover, desfazer]) expect(f).not.toHaveBeenCalled();
  });

  it("coordenação não precisa de permissão extra; move, remove e desfaz pelo id", async () => {
    membro.mockResolvedValue("coordenacao"); perms.mockResolvedValue([]);
    await moverVideoAction(null, form({ id: ID, direcao: "subir" }));
    await moverVideoAction(null, form({ id: ID, direcao: "descer" }));
    expect(mover.mock.calls).toEqual([[ID, true], [ID, false]]);
    expect((await removerVideoAction(null, form({ id: ID }))).ok).toBe(true);
    expect((await desfazerVideoAction(null, form({ id: ID }))).ok).toBe(true);
    expect(desfazer).toHaveBeenCalledWith(ID);
  });
});
