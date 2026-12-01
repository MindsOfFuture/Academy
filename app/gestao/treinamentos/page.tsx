import { agregarTreinamentos } from "@/lib/api/gestao/resumo-treinamentos";
import { AcaoComFormulario } from "@/components/ui/acao-formulario";
import { CABECALHO_SECAO } from "@/components/ui/botoes";
import { listarTreinamentos, resumoTreinamentos } from "@/lib/api/gestao/treinamentos";
import { minhasPermissoes, pode } from "@/lib/api/gestao/permissoes";
import { exigirMembro } from "../guard";
import { FormTreinamento } from "./form";
import { PlayerTreinamento } from "./player";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const quando = (valor: string | null) => (valor ? dataHora.format(new Date(valor)) : "—");

export default async function TreinamentosPage() {
  const papel = await exigirMembro("/gestao/treinamentos");
  const coordenacao = papel === "coordenacao";
  const publica = pode(papel, await minhasPermissoes(), "videos");
  const [videos, linhas] = await Promise.all([
    listarTreinamentos(),
    coordenacao ? resumoTreinamentos() : Promise.resolve([]),
  ]);
  const pessoas = agregarTreinamentos(linhas);
  const proximo = videos.reduce((maior, v) => Math.max(maior, v.numero), 0) + 1;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Treinamentos</h1>
        <p className="text-sm text-muted-foreground">Vídeos de formação da equipe do Minds. A coordenação acompanha quem já assistiu.</p>
      </div>
      {coordenacao && videos.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Quem assistiu</h2>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Pessoas", pessoas.length],
              ["Viram ao menos 1 vídeo", pessoas.filter((p) => p.abertos > 0).length],
              ["Ainda não abriram nenhum", pessoas.filter((p) => p.abertos === 0).length],
            ].map(([label, valor], i) => (
              <div key={label} className="rounded-lg border bg-white p-3">
                <p className="text-xs text-gray-500">{label}</p>
                <p className={`text-xl font-semibold ${i === 2 ? "text-[#E8473A]" : ""}`}>{valor}</p>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {["Pessoa", "Vídeos abertos", "Até o fim", "Último acesso"].map((x) => (
                    <th key={x} className="p-3">
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pessoas.map((p) => (
                  <tr key={p.email} className="border-t">
                    <td className="p-3">{p.nome}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="h-2 w-32 shrink-0 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                          <div
                            className="h-full rounded-full bg-[#684A97]"
                            style={{ width: `${videos.length ? (p.abertos / videos.length) * 100 : 0}%` }}
                          />
                        </div>
                        <span className={`whitespace-nowrap ${p.abertos === 0 ? "font-semibold text-[#E8473A]" : ""}`}>
                          {p.abertos} de {videos.length}
                        </span>
                      </div>
                    </td>
                    <td className="p-3">{p.concluidos}</td>
                    <td className="p-3">
                      {p.ultimo ? (
                        new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date(p.ultimo))
                      ) : (
                        <span className="text-gray-400">nunca</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary className="min-h-11 cursor-pointer text-sm text-[#684A97]">
              Ver detalhe por vídeo ({videos.length})
            </summary>
            {videos.map((v) => {
              const doVideo = linhas.filter((l) => l.numero === v.numero);
              const abriram = doVideo.filter((l) => l.abertoEm).length;
              return (
                <div key={v.id} className="overflow-x-auto rounded-xl border bg-white">
                  <p className="border-b bg-gray-50 px-4 py-3 text-sm font-semibold">
                    Vídeo {v.numero} · {abriram} de {doVideo.length} bolsistas abriram
                  </p>
                  <table className="w-full text-left text-sm">
                    <thead className="border-b">
                      <tr>
                        {["Bolsista", "Abriu em", "Último acesso", "Acessos", "Viu até o fim"].map((x) => (
                          <th key={x} className="px-4 py-2 font-semibold">
                            {x}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {doVideo.map((l) => (
                        <tr key={l.email} className="border-b last:border-0">
                          <td className="px-4 py-2 font-medium">{l.nome}</td>
                          <td className="px-4 py-2">{l.abertoEm ? quando(l.abertoEm) : "não abriu"}</td>
                          <td className="px-4 py-2">{quando(l.ultimoAcessoEm)}</td>
                          <td className="px-4 py-2">{l.acessos}</td>
                          <td className="px-4 py-2">{l.concluidoEm ? "sim" : "não"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {doVideo.length === 0 && (
                    <p className="p-4 text-center text-muted-foreground">Nenhum bolsista cadastrado na aba Equipe.</p>
                  )}
                </div>
              );
            })}
          </details>
        </section>
      )}
      <div className={CABECALHO_SECAO}>
        <h2 className="text-xl font-semibold">Vídeos</h2>
        {publica && <AcaoComFormulario rotulo="Publicar vídeo"><FormTreinamento proximo={proximo} /></AcaoComFormulario>}
      </div>
      {videos.length === 0 ? (
        <p className="rounded-xl border bg-white p-6 text-center text-muted-foreground">Nenhum vídeo publicado ainda.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {videos.map((v) => (
            <PlayerTreinamento
              key={v.id}
              video={v}
              visualizacoes={
                coordenacao
                  ? { abertas: linhas.filter((l) => l.numero === v.numero && l.abertoEm).length, total: pessoas.length }
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
