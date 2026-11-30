import { describe, expect, it } from "vitest";
import { redigirSugestao } from "@/lib/lg2-redacao";

describe("redação de sugestões", () => {
  it("remove e-mail, telefone, documentos e números longos", () => {
    expect(redigirSugestao("a@exemplo.com (11) 99999-9999 123.456.789-00 12.345.678/0001-90 12345678"))
      .toBe("[email] [telefone] [documento] [documento] [numero]");
  });
  it("preserva texto comum", () => expect(redigirSugestao("Melhorar a navegação" )).toBe("Melhorar a navegação"));
});
