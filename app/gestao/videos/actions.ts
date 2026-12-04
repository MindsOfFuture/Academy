"use server";

import { revalidatePath } from "next/cache";
import { ensureGestaoMember } from "@/lib/api/gestao/auth";
import { minhasPermissoes, pode } from "@/lib/api/gestao/permissoes";
import { salvarTreinamento } from "@/lib/api/gestao/treinamentos";
import { desfazerAlteracao, moverVideoEtapa, removerVideoEtapa, salvarVideoEtapa, trocarVideoAula } from "@/lib/api/gestao/videos";
import type { EstadoAcao } from "@/lib/api/gestao/types";
import { falha, mensagemDeErro, sucesso } from "@/lib/api/gestao/validacao";
import { youtubeId } from "@/lib/youtube";
import { statusVideo } from "@/lib/youtube-status";

/**
 * Vídeos do site (Empreenda+, aulas dos cursos, treinamentos). Só quem tem a
 * permissão "videos" (ou a coordenação); o banco confere de novo em cada função.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEM_PERMISSAO = "Você não tem a permissão de vídeos. Peça à coordenação.";

async function negado(): Promise<string | null> {
  try {
    const papel = await ensureGestaoMember();
    return pode(papel, await minhasPermissoes(), "videos") ? null : SEM_PERMISSAO;
  } catch (error) {
    return error instanceof Error ? error.message : "Acesso negado.";
  }
}

function uuid(valor: FormDataEntryValue | null): string | null {
  const v = String(valor ?? "");
  return UUID.test(v) ? v : null;
}

/** As funções de vídeo do banco já falam com a equipe (troca simultânea, duplicado, desfazer); o resto vira mensagem genérica. */
const FRASES_DO_BANCO = /^(Outra pessoa trocou|Esse vídeo|Essa troca|Essa alteração|Aula em vídeo|Acesso negado\. Peça|Link do YouTube|Título com)/;
function erroVideo(error: unknown): string {
  const texto = error instanceof Error ? error.message : "";
  return FRASES_DO_BANCO.test(texto) ? texto : mensagemDeErro(error);
}

function atualizar() {
  revalidatePath("/gestao/videos");
  revalidatePath("/gestao/treinamentos");
}

/**
 * Um formulário só para os três lugares. `tipo` diz onde:
 *  - empreenda: `id` vazio inclui na etapa `modulo` (0 = abertura do app); com `id` troca aquele vídeo;
 *  - aula: `id` da aula (só troca);
 *  - treinamento: `numero` do vídeo (inclui ou troca).
 */
export async function salvarVideoAction(_anterior: EstadoAcao | null, form: FormData): Promise<EstadoAcao> {
  const motivo = await negado();
  if (motivo) return falha(motivo);
  const tipo = form.get("tipo");
  const titulo = String(form.get("titulo") ?? "").trim();
  const codigo = youtubeId(String(form.get("link") ?? ""));
  const limite = tipo === "empreenda" ? 120 : 200;
  if (titulo.length < 3 || titulo.length > limite) return falha(`Informe um título com 3 a ${limite} letras.`);
  if (!codigo) return falha("Cole o link do vídeo no YouTube (por exemplo, https://youtube.com/shorts/...).");
  // O que a pessoa viu na tela antes de trocar: se outra pessoa trocou nesse meio-tempo, o banco recusa.
  const esperado = String(form.get("esperado") ?? "") || null;
  if (codigo === youtubeId(esperado ?? "")) return falha("Esse já é o vídeo de agora. Cole o link do vídeo novo.");
  // Vídeo privado, apagado ou link errado não chega a quem assiste.
  if ((await statusVideo(codigo)) === "indisponivel") {
    return falha("Esse vídeo não abre no YouTube. Confira se ele está como \"Não listado\" ou \"Público\" (não \"Privado\") e se o link está completo.");
  }
  try {
    if (tipo === "empreenda") {
      const id = form.get("id") ? uuid(form.get("id")) : null;
      if (form.get("id") && !id) return falha("Vídeo não encontrado.");
      // Campo vazio não pode virar 0 (a abertura) sem a pessoa escolher.
      const modulo = String(form.get("modulo") ?? "").trim() === "" ? NaN : Number(form.get("modulo"));
      if (!Number.isInteger(modulo) || modulo < 0 || modulo > 10) return falha("Escolha onde o vídeo aparece: a abertura ou uma etapa de 1 a 10.");
      await salvarVideoEtapa(id, modulo, titulo, codigo, esperado);
      atualizar();
      const onde = modulo === 0 ? "na abertura" : `na Etapa ${modulo}`;
      return sucesso(id ? `Vídeo trocado ${onde} do Empreenda+.` : `Vídeo incluído ${onde} do Empreenda+.`);
    }
    if (tipo === "aula") {
      const id = uuid(form.get("id"));
      if (!id) return falha("Aula não encontrada.");
      await trocarVideoAula(id, titulo, codigo, esperado);
      atualizar();
      return sucesso("Vídeo da aula trocado.");
    }
    if (tipo === "treinamento") {
      const numero = Number(form.get("numero"));
      if (!Number.isInteger(numero) || numero < 1 || numero > 999) return falha("Informe o número do vídeo (1 a 999).");
      await salvarTreinamento(numero, titulo, codigo, esperado);
      atualizar();
      return sucesso(`Treinamento ${numero} salvo.`);
    }
  } catch (error) {
    return falha(erroVideo(error));
  }
  return falha("Não foi possível saber onde salvar o vídeo.");
}

export async function moverVideoAction(_anterior: EstadoAcao | null, form: FormData): Promise<EstadoAcao> {
  const motivo = await negado();
  if (motivo) return falha(motivo);
  const id = uuid(form.get("id"));
  if (!id) return falha("Vídeo não encontrado.");
  try {
    await moverVideoEtapa(id, form.get("direcao") === "subir");
  } catch (error) {
    return falha(erroVideo(error));
  }
  atualizar();
  return sucesso("Ordem atualizada.");
}

export async function removerVideoAction(_anterior: EstadoAcao | null, form: FormData): Promise<EstadoAcao> {
  const motivo = await negado();
  if (motivo) return falha(motivo);
  const id = uuid(form.get("id"));
  if (!id) return falha("Vídeo não encontrado.");
  try {
    await removerVideoEtapa(id);
  } catch (error) {
    return falha(erroVideo(error));
  }
  atualizar();
  return sucesso("Vídeo removido do Empreenda+.");
}

export async function desfazerVideoAction(_anterior: EstadoAcao | null, form: FormData): Promise<EstadoAcao> {
  const motivo = await negado();
  if (motivo) return falha(motivo);
  const id = uuid(form.get("id"));
  if (!id) return falha("Alteração não encontrada.");
  try {
    await desfazerAlteracao(id);
  } catch (error) {
    return falha(erroVideo(error));
  }
  atualizar();
  return sucesso("Desfeito: o vídeo voltou ao que era antes.");
}
