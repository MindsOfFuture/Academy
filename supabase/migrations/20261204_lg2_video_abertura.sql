-- Vídeo de abertura do Empreenda+ ("Ver como funciona"), que aparece na capa e no topo da trilha,
-- antes de qualquer etapa. Fica na mesma tabela dos vídeos das etapas, com modulo = 0, para a equipe
-- trocar em Gestão > Vídeos com o mesmo histórico, desfazer e checagem de link.

alter table public.lg2_video drop constraint lg2_video_modulo_check;
alter table public.lg2_video add constraint lg2_video_modulo_check check (modulo between 0 and 10);

-- Nome do lugar que aparece no histórico e nas mensagens.
create or replace function public.lg2_video_lugar(p_modulo integer)
returns text language sql immutable set search_path = '' as $$
  select case when p_modulo = 0 then 'Empreenda+ › Abertura' else 'Empreenda+ › Etapa ' || p_modulo end;
$$;

create or replace function public.lg2_video_salvar(p_id uuid, p_modulo integer, p_titulo text, p_youtube_id text, p_esperado text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare antes public.lg2_video; novo uuid;
begin
  perform public.video_exigir_permissao();
  if exists (select 1 from public.lg2_video v where v.modulo = p_modulo and v.youtube_id = p_youtube_id and v.id is distinct from p_id) then
    raise exception 'Esse vídeo já está em %.', public.lg2_video_lugar(p_modulo) using errcode = '23505';
  end if;
  if p_id is null then
    insert into public.lg2_video (modulo, posicao, titulo, youtube_id, atualizado_por)
    values (p_modulo, coalesce((select max(v.posicao) from public.lg2_video v where v.modulo = p_modulo), 0) + 1,
      trim(p_titulo), p_youtube_id, auth.uid())
    returning id into novo;
    insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_depois, link_depois, modulo, autor)
    values ('empreenda', novo, public.lg2_video_lugar(p_modulo), 'incluiu', trim(p_titulo), p_youtube_id, p_modulo, auth.uid());
  else
    select * into antes from public.lg2_video where id = p_id;
    if not found then raise exception 'Esse vídeo foi removido por outra pessoa. Recarregue a página.' using errcode = 'P0002'; end if;
    if p_esperado is not null and antes.youtube_id <> p_esperado then
      raise exception 'Outra pessoa trocou esse vídeo enquanto você editava. Recarregue a página e confira.' using errcode = '40001';
    end if;
    update public.lg2_video set titulo = trim(p_titulo), youtube_id = p_youtube_id, atualizado_por = auth.uid(), atualizado_em = now()
    where id = p_id;
    insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_antes, link_antes, titulo_depois, link_depois, modulo, autor)
    values ('empreenda', p_id, public.lg2_video_lugar(antes.modulo), 'trocou', antes.titulo, antes.youtube_id, trim(p_titulo), p_youtube_id, antes.modulo, auth.uid());
  end if;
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
    values ('empreenda', p_id, public.lg2_video_lugar(antes.modulo), 'removeu', antes.titulo, antes.youtube_id, antes.modulo, auth.uid());
  end if;
end;
$$;

-- O vídeo de abertura que a equipe gravou com a Cristina (estava na Etapa 1 em 02/12 e saiu de lá).
with novo as (
  insert into public.lg2_video (modulo, posicao, titulo, youtube_id)
  select 0, 1, 'Abertura', 'Lyl1Rq1OZsY'
  where not exists (select 1 from public.lg2_video where modulo = 0)
  returning id, titulo, youtube_id
)
insert into public.video_alteracao (tipo, alvo_id, local, acao, titulo_depois, link_depois, modulo)
select 'empreenda', id, public.lg2_video_lugar(0), 'incluiu', titulo, youtube_id, 0 from novo;
