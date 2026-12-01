// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { sqlDaMigracao } from "./helpers/gestao";

const COORD = "10000000-0000-4000-8000-000000000001";
const BOLSISTA = "20000000-0000-4000-8000-000000000001";
const DESLIGADO = "20000000-0000-4000-8000-000000000002";
const ALUNO = "30000000-0000-4000-8000-000000000001";

describe("vídeos das etapas do Empreenda+", () => {
  const db = new PGlite();
  const como = async <T>(uid: string | null, sql: string) => {
    await db.exec(uid ? `set role authenticated; set request.jwt.claim.sub = '${uid}'` : "set role authenticated; set request.jwt.claim.sub = ''");
    try { return (await db.query<T>(sql)).rows; } finally { await db.exec("reset role; reset request.jwt.claim.sub"); }
  };

  beforeAll(async () => {
    await db.exec(`
      create role anon nologin; create role authenticated nologin; create role service_role nologin;
      create schema auth; create table auth.users (id uuid primary key);
      insert into auth.users values ('${COORD}'), ('${BOLSISTA}'), ('${DESLIGADO}'), ('${ALUNO}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table public.user_profile (id uuid primary key, full_name text, email text);
      insert into public.user_profile values ('${COORD}', 'Cris', 'c@x'), ('${BOLSISTA}', 'Laura', 'l@x'), ('${DESLIGADO}', 'Beto', 'b@x'), ('${ALUNO}', 'Zé', 'z@x');
      create schema gestao;
      create table gestao.papel_membro (user_profile_id uuid primary key, coordenacao boolean not null default false,
        bolsista boolean not null default false, teste boolean not null default false, desligado_em timestamptz);
      insert into gestao.papel_membro values ('${COORD}', true, false, false, null), ('${BOLSISTA}', false, true, false, null),
        ('${DESLIGADO}', false, true, false, now());
      create function public.gestao_membro_papel() returns text language sql stable security definer as $$
        select case when m.coordenacao then 'coordenacao' when m.bolsista then 'bolsista' end
        from gestao.papel_membro m where m.user_profile_id = auth.uid() and m.desligado_em is null
      $$;
      grant usage on schema public to authenticated;
    `);
    await db.exec(sqlDaMigracao("20261202_lg2_videos_editaveis"));
  });
  afterAll(() => db.close());

  it("bolsista inclui no fim da etapa e troca o link; quem está fora da equipe não mexe", async () => {
    await como(BOLSISTA, "select public.lg2_video_salvar(null, 6, 'Investimento inicial', 'aaaaaaaaaaa')");
    await como(COORD, "select public.lg2_video_salvar(null, 6, 'Capital de giro', 'bbbbbbbbbbb')");
    await expect(como(ALUNO, "select public.lg2_video_salvar(null, 6, 'Intruso', 'ccccccccccc')")).rejects.toThrow(/Acesso negado/);
    await expect(como(DESLIGADO, "select public.lg2_video_salvar(null, 6, 'Intruso', 'ccccccccccc')")).rejects.toThrow(/Acesso negado/);
    await expect(como(BOLSISTA, "select public.lg2_video_salvar(null, 11, 'Fora', 'ccccccccccc')")).rejects.toThrow(/check/);
    await expect(como(BOLSISTA, "select public.lg2_video_salvar(null, 6, 'Ruim', 'nao-e-id')")).rejects.toThrow(/check/);

    const [{ id }] = await como<{ id: string }>(COORD, "select id from public.lg2_videos_gestao() where titulo = 'Investimento inicial'");
    await como(BOLSISTA, `select public.lg2_video_salvar('${id}', 6, '  O que é investimento inicial?  ', 'ddddddddddd')`);
    expect(await como(COORD, "select modulo, posicao, titulo, youtube_id, atualizado_por from public.lg2_videos_gestao()")).toEqual([
      { modulo: 6, posicao: 1, titulo: "O que é investimento inicial?", youtube_id: "ddddddddddd", atualizado_por: "Laura" },
      { modulo: 6, posicao: 2, titulo: "Capital de giro", youtube_id: "bbbbbbbbbbb", atualizado_por: "Cris" },
    ]);
  });

  it("qualquer pessoa logada vê a lista da trilha, na ordem; ninguém lê a tabela direto", async () => {
    const [{ id }] = await como<{ id: string }>(BOLSISTA, "select id from public.lg2_videos_gestao() where titulo = 'Capital de giro'");
    await como(BOLSISTA, `select public.lg2_video_mover('${id}', true)`);
    await como(BOLSISTA, `select public.lg2_video_mover('${id}', true)`); // já é o primeiro: nada muda
    expect(await como(ALUNO, "select modulo, titulo, youtube_id from public.lg2_videos()")).toEqual([
      { modulo: 6, titulo: "Capital de giro", youtube_id: "bbbbbbbbbbb" },
      { modulo: 6, titulo: "O que é investimento inicial?", youtube_id: "ddddddddddd" },
    ]);
    expect(await como(null, "select * from public.lg2_videos()")).toEqual([]);
    expect(await como(ALUNO, "select * from public.lg2_videos_gestao()")).toEqual([]);
    await expect(como(COORD, "select * from public.lg2_video")).rejects.toThrow(/permission denied/);
    await expect(como(COORD, "insert into public.lg2_video (modulo, posicao, titulo, youtube_id) values (1, 1, 'xxx', 'aaaaaaaaaaa')")).rejects.toThrow(/permission denied/);
  });

  it("remover tira o vídeo da trilha; aluno não remove", async () => {
    const [{ id }] = await como<{ id: string }>(COORD, "select id from public.lg2_videos_gestao() where titulo = 'Capital de giro'");
    await expect(como(ALUNO, `select public.lg2_video_remover('${id}')`)).rejects.toThrow(/Acesso negado/);
    await como(BOLSISTA, `select public.lg2_video_remover('${id}')`);
    expect(await como(ALUNO, "select titulo from public.lg2_videos()")).toEqual([{ titulo: "O que é investimento inicial?" }]);
  });
});
