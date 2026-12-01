"use server";

import { revalidatePath } from "next/cache";
import { ensureGestaoMember } from "@/lib/api/gestao/auth";
import { ehLugarImagem, enviarImagem, MAX_BYTES, salvarImagem, tipoReal } from "@/lib/api/gestao/marca";
import { minhasPermissoes, pode } from "@/lib/api/gestao/permissoes";
import type { EstadoAcao } from "@/lib/api/gestao/types";
import { falha, mensagemDeErro, sucesso } from "@/lib/api/gestao/validacao";

/** Logos do site: só quem tem a permissão "marca" (ou a coordenação); o banco confere de novo. */

const FRASES_DO_BANCO = /^(Outra pessoa trocou|Acesso negado\. Peça|Esse lugar)/;
const erro = (e: unknown) => (e instanceof Error && FRASES_DO_BANCO.test(e.message) ? e.message : mensagemDeErro(e));

async function negado(): Promise<string | null> {
  try {
    return pode(await ensureGestaoMember(), await minhasPermissoes(), "marca") ? null : "Você não tem a permissão de logos. Peça à coordenação.";
  } catch (e) {
    return e instanceof Error ? e.message : "Acesso negado.";
  }
}

export async function trocarLogoAction(_anterior: EstadoAcao | null, form: FormData): Promise<EstadoAcao> {
  const motivo = await negado();
  if (motivo) return falha(motivo);
  const chave = form.get("chave");
  if (!ehLugarImagem(chave)) return falha("Escolha onde a logo vai.");
  const esperado = String(form.get("esperado") ?? "") || null;
  const padrao = form.get("acao") === "padrao";
  try {
    if (padrao) {
      await salvarImagem(chave, null, esperado);
      revalidatePath("/gestao/logos");
      return sucesso("Pronto: o site voltou a usar o padrão.");
    }
    const arquivo = form.get("arquivo");
    if (!(arquivo instanceof File) || arquivo.size === 0) return falha("Escolha o arquivo da logo.");
    if (arquivo.size > MAX_BYTES) return falha("Arquivo grande demais: o limite é 2 MB. Exporte em PNG menor.");
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const tipo = tipoReal(bytes);
    if (!tipo) return falha("Esse arquivo não é uma imagem PNG, WebP ou JPG. Exporte de novo em PNG.");
    const url = await enviarImagem(bytes, tipo);
    await salvarImagem(chave, url, esperado);
  } catch (e) {
    return falha(erro(e));
  }
  revalidatePath("/gestao/logos");
  return sucesso("Logo trocada. Já aparece no Empreenda+.");
}
