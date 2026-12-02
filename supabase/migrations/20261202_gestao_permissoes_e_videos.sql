-- Permissões por pessoa na gestão + vídeos do site editáveis por quem tem a permissão "videos".
--
-- Papel (coordenação/bolsista) diz quem a pessoa é no projeto; permissão diz o que
-- mais ela pode mexer, concedida pela coordenação pessoa a pessoa (ex.: alguém do
-- marketing troca vídeos sem virar coordenação). A coordenação tem todas.
--
-- Vídeos cobertos: etapas do Empreenda+ (nova tabela lg2_video, antes fixa no código),
-- aulas em vídeo dos cursos (public.lesson) e treinamentos da equipe. Toda mudança fica
-- registrada em public.video_alteracao (onde, antes, depois, quem, quando) e troca/remoção
-- pode ser desfeita.

-- ---------------------------------------------------------------- permissões
create table gestao.permissao_membro (
  user_profile_id uuid not null references auth.users(id) on delete cascade,
  permissao text not null check (permissao in ('videos', 'marca')),
  concedido_por uuid references auth.users(id) on delete set null,
  concedido_em timestamptz not null default now(),
  primary key (user_profile_id, permissao)
);
alter table gestao.permissao_membro enable row level security;
revoke all on table gestao.permissao_membro from public, anon, authenticated;

