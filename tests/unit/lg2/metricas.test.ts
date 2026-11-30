// @vitest-environment node

import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
import { validateLearningEventBatch } from "@/lib/api/telemetry-validation";

const LG2 = "public/lg2";
const ORIGEM = `${LG2}/turma-a/m01/js/metricas.js`;
const CODIGO = readFileSync(ORIGEM, "utf8");
const PASTAS = ["turma-a", "turma-b"].flatMap((turma) =>
  readdirSync(join(LG2, turma)).filter((p) => /^m\d\d$/.test(p)).map((p) => `${turma}/${p}`));

type Chamada = [string, RequestInit];

function abrir(url: string, corpo: string, modulo: number | null = 7) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true });
  const atributo = modulo === null ? "" : ` data-modulo="${modulo}"`;
  const dom = new JSDOM(`<!doctype html><body>${corpo}<script${atributo}>${CODIGO}</script></body>`, {
    url,
    runScripts: "dangerously",
    beforeParse(window) {
      (window as unknown as { fetch: unknown }).fetch = fetchMock;
    },
  });
  const corpos = () => (fetchMock.mock.calls as Chamada[]).map(([, init]) => JSON.parse(String(init.body)));
  return { dom, fetchMock, corpos };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const FIM_ESCONDIDO = '<div id="seguir" hidden><div class="acoes lg2-proximo"><a href="#">Ir</a></div></div>';

