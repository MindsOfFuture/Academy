import { describe, expect, it } from "vitest";
import { valorHistorico, mudancaHistorico } from "@/lib/api/gestao/historico-legivel";
import { agregarTreinamentos } from "@/lib/api/gestao/resumo-treinamentos";

describe("resumos de gestão", () => {
  it("traduz pessoas e fotos no histórico", () => {
    const id = "12345678-1234-1234-1234-123456789012";
    expect(valorHistorico(id, new Map([[id, "Ana"]]))).toBe("Ana");
    expect(valorHistorico(id, new Map())).toBe("uma pessoa que saiu da equipe");
    expect(mudancaHistorico("foto_comprovacao", "Foto", "—", "bolsista/abc.jpg")).toBe("enviou a foto de comprovação");
    expect(mudancaHistorico("foto_comprovacao", "Foto", "bolsista/abc.jpg", "—")).toBe("removeu a foto de comprovação");
    expect(mudancaHistorico("situacao", "Situação", "Prevista", "Cumprida")).toBe("Situação: Prevista → Cumprida");
  });
  it("agrega e ordena os acessos por pessoa", () => {
    const linha = {
      numero: 1,
      titulo: "Um",
      nome: "Ana",
      email: "a",
      abertoEm: "2026-01-01",
      ultimoAcessoEm: "2026-01-02",
      acessos: 1,
      concluidoEm: null,
    };
    const resultado = agregarTreinamentos([
      { ...linha, nome: "Bia", email: "b", abertoEm: null, ultimoAcessoEm: null },
      linha,
      { ...linha, numero: 2, concluidoEm: "2026-01-03" },
    ]);
    expect(resultado.map((p) => [p.nome, p.abertos, p.concluidos])).toEqual([
      ["Ana", 2, 1],
      ["Bia", 0, 0],
    ]);
  });
});
