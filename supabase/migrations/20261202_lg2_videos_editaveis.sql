-- Vídeos de cada etapa do Empreenda+, editados pela equipe em /gestao/videos.
-- Antes ficavam fixos no código (public/lg2/jornada/js/videos.js): trocar um vídeo
-- exigia publicar o site. Agora qualquer membro ativo do projeto (bolsista ou
-- coordenação) inclui, troca ou tira um vídeo, e a tela mostra quem mexeu por último.
-- Tabela sem acesso direto: leitura e escrita passam pelas funções abaixo.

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

-- O que o Empreenda+ mostra: qualquer pessoa logada (é o mesmo público da trilha).
create or replace function public.lg2_videos()
returns table (modulo integer, titulo text, youtube_id text)
language sql stable security definer set search_path = '' as $$
  select v.modulo, v.titulo, v.youtube_id
  from public.lg2_video v
  where auth.uid() is not null
  order by v.modulo, v.posicao, v.atualizado_em;
$$;

-- O que a equipe vê na gestão: com o nome de quem mexeu por último.
create or replace function public.lg2_videos_gestao()
returns table (id uuid, modulo integer, posicao integer, titulo text, youtube_id text, atualizado_em timestamptz, atualizado_por text)
language sql stable security definer set search_path = '' as $$
  select v.id, v.modulo, v.posicao, v.titulo, v.youtube_id, v.atualizado_em,
    coalesce(nullif(trim(p.full_name), ''), 'Equipe')
  from public.lg2_video v
  left join public.user_profile p on p.id = v.atualizado_por
  where public.gestao_membro_papel() is not null
  order by v.modulo, v.posicao, v.atualizado_em;
$$;

-- Inclui (p_id nulo, vai para o fim da etapa) ou troca título/link de um vídeo.
create or replace function public.lg2_video_salvar(p_id uuid, p_modulo integer, p_titulo text, p_youtube_id text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.gestao_membro_papel() is null then
    raise exception 'Acesso negado. Apenas a equipe do projeto edita os vídeos.' using errcode = '42501';
  end if;
  if p_id is null then
    insert into public.lg2_video (modulo, posicao, titulo, youtube_id, atualizado_por)
    values (p_modulo,
      coalesce((select max(v.posicao) from public.lg2_video v where v.modulo = p_modulo), 0) + 1,
      trim(p_titulo), p_youtube_id, auth.uid());
  else
    update public.lg2_video set titulo = trim(p_titulo), youtube_id = p_youtube_id,
      atualizado_por = auth.uid(), atualizado_em = now()
    where id = p_id;
    if not found then raise exception 'Vídeo não encontrado.' using errcode = 'P0002'; end if;
  end if;
end;
$$;

-- Sobe ou desce um vídeo dentro da etapa (troca de lugar com o vizinho).
create or replace function public.lg2_video_mover(p_id uuid, p_subir boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  atual public.lg2_video;
  vizinho public.lg2_video;
begin
  if public.gestao_membro_papel() is null then
    raise exception 'Acesso negado. Apenas a equipe do projeto edita os vídeos.' using errcode = '42501';
  end if;
  select * into atual from public.lg2_video where id = p_id;
  if not found then raise exception 'Vídeo não encontrado.' using errcode = 'P0002'; end if;
  select * into vizinho from public.lg2_video v
  where v.modulo = atual.modulo and v.id <> atual.id
    and case when p_subir then v.posicao <= atual.posicao else v.posicao >= atual.posicao end
  order by case when p_subir then -v.posicao else v.posicao end
  limit 1;
  if not found then return; end if;
  update public.lg2_video set posicao = vizinho.posicao, atualizado_por = auth.uid(), atualizado_em = now() where id = atual.id;
  update public.lg2_video set posicao = atual.posicao where id = vizinho.id;
end;
$$;

create or replace function public.lg2_video_remover(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.gestao_membro_papel() is null then
    raise exception 'Acesso negado. Apenas a equipe do projeto edita os vídeos.' using errcode = '42501';
  end if;
  delete from public.lg2_video where id = p_id;
end;
$$;

revoke execute on function public.lg2_videos() from public, anon;
revoke execute on function public.lg2_videos_gestao() from public, anon;
revoke execute on function public.lg2_video_salvar(uuid, integer, text, text) from public, anon;
revoke execute on function public.lg2_video_mover(uuid, boolean) from public, anon;
revoke execute on function public.lg2_video_remover(uuid) from public, anon;
grant execute on function public.lg2_videos() to authenticated;
grant execute on function public.lg2_videos_gestao() to authenticated;
grant execute on function public.lg2_video_salvar(uuid, integer, text, text) to authenticated;
grant execute on function public.lg2_video_mover(uuid, boolean) to authenticated;
grant execute on function public.lg2_video_remover(uuid) to authenticated;
