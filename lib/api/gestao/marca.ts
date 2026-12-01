import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Lugares do site com logo trocável pela gestão (chave do banco -> como aparece para a equipe). */
export const LUGARES_IMAGEM = {
  empreenda_logo: {
    nome: "Logo do Empreenda+",
    onde: "Capa e topo da trilha do Empreenda+. A bolinha do Minds continua ao lado.",
    padrao: "Sem logo enviada, o site escreve “Empreenda+” em letras.",
  },
} as const;
export type LugarImagem = keyof typeof LUGARES_IMAGEM;
export const ehLugarImagem = (v: unknown): v is LugarImagem => typeof v === "string" && Object.prototype.hasOwnProperty.call(LUGARES_IMAGEM, v);

export interface ImagemSite { chave: LugarImagem; url: string | null; atualizadoEm: string; atualizadoPor: string }

const BUCKET = "site-media";
export const TIPOS_IMAGEM = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" } as const;
export const MAX_BYTES = 2 * 1024 * 1024;

export async function listarImagens(): Promise<ImagemSite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("site_imagens");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { chave: string; url: string | null; atualizado_em: string; atualizado_por: string }[])
    .filter((i) => ehLugarImagem(i.chave))
    .map((i) => ({ chave: i.chave as LugarImagem, url: i.url, atualizadoEm: i.atualizado_em, atualizadoPor: i.atualizado_por }));
}

/** Confere pelo conteúdo (não pelo nome) que o arquivo é mesmo PNG, WebP ou JPEG. */
export function tipoReal(bytes: Uint8Array): keyof typeof TIPOS_IMAGEM | null {
  const b = (i: number) => bytes[i];
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (String.fromCharCode(b(0), b(1), b(2), b(3)) === "RIFF" && String.fromCharCode(b(8), b(9), b(10), b(11)) === "WEBP") return "image/webp";
  return null;
}

/** Envia o arquivo (nome sorteado, nunca sobrescreve: a versão antiga fica para o desfazer) e devolve o endereço. */
export async function enviarImagem(bytes: Uint8Array, tipo: keyof typeof TIPOS_IMAGEM): Promise<string> {
  const supabase = await createClient();
  const caminho = `marca/${crypto.randomUUID()}.${TIPOS_IMAGEM[tipo]}`;
  const envio = await supabase.storage.from(BUCKET).upload(caminho, bytes, { contentType: tipo, upsert: false });
  if (envio.error) throw new Error(envio.error.message);
  return supabase.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;
}

export async function salvarImagem(chave: LugarImagem, url: string | null, esperado: string | null): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("site_imagem_salvar", { p_chave: chave, p_url: url, p_esperado: esperado });
  if (error) throw new Error(error.message);
}
