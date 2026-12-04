import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

// Vídeo de abertura do Empreenda+ ("Ver como funciona"): botão na capa e pílula no topo da trilha.
const html = readFileSync("public/lg2/jornada/index.html", "utf8");
const script = readFileSync("public/lg2/jornada/js/videos.js", "utf8");

type Videos = Record<string, { id: string; titulo: string }[]>;
type LG2 = { pronto: Promise<void>; etapa: (n: number | null) => void };

async function carregar(videos: Videos | null) {
  document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("<script"));
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: videos !== null, json: async () => ({ videos }) })));
  new Function(script)();
  const lg2 = (window as unknown as { LG2Videos: LG2 }).LG2Videos;
  await lg2.pronto;
  return lg2;
}
const el = (id: string) => document.getElementById(id) as HTMLElement;

describe("vídeo de abertura do Empreenda+", () => {
  afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ""; });

  it("com vídeo de abertura, a capa e a trilha mostram o botão e ele toca por cima", async () => {
    await carregar({ "0": [{ id: "Lyl1Rq1OZsY", titulo: "Abertura" }], "1": [{ id: "2P0hkXYo0ts", titulo: "Perfil" }] });
    const capa = el("capa-video");
    expect(capa.hidden).toBe(false);
    expect(el("trilha-video").hidden).toBe(false);
    // O botão de começar continua o principal: o da abertura vem depois dele.
    expect(el("capa-comecar").nextElementSibling).toBe(capa);

    capa.click();
    expect(el("videos").hidden).toBe(false);
    expect(el("videos-titulo").textContent).toBe("Como funciona o Empreenda+");
    const iframe = el("videos-tocador").querySelector("iframe")!;
    expect(iframe.src).toContain("/embed/Lyl1Rq1OZsY?");
    expect(el("videos-voltar").hidden).toBe(true);

    el("fecha-videos").click();
    expect(el("videos").hidden).toBe(true);
    expect(el("videos-tocador").querySelector("iframe")).toBeNull(); // para o som
    expect(document.activeElement).toBe(capa);
  });

  it("a pílula da trilha abre a abertura, e a etapa continua com os vídeos dela", async () => {
    const lg2 = await carregar({ "0": [{ id: "Lyl1Rq1OZsY", titulo: "Abertura" }], "1": [{ id: "2P0hkXYo0ts", titulo: "Perfil" }] });
    el("trilha-video").click();
    expect(el("videos-tocador").querySelector("iframe")!.src).toContain("Lyl1Rq1OZsY");
    el("fecha-videos").click();
    expect(document.activeElement).toBe(el("trilha-video"));

    lg2.etapa(1);
    el("abre-videos").click();
    expect(el("videos-titulo").textContent).toBe("Vídeos da Etapa 1");
    expect(el("videos-tocador").querySelector("iframe")!.src).toContain("2P0hkXYo0ts");
  });

  it("sem vídeo de abertura (ou com link inválido, ou sem resposta do site) nenhum botão aparece", async () => {
    await carregar({ "1": [{ id: "2P0hkXYo0ts", titulo: "Perfil" }] });
    expect(el("capa-video").hidden).toBe(true);
    expect(el("trilha-video").hidden).toBe(true);

    await carregar({ "0": [{ id: "link errado", titulo: "Abertura" }] });
    expect(el("capa-video").hidden).toBe(true);

    await carregar(null);
    expect(el("capa-video").hidden).toBe(true);
    el("capa-video").click();
    expect(el("videos").hidden).toBe(true);
  });
});