-- A pessoa logada pode fazer `p`? Coordenação sempre; bolsista ativo só com a permissão.
create or replace function public.gestao_pode(p text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case public.gestao_membro_papel()
    when 'coordenacao' then true
    when 'bolsista' then exists (select 1 from gestao.permissao_membro x where x.user_profile_id = auth.uid() and x.permissao = p)
    else false end;
$$;

create or replace function public.gestao_minhas_permissoes()
returns setof text language sql stable security definer set search_path = '' as $$
  select x.permissao from gestao.permissao_membro x
  where x.user_profile_id = auth.uid() and public.gestao_membro_papel() is not null
  order by 1;
$$;

create or replace function public.gestao_permissoes_equipe()
returns table (user_profile_id uuid, permissao text) language sql stable security definer set search_path = '' as $$
  select x.user_profile_id, x.permissao from gestao.permissao_membro x
  where public.gestao_membro_papel() = 'coordenacao'
  order by 1, 2;
$$;

create or replace function public.gestao_definir_permissao(p_pessoa uuid, p_permissao text, p_dar boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.gestao_membro_papel() is distinct from 'coordenacao' then
    raise exception 'Acesso negado. Apenas a coordenação dá permissões.' using errcode = '42501';
  end if;
  if not exists (select 1 from gestao.papel_membro m where m.user_profile_id = p_pessoa) then
    raise exception 'Essa pessoa não é da equipe.' using errcode = 'P0002';
  end if;
  if p_dar then
    insert into gestao.permissao_membro (user_profile_id, permissao, concedido_por)
    values (p_pessoa, p_permissao, auth.uid()) on conflict do nothing;
  else
    delete from gestao.permissao_membro where user_profile_id = p_pessoa and permissao = p_permissao;
  end if;
end;
$$;

-- ---------------------------------------------------------------- histórico
create table public.video_alteracao (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('empreenda', 'aula', 'treinamento', 'marca')),
  alvo_id uuid,
  local text not null,
  acao text not null check (acao in ('incluiu', 'trocou', 'removeu', 'desfez')),
  titulo_antes text, link_antes text, titulo_depois text, link_depois text,
  modulo integer,
  autor uuid references auth.users(id) on delete set null,
  em timestamptz not null default now(),
  desfeita_em timestamptz
);
create index video_alteracao_em_idx on public.video_alteracao (em desc);
alter table public.video_alteracao enable row level security;
revoke all on table public.video_alteracao from public, anon, authenticated;

create or replace function public.video_historico(p_limite integer default 30)
returns table (id uuid, tipo text, local text, acao text, titulo_antes text, link_antes text,
  titulo_depois text, link_depois text, autor text, em timestamptz, pode_desfazer boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, a.tipo, a.local, a.acao, a.titulo_antes, a.link_antes, a.titulo_depois, a.link_depois,
    coalesce(nullif(trim(p.full_name), ''), 'Equipe'), a.em,
    a.acao in ('trocou', 'removeu') and (a.link_antes is not null or a.tipo = 'marca') and a.desfeita_em is null
  from public.video_alteracao a
  left join public.user_profile p on p.id = a.autor
  where case when a.tipo = 'marca' then public.gestao_pode('marca') else public.gestao_pode('videos') end
  order by a.em desc
  limit least(greatest(p_limite, 1), 200);
$$;

create or replace function public.video_exigir_permissao()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.gestao_pode('videos'), false) then
    raise exception 'Acesso negado. Peça à coordenação a permissão de vídeos.' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------- Empreenda+
create table public.lg2_video (
  id uuid primary key default gen_random_uuid(),
  modulo integer not null check (modulo between 1 and 10),
  posicao integer not null check (posicao > 0),
  titulo text not null check (char_length(trim(titulo)) between 3 and 120),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now()
);
create index lg2_video_modulo_idx on public.lg2_video (modulo, posicao);
alter table public.lg2_video enable row level security;
revoke all on table public.lg2_video from public, anon, authenticated;

-- Os vídeos que estavam fixos na trilha passam para a tabela, para nenhum sumir na troca.
insert into public.lg2_video (modulo, posicao, titulo, youtube_id) values
  (1, 1, 'A importância de definir perfil e segmento', '_eFYG8sux_M'),
  (2, 1, 'O que é público-alvo', '9Ujc7zPzEp4'),
  (2, 2, 'Como abordar possíveis clientes', 'NPIOWG5f_iY'),
  (2, 3, 'Uso de IA em pesquisas com clientes', 'nQgwOhCjgHQ'),
  (2, 4, 'Oportunidades', 'fD_iy5VzYwQ'),
  (3, 1, 'Criação de valor', 'uiIuh_ewLVI'),
  (3, 2, 'Tipos de concorrência', 'qjeFnVqA1yk'),
  (4, 1, 'Desenvolvimento do produto', 'Sq3of3qIxYo'),
  (4, 2, 'Teste de ideia', 'yG6tHmds6wc'),
  (5, 1, 'Conheça o módulo', 'jEUJJA9qdKw'),
  (5, 2, 'Produto, mercadoria ou serviço?', '4F8XKL5Hs0g'),
  (5, 3, 'Custos, despesas ou investimentos?', '1f2yyNxwBsE'),
  (5, 4, 'Como arredondar o preço de venda', 'OBDfR9k9zVo'),
  (6, 1, 'O que é investimento inicial?', 'Wq0_P9_n8xI'),
  (6, 2, 'O que é capital de giro', '8bS-fC-D7O8'),
  (7, 1, 'Do pedido à entrega: organize o caminho', 'YRjioMi0C24'),
  (8, 1, 'Formalização do seu negócio', 'DzE7W3HnEsQ'),
  (9, 1, 'Licenças e alvarás', 'bfZUu-lNYKA'),
  (10, 1, 'Mensagem de saudação no WhatsApp', 'gqizNqcFsrs'),
  (10, 2, 'Como aparecer no Google de graça', 'zWYd7nvzr0s');

-- O que a trilha mostra: qualquer pessoa logada.
create or replace function public.lg2_videos()
returns table (modulo integer, titulo text, youtube_id text)
language sql stable security definer set search_path = '' as $$
  select v.modulo, v.titulo, v.youtube_id from public.lg2_video v
  where auth.uid() is not null
  order by v.modulo, v.posicao, v.atualizado_em;
$$;

create or replace function public.lg2_videos_gestao()
returns table (id uuid, modulo integer, posicao integer, titulo text, youtube_id text, atualizado_em timestamptz, atualizado_por text)
language sql stable security definer set search_path = '' as $$
  select v.id, v.modulo, v.posicao, v.titulo, v.youtube_id, v.atualizado_em,
    coalesce(nullif(trim(p.full_name), ''), 'Equipe')
  from public.lg2_video v left join public.user_profile p on p.id = v.atualizado_por
  where public.gestao_pode('videos')
  order by v.modulo, v.posicao, v.atualizado_em;
$$;

-- p_esperado: o link que a pessoa viu na tela; se mudou nesse meio-tempo, recusa em vez de sobrescrever.
create or replace function public.lg2_video_salvar(p_id uuid, p_modulo integer, p_titulo text, p_youtube_id text, p_esperado text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare antes public.lg2_video; novo uuid;
begin
  perform public.video_exigir_permissao();
  if exists (select 1 from public.lg2_video v where v.modulo = p_modulo and v.youtube_id = p_youtube_id and v.id is distinct from p_id) then
    raise exception 'Esse vídeo já está na Etapa %.', p_modulo using errcode = '23505';
  end if;
  if p_id is null then
    insert into public.lg2_video (modulo, posicao, titulo, youtube_id, atualizado_por)
    values (p_modulo, coalesce((select max(v.posicao) from public.lg2_video v where v.modulo = p_modulo), 0) + 1,
      trim(p_titulo), p_youtube_id, auth.uid())
    returning id into novo;
    insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_depois, link_depois, modulo, autor)
    values ('empreenda', novo, 'Empreenda+ › Etapa ' || p_modulo, 'incluiu', trim(p_titulo), p_youtube_id, p_modulo, auth.uid());
  else
    select * into antes from public.lg2_video where id = p_id;
    if not found then raise exception 'Esse vídeo foi removido por outra pessoa. Recarregue a página.' using errcode = 'P0002'; end if;
    if p_esperado is not null and antes.youtube_id <> p_esperado then
      raise exception 'Outra pessoa trocou esse vídeo enquanto você editava. Recarregue a página e confira.' using errcode = '40001';
    end if;
    update public.lg2_video set titulo = trim(p_titulo), youtube_id = p_youtube_id, atualizado_por = auth.uid(), atualizado_em = now()
    where id = p_id;
    insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_antes, link_antes, titulo_depois, link_depois, modulo, autor)
    values ('empreenda', p_id, 'Empreenda+ › Etapa ' || antes.modulo, 'trocou', antes.titulo, antes.youtube_id, trim(p_titulo), p_youtube_id, antes.modulo, auth.uid());
  end if;
