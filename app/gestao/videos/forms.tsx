"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmarEnvio } from "@/components/ui/confirmar";
import { BOTAO_PERIGO, BOTAO_PRIMARIO, BOTAO_SECUNDARIO } from "@/components/ui/botoes";
import type { EstadoAcao } from "@/lib/api/gestao/types";
import { Aviso, rotuloCampo } from "../equipe/forms";
import { moverVideoAction, removerVideoAction, salvarVideoAction } from "./actions";
import { ETAPAS } from "./etapas";

type Acao = (anterior: EstadoAcao | null, form: FormData) => Promise<EstadoAcao>;

/** Incluir (sem `video`) ou trocar título/link de um vídeo que já está na etapa. */
export function FormVideo({ video, etapa }: { video?: { id: string; titulo: string; youtubeId: string }; etapa?: number }) {
  const [estado, acao, enviando] = useActionState<EstadoAcao | null, FormData>(salvarVideoAction, null);
  const trocar = Boolean(video);
  return (
    <form action={acao} className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
      {!trocar && (
        <p className="text-sm text-muted-foreground">
          Suba o vídeo no YouTube como &quot;Não listado&quot; e cole o link aqui. Ele entra no fim da lista da etapa e já aparece para quem usa o Empreenda+.
        </p>
      )}
      {video && <input type="hidden" name="id" value={video.id} />}
      {trocar ? (
        <input type="hidden" name="modulo" value={etapa} />
      ) : (
        <label className="block space-y-1">
          <span className={rotuloCampo}>Etapa</span>
          <select name="modulo" required defaultValue={etapa ?? ""} className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm md:h-9">
            <option value="" disabled>Escolha a etapa</option>
            {ETAPAS.map((e) => <option key={e.n} value={e.n}>Etapa {e.n} · {e.nome}</option>)}
          </select>
        </label>
      )}
      <label className="block space-y-1">
        <span className={rotuloCampo}>Título</span>
        <Input name="titulo" required minLength={3} maxLength={120} defaultValue={video?.titulo} placeholder="Ex.: O que é capital de giro" />
      </label>
      <label className="block space-y-1">
        <span className={rotuloCampo}>Link do YouTube</span>
        <Input name="link" required placeholder="https://youtube.com/shorts/..." defaultValue={video ? `https://youtube.com/shorts/${video.youtubeId}` : undefined} />
      </label>
      {estado && <Aviso estado={estado} />}
      <Button type="submit" disabled={enviando} className={BOTAO_PRIMARIO}>
        {enviando ? "Salvando…" : trocar ? "Salvar troca" : "Incluir vídeo"}
      </Button>
    </form>
  );
}

export function BotaoVideo({ acao, id, rotulo, extra, confirmar, perigo, rotuloAcessivel }: {
  acao: "subir" | "descer" | "remover"; id: string; rotulo: string; extra?: Record<string, string>;
  confirmar?: string; perigo?: boolean; rotuloAcessivel?: string;
}) {
  const fn: Acao = acao === "remover" ? removerVideoAction : moverVideoAction;
  const [estado, executar, enviando] = useActionState<EstadoAcao | null, FormData>(fn, null);
  return (
    <form action={executar} onSubmit={confirmar ? confirmarEnvio(confirmar, { rotulo, destrutivo: perigo }) : undefined} className="inline-flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      {acao !== "remover" && <input type="hidden" name="direcao" value={acao} />}
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" disabled={enviando} aria-label={rotuloAcessivel} className={perigo ? BOTAO_PERIGO : BOTAO_SECUNDARIO}>{rotulo}</button>
      {estado && !estado.ok && <Aviso estado={estado} />}
    </form>
  );
}
