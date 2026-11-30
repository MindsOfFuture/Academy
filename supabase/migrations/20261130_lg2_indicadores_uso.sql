-- Indicadores de uso do Empreenda+ (app do Laboratório de Gestão II) para o artigo do INTED 2027.
-- Não aplicar automaticamente: executada pelo lane de Ops.
--
-- 1. Quatro eventos novos vindos das páginas estáticas do LG2, todos só com
--    números e categorias fixas (nenhuma resposta, nome ou texto da pessoa):
--    - lg2_journey_opened {origem}: a pessoa abriu o app; origem = de onde veio
--      (lancamento, divulgacao, whatsapp, instagram, email, direto, outro).
--    - lg2_prompt_copied {modulo}: copiou um pedido para IA.
--    - lg2_tool_used {modulo, acao}: abriu os instrumentos ou imprimiu/salvou o resultado.
--    - lg2_feedback {modulo, nota}: respondeu "essa etapa ajudou?" (1 não, 2 mais ou menos, 3 sim).
-- 2. public.lg2_indicadores_uso(p_from, p_to): contagens agregadas, separando
--    equipe/teste (gestao.papel_membro e domínios de teste) de uso real.
--    Só administrador ou coordenação. Idempotente.

alter table public.telemetry_learning_event
  drop constraint if exists telemetry_learning_event_event_name_check;

alter table public.telemetry_learning_event
  add constraint telemetry_learning_event_event_name_check check (event_name in (
    'session_started', 'page_viewed', 'learning_path_opened', 'course_opened',
    'course_enrolled', 'lesson_opened', 'resource_opened', 'lesson_completed',
    'lesson_uncompleted', 'assignment_opened', 'assignment_submitted',
    'chat_message_sent', 'certificate_generated',
    'lg2_module_opened', 'lg2_module_completed', 'lg2_journey_completed',
    'lg2_journey_opened', 'lg2_prompt_copied', 'lg2_tool_used', 'lg2_feedback'
  ));

alter table public.telemetry_learning_event
  drop constraint if exists telemetry_learning_event_check;

alter table public.telemetry_learning_event
  add constraint telemetry_learning_event_check check (
    jsonb_typeof(metadata) = 'object'
    and octet_length(metadata::text) <= 2048
    and (
      (event_name = 'resource_opened'
        and metadata - 'resourceType' = '{}'::jsonb
        and metadata->>'resourceType' in ('video', 'link', 'arquivo', 'outro'))
      or (event_name = 'assignment_submitted'
        and metadata - 'submissionKind' = '{}'::jsonb
        and metadata->>'submissionKind' in ('nova', 'atualizacao'))
      or (event_name = 'chat_message_sent'
        and metadata - 'senderRole' = '{}'::jsonb
        and metadata->>'senderRole' in ('student', 'teacher', 'admin'))
      or (event_name = 'certificate_generated'
        and metadata = '{"source":"emissao"}'::jsonb)
      -- coalesce: sem a chave, a comparação daria NULL e o CHECK deixaria passar.
      or coalesce(event_name in ('lg2_module_opened', 'lg2_module_completed', 'lg2_prompt_copied')
        and metadata - 'modulo' = '{}'::jsonb
        and jsonb_typeof(metadata->'modulo') = 'number'
        and metadata->>'modulo' in ('1', '2', '3', '4', '5', '6', '7', '8', '9', '10'), false)
      or coalesce(event_name = 'lg2_tool_used'
        and metadata - 'modulo' - 'acao' = '{}'::jsonb
        and jsonb_typeof(metadata->'modulo') = 'number'
        and metadata->>'modulo' in ('1', '2', '3', '4', '5', '6', '7', '8', '9', '10')
        and metadata->>'acao' in ('instrumentos', 'imprimir'), false)
      or coalesce(event_name = 'lg2_feedback'
        and metadata - 'modulo' - 'nota' = '{}'::jsonb
        and jsonb_typeof(metadata->'modulo') = 'number'
        and metadata->>'modulo' in ('1', '2', '3', '4', '5', '6', '7', '8', '9', '10')
        and jsonb_typeof(metadata->'nota') = 'number'
        and metadata->>'nota' in ('1', '2', '3'), false)
      or coalesce(event_name = 'lg2_journey_opened'
        and metadata - 'origem' = '{}'::jsonb
        and metadata->>'origem' in ('lancamento', 'divulgacao', 'whatsapp', 'instagram', 'email', 'direto', 'outro'), false)
      or (event_name not in (
            'resource_opened', 'assignment_submitted', 'chat_message_sent',
            'certificate_generated', 'lg2_module_opened', 'lg2_module_completed',
            'lg2_prompt_copied', 'lg2_tool_used', 'lg2_feedback', 'lg2_journey_opened')
        and metadata = '{}'::jsonb)
    )
  );

