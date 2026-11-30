import { redirect } from "next/navigation";
import { usuarioDaRequisicao } from "@/lib/supabase/server";

const JORNADA = "/lg2/jornada/index.html";
const ORIGENS = new Set(["lancamento", "divulgacao", "whatsapp", "instagram", "email"]);

/**
 * Entrada do teste do Laboratório de Gestão: usa a conta normal do site.
 * Quem já entrou vai direto para a jornada; quem não entrou cria a conta
 * (ou entra) e volta para a jornada. O ?origem= do link de divulgação segue
 * até a jornada, que conta só a categoria (nada da pessoa).
 */
export default async function TestePage({
  searchParams,
}: {
  searchParams: Promise<{ origem?: string | string[] }>;
}) {
  const { origem } = await searchParams;
  const valor = typeof origem === "string" && ORIGENS.has(origem) ? origem : null;
  const destino = valor ? `${JORNADA}?origem=${valor}` : JORNADA;
  const usuario = await usuarioDaRequisicao();
  if (usuario) redirect(destino);
  redirect(`/auth?${new URLSearchParams({ next: destino, modo: "cadastro" }).toString()}`);
}
