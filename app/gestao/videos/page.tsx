import { notFound } from "next/navigation";
import { AcaoComFormulario } from "@/components/ui/acao-formulario";
import { CABECALHO_SECAO } from "@/components/ui/botoes";
import { minhasPermissoes, pode } from "@/lib/api/gestao/permissoes";
import { listarTreinamentos } from "@/lib/api/gestao/treinamentos";
import { historicoVideos, listarAulasVideo, listarVideosEtapas, type AulaVideo } from "@/lib/api/gestao/videos";
import { youtubeId } from "@/lib/youtube";
import { statusDosVideos, type StatusVideo } from "@/lib/youtube-status";
import { exigirMembro } from "../guard";
import { ABERTURA, ETAPAS, lugarEmpreenda } from "./etapas";
import { BotaoVideo, FormVideo, Miniatura } from "./forms";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const quando = (iso: string) => dataHora.format(new Date(iso));
const ACAO = { incluiu: "incluiu", trocou: "trocou", removeu: "removeu", desfez: "desfez a troca em" } as const;
const SECAO = "space-y-3 scroll-mt-4";
const CARTAO = "rounded-xl border bg-white shadow-sm";
const TITULO_CARTAO = "border-b bg-gray-50 px-4 py-3 text-sm font-semibold";

/** Agrupa aulas por curso e, dentro, por módulo, mantendo a ordem do banco. */
function porCurso(aulas: AulaVideo[]) {
  const cursos = new Map<string, Map<string, AulaVideo[]>>();
  for (const a of aulas) {
    const modulos = cursos.get(a.curso) ?? new Map<string, AulaVideo[]>();
    modulos.set(a.modulo, [...(modulos.get(a.modulo) ?? []), a]);
    cursos.set(a.curso, modulos);
  }
  return [...cursos.entries()];
}