create or replace function public.lg2_indicadores_uso(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_role link
    join public.role role_row on role_row.id = link.role_id
    where link.user_profile_id = auth.uid() and role_row.name = 'admin'
  ) and not exists (
    select 1 from gestao.papel_membro membro
    where membro.user_profile_id = auth.uid() and membro.coordenacao and membro.desligado_em is null
  ) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  return (
    with eventos as (
      select ev.user_id, ev.session_id, ev.event_name, ev.metadata, ev.received_at,
        case
          when usuario.email ~* '@(teste\.mindsofthefuture\.com\.br|test\.com|mindsofthefuture\.com\.br)$'
            or exists (select 1 from gestao.papel_membro membro where membro.user_profile_id = ev.user_id)
          then 'equipe_teste' else 'real' end as grupo
      from public.telemetry_learning_event ev
      join auth.users usuario on usuario.id = ev.user_id
      where ev.event_name like 'lg2\_%'
        and (p_from is null or ev.received_at >= p_from)
        and (p_to is null or ev.received_at <= p_to)
    )
    select jsonb_object_agg(grupos.grupo, (
      select jsonb_build_object(
        'pessoas', count(distinct e.user_id),
        'sessoes', count(distinct e.session_id),
        'dias', count(distinct (e.received_at at time zone 'America/Sao_Paulo')::date),
        'jornadaConcluida', count(distinct e.user_id) filter (where e.event_name = 'lg2_journey_completed'),
        'promptsCopiados', count(*) filter (where e.event_name = 'lg2_prompt_copied'),
        'instrumentos', count(*) filter (where e.event_name = 'lg2_tool_used' and e.metadata->>'acao' = 'instrumentos'),
        'impressoes', count(*) filter (where e.event_name = 'lg2_tool_used' and e.metadata->>'acao' = 'imprimir'),
        'origem', coalesce((select jsonb_object_agg(o.origem, o.pessoas) from (
            select e2.metadata->>'origem' as origem, count(distinct e2.user_id) as pessoas
            from eventos e2 where e2.grupo = grupos.grupo and e2.event_name = 'lg2_journey_opened' group by 1) o), '{}'::jsonb),
        'porModulo', (select jsonb_agg(linha.dados order by linha.modulo) from (
          select numero as modulo, jsonb_build_object(
            'modulo', numero,
            'abriram', count(distinct e3.user_id) filter (where e3.event_name = 'lg2_module_opened'),
            'concluiram', count(distinct e3.user_id) filter (where e3.event_name = 'lg2_module_completed'),
            'promptsCopiados', count(*) filter (where e3.event_name = 'lg2_prompt_copied'),
            'feedbackSim', count(*) filter (where e3.event_name = 'lg2_feedback' and e3.metadata->>'nota' = '3'),
            'feedbackMais', count(*) filter (where e3.event_name = 'lg2_feedback' and e3.metadata->>'nota' = '2'),
            'feedbackNao', count(*) filter (where e3.event_name = 'lg2_feedback' and e3.metadata->>'nota' = '1')
          ) as dados
          from generate_series(1, 10) as numero
          left join eventos e3 on e3.grupo = grupos.grupo and (e3.metadata->>'modulo')::integer = numero
          group by numero) linha)
      )
      from eventos e where e.grupo = grupos.grupo
    ))
    from (values ('real'), ('equipe_teste')) as grupos(grupo)
  );
end;
$$;

revoke execute on function public.lg2_indicadores_uso(timestamptz, timestamptz) from public, anon;
grant execute on function public.lg2_indicadores_uso(timestamptz, timestamptz) to authenticated;
