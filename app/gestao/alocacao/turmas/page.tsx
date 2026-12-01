import { AcaoComFormulario } from "@/components/ui/acao-formulario";
import { CABECALHO_SECAO } from "@/components/ui/botoes";
import { listarTurmas } from "@/lib/api/gestao/alocacao";
import { listEscolas } from "@/lib/api/gestao/entities";
import { exigirMembro } from "../../guard";
import { FormAlunos, FormCurso, FormEscola, FormSituacaoTurma, FormTurma } from "../forms";
import { STATUS_TURMA } from "../rotulos";

/**
 * Turmas e escolas (spec 014). Nada se apaga: cadastro errado se corrige em
 * "Editar", e turma fora de uso é encerrada ou marcada como "não abriu".
 */

function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

export default async function TurmasPage() {
  await exigirMembro("/gestao/alocacao/turmas", "coordenacao");
  const [turmas, escolas] = await Promise.all([listarTurmas(), listEscolas()]);
  const opcoesEscola = escolas.map((e) => ({ id: e.id, nome: `${e.nome} · ${e.cidade}` }));

  return (
    <div className="space-y-6">
      <section aria-labelledby="turmas" className="space-y-3">
        <div className={CABECALHO_SECAO}>
        <h2 id="turmas" className="text-xl font-semibold">
          Turmas ({turmas.length})
        </h2>
        <AcaoComFormulario rotulo="Nova turma"><FormTurma escolas={opcoesEscola} /></AcaoComFormulario>
        </div>
        <ul className="divide-y rounded-lg border bg-white shadow-sm">
          {turmas.map((t) => (
            <li key={t.id} className="space-y-3 p-4">
              <div>
                <p className="font-medium">
                  {t.nome}{" "}
                  <span className="ml-1 rounded-full bg-[#684A97]/10 px-2 py-0.5 text-xs font-medium text-[#684A97]">
                    {STATUS_TURMA[t.status]}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">{t.escolaNome}</p>
              </div>
              <ul className="space-y-2 border-l-2 border-[#684A97]/20 pl-3 text-sm">
                {t.cursos.map((c) => (
                  <li key={c.id}>
                    <details>
                      <summary className="min-h-11 md:min-h-8 flex items-center cursor-pointer">
                        <span className="font-medium">{c.modalidade}</span> · desde {dataBr(c.inicio)}
                        {c.fim && ` até ${dataBr(c.fim)}`}
                        {c.nAlunos !== null && ` · ${c.nAlunos} ${c.nAlunos === 1 ? "aluno" : "alunos"}`}
                      </summary>
                      <div className="pt-3">
                        <FormCurso key={[c.modalidade, c.inicio, c.fim, c.nAlunos].join("|")} turmaId={t.id} curso={c} />
                      </div>
                    </details>
                  </li>
                ))}
                <li>
                  <details>
                    <summary className="min-h-11 md:min-h-8 flex items-center cursor-pointer font-medium text-[#684A97]">Novo curso</summary>
                    <div className="pt-3">
                      <FormCurso key={t.cursos.length} turmaId={t.id} />
                    </div>
                  </details>
                </li>
              </ul>
              {/* As chaves remontam os formulários com o que foi salvo (ver a página do encontro). */}
              {/* Ações numa linha só; a que abre ocupa a largura toda. */}
              <div className="flex flex-wrap gap-x-6">
              <details className="text-sm open:basis-full">
                <summary className="flex min-h-11 cursor-pointer items-center font-medium text-[#684A97] md:min-h-8">
                  Mudar situação
                </summary>
                <FormSituacaoTurma key={`${t.status}|${t.motivo}`} turma={t} />
              </details>
              <details className="text-sm open:basis-full">
                <summary className="min-h-11 md:min-h-8 flex items-center cursor-pointer font-medium text-[#684A97]">
                  Alunos{t.alunos.length > 0 && ` (${t.alunos.length})`}
                </summary>
                <div className="pt-3">
                  <FormAlunos key={t.alunos.map((a) => a.id).join()} turma={t} />
                </div>
              </details>
              <details className="text-sm open:basis-full">
                <summary className="min-h-11 md:min-h-8 flex items-center cursor-pointer font-medium text-[#684A97]">Editar nome</summary>
                <div className="pt-3">
                  <FormTurma key={t.nome} escolas={opcoesEscola} turma={t} />
                </div>
              </details>
              </div>
            </li>
          ))}
          {turmas.length === 0 && <li className="p-4 text-sm text-muted-foreground">Nenhuma turma cadastrada.</li>}
        </ul>
      </section>

      <section aria-labelledby="escolas" className="space-y-3">
        <div className={CABECALHO_SECAO}>
        <h2 id="escolas" className="text-xl font-semibold">
          Escolas ({escolas.length})
        </h2>
        <AcaoComFormulario rotulo="Nova escola"><FormEscola /></AcaoComFormulario>
        </div>
        <ul className="grid gap-2 text-sm lg:grid-cols-2">
          {escolas.map((e) => (
            <li key={e.id} className="rounded-lg border bg-white p-3 shadow-sm">
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 font-medium text-[#684A97]">
                  <span className="text-gray-900">
                    {e.nome} · {e.categoria} · {e.cidade}
                  </span>
                  Editar
                </summary>
                <div className="pt-3">
                  <FormEscola key={[e.nome, e.categoria, e.cidade].join("|")} escola={e} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