end;
$$;

create or replace function public.lg2_video_mover(p_id uuid, p_subir boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare atual public.lg2_video; vizinho public.lg2_video;
begin
  perform public.video_exigir_permissao();
  select * into atual from public.lg2_video where id = p_id;
  if not found then raise exception 'Vídeo não encontrado.' using errcode = 'P0002'; end if;
  select * into vizinho from public.lg2_video v
  where v.modulo = atual.modulo and v.id <> atual.id
    and case when p_subir then v.posicao <= atual.posicao else v.posicao >= atual.posicao end
  order by case when p_subir then -v.posicao else v.posicao end limit 1;
  if not found then return; end if;
  update public.lg2_video set posicao = vizinho.posicao, atualizado_por = auth.uid(), atualizado_em = now() where id = atual.id;
  update public.lg2_video set posicao = atual.posicao where id = vizinho.id;
end;
$$;

create or replace function public.lg2_video_remover(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare antes public.lg2_video;
begin
  perform public.video_exigir_permissao();
  delete from public.lg2_video where id = p_id returning * into antes;
  if antes.id is not null then
    insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_antes, link_antes, modulo, autor)
    values ('empreenda', p_id, 'Empreenda+ › Etapa ' || antes.modulo, 'removeu', antes.titulo, antes.youtube_id, antes.modulo, auth.uid());
  end if;
end;
$$;

-- ---------------------------------------------------------------- aulas dos cursos
-- Só troca título/link de aula que já é vídeo; criar e apagar aula continua no editor de cursos.
create or replace function public.video_aulas()
returns table (id uuid, curso text, curso_status text, modulo text, modulo_ordem integer, ordem integer, titulo text, link text)
language sql stable security definer set search_path = '' as $$
  select l.id, c.title, c.status::text, coalesce(m.title, 'Sem módulo'), coalesce(m."order", 0), coalesce(l."order", 0), l.title, l.content_url
  from public.lesson l
  join public.course c on c.id = l.course_id
  left join public.course_module m on m.id = l.module_id
  where l.content_type = 'video' and public.gestao_pode('videos')
  order by c.title, coalesce(m."order", 0), coalesce(l."order", 0), l.title;
$$;

create or replace function public.video_trocar_aula(p_aula uuid, p_titulo text, p_youtube_id text, p_esperado text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare antes record; onde text; novo_link text;
begin
  perform public.video_exigir_permissao();
  if coalesce(p_youtube_id, '') !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'Link do YouTube inválido.' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_titulo, ''))) not between 3 and 200 then raise exception 'Título com 3 a 200 letras.' using errcode = '22023'; end if;
  select l.title, l.content_url, c.title as curso, m.title as modulo into antes
  from public.lesson l join public.course c on c.id = l.course_id left join public.course_module m on m.id = l.module_id
  where l.id = p_aula and l.content_type = 'video';
  if not found then raise exception 'Aula em vídeo não encontrada.' using errcode = 'P0002'; end if;
  if p_esperado is not null and coalesce(antes.content_url, '') <> p_esperado then
    raise exception 'Outra pessoa trocou esse vídeo enquanto você editava. Recarregue a página e confira.' using errcode = '40001';
  end if;
  onde := 'Cursos › ' || antes.curso || coalesce(' › ' || antes.modulo, '');
  novo_link := 'https://www.youtube.com/watch?v=' || p_youtube_id;
  update public.lesson set title = trim(p_titulo), content_url = novo_link where id = p_aula;
  insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_antes, link_antes, titulo_depois, link_depois, autor)
  values ('aula', p_aula, onde, 'trocou', antes.title, antes.content_url, trim(p_titulo), novo_link, auth.uid());
