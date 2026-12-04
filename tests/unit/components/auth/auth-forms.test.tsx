import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let params = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => params }));
vi.mock("@/components/auth/login-form", () => ({ LoginForm: () => <div>tela-login</div> }));
vi.mock("@/components/auth/sign-up-form", () => ({
  SignUpForm: ({ nextPath, empreendedor }: { nextPath?: string | null; empreendedor?: boolean }) => <div>tela-cadastro:{String(nextPath)}{empreendedor ? ":empreendedor" : ""}</div>,
}));

const getUser = vi.fn();
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { getUser } }) }));

import { AuthForms } from "@/components/auth/auth-forms";

/** O bloco `md:hidden` é o do celular: uma tela por vez. */
const telaDoCelular = (container: HTMLElement) => container.querySelector(".md\\:hidden")!.textContent;

const replace = vi.fn();
const locationOriginal = window.location;

describe("AuthForms", () => {
  beforeEach(() => {
    params = new URLSearchParams();
    getUser.mockReset().mockResolvedValue({ data: { user: null }, error: null });
    replace.mockReset();
    Object.defineProperty(window, "location", { configurable: true, value: { ...locationOriginal, replace } });
  });
  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: locationOriginal });
  });

  it("abre no login por padrão", () => {
    const { container } = render(<AuthForms />);
    expect(telaDoCelular(container)).toBe("tela-login");
  });

  it("modo=cadastro abre no cadastro e repassa o next validado", () => {
    params = new URLSearchParams({ modo: "cadastro", next: "/lg2/jornada/index.html" });
    const { container } = render(<AuthForms />);
    expect(telaDoCelular(container)).toBe("tela-cadastro:/lg2/jornada/index.html:empreendedor");
  });

  it("cadastro comum (sem next da jornada) não é o do Empreenda+", () => {
    params = new URLSearchParams({ modo: "cadastro", next: "/protected" });
    const { container } = render(<AuthForms />);
    expect(telaDoCelular(container)).toBe("tela-cadastro:/protected");
  });

  it("descarta next externo", () => {
    params = new URLSearchParams({ modo: "cadastro", next: "//evil.example" });
    const { container } = render(<AuthForms />);
    expect(telaDoCelular(container)).toBe("tela-cadastro:null");
    expect(screen.getAllByText("tela-cadastro:null").length).toBe(2);
  });

  it("deslogado: o formulário fica e ninguém é levado a lugar nenhum", async () => {
    const { container } = render(<AuthForms />);
    await waitFor(() => expect(getUser).toHaveBeenCalled());
    expect(telaDoCelular(container)).toBe("tela-login");
    expect(replace).not.toHaveBeenCalled();
  });

  it("já logado: sai do login direto para a tela inicial, sem tela de aviso", async () => {
    params = new URLSearchParams({ next: "/protected/modulos/laboratorio-de-gestao?aba=jornada" });
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const { container } = render(<AuthForms />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("já logado com next externo: também vai para a tela inicial", async () => {
    params = new URLSearchParams({ next: "//evil.example" });
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    render(<AuthForms />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });

  it("sessão que o Supabase recusa ou falta de rede: o formulário fica", async () => {
    getUser.mockRejectedValue(new Error("offline"));
    const { container } = render(<AuthForms />);
    await waitFor(() => expect(getUser).toHaveBeenCalled());
    expect(telaDoCelular(container)).toBe("tela-login");
    expect(replace).not.toHaveBeenCalled();
  });

  it("voltar pelo navegador (cópia guardada da tela) confere de novo", async () => {
    render(<AuthForms />);
    await waitFor(() => expect(getUser).toHaveBeenCalledTimes(1));
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    await act(async () => {
      const evento = new Event("pageshow") as PageTransitionEvent;
      Object.defineProperty(evento, "persisted", { value: true });
      window.dispatchEvent(evento);
    });
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });
});
