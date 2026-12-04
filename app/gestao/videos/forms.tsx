"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmarEnvio } from "@/components/ui/confirmar";
import { BOTAO_PERIGO, BOTAO_PRIMARIO, BOTAO_SECUNDARIO } from "@/components/ui/botoes";
import type { EstadoAcao } from "@/lib/api/gestao/types";
import { youtubeId } from "@/lib/youtube";
import { Aviso, rotuloCampo } from "../equipe/forms";
import { desfazerVideoAction, moverVideoAction, removerVideoAction, salvarVideoAction } from "./actions";
import { ABERTURA, ETAPAS, lugarEmpreenda } from "./etapas";

type Acao = (anterior: EstadoAcao | null, form: FormData) => Promise<EstadoAcao>;

/** Capa do vídeo do YouTube; sem vídeo válido, um aviso no lugar (é o que precisa de troca). */
export function Miniatura({ id, rotulo, pequena, status }: { id: string | null; rotulo?: string; pequena?: boolean; status?: "ok" | "indisponivel" | "desconhecido" }) {
  const quebrado = !id || status === "indisponivel";
  const tamanho = pequena ? "h-14 w-24" : "h-24 w-40";
  return (
    <figure className="shrink-0 space-y-1">
      {!quebrado ? (
        // eslint-disable-next-line @next/next/no-img-element -- capa externa do YouTube, sem otimização
        <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" className={`${tamanho} rounded-md border object-cover`} loading="lazy" />
      ) : (
        <div className={`${tamanho} grid place-items-center rounded-md border border-dashed border-[#E8473A] bg-[#E8473A]/5 p-1 text-center text-xs text-[#E8473A]`}>
          {id ? "Não abre no YouTube" : "Sem vídeo"}
        </div>
      )}
      {rotulo && <figcaption className="text-center text-xs text-muted-foreground">{rotulo}</figcaption>}
    </figure>
  );
}

type Tipo = "empreenda" | "aula" | "treinamento";

/**
 * Incluir ou trocar um vídeo em qualquer lugar do site. Mostra sempre ONDE está
 * mexendo e o vídeo de agora ao lado do novo, e pede confirmação com o nome do lugar.
 */
export function FormVideo({ tipo, onde, atual, ocultos, escolherEtapa, numeroInicial }: {
  tipo: Tipo;
  onde: string;
  atual?: { titulo: string; youtubeId: string | null; status?: "ok" | "indisponivel" | "desconhecido" };
  ocultos?: Record<string, string>;
  escolherEtapa?: boolean;
  numeroInicial?: number;
}) {
  const [estado, acao, enviando] = useActionState<EstadoAcao | null, FormData>(salvarVideoAction, null);
  const [link, setLink] = useState(atual?.youtubeId ? `https://youtube.com/watch?v=${atual.youtubeId}` : "");
  const [etapa, setEtapa] = useState("");
  const novo = youtubeId(link);
  const trocando = Boolean(atual);
  const lugar = escolherEtapa ? (etapa ? lugarEmpreenda(Number(etapa)) : "Empreenda+ (escolha onde)") : onde;
  const pergunta = trocando
    ? `Trocar o vídeo "${atual!.titulo}" em ${lugar}? Quem abrir lá já vai ver o novo.`
    : `Incluir este vídeo em ${lugar}?`;
  return (
    <form action={acao} onSubmit={confirmarEnvio(pergunta, { rotulo: trocando ? "Trocar" : "Incluir" })} className="space-y-3 rounded-xl border bg-white p-4 text-left shadow-sm">
      <input type="hidden" name="tipo" value={tipo} />
      {ocultos && Object.entries(ocultos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <p className="rounded-lg bg-[#684A97]/10 px-3 py-2 text-sm">
        <span className="text-muted-foreground">{trocando ? "Você está trocando:" : "Você está incluindo em:"}</span>{" "}
        <strong className="text-[#684A97]">{lugar}{trocando ? ` › ${atual!.titulo}` : ""}</strong>
      </p>
      {escolherEtapa && (
        <label className="block space-y-1">
          <span className={rotuloCampo}>Onde aparece</span>
          <select name="modulo" required value={etapa} onChange={(e) => setEtapa(e.target.value)} className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm md:h-9">
            <option value="" disabled>Escolha onde</option>
            <option value={ABERTURA.n}>Abertura · {ABERTURA.nome}</option>
            {ETAPAS.map((e) => <option key={e.n} value={e.n}>Etapa {e.n} · {e.nome}</option>)}
          </select>
        </label>
      )}
      {tipo === "treinamento" && !trocando && (
        <label className="block space-y-1">
          <span className={rotuloCampo}>Número</span>
          <Input name="numero" type="number" min={1} max={999} required defaultValue={numeroInicial} className="w-28" />
        </label>
      )}
      <label className="block space-y-1">
        <span className={rotuloCampo}>Título</span>
        <Input name="titulo" required minLength={3} maxLength={tipo === "empreenda" ? 120 : 200} defaultValue={atual?.titulo} />
      </label>
      <label className="block space-y-1">
        <span className={rotuloCampo}>Link do YouTube</span>
        <Input name="link" required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtube.com/shorts/..." />
      </label>
      <div className="flex flex-wrap items-center gap-3" aria-live="polite">
        {trocando && <Miniatura id={atual!.youtubeId} status={atual!.status} rotulo="Agora" />}
        {trocando && <span aria-hidden className="text-2xl text-[#684A97]">→</span>}
        <Miniatura id={novo} rotulo={trocando ? "Vai ficar" : "Vídeo novo"} />
        {link && !novo && <p role="alert" className="text-sm text-[#E8473A]">Esse link não é de um vídeo do YouTube.</p>}
      </div>
      {estado && <Aviso estado={estado} />}
      <Button type="submit" disabled={enviando || !novo} className={BOTAO_PRIMARIO}>
        {enviando ? "Salvando…" : trocando ? "Trocar vídeo" : "Incluir vídeo"}
      </Button>
    </form>
  );
}

export function BotaoVideo({ acao, id, rotulo, confirmar, perigo, rotuloAcessivel }: {
  acao: "subir" | "descer" | "remover" | "desfazer"; id: string; rotulo: string;
  confirmar?: string; perigo?: boolean; rotuloAcessivel?: string;
}) {
  const fn: Acao = acao === "remover" ? removerVideoAction : acao === "desfazer" ? desfazerVideoAction : moverVideoAction;
  const [estado, executar, enviando] = useActionState<EstadoAcao | null, FormData>(fn, null);
  return (
    <form action={executar} onSubmit={confirmar ? confirmarEnvio(confirmar, { rotulo, destrutivo: perigo }) : undefined} className="inline-flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      {(acao === "subir" || acao === "descer") && <input type="hidden" name="direcao" value={acao} />}
      <button type="submit" disabled={enviando} aria-label={rotuloAcessivel} className={perigo ? BOTAO_PERIGO : BOTAO_SECUNDARIO}>{rotulo}</button>
      {estado && <Aviso estado={estado} />}
    </form>
  );
}