end;
$$;

-- ---------------------------------------------------------------- treinamentos
-- Igual à versão de 14/11, mas quem tem a permissão de vídeos também publica, fica no histórico e não sobrescreve troca alheia.
drop function if exists public.treinamento_salvar_video(integer, text, text);
create function public.treinamento_salvar_video(p_numero integer, p_titulo text, p_youtube_id text, p_esperado text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare antes public.treinamento_video;
begin
  if not coalesce(public.gestao_pode('videos'), false) then
    raise exception 'Acesso negado. Apenas a coordenação ou quem tem a permissão de vídeos publica treinamentos.' using errcode = '42501';
  end if;
  select * into antes from public.treinamento_video where numero = p_numero;
  if p_esperado is not null and antes.youtube_id is distinct from p_esperado then
    raise exception 'Outra pessoa trocou esse treinamento enquanto você editava. Recarregue a página e confira.' using errcode = '40001';
  end if;
  insert into public.treinamento_video (numero, titulo, youtube_id, criado_por)
  values (p_numero, trim(p_titulo), p_youtube_id, auth.uid())
  on conflict (numero) do update set titulo = excluded.titulo, youtube_id = excluded.youtube_id, atualizado_em = now();
  insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_antes, link_antes, titulo_depois, link_depois, modulo, autor)
  values ('treinamento', (select v.id from public.treinamento_video v where v.numero = p_numero), 'Treinamentos › Vídeo ' || p_numero,
    case when antes.id is null then 'incluiu' else 'trocou' end, antes.titulo, antes.youtube_id, trim(p_titulo), p_youtube_id, p_numero, auth.uid());
end;
$$;