describe("métricas do LG2 (js/metricas.js)", () => {
  it("é o mesmo arquivo nos 10 módulos e na jornada, com o número certo em cada index.html", () => {
    expect(PASTAS).toHaveLength(10);
    const hash = (p: string) => createHash("md5").update(readFileSync(p)).digest("hex");
    const esperado = hash(ORIGEM);
    for (const pasta of PASTAS) {
      expect(hash(`${LG2}/${pasta}/js/metricas.js`), pasta).toBe(esperado);
      const n = Number(pasta.slice(-2));
      expect(readFileSync(`${LG2}/${pasta}/index.html`, "utf8"))
        .toContain(`<script src="js/metricas.js" data-modulo="${n}" defer></script>`);
    }
    expect(hash(`${LG2}/jornada/js/metricas.js`)).toBe(esperado);
    expect(readFileSync(`${LG2}/jornada/index.html`, "utf8")).toContain('<script src="js/metricas.js" defer></script>');
  });

  it.each([
    "http://127.0.0.1:8799/lg2/turma-b/m07/",
    "http://localhost:3000/lg2/turma-b/m07/",
    "file:///home/aluno/m07/index.html",
  ])("não envia nada fora do site (%s)", async (url) => {
    const { dom, fetchMock } = abrir(url, FIM_ESCONDIDO);
    (dom.window.document.getElementById("seguir") as HTMLElement).hidden = false;
    await tick();
    expect(fetchMock).not.toHaveBeenCalled();
    dom.window.close();
  });

  it("no site, avisa a abertura e a conclusão uma vez só, no formato que a rota aceita", async () => {
    const { dom, fetchMock, corpos } = abrir("https://academy.example.org/lg2/turma-b/m07/", FIM_ESCONDIDO);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [endereco, init] = fetchMock.mock.calls[0] as Chamada;
    expect(endereco).toBe("/api/telemetry/events");
    expect(init).toMatchObject({ method: "POST", credentials: "same-origin", keepalive: true });

    // Mudanças na tela com a caixa ainda escondida não contam como conclusão.
    dom.window.document.body.appendChild(dom.window.document.createElement("p"));
    await tick();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const seguir = dom.window.document.getElementById("seguir") as HTMLElement;
    seguir.hidden = false;
    await tick();
    seguir.hidden = true;
    await tick();
    seguir.hidden = false;
    await tick();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [aberto, concluido] = corpos();
    expect(aberto.events[0]).toMatchObject({ eventName: "lg2_module_opened", route: "/lg2", metadata: { modulo: 7 } });
    expect(concluido.events[0]).toMatchObject({ eventName: "lg2_module_completed", route: "/lg2", metadata: { modulo: 7 } });
    expect(aberto.events[0].sessionId).toBe(concluido.events[0].sessionId);
    expect(aberto.events[0].eventId).not.toBe(concluido.events[0].eventId);
    expect(dom.window.sessionStorage.getItem("lg2-metricas-sessao")).toBe(aberto.events[0].sessionId);
    // A própria validação do servidor aceita o que o módulo manda.
    expect(() => validateLearningEventBatch(aberto)).not.toThrow();
    expect(() => validateLearningEventBatch(concluido)).not.toThrow();
    // Nenhuma resposta: só as chaves do evento.
    expect(Object.keys(aberto.events[0]).sort()).toEqual(["eventId", "eventName", "metadata", "occurredAt", "route", "sessionId"]);
    dom.window.close();
  });

  it("conta como concluído quando a caixa já nasce visível", async () => {
    const { dom, corpos } = abrir("https://academy.example.org/lg2/turma-a/m05/", '<div class="acoes lg2-proximo"></div>', 5);
    await tick();
    expect(corpos().map((c) => c.events[0].eventName)).toEqual(["lg2_module_opened", "lg2_module_completed"]);
    dom.window.close();
  });

  it("na jornada só avisa a abertura e expõe o envio; o fim da jornada passa na validação", async () => {
    const { dom, corpos } = abrir("https://academy.example.org/lg2/jornada/", "", null);
    expect(corpos().map((c) => c.events[0].eventName)).toEqual(["lg2_journey_opened"]);
    const api = (dom.window as unknown as { LG2Metricas: { enviar: (e: string, r: string, m: object) => boolean } }).LG2Metricas;
    expect(api.enviar("lg2_journey_completed", "/lg2/jornada", {})).toBe(true);
    for (const b of corpos()) expect(() => validateLearningEventBatch(b)).not.toThrow();
    dom.window.close();
  });

  it("a jornada avisa o fim uma vez, ao mostrar o resumo", () => {
    const jornada = readFileSync(`${LG2}/jornada/js/jornada.js`, "utf8");
    expect(jornada).toMatch(/if \(!jornadaAvisada\) \{\s*jornadaAvisada = true;[\s\S]*?LG2Metricas\.enviar\('lg2_journey_completed', '\/lg2\/jornada', \{\}\)/);
  });
});

describe("indicadores do Empreenda+ (artigo INTED)", () => {
  const SITE = "https://mindsofthefuture.com.br/lg2/turma-b/m07/index.html";
  const FIM = '<div class="acoes lg2-proximo"><a href="#">Ir</a></div><button id="inst">Instrumentos</button>';
  const nomes = (c: () => { events: { eventName: string; metadata: unknown }[] }[]) =>
    c().map((b) => b.events[0]);

  it("conta cópia de pedido, instrumentos, impressão e o retorno, e o servidor aceita tudo", async () => {
    const { dom, corpos } = abrir(SITE, FIM);
    const w = dom.window;
    await tick();
    w.document.dispatchEvent(new w.Event("copy"));
    (w.document.getElementById("inst") as HTMLElement).click();
    w.dispatchEvent(new w.Event("beforeprint"));
    const botao = w.document.querySelector('.lg2-retorno button[data-nota="3"]') as HTMLElement;
    expect(botao).toBeTruthy();
    botao.click();
    await tick();
    const ev = nomes(corpos);
    expect(ev.map((e) => e.eventName)).toEqual([
      "lg2_module_opened", "lg2_module_completed", "lg2_prompt_copied", "lg2_tool_used", "lg2_tool_used", "lg2_feedback",
    ]);
    expect(ev[3].metadata).toEqual({ modulo: 7, acao: "instrumentos" });
    expect(ev[4].metadata).toEqual({ modulo: 7, acao: "imprimir" });
    expect(ev[5].metadata).toEqual({ modulo: 7, nota: 3 });
    expect(w.document.querySelector(".lg2-retorno")?.textContent).toContain("Foi fácil de usar?");
    (w.document.querySelector('.lg2-retorno button[data-nota="2"]') as HTMLElement).click();
    expect(corpos().at(-1).events[0]).toMatchObject({ eventName: "lg2_ease", metadata: { modulo: 7, nota: 2 } });
    (Array.from(w.document.querySelectorAll(".lg2-retorno button")).find((b) => b.textContent === "Pular") as HTMLElement).click();
    expect(w.document.querySelector(".lg2-retorno")?.textContent).toBe("Obrigado pelo retorno!");
    for (const b of corpos()) expect(() => validateLearningEventBatch(b)).not.toThrow();
    w.close();
  });

  it("não pergunta de novo o retorno de uma etapa já respondida", async () => {
    const { dom } = abrir(SITE, "");
    dom.window.localStorage.setItem("lg2-retorno-m7", "3");
    dom.window.document.body.insertAdjacentHTML("beforeend", FIM);
    await tick();
    expect(dom.window.document.querySelector(".lg2-retorno")?.textContent).toContain("Foi fácil de usar?");
    dom.window.close();
  });

  it.each([
    ["?origem=lancamento", "", "lancamento"],
    ["?origem=qualquer", "", "outro"],
    ["", "https://l.instagram.com/x", "instagram"],
    ["", "https://web.whatsapp.com/", "whatsapp"],
    ["", "", "direto"],
  ])("jornada avisa a origem uma vez por sessão (%s %s)", async (busca, ref, esperado) => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    const dom = new JSDOM(`<!doctype html><body><script>${CODIGO}</script></body>`, {
      url: `https://mindsofthefuture.com.br/lg2/jornada/index.html${busca}`,
      referrer: ref || undefined,
      runScripts: "dangerously",
      beforeParse(window) { (window as unknown as { fetch: unknown }).fetch = fetchMock; },
    });
    const b = (fetchMock.mock.calls as Chamada[]).map(([, i]) => JSON.parse(String(i.body)));
    expect(b).toHaveLength(1);
    expect(b[0].events[0]).toMatchObject({ eventName: "lg2_journey_opened", route: "/lg2/jornada", metadata: { origem: esperado } });
    expect(() => validateLearningEventBatch(b[0])).not.toThrow();
    dom.window.close();
  });
});

