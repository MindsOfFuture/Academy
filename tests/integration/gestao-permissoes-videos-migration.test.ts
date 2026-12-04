// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { sqlDaMigracao } from "./helpers/gestao";

const COORD = "10000000-0000-4000-8000-000000000001";
const LAURA = "20000000-0000-4000-8000-000000000001"; // bolsista do marketing
const OUTRO = "20000000-0000-4000-8000-000000000002"; // bolsista sem permissão
const DESLIGADA = "20000000-0000-4000-8000-000000000003";
const ALUNO = "30000000-0000-4000-8000-000000000001";
const CURSO = "40000000-0000-4000-8000-000000000001";
const MODULO = "50000000-0000-4000-8000-000000000001";
const AULA = "60000000-0000-4000-8000-000000000001";

describe("permissões da gestão e vídeos do site", () => {
  const db = new PGlite();
  const como = async <T>(uid: string | null, sql: string) => {
    await db.exec(`set role authenticated; set request.jwt.claim.sub = '${uid ?? ""}'`);
    try { return (await db.query<T>(sql)).rows; } finally { await db.exec("reset role; reset request.jwt.claim.sub"); }
  };

  beforeAll(async () => {
    await db.exec(`
      create role anon nologin; create role authenticated nologin; create role service_role nologin;
      create schema auth; create table auth.users (id uuid primary key);
      insert into auth.users values ('${COORD}'), ('${LAURA}'), ('${OUTRO}'), ('${DESLIGADA}'), ('${ALUNO}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table public.user_profile (id uuid primary key, full_name text, email text);
      insert into public.user_profile values ('${COORD}', 'Cris', 'c@x'), ('${LAURA}', 'Laura', 'l@x'), ('${OUTRO}', 'Beto', 'b@x'), ('${DESLIGADA}', 'Dani', 'd@x'), ('${ALUNO}', 'Zé', 'z@x');
      create schema gestao;
      create table gestao.papel_membro (user_profile_id uuid primary key, coordenacao boolean not null default false,
        bolsista boolean not null default false, teste boolean not null default false, desligado_em timestamptz);
      insert into gestao.papel_membro values ('${COORD}', true, false, false, null), ('${LAURA}', false, true, false, null),
        ('${OUTRO}', false, true, false, null), ('${DESLIGADA}', false, true, false, now());
      create function public.gestao_membro_papel() returns text language sql stable security definer as $$
        select case when m.coordenacao then 'coordenacao' when m.bolsista then 'bolsista' end
        from gestao.papel_membro m where m.user_profile_id = auth.uid() and m.desligado_em is null
      $$;
      create table public.course (id uuid primary key, title text, status text);
      create table public.course_module (id uuid primary key, course_id uuid, title text, "order" int);
      create table public.lesson (id uuid primary key, course_id uuid, module_id uuid, title text, content_type text, content_url text, "order" int);
      insert into public.course values ('${CURSO}', 'Python', 'active');
      insert into public.course_module values ('${MODULO}', '${CURSO}', 'Primeiros passos', 1);
      insert into public.lesson values ('${AULA}', '${CURSO}', '${MODULO}', 'Instalação', 'video', 'https://www.youtube.com/watch?v=python-install', 1),
        ('60000000-0000-4000-8000-000000000002', '${CURSO}', '${MODULO}', 'Leitura', 'texto', null, 2);
      create table public.treinamento_video (id uuid primary key default gen_random_uuid(), numero int unique, titulo text, youtube_id text,
        criado_por uuid, criado_em timestamptz default now(), atualizado_em timestamptz default now());
      grant usage on schema public to authenticated;
      create schema storage; create table storage.objects (bucket_id text, name text); alter table storage.objects enable row level security;
    `);
    await db.exec(sqlDaMigracao("20261202_gestao_permissoes_e_videos"));
  });
  afterAll(() => db.close());

  it("os 20 vídeos que eram fixos na trilha continuam lá depois da migração", async () => {
    const lista = await como<{ modulo: number; youtube_id: string }>(ALUNO, "select modulo, youtube_id from public.lg2_videos()");
    expect(lista).toHaveLength(20);
    expect(new Set(lista.map((v) => v.modulo))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
    expect(lista.filter((v) => v.modulo === 6).map((v) => v.youtube_id)).toEqual(["Wq0_P9_n8xI", "8bS-fC-D7O8"]);
    await db.exec("delete from public.lg2_video"); // os testes abaixo partem da tabela vazia
  });

  it("só a coordenação dá permissão; bolsista sem permissão não mexe em vídeo", async () => {
    await expect(como(OUTRO, `select public.gestao_definir_permissao('${LAURA}', 'videos', true)`)).rejects.toThrow(/coordenação/);
    await expect(como(LAURA, "select public.lg2_video_salvar(null, 6, 'Capital de giro', 'aaaaaaaaaaa')")).rejects.toThrow(/permissão de vídeos/);
    await expect(como(COORD, `select public.gestao_definir_permissao('${ALUNO}', 'videos', true)`)).rejects.toThrow(/não é da equipe/);
    await expect(como(COORD, `select public.gestao_definir_permissao('${LAURA}', 'tudo', true)`)).rejects.toThrow(/check/);
    await como(COORD, `select public.gestao_definir_permissao('${LAURA}', 'videos', true)`);
    await como(COORD, `select public.gestao_definir_permissao('${DESLIGADA}', 'videos', true)`);
    expect(await como(LAURA, "select public.gestao_minhas_permissoes() p")).toEqual([{ p: "videos" }]);
    expect(await como(LAURA, "select public.gestao_pode('videos') ok")).toEqual([{ ok: true }]);
    expect(await como(OUTRO, "select public.gestao_pode('videos') ok")).toEqual([{ ok: false }]);
    expect(await como(DESLIGADA, "select public.gestao_pode('videos') ok")).toEqual([{ ok: false }]);
    expect(await como(COORD, "select public.gestao_pode('videos') ok")).toEqual([{ ok: true }]);
    expect(await como(OUTRO, "select * from public.gestao_permissoes_equipe()")).toEqual([]);
    expect((await como(COORD, "select * from public.gestao_permissoes_equipe()")).length).toBe(2);
  });

  it("Empreenda+: inclui, troca e a trilha vê na ordem; tudo no histórico com o lugar", async () => {
    await como(LAURA, "select public.lg2_video_salvar(null, 6, 'Investimento inicial', 'aaaaaaaaaaa')");
    await como(LAURA, "select public.lg2_video_salvar(null, 6, 'Capital de giro', 'bbbbbbbbbbb')");
    const [{ id }] = await como<{ id: string }>(LAURA, "select id from public.lg2_videos_gestao() where posicao = 1");
    await como(LAURA, `select public.lg2_video_salvar('${id}', 6, 'O que é investimento inicial?', 'ccccccccccc')`);
    await como(LAURA, `select public.lg2_video_mover('${id}', false)`);
    expect(await como(ALUNO, "select modulo, titulo, youtube_id from public.lg2_videos()")).toEqual([
      { modulo: 6, titulo: "Capital de giro", youtube_id: "bbbbbbbbbbb" },
      { modulo: 6, titulo: "O que é investimento inicial?", youtube_id: "ccccccccccc" },
    ]);
    expect(await como(null, "select * from public.lg2_videos()")).toEqual([]);
    expect(await como(OUTRO, "select * from public.lg2_videos_gestao()")).toEqual([]);
    const [troca] = await como<{ local: string; acao: string; link_antes: string; link_depois: string; autor: string }>(LAURA,
      "select local, acao, link_antes, link_depois, autor from public.video_historico() where acao = 'trocou'");
    expect(troca).toEqual({ local: "Empreenda+ › Etapa 6", acao: "trocou", link_antes: "aaaaaaaaaaa", link_depois: "ccccccccccc", autor: "Laura" });
  });

  it("aula do curso: troca só aula em vídeo, guarda o caminho e desfaz", async () => {
    await expect(como(LAURA, "select public.video_trocar_aula('60000000-0000-4000-8000-000000000002', 'Leitura', 'aaaaaaaaaaa')")).rejects.toThrow(/não encontrada/);
    await expect(como(LAURA, `select public.video_trocar_aula('${AULA}', 'Instalação', 'curto')`)).rejects.toThrow(/inválido/);
    expect(await como(LAURA, "select curso, modulo, titulo, link from public.video_aulas()")).toEqual([
      { curso: "Python", modulo: "Primeiros passos", titulo: "Instalação", link: "https://www.youtube.com/watch?v=python-install" },
    ]);
    await como(LAURA, `select public.video_trocar_aula('${AULA}', 'Instalando o Python', 'dQw4w9WgXcQ')`);
    expect(await como(ALUNO, `select 1 from public.video_aulas()`)).toEqual([]);
    const [h] = await como<{ id: string; local: string; pode_desfazer: boolean }>(LAURA,
      `select id, local, pode_desfazer from public.video_historico() where tipo = 'aula' and acao = 'trocou'`);
    expect(h.local).toBe("Cursos › Python › Primeiros passos");
    expect(h.pode_desfazer).toBe(true);
    await expect(como(OUTRO, `select public.video_desfazer('${h.id}')`)).rejects.toThrow(/permissão de vídeos/);
    await como(LAURA, `select public.video_desfazer('${h.id}')`);
    const rows = await db.query<{ title: string; content_url: string }>(`select title, content_url from public.lesson where id = '${AULA}'`);
    expect(rows.rows[0]).toEqual({ title: "Instalação", content_url: "https://www.youtube.com/watch?v=python-install" });
  });

  it("protege contra erro de uso: duplicado, troca simultânea, desfazer duas vezes ou por cima de troca nova", async () => {
    await expect(como(LAURA, "select public.lg2_video_salvar(null, 6, 'Repetido', 'bbbbbbbbbbb')")).rejects.toThrow(/já está na Etapa 6/);
    const [{ id }] = await como<{ id: string }>(LAURA, "select id from public.lg2_videos_gestao() where titulo = 'Capital de giro'");
    // Laura abriu a tela vendo bbbbbbbbbbb; Cris trocou antes dela salvar.
    await como(COORD, `select public.lg2_video_salvar('${id}', 6, 'Capital de giro', 'eeeeeeeeeee', 'bbbbbbbbbbb')`);
    await expect(como(LAURA, `select public.lg2_video_salvar('${id}', 6, 'Capital de giro', 'fffffffffff', 'bbbbbbbbbbb')`)).rejects.toThrow(/Outra pessoa trocou/);
    await expect(como(LAURA, `select public.video_trocar_aula('${AULA}', 'Instalação', 'fffffffffff', 'link-velho')`)).rejects.toThrow(/Outra pessoa trocou/);

    // Desfazer a troca antiga por cima de uma mais nova é recusado; a mais nova desfaz, e só uma vez.
    await como(LAURA, `select public.lg2_video_salvar('${id}', 6, 'Capital de giro', 'ggggggggggg', 'eeeeeeeeeee')`);
    const trocas = await como<{ id: string; link_depois: string; pode_desfazer: boolean }>(LAURA,
      `select id, link_depois, pode_desfazer from public.video_historico() where acao = 'trocou' and local = 'Empreenda+ › Etapa 6' order by em desc`);
    const antiga = trocas.find((t) => t.link_depois === "eeeeeeeeeee")!;
    const nova = trocas.find((t) => t.link_depois === "ggggggggggg")!;
    await expect(como(LAURA, `select public.video_desfazer('${antiga.id}')`)).rejects.toThrow(/trocado de novo depois/);
    await como(LAURA, `select public.video_desfazer('${nova.id}')`);
    await expect(como(LAURA, `select public.video_desfazer('${nova.id}')`)).rejects.toThrow(/já foi desfeita/);
    const [depois] = await como<{ pode_desfazer: boolean }>(LAURA, `select pode_desfazer from public.video_historico() where id = '${nova.id}'`);
    expect(depois.pode_desfazer).toBe(false);
    expect(await como(ALUNO, "select youtube_id from public.lg2_videos() where titulo = 'Capital de giro'")).toEqual([{ youtube_id: "eeeeeeeeeee" }]);
  });

  it("logo: só com a permissão de logos, só arquivo do site, desfaz e vale para a trilha", async () => {
    const url = "https://x.supabase.co/storage/v1/object/public/site-media/marca/11111111-2222-4333-8444-555555555555.png";
    await expect(como(LAURA, `select public.site_imagem_salvar('empreenda_logo', '${url}')`)).rejects.toThrow(/permissão de logos/);
    await como(COORD, `select public.gestao_definir_permissao('${LAURA}', 'marca', true)`);
    await expect(como(LAURA, "select public.site_imagem_salvar('empreenda_logo', 'https://site-qualquer.com/x.png')")).rejects.toThrow(/check/);
    await como(LAURA, `select public.site_imagem_salvar('empreenda_logo', '${url}', null)`);
    expect(await como(ALUNO, "select chave, url from public.site_imagens()")).toEqual([{ chave: "empreenda_logo", url }]);
    // Quem só tem a de logos não vê o histórico de vídeos, e vice-versa.
    expect((await como(OUTRO, "select * from public.video_historico()"))).toEqual([]);
    const [h] = await como<{ id: string; pode_desfazer: boolean }>(LAURA, "select id, pode_desfazer from public.video_historico() where tipo = 'marca'");
    expect(h.pode_desfazer).toBe(true);
    await como(LAURA, `select public.video_desfazer('${h.id}')`);
    expect(await como(ALUNO, "select url from public.site_imagens()")).toEqual([{ url: null }]);
  });

  it("treinamento: quem tem a permissão publica; remover no Empreenda+ pode ser desfeito", async () => {
    await expect(como(OUTRO, "select public.treinamento_salvar_video(1, 'Pontualidade', 'aaaaaaaaaaa')")).rejects.toThrow(/Acesso negado/);
    await como(LAURA, "select public.treinamento_salvar_video(1, 'Pontualidade', 'aaaaaaaaaaa')");
    await expect(como(LAURA, "select public.treinamento_salvar_video(1, 'Pontualidade', 'hhhhhhhhhhh', 'zzzzzzzzzzz')")).rejects.toThrow(/Outra pessoa trocou/);
    const [{ id }] = await como<{ id: string }>(LAURA, "select id from public.lg2_videos_gestao() where titulo = 'Capital de giro'");
    await como(LAURA, `select public.lg2_video_remover('${id}')`);
    const [r] = await como<{ id: string }>(LAURA, "select id from public.video_historico() where acao = 'removeu'");
    await como(LAURA, `select public.video_desfazer('${r.id}')`);
    expect((await como<{ titulo: string }>(ALUNO, "select titulo from public.lg2_videos()")).map((v) => v.titulo)).toContain("Capital de giro");
    await expect(como(COORD, "select * from public.video_alteracao")).rejects.toThrow(/permission denied/);
    await expect(como(COORD, "select * from gestao.permissao_membro")).rejects.toThrow(/permission denied/);
  });

  it("abertura do app (lugar 0): a migração traz o vídeo da equipe, a trilha vê, troca e desfaz com o nome certo", async () => {
    await expect(como(LAURA, "select public.lg2_video_salvar(null, 0, 'Abertura', 'Lyl1Rq1OZsY')")).rejects.toThrow(/check/);
    await db.exec(sqlDaMigracao("20261204_lg2_video_abertura"));
    await db.exec(sqlDaMigracao("20261204_lg2_video_abertura")); // rodar de novo não duplica
    expect(await como(ALUNO, "select modulo, titulo, youtube_id from public.lg2_videos() where modulo = 0")).toEqual([
      { modulo: 0, titulo: "Abertura", youtube_id: "Lyl1Rq1OZsY" },
    ]);
    const [semeado] = await como<{ local: string; acao: string; autor: string }>(LAURA,
      "select local, acao, autor from public.video_historico() where local = 'Empreenda+ › Abertura'");
    expect(semeado).toEqual({ local: "Empreenda+ › Abertura", acao: "incluiu", autor: "Equipe" });
    await expect(como(LAURA, "select public.lg2_video_salvar(null, 0, 'De novo', 'Lyl1Rq1OZsY')")).rejects.toThrow(/já está em Empreenda\+ › Abertura/);
    await expect(como(LAURA, "select public.lg2_video_salvar(null, 11, 'Fora', 'iiiiiiiiiii')")).rejects.toThrow(/check/);
    await expect(como(LAURA, "select public.lg2_video_salvar(null, -1, 'Fora', 'iiiiiiiiiii')")).rejects.toThrow(/check/);
    await expect(como(OUTRO, "select public.lg2_video_salvar(null, 0, 'Sem permissão', 'iiiiiiiiiii')")).rejects.toThrow(/permissão de vídeos/);
    const [{ id }] = await como<{ id: string }>(LAURA, "select id from public.lg2_videos_gestao() where modulo = 0");
    await como(LAURA, `select public.lg2_video_salvar('${id}', 0, 'Como funciona', 'jjjjjjjjjjj', 'Lyl1Rq1OZsY')`);
    await como(LAURA, `select public.lg2_video_remover('${id}')`);
    const hist = await como<{ id: string; acao: string; local: string }>(LAURA,
      "select id, acao, local from public.video_historico() where local = 'Empreenda+ › Abertura' order by em desc");
    expect(hist.map((h) => h.acao)).toEqual(["removeu", "trocou", "incluiu"]);
    await como(LAURA, `select public.video_desfazer('${hist[0].id}')`);
    expect(await como(ALUNO, "select modulo, youtube_id from public.lg2_videos() where modulo = 0")).toEqual([{ modulo: 0, youtube_id: "jjjjjjjjjjj" }]);
    // As etapas continuam com o nome de sempre no histórico.
    await como(LAURA, "select public.lg2_video_salvar(null, 3, 'Concorrência', 'kkkkkkkkkkk')");
    expect(await como(LAURA, "select local from public.video_historico() where link_depois = 'kkkkkkkkkkk'")).toEqual([{ local: "Empreenda+ › Etapa 3" }]);
  });
});
