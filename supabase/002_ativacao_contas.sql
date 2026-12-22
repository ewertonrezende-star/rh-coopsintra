-- Ativação individual de contas RH-Coopsintra
-- Os códigos são guardados apenas como hash. A tabela não é acessível pelo frontend.

create table if not exists public.rh_ativacoes_contas (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null unique references public.rh_colaboradores(id) on delete cascade,
  codigo_hash text not null,
  expira_em timestamptz not null,
  usado_em timestamptz,
  criado_por uuid references public.rh_colaboradores(id),
  criado_em timestamptz not null default now()
);

create index if not exists rh_ativacoes_contas_expira_idx
  on public.rh_ativacoes_contas (expira_em)
  where usado_em is null;

alter table public.rh_ativacoes_contas enable row level security;

-- Nenhuma policy para anon/authenticated: apenas Edge Functions com service_role acedem à tabela.
revoke all on public.rh_ativacoes_contas from anon, authenticated;
grant all on public.rh_ativacoes_contas to service_role;

-- Finaliza a ativação de forma transacional: associa a conta e consome o código.
create or replace function public.rh_finalizar_ativacao_conta(
  p_colaborador_id uuid,
  p_codigo_hash text,
  p_auth_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ativacao_id uuid;
begin
  select a.id
    into v_ativacao_id
  from public.rh_ativacoes_contas a
  join public.rh_colaboradores c on c.id = a.colaborador_id
  where a.colaborador_id = p_colaborador_id
    and a.codigo_hash = p_codigo_hash
    and a.usado_em is null
    and a.expira_em > now()
    and c.ativo = true
    and c.auth_user_id is null
  for update of a;

  if v_ativacao_id is null then
    return false;
  end if;

  update public.rh_ativacoes_contas
     set usado_em = now()
   where id = v_ativacao_id;

  update public.rh_colaboradores
     set auth_user_id = p_auth_user_id,
         atualizado_em = now()
   where id = p_colaborador_id
     and auth_user_id is null
     and ativo = true;

  if not found then
    raise exception 'Não foi possível associar a conta ao colaborador.';
  end if;

  return true;
end;
$$;

revoke all on function public.rh_finalizar_ativacao_conta(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.rh_finalizar_ativacao_conta(uuid, text, uuid) to service_role;

-- Diagnóstico: colaboradores ativos ainda sem conta.
select matricula, nome, perfil
from public.rh_colaboradores
where ativo = true and auth_user_id is null
order by matricula;