describe("erros técnicos", () => {
  it("limita eventos e envia somente categorias", () => {
    const { dom, corpos } = abrir("https://academy.example.org/lg2/turma-b/m07/", "");
    for (const filename of ["https://academy.example.org/js/motor7.js", "https://externo.example/app.js", "", "app.js", "padrao.js", "diagrama.js"]) {
      dom.window.dispatchEvent(new dom.window.ErrorEvent("error", { filename, message: "segredo" }));
    }
    const erros = corpos().map((c) => c.events[0]).filter((e) => e.eventName === "lg2_app_error");
    expect(erros.map((e) => e.metadata)).toEqual([
      { modulo: 7, parte: "motor" }, { modulo: 7, parte: "outro" }, { modulo: 7, parte: "outro" },
      { modulo: 7, parte: "app" }, { modulo: 7, parte: "padrao" },
    ]);
    dom.window.close();
  });
});

describe("sugestão opcional", () => {
  it("envia o texto e guarda a conclusão", async () => {
    const { dom, fetchMock } = abrir("https://academy.example.org/lg2/turma-b/m07/", '<div class="lg2-proximo"></div>');
    const doc = dom.window.document;
    (doc.querySelector('.lg2-retorno button[data-nota="3"]') as HTMLElement).click();
    (doc.querySelector('.lg2-retorno button[data-nota="3"]') as HTMLElement).click();
    (doc.querySelector('.lg2-retorno textarea') as HTMLTextAreaElement).value = "Melhorar navegação";
    (Array.from(doc.querySelectorAll('.lg2-retorno button')).find((b) => b.textContent === 'Enviar') as HTMLElement).click();
    await tick();
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/api/lg2/sugestao');
    expect(JSON.parse(String((fetchMock.mock.calls.at(-1)?.[1] as RequestInit).body))).toEqual({ modulo: 7, texto: 'Melhorar navegação' });
    expect(dom.window.localStorage.getItem('lg2-retorno-m7')).toBe('concluido');
    dom.window.close();
  });
});

describe("validação dos novos eventos", () => {
  it("aceita apenas categorias e módulos permitidos", () => {
    const { dom, corpos } = abrir("https://academy.example.org/lg2/turma-b/m07/", "");
    const base = corpos()[0].events[0];
    const validar = (eventName: string, metadata: object) => validateLearningEventBatch({ events: [{ ...base, eventName, metadata }] });
    expect(() => validar('lg2_app_error', { modulo: 0, parte: 'motor' })).not.toThrow();
    expect(() => validar('lg2_ease', { modulo: 1, nota: 3 })).not.toThrow();
    for (const [nome, dados] of [['lg2_app_error', { modulo: 11, parte: 'app' }], ['lg2_app_error', { modulo: 1, parte: 'app', extra: 1 }], ['lg2_ease', { modulo: 0, nota: 3 }], ['lg2_ease', { modulo: 1, nota: 6 }], ['lg2_feedback', { modulo: 1, nota: 0 }], ['lg2_feedback', { modulo: 0, nota: 1 }]] as const) {
      expect(() => validar(nome, dados)).toThrow();
    }
    dom.window.close();
  });
});
