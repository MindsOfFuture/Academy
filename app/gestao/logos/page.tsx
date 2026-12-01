import { notFound } from "next/navigation";
import { listarImagens, LUGARES_IMAGEM } from "@/lib/api/gestao/marca";
import { minhasPermissoes, pode } from "@/lib/api/gestao/permissoes";
import { historicoVideos } from "@/lib/api/gestao/videos";
import { exigirMembro } from "../guard";
import { BotaoVideo } from "../videos/forms";
import { FormLogo, Previa } from "./form";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function LogosPage() {
  const papel = await exigirMembro("/gestao/logos");
  if (!pode(papel, await minhasPermissoes(), "marca")) notFound();
  const [imagens, historico] = await Promise.all([listarImagens(), historicoVideos(50)]);
  const mudancas = historico.filter((h) => h.tipo === "marca").slice(0, 10);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Logos do site</h1>
        <p className="text-sm text-muted-foreground">Cada logo tem um lugar fixo. A prévia mostra como fica no site antes de salvar.</p>
      </div>
      {imagens.map((img) => {
        const lugar = LUGARES_IMAGEM[img.chave];
        return (
          <section key={img.chave} aria-labelledby={`l-${img.chave}`} className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
            <div>
              <h2 id={`l-${img.chave}`} className="text-lg font-semibold text-[#684A97]">{lugar.nome}</h2>
              <p className="text-sm text-muted-foreground">{lugar.onde} {img.url ? `Trocada por ${img.atualizadoPor} em ${dataHora.format(new Date(img.atualizadoEm))}.` : lugar.padrao}</p>
            </div>
            <FormLogo chave={img.chave} atual={img.url} />
          </section>
        );
      })}
      <section aria-labelledby="l-hist" className="space-y-3">
        <h2 id="l-hist" className="text-xl font-semibold">Últimas mudanças</h2>
        {mudancas.length === 0 ? (
          <p className="rounded-xl border bg-white p-4 text-sm text-muted-foreground">Nenhuma mudança ainda.</p>
        ) : (
          <ol className="divide-y rounded-xl border bg-white shadow-sm">
            {mudancas.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <div className="w-40"><Previa url={h.linkDepois} rotulo="" /></div>
                <p className="min-w-0 flex-1"><strong>{h.autor}</strong> {h.acao === "removeu" ? "voltou ao padrão em" : h.acao === "desfez" ? "desfez a troca em" : "trocou"} <span className="text-[#684A97]">{h.local}</span> · {dataHora.format(new Date(h.em))}</p>
                {h.podeDesfazer && <BotaoVideo acao="desfazer" id={h.id} rotulo="Desfazer" confirmar="Voltar a logo ao que era antes dessa mudança?" />}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
