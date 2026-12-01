"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { confirmarEnvio } from "@/components/ui/confirmar";
import { BOTAO_PRIMARIO, BOTAO_SECUNDARIO } from "@/components/ui/botoes";
import type { EstadoAcao } from "@/lib/api/gestao/types";
import { Aviso } from "../equipe/forms";
import { trocarLogoAction } from "./actions";

const MAX = 2 * 1024 * 1024;
const TIPOS = ["image/png", "image/webp", "image/jpeg"];

/** Como a logo fica de verdade: no topo roxo da trilha, ao lado da bolinha do Minds. */
export function Previa({ url, rotulo }: { url: string | null; rotulo: string }) {
  return (
    <figure className="space-y-1">
      <div className="flex h-20 items-center gap-3 rounded-lg bg-[#684A97] px-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo do Minds, fixo */}
        <img src="/lg2/jornada/assets/minds.svg" alt="" className="h-9 w-9" />
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- prévia local ou do armazenamento
          <img src={url} alt="" className="h-10 max-w-[220px] object-contain" />
        ) : (
          <span className="text-2xl font-bold text-[#FFD300]">Empreenda+</span>
        )}
      </div>
      <figcaption className="text-xs text-muted-foreground">{rotulo}</figcaption>
    </figure>
  );
}

/**
 * Lê a imagem no navegador antes de enviar: tipo, tamanho, medidas e se tem fundo.
 * Fundo cheio vira um quadrado no topo roxo; avisa, mas deixa a pessoa decidir.
 */
async function analisar(arquivo: File): Promise<{ erro?: string; aviso?: string }> {
  if (!TIPOS.includes(arquivo.type)) return { erro: "Use PNG, WebP ou JPG (de preferência PNG com fundo transparente)." };
  if (arquivo.size > MAX) return { erro: "Arquivo grande demais: o limite é 2 MB." };
  const bitmap = await createImageBitmap(arquivo).catch(() => null);
  if (!bitmap) return { erro: "Não consegui abrir essa imagem. Exporte de novo em PNG." };
  if (bitmap.width < 300) return { erro: `A imagem é pequena (${bitmap.width} px de largura); fica borrada. Use pelo menos 600 px.` };
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return {};
  ctx.drawImage(bitmap, 0, 0);
  const cantos = [[0, 0], [bitmap.width - 1, 0], [0, bitmap.height - 1], [bitmap.width - 1, bitmap.height - 1]];
  const opaco = cantos.every(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3] > 250);
  return opaco ? { aviso: "Essa imagem tem fundo (não é transparente): no site vai aparecer como um retângulo. Se der, exporte em PNG sem fundo." } : {};
}

export function FormLogo({ chave, atual }: { chave: string; atual: string | null }) {
  const [estado, acao, enviando] = useActionState<EstadoAcao | null, FormData>(trocarLogoAction, null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [analise, setAnalise] = useState<{ erro?: string; aviso?: string }>({});
  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa); }, [previa]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Previa url={atual} rotulo="Agora" />
        <Previa url={previa ?? atual} rotulo={previa ? "Vai ficar" : "Escolha um arquivo para ver aqui"} />
      </div>
      <form
        action={acao}
        onSubmit={confirmarEnvio("Trocar a logo do Empreenda+? Quem abrir a trilha já vai ver a nova.", { rotulo: "Trocar" })}
        className="flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="chave" value={chave} />
        <input type="hidden" name="esperado" value={atual ?? ""} />
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Arquivo da logo (PNG sem fundo, até 2 MB)</span>
          <input
            name="arquivo" type="file" accept="image/png,image/webp,image/jpeg" required
            onChange={async (e) => {
              const f = e.target.files?.[0];
              setPrevia(f ? URL.createObjectURL(f) : null);
              setAnalise(f ? await analisar(f) : {});
            }}
            className="block text-sm"
          />
        </label>
        <Button type="submit" disabled={enviando || !previa || Boolean(analise.erro)} className={BOTAO_PRIMARIO}>
          {enviando ? "Enviando…" : "Trocar logo"}
        </Button>
      </form>
      {analise.erro && <p role="alert" className="text-sm text-[#E8473A]">{analise.erro}</p>}
      {analise.aviso && <p role="status" className="text-sm text-[#684A97]">{analise.aviso}</p>}
      {estado && <Aviso estado={estado} />}
      {atual && (
        <form action={acao} onSubmit={confirmarEnvio("Voltar ao “Empreenda+” escrito em letras? Dá para desfazer nas últimas mudanças.", { rotulo: "Voltar ao padrão" })}>
          <input type="hidden" name="chave" value={chave} />
          <input type="hidden" name="esperado" value={atual} />
          <input type="hidden" name="acao" value="padrao" />
          <button type="submit" className={BOTAO_SECUNDARIO}>Voltar ao padrão</button>
        </form>
      )}
    </div>
  );
}