-- ---------------------------------------------------------------- logos (permissão "marca")
-- Imagens trocáveis do site, por lugar fixo (chave). url nula = o site usa o padrão dele.
-- Só aceita arquivo enviado para o bucket site-media/marca/ (nada de link de fora).
create table public.site_imagem (
  chave text primary key check (chave in ('empreenda_logo')),
  url text check (url is null or url ~ '/storage/v1/object/public/site-media/marca/[0-9a-f-]{36}\.(png|webp|jpg)$'),
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now()
);
insert into public.site_imagem (chave, url) values ('empreenda_logo', null);
alter table public.site_imagem enable row level security;
revoke all on table public.site_imagem from public, anon, authenticated;

create or replace function public.site_imagens()
returns table (chave text, url text, atualizado_em timestamptz, atualizado_por text)
language sql stable security definer set search_path = '' as $$
  select i.chave, i.url, i.atualizado_em, coalesce(nullif(trim(p.full_name), ''), 'Equipe')
  from public.site_imagem i left join public.user_profile p on p.id = i.atualizado_por
  where auth.uid() is not null
  order by i.chave;
$$;

create or replace function public.site_imagem_salvar(p_chave text, p_url text, p_esperado text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare antes public.site_imagem;
begin
  if not coalesce(public.gestao_pode('marca'), false) then
    raise exception 'Acesso negado. Peça à coordenação a permissão de logos.' using errcode = '42501';
  end if;
  select * into antes from public.site_imagem where chave = p_chave;
  if not found then raise exception 'Esse lugar de imagem não existe.' using errcode = 'P0002'; end if;
  if coalesce(antes.url, '') <> coalesce(p_esperado, antes.url, '') then
    raise exception 'Outra pessoa trocou essa logo enquanto você editava. Recarregue a página e confira.' using errcode = '40001';
  end if;
  update public.site_imagem set url = p_url, atualizado_por = auth.uid(), atualizado_em = now() where chave = p_chave;
  insert into public.video_alteracao (tipo, local, acao, titulo_antes, link_antes, titulo_depois, link_depois, autor)
  values ('marca', 'Logos › Empreenda+', case when p_url is null then 'removeu' else 'trocou' end, p_chave, antes.url, p_chave, p_url, auth.uid());
end;
$$;

-- Envio do arquivo: só quem tem a permissão, só na pasta marca/, nome sorteado pelo site.
create policy "Gestao envia logo do site" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and name ~ '^marca/[0-9a-f-]{36}\.(png|webp|jpg)$' and public.gestao_pode('marca'));

revoke execute on function public.site_imagens() from public, anon;
revoke execute on function public.site_imagem_salvar(text, text, text) from public, anon;
grant execute on function public.site_imagens() to authenticated;
grant execute on function public.site_imagem_salvar(text, text, text) to authenticated;

