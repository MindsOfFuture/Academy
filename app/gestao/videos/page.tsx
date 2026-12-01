import { AcaoComFormulario } from "@/components/ui/acao-formulario";
import { CABECALHO_SECAO } from "@/components/ui/botoes";
import { listarVideosEtapas } from "@/lib/api/gestao/lg2-videos";
import { exigirMembro } from "../guard";
import { ETAPAS } from "./etapas";
import { BotaoVideo, FormVideo } from "./forms";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function VideosEmpreendaPage() {
  await exigirMembro("/gestao/videos");
  const videos = await listarVideosEtapas();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Vídeos do Empreenda+</h1>
        <p className="text-sm text-muted-foreground">
          Os vídeos curtos que aparecem no botão &quot;Vídeos&quot; de cada etapa do Empreenda+. O que você salvar aqui já vale para quem usa a trilha, sem precisar publicar o site.
        </p>
      </div>
      <div className={CABECALHO_SECAO}>
        <h2 className="text-xl font-semibold">Etapas</h2>
        <AcaoComFormulario rotulo="Incluir vídeo"><FormVideo /></AcaoComFormulario>
      </div>
      <div className="space-y-4">
        {ETAPAS.map((etapa) => {
          const daEtapa = videos.filter((v) => v.modulo === etapa.n);
          return (
            <section key={etapa.n} aria-labelledby={`etapa-${etapa.n}`} className="rounded-xl border bg-white shadow-sm">
              <h3 id={`etapa-${etapa.n}`} className="border-b bg-gray-50 px-4 py-3 text-sm font-semibold">
                <span className="text-[#684A97]">Etapa {etapa.n}</span> · {etapa.nome}
                <span className="font-normal text-muted-foreground"> · {daEtapa.length === 1 ? "1 vídeo" : `${daEtapa.length} vídeos`}</span>
              </h3>
              {daEtapa.length === 0 ? (
                <p className="px-4 py-3 text-sm text-muted-foreground">Nenhum vídeo. O botão &quot;Vídeos&quot; não aparece nesta etapa.</p>
              ) : (
                <ol className="divide-y">
                  {daEtapa.map((v, i) => (
                    <li key={v.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{i + 1}. {v.titulo}</p>
                        <p className="text-xs text-muted-foreground">
                          <a href={`https://youtube.com/shorts/${v.youtubeId}`} target="_blank" rel="noopener noreferrer" className="underline">Ver no YouTube</a>
                          {" · "}alterado por {v.atualizadoPor} em {dataHora.format(new Date(v.atualizadoEm))}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-start gap-2 has-[details[open]]:basis-full has-[details[open]]:justify-end">
                        {i > 0 && <BotaoVideo acao="subir" id={v.id} rotulo="↑" rotuloAcessivel={`Subir ${v.titulo}`} />}
                        {i < daEtapa.length - 1 && <BotaoVideo acao="descer" id={v.id} rotulo="↓" rotuloAcessivel={`Descer ${v.titulo}`} />}
                        <AcaoComFormulario rotulo="Trocar"><FormVideo video={v} etapa={etapa.n} /></AcaoComFormulario>
                        <BotaoVideo acao="remover" id={v.id} rotulo="Remover" perigo confirmar={`Tirar "${v.titulo}" da Etapa ${etapa.n}?`} />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
