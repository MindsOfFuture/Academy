import type { Alocacao, Encontro } from "@/lib/api/gestao/types";
import { FUNCAO, SITUACAO } from "./rotulos";

/**
 * Peças da página do encontro usadas pela coordenação (`/gestao/alocacao/[id]`)
 * e pelo bolsista (`/gestao/encontro/[id]`, spec 016).
 */

export function dataHoraBr(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

/** Concluir só depois da hora de início (decisão 10 da spec 014), no horário de Brasília. */
export function jaComecou(encontro: Pick<Encontro, "data" | "inicio">): boolean {
  const agora = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date()); // "2026-10-05 13:00"
  return `${encontro.data} ${encontro.inicio ?? "00:00"}` <= agora;
}

/** Cor da etiqueta de situação: faltas em coral, o resto em roxo claro ou cinza. */
function corSituacao(situacao: Alocacao["situacao"]): string {
  if (situacao.startsWith("falt")) return "bg-[#E8473A]/10 text-[#E8473A]";
  if (situacao === "prevista" || situacao === "cumprida") return "bg-[#684A97]/10 text-[#684A97]";
  return "bg-gray-100 text-gray-600";
}

/** `mostrarAtraso`: só na página da coordenação. */
export function Resumo({ a, mostrarAtraso = false }: { a: Alocacao; mostrarAtraso?: boolean }) {
  const detalhes = [
    a.inicio && `das ${a.inicio} às ${a.fim}`,
    mostrarAtraso && a.atrasoMinutos && `atraso de ${a.atrasoMinutos} min`,
    a.cobertoPorNome &&
      (a.situacao === "substituida" ? `substituída por ${a.cobertoPorNome}` : `coberta por ${a.cobertoPorNome}`),
  ].filter(Boolean);
  return (
    <div className="min-w-0 text-sm">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium">{a.bolsistaNome}</span>
        <span className="rounded-full bg-[#684A97]/10 px-2 py-0.5 text-xs font-medium text-[#684A97]">
          {FUNCAO[a.funcao]}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${corSituacao(a.situacao)}`}>
          {SITUACAO[a.situacao]}
        </span>
      </p>
      {detalhes.length > 0 && <p className="mt-0.5 text-xs text-gray-600">{detalhes.join(" · ")}</p>}
      {a.motivo && <p className="mt-0.5 text-xs text-muted-foreground">{a.motivo}</p>}
      {a.notaEncerramento ? (
        <p className="mt-1 whitespace-pre-line border-l-2 border-[#684A97]/40 pl-2 italic text-gray-700">
          {a.notaEncerramento}
        </p>
      ) : (
        <p className="mt-1 text-xs text-gray-400">Ainda sem nota de encerramento</p>
      )}
    </div>
  );
}

/** Quem esteve no encontro e ainda deve a nota de encerramento. */
export function faltamNotas(encontro: Encontro): Alocacao[] {
  return encontro.alocacoes.filter(
    (a) => (a.situacao === "prevista" || a.situacao === "cumprida") && !a.notaEncerramento,
  );
}

/**
 * Resumo do encontro em números. A lista de quem ainda deve a nota só aparece
 * enquanto o encontro já começou e não foi concluído nem cancelado.
 */
export function NotasPendentes({ encontro }: { encontro: Encontro }) {
  const total = encontro.alocacoes.length;
  if (total === 0) return null;
  const pendente = !encontro.concluidoEm && !encontro.canceladoEm && jaComecou(encontro);
  const faltam = pendente ? faltamNotas(encontro) : [];
  const numeros: [string, string | number][] = [
    ["Na equipe", total],
    ["Cumpriram", encontro.alocacoes.filter((a) => a.situacao === "cumprida").length],
    ["Faltaram", encontro.alocacoes.filter((a) => a.situacao.startsWith("falt")).length],
    ["Notas escritas", `${encontro.alocacoes.filter((a) => a.notaEncerramento).length} de ${total}`],
  ];
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {numeros.map(([rotulo, valor]) => (
          <div key={rotulo} className="rounded-md bg-[#684A97]/5 p-2">
            <p className="text-lg font-semibold text-[#684A97]">{valor}</p>
            <p className="text-xs text-gray-600">{rotulo}</p>
          </div>
        ))}
      </div>
      {faltam.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-[#684A97] md:min-h-8">
            Quem ainda não escreveu a nota ({faltam.length})
          </summary>
          <p className="text-sm text-gray-700">
            {faltam.map((a) => a.bolsistaNome).join(", ")}. O encontro se conclui sozinho com a última nota.
          </p>
        </details>
      )}
    </div>
  );
}

export function Relatorio({ encontro }: { encontro: Encontro }) {
  if (!encontro.concluidoEm && !encontro.relatorio) return null;
  return (
    <div className="space-y-1 rounded-md bg-[#684A97]/10 p-3 text-sm text-gray-900">
      {encontro.concluidoEm && <p className="font-medium">Concluído em {dataHoraBr(encontro.concluidoEm)}.</p>}
      {encontro.relatorio && <p className="whitespace-pre-line">{encontro.relatorio}</p>}
    </div>
  );
}