-- ---------------------------------------------------------------- desfazer
create or replace function public.video_desfazer(p_alteracao uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare a public.video_alteracao;
begin
  select * into a from public.video_alteracao where id = p_alteracao;
  if not coalesce(public.gestao_pode(case when a.tipo = 'marca' then 'marca' else 'videos' end), false) then
    raise exception 'Acesso negado. Peça à coordenação a permissão de %.', case when a.tipo = 'marca' then 'logos' else 'vídeos' end using errcode = '42501';
  end if;
  if a.id is null or a.acao not in ('trocou', 'removeu') or (a.link_antes is null and a.tipo <> 'marca') then
    raise exception 'Essa alteração não pode ser desfeita.' using errcode = 'P0002';
  end if;
  if a.desfeita_em is not null then
    raise exception 'Essa troca já foi desfeita.' using errcode = 'P0002';
  end if;
  -- Só desfaz se o vídeo ainda é o daquela troca: não apaga uma troca mais nova por engano.
  if a.acao = 'trocou' and coalesce((case a.tipo
      when 'empreenda' then (select v.youtube_id from public.lg2_video v where v.id = a.alvo_id)
      when 'aula' then (select l.content_url from public.lesson l where l.id = a.alvo_id)
      when 'treinamento' then (select t.youtube_id from public.treinamento_video t where t.id = a.alvo_id)
      when 'marca' then (select i.url from public.site_imagem i where i.chave = a.titulo_depois) end), '') <> coalesce(a.link_depois, '') then
    raise exception 'Esse vídeo foi trocado de novo depois. Desfaça a troca mais recente primeiro.' using errcode = '40001';
  end if;
  update public.video_alteracao set desfeita_em = now() where id = a.id;
  if a.tipo = 'empreenda' then
    if a.acao = 'removeu' then
      insert into public.lg2_video (modulo, posicao, titulo, youtube_id, atualizado_por)
      values (a.modulo, coalesce((select max(v.posicao) from public.lg2_video v where v.modulo = a.modulo), 0) + 1, a.titulo_antes, a.link_antes, auth.uid());
    else
      update public.lg2_video set titulo = a.titulo_antes, youtube_id = a.link_antes, atualizado_por = auth.uid(), atualizado_em = now() where id = a.alvo_id;
    end if;
  elsif a.tipo = 'aula' then
    update public.lesson set title = a.titulo_antes, content_url = a.link_antes where id = a.alvo_id;
  elsif a.tipo = 'treinamento' then
    update public.treinamento_video set titulo = a.titulo_antes, youtube_id = a.link_antes, atualizado_em = now() where id = a.alvo_id;
  elsif a.tipo = 'marca' then
    update public.site_imagem set url = a.link_antes, atualizado_por = auth.uid(), atualizado_em = now() where chave = a.titulo_depois;
  end if;
  insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_antes, link_antes, titulo_depois, link_depois, modulo, autor)
  values (a.tipo, a.alvo_id, a.local, 'desfez', a.titulo_depois, a.link_depois, a.titulo_antes, a.link_antes, a.modulo, auth.uid());
end;
$$;

-- ---------------------------------------------------------------- grants
revoke execute on function public.gestao_pode(text) from public, anon;
revoke execute on function public.gestao_minhas_permissoes() from public, anon;
revoke execute on function public.gestao_permissoes_equipe() from public, anon;
revoke execute on function public.gestao_definir_permissao(uuid, text, boolean) from public, anon;
revoke execute on function public.video_historico(integer) from public, anon;
revoke execute on function public.video_exigir_permissao() from public, anon;
revoke execute on function public.lg2_videos() from public, anon;
revoke execute on function public.lg2_videos_gestao() from public, anon;
revoke execute on function public.lg2_video_salvar(uuid, integer, text, text, text) from public, anon;
revoke execute on function public.lg2_video_mover(uuid, boolean) from public, anon;
revoke execute on function public.lg2_video_remover(uuid) from public, anon;
revoke execute on function public.video_aulas() from public, anon;
revoke execute on function public.video_trocar_aula(uuid, text, text, text) from public, anon;
revoke execute on function public.treinamento_salvar_video(integer, text, text, text) from public, anon;
revoke execute on function public.video_desfazer(uuid) from public, anon;
grant execute on function public.gestao_pode(text) to authenticated;
grant execute on function public.gestao_minhas_permissoes() to authenticated;
grant execute on function public.gestao_permissoes_equipe() to authenticated;
grant execute on function public.gestao_definir_permissao(uuid, text, boolean) to authenticated;
grant execute on function public.video_historico(integer) to authenticated;
grant execute on function public.video_exigir_permissao() to authenticated;
grant execute on function public.lg2_videos() to authenticated;
grant execute on function public.lg2_videos_gestao() to authenticated;
grant execute on function public.lg2_video_salvar(uuid, integer, text, text, text) to authenticated;
grant execute on function public.lg2_video_mover(uuid, boolean) to authenticated;
grant execute on function public.lg2_video_remover(uuid) to authenticated;
grant execute on function public.video_aulas() to authenticated;
grant execute on function public.video_trocar_aula(uuid, text, text, text) to authenticated;
grant execute on function public.treinamento_salvar_video(integer, text, text, text) to authenticated;
grant execute on function public.video_desfazer(uuid) to authenticated;
