// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const usuarioMock = vi.hoisted(() => vi.fn());
const redirectMock = vi.hoisted(() => vi.fn((destino: string) => { throw new Error(`REDIRECT:${destino}`); }));

vi.mock("@/lib/supabase/server", () => ({ usuarioDaRequisicao: usuarioMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

import TestePage from "@/app/teste/page";

describe("/teste usa a conta normal do site", () => {
  beforeEach(() => vi.clearAllMocks());

  it("quem já entrou vai direto para a jornada", async () => {
    usuarioMock.mockResolvedValue("user-1");
    await expect(TestePage({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT:/lg2/jornada/index.html");
  });

  it("quem não entrou vai para o cadastro e volta para a jornada", async () => {
    usuarioMock.mockResolvedValue(null);
    await expect(TestePage({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT:/auth?next=%2Flg2%2Fjornada%2Findex.html&modo=cadastro");
  });

  it("leva a origem do link de divulgação até a jornada e ignora origem desconhecida", async () => {
    usuarioMock.mockResolvedValue("user-1");
    await expect(TestePage({ searchParams: Promise.resolve({ origem: "lancamento" }) }))
      .rejects.toThrow("REDIRECT:/lg2/jornada/index.html?origem=lancamento");
    await expect(TestePage({ searchParams: Promise.resolve({ origem: "<x>" }) }))
      .rejects.toThrow("REDIRECT:/lg2/jornada/index.html");
    usuarioMock.mockResolvedValue(null);
    await expect(TestePage({ searchParams: Promise.resolve({ origem: "whatsapp" }) }))
      .rejects.toThrow("REDIRECT:/auth?next=%2Flg2%2Fjornada%2Findex.html%3Forigem%3Dwhatsapp&modo=cadastro");
  });
});
