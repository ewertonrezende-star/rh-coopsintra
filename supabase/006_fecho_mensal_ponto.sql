-- COOPSINTRA RH — edição, auditoria e fecho mensal do ponto
-- Executar no SQL Editor do Supabase antes de utilizar o novo painel RH.
-- As marcações originais em rh_ponto_marcacoes nunca são alteradas.

create table if not exists public.rh_ponto_dias (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.rh_colaboradores(id) on delete restrict,
  data date not null,
  entrada time without time zone,
  saida_almoco time without time zone,
  entrada_almoco time without time zone,
  saida time without time zone,
  situacao text not null default 'presente'
    check (situacao in ('presente','falta','ferias','baixa','dispensa','folga','outro')),
  observacoes text,
  atualizado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (colaborador_id, data)
);

create index if not exists rh_ponto_dias_data_idx
  on public.rh_ponto_dias (data, colaborador_id);

create table if not exists public.rh_ponto_fechamentos (
  id uuid primary key default gen_random_uuid(),
  mes date not null unique check (extract(day from mes) = 1),
  estado text not null default 'aberto' check (estado in ('fechado','aberto')),
  fechado_por uuid references auth.users(id) on delete set null,
  fechado_em timestamptz,
  reaberto_por uuid references auth.users(id) on delete set null,
  reaberto_em timestamptz,
  motivo_reabertura text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.rh_ponto_auditoria (
  id uuid primary key default gen_random_uuid(),
  dia_id uuid,
  colaborador_id uuid,
  data date,
  operacao text not null check (operacao in ('INSERT','UPDATE','DELETE')),
  valores_anteriores jsonb,
  valores_novos jsonb,
  alterado_por uuid references auth.users(id) on delete set null,
  alterado_em timestamptz not null default now()
);

create index if not exists rh_ponto_auditoria_colaborador_data_idx
  on public.rh_ponto_auditoria (colaborador_id, data, alterado_em desc);

create or replace function public.rh_ponto_impedir_alteracao_mes_fechado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_data date;
begin
  if TG_OP = 'UPDATE' then
    if exists (
      select 1 from public.rh_ponto_fechamentos f
      where f.estado = 'fechado'
        and f.mes in (
          date_trunc('month', OLD.data)::date,
          date_trunc('month', NEW.data)::date
        )
    ) then
      raise exception 'O ponto deste mês está fechado. O RH deve reabrir o mês antes de editar.';
    end if;
  else
    v_data := case when TG_OP = 'DELETE' then OLD.data else NEW.data end;
    if exists (
      select 1 from public.rh_ponto_fechamentos f
      where f.mes = date_trunc('month', v_data)::date
        and f.estado = 'fechado'
    ) then
      raise exception 'O ponto deste mês está fechado. O RH deve reabrir o mês antes de editar.';
    end if;
  end if;
  if TG_OP = 'DELETE' then return OLD; end if;
  NEW.atualizado_em := now();
  return NEW;
end;
$$;

drop trigger if exists trg_rh_ponto_bloquear_mes_fechado on public.rh_ponto_dias;
create trigger trg_rh_ponto_bloquear_mes_fechado
before insert or update or delete on public.rh_ponto_dias
for each row execute function public.rh_ponto_impedir_alteracao_mes_fechado();

create or replace function public.rh_ponto_registar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if TG_OP = 'INSERT' then
    insert into public.rh_ponto_auditoria
      (dia_id,colaborador_id,data,operacao,valores_novos,alterado_por)
    values (NEW.id,NEW.colaborador_id,NEW.data,'INSERT',to_jsonb(NEW),(select auth.uid()));
    return NEW;
  elsif TG_OP = 'UPDATE' then
    insert into public.rh_ponto_auditoria
      (dia_id,colaborador_id,data,operacao,valores_anteriores,valores_novos,alterado_por)
    values (NEW.id,NEW.colaborador_id,NEW.data,'UPDATE',to_jsonb(OLD),to_jsonb(NEW),(select auth.uid()));
    return NEW;
  else
    insert into public.rh_ponto_auditoria
      (dia_id,colaborador_id,data,operacao,valores_anteriores,alterado_por)
    values (OLD.id,OLD.colaborador_id,OLD.data,'DELETE',to_jsonb(OLD),(select auth.uid()));
    return OLD;
  end if;
end;
$$;

drop trigger if exists trg_rh_ponto_auditoria on public.rh_ponto_dias;
create trigger trg_rh_ponto_auditoria
after insert or update or delete on public.rh_ponto_dias
for each row execute function public.rh_ponto_registar_auditoria();

alter table public.rh_ponto_dias enable row level security;
alter table public.rh_ponto_fechamentos enable row level security;
alter table public.rh_ponto_auditoria enable row level security;

drop policy if exists rh_ponto_dias_rh_select on public.rh_ponto_dias;
create policy rh_ponto_dias_rh_select on public.rh_ponto_dias
for select to authenticated using ((select public.rh_eh_equipa()));
drop policy if exists rh_ponto_dias_rh_insert on public.rh_ponto_dias;
create policy rh_ponto_dias_rh_insert on public.rh_ponto_dias
for insert to authenticated with check ((select public.rh_eh_equipa()));
drop policy if exists rh_ponto_dias_rh_update on public.rh_ponto_dias;
create policy rh_ponto_dias_rh_update on public.rh_ponto_dias
for update to authenticated using ((select public.rh_eh_equipa())) with check ((select public.rh_eh_equipa()));
drop policy if exists rh_ponto_dias_rh_delete on public.rh_ponto_dias;
create policy rh_ponto_dias_rh_delete on public.rh_ponto_dias
for delete to authenticated using ((select public.rh_eh_equipa()));

drop policy if exists rh_ponto_fechamentos_rh_all on public.rh_ponto_fechamentos;
create policy rh_ponto_fechamentos_rh_all on public.rh_ponto_fechamentos
for all to authenticated using ((select public.rh_eh_equipa()))
with check ((select public.rh_eh_equipa()));

drop policy if exists rh_ponto_auditoria_rh_select on public.rh_ponto_auditoria;
create policy rh_ponto_auditoria_rh_select on public.rh_ponto_auditoria
for select to authenticated using ((select public.rh_eh_equipa()));

revoke all on public.rh_ponto_dias, public.rh_ponto_fechamentos, public.rh_ponto_auditoria from anon;
revoke insert, update, delete on public.rh_ponto_auditoria from authenticated;
grant select, insert, update, delete on public.rh_ponto_dias to authenticated;
grant select, insert, update on public.rh_ponto_fechamentos to authenticated;
grant select on public.rh_ponto_auditoria to authenticated;
grant all on public.rh_ponto_dias, public.rh_ponto_fechamentos, public.rh_ponto_auditoria to service_role;

-- Atualiza automaticamente a data de alteração dos fechos.
create or replace function public.rh_ponto_atualizar_fechamento()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists trg_rh_ponto_fechamento_atualizado on public.rh_ponto_fechamentos;
create trigger trg_rh_ponto_fechamento_atualizado
before update on public.rh_ponto_fechamentos
for each row execute function public.rh_ponto_atualizar_fechamento();