export default async function VideosPage() {
  const papel = await exigirMembro("/gestao/videos");
  if (!pode(papel, await minhasPermissoes(), "videos")) notFound();
  const [etapas, aulas, treinamentos, historico] = await Promise.all([
    listarVideosEtapas(), listarAulasVideo(), listarTreinamentos(), historicoVideos(30),
  ]);
  // Confere no YouTube se cada vídeo ainda abre (vídeo apagado ou privado some sem aviso).
  const status = await statusDosVideos([...etapas.map((v) => v.youtubeId), ...aulas.map((a) => a.youtubeId), ...treinamentos.map((t) => t.youtubeId)]);
  const abre = (id: string | null): StatusVideo => (id ? status.get(id) ?? "desconhecido" : "indisponivel");
  const quebradas = aulas.filter((a) => abre(a.youtubeId) === "indisponivel").length;
  const naoAbrem = quebradas + etapas.filter((v) => abre(v.youtubeId) === "indisponivel").length + treinamentos.filter((t) => abre(t.youtubeId) === "indisponivel").length;
  const proximoTreinamento = treinamentos.reduce((maior, v) => Math.max(maior, v.numero), 0) + 1;

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Vídeos do site</h1>
        <p className="text-sm text-muted-foreground">
          Todos os vídeos que aparecem no site, separados por lugar. Em cada troca você vê onde está mexendo e o vídeo de agora ao lado do novo. Tudo fica nas últimas mudanças, e dá para desfazer.
        </p>
        {naoAbrem > 0 && (
          <p role="status" className="rounded-lg border border-[#E8473A]/40 bg-[#E8473A]/5 px-3 py-2 text-sm text-[#E8473A]">
            {naoAbrem === 1 ? "1 vídeo não abre" : `${naoAbrem} vídeos não abrem`} no YouTube agora (apagado, privado ou link errado). Eles estão marcados abaixo.
          </p>
        )}
        <nav aria-label="Lugares" className="flex flex-wrap gap-2 text-sm">
          <a href="#empreenda" className="rounded-full border px-3 py-1 hover:border-[#684A97]">Empreenda+ ({etapas.length})</a>
          <a href="#aulas" className="rounded-full border px-3 py-1 hover:border-[#684A97]">Aulas dos cursos ({aulas.length})</a>
          <a href="#treinamentos" className="rounded-full border px-3 py-1 hover:border-[#684A97]">Treinamentos ({treinamentos.length})</a>
          <a href="#historico" className="rounded-full border px-3 py-1 hover:border-[#684A97]">Últimas mudanças</a>
        </nav>
      </div>

      <section id="empreenda" aria-labelledby="t-empreenda" className={SECAO}>
        <div className={CABECALHO_SECAO}>
          <h2 id="t-empreenda" className="text-xl font-semibold">Empreenda+</h2>
          <AcaoComFormulario rotulo="Incluir vídeo"><FormVideo tipo="empreenda" onde="Empreenda+" escolherEtapa /></AcaoComFormulario>
        </div>
        <p className="text-sm text-muted-foreground">A abertura é o botão &quot;Ver como funciona&quot; da capa e do topo da trilha. Cada etapa tem o botão &quot;Vídeos&quot;. Lugar sem vídeo não mostra o botão.</p>
        {[ABERTURA, ...ETAPAS].map((etapa) => {
          const daEtapa = etapas.filter((v) => v.modulo === etapa.n);
          const onde = lugarEmpreenda(etapa.n);
          return (
            <section key={etapa.n} aria-labelledby={`etapa-${etapa.n}`} className={CARTAO}>
              <h3 id={`etapa-${etapa.n}`} className={TITULO_CARTAO}>
                <span className="text-[#684A97]">{etapa.n === 0 ? "Abertura" : `Etapa ${etapa.n}`}</span> · {etapa.nome}
                <span className="font-normal text-muted-foreground"> · {daEtapa.length === 1 ? "1 vídeo" : `${daEtapa.length} vídeos`}</span>
              </h3>
              {daEtapa.length === 0 ? (
                <p className="px-4 py-3 text-sm text-muted-foreground">Nenhum vídeo.</p>
              ) : (
                <ol className="divide-y">
                  {daEtapa.map((v, i) => (
                    <li key={v.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                      <Miniatura id={v.youtubeId} status={abre(v.youtubeId)} pequena />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{i + 1}. {v.titulo}</p>
                        <p className="text-xs text-muted-foreground">alterado por {v.atualizadoPor} em {quando(v.atualizadoEm)}</p>
                      </div>
                      <div className="flex flex-wrap items-start gap-2 has-[details[open]]:basis-full has-[details[open]]:justify-end">
                        {i > 0 && <BotaoVideo acao="subir" id={v.id} rotulo="↑" rotuloAcessivel={`Subir ${v.titulo}`} />}
                        {i < daEtapa.length - 1 && <BotaoVideo acao="descer" id={v.id} rotulo="↓" rotuloAcessivel={`Descer ${v.titulo}`} />}
                        <AcaoComFormulario rotulo="Trocar">
                          <FormVideo tipo="empreenda" onde={onde} atual={{ ...v, status: abre(v.youtubeId) }} ocultos={{ id: v.id, modulo: String(etapa.n), esperado: v.youtubeId }} />
                        </AcaoComFormulario>
                        <BotaoVideo acao="remover" id={v.id} rotulo="Remover" perigo confirmar={`Tirar "${v.titulo}" de ${onde}? Dá para desfazer nas últimas mudanças.`} />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </section>

      <section id="aulas" aria-labelledby="t-aulas" className={SECAO}>
        <h2 id="t-aulas" className="text-xl font-semibold">Aulas dos cursos</h2>
        <p className="text-sm text-muted-foreground">
          Aqui só se troca o vídeo de uma aula que já existe. {quebradas > 0 && <strong className="text-[#E8473A]">{quebradas} {quebradas === 1 ? "aula está" : "aulas estão"} sem vídeo de verdade.</strong>}
        </p>
        {porCurso(aulas).map(([curso, modulos]) => {
          const doCurso = [...modulos.values()].flat();
          const semVideo = doCurso.filter((a) => !a.youtubeId).length;
          return (
            <details key={curso} className={`${CARTAO} group`}>
              <summary className={`${TITULO_CARTAO} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">▸</span>
                <span className="text-[#684A97]">{curso}</span>
                <span className="font-normal text-muted-foreground"> · {doCurso.length} aulas</span>
                {semVideo > 0 && <span className="font-normal text-[#E8473A]"> · {semVideo} sem vídeo</span>}
              </summary>
              {[...modulos.entries()].map(([modulo, daqui]) => (
                <div key={modulo}>
                  <h3 className="bg-gray-50/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{modulo}</h3>
                  <ol className="divide-y">
                    {daqui.map((a, i) => {
                      const onde = `Cursos › ${curso} › ${modulo}`;
                      return (
                        <li key={a.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                          <Miniatura id={a.youtubeId} status={abre(a.youtubeId)} pequena />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">Aula {i + 1} · {a.titulo}</p>
                            <p className="break-all text-xs text-muted-foreground">{abre(a.youtubeId) === "indisponivel" ? `Link atual não abre vídeo: ${a.link || "vazio"}` : a.link}</p>
                          </div>
                          <div className="flex flex-wrap items-start gap-2 has-[details[open]]:basis-full has-[details[open]]:justify-end">
                            <AcaoComFormulario rotulo="Trocar">
                              <FormVideo tipo="aula" onde={onde} atual={{ titulo: a.titulo, youtubeId: a.youtubeId, status: abre(a.youtubeId) }} ocultos={{ id: a.id, esperado: a.link }} />
                            </AcaoComFormulario>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
            </details>
          );
        })}
      </section>

      <section id="treinamentos" aria-labelledby="t-treinamentos" className={SECAO}>
        <div className={CABECALHO_SECAO}>
          <h2 id="t-treinamentos" className="text-xl font-semibold">Treinamentos da equipe</h2>
          <AcaoComFormulario rotulo="Incluir treinamento">
            <FormVideo tipo="treinamento" onde="Treinamentos" numeroInicial={proximoTreinamento} />
          </AcaoComFormulario>
        </div>
        <ol className={`${CARTAO} divide-y`}>
          {treinamentos.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Nenhum treinamento.</li>}
          {treinamentos.map((t) => (
            <li key={t.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <Miniatura id={t.youtubeId} status={abre(t.youtubeId)} pequena />
              <p className="min-w-0 flex-1 font-medium"><span className="text-[#684A97]">Vídeo {t.numero}</span> · {t.titulo}</p>
              <div className="flex flex-wrap items-start gap-2 has-[details[open]]:basis-full has-[details[open]]:justify-end">
                <AcaoComFormulario rotulo="Trocar">
                  <FormVideo tipo="treinamento" onde={`Treinamentos › Vídeo ${t.numero}`} atual={{ titulo: t.titulo, youtubeId: t.youtubeId, status: abre(t.youtubeId) }} ocultos={{ numero: String(t.numero), esperado: t.youtubeId }} />
                </AcaoComFormulario>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="historico" aria-labelledby="t-historico" className={SECAO}>
        <h2 id="t-historico" className="text-xl font-semibold">Últimas mudanças</h2>
        {historico.length === 0 ? (
          <p className={`${CARTAO} p-4 text-sm text-muted-foreground`}>Nenhuma mudança ainda.</p>
        ) : (
          <ol className={`${CARTAO} divide-y`}>
            {historico.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <div className="flex items-center gap-2">
                  {h.linkAntes && <Miniatura id={youtubeId(h.linkAntes)} pequena />}
                  {h.linkAntes && h.linkDepois && <span aria-hidden className="text-[#684A97]">→</span>}
                  {h.linkDepois && <Miniatura id={youtubeId(h.linkDepois)} pequena />}
                </div>
                <div className="min-w-0 flex-1">
                  <p><strong>{h.autor}</strong> {ACAO[h.acao]} <span className="text-[#684A97]">{h.local}</span></p>
                  <p className="text-xs text-muted-foreground">
                    {h.tituloAntes && h.tituloDepois && h.tituloAntes !== h.tituloDepois ? `"${h.tituloAntes}" → "${h.tituloDepois}"` : `"${h.tituloDepois ?? h.tituloAntes}"`} · {quando(h.em)}
                  </p>
                </div>
                {h.podeDesfazer && (
                  <BotaoVideo acao="desfazer" id={h.id} rotulo="Desfazer" confirmar={`Voltar ${h.local} ao vídeo "${h.tituloAntes}"?`} />
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
