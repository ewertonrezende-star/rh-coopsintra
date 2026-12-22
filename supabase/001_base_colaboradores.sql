-- COOPSINTRA RH — base inicial de colaboradores e permissões
-- Executar no SQL Editor do projeto Supabase: pialrijbjtefydapmyll
-- Não cria contas Auth nem palavras-passe. As contas serão provisionadas por função segura.

create extension if not exists pgcrypto;

create table if not exists public.rh_colaboradores (
  id uuid primary key default gen_random_uuid(),
  matricula text not null unique,
  nome text not null,
  departamento text not null check (departamento in ('Escritorio','Loja','Armazem')),
  perfil text not null default 'colaborador'
    check (perfil in ('colaborador','rh','superadmin')),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists rh_colaboradores_departamento_idx
  on public.rh_colaboradores (departamento);
create index if not exists rh_colaboradores_perfil_idx
  on public.rh_colaboradores (perfil);

create or replace function public.rh_atualizado_em()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

drop trigger if exists trg_rh_colaboradores_atualizado_em on public.rh_colaboradores;
create trigger trg_rh_colaboradores_atualizado_em
before update on public.rh_colaboradores
for each row execute function public.rh_atualizado_em();

create or replace function public.rh_eh_equipa()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.rh_colaboradores c
    where c.auth_user_id = (select auth.uid())
      and c.ativo = true
      and c.perfil in ('rh','superadmin')
  );
$$;

alter table public.rh_colaboradores enable row level security;

drop policy if exists "rh_colaborador_ve_o_proprio_perfil" on public.rh_colaboradores;
create policy "rh_colaborador_ve_o_proprio_perfil"
on public.rh_colaboradores
for select
to authenticated
using (auth_user_id = (select auth.uid()));

drop policy if exists "rh_equipa_ve_todos_os_perfis" on public.rh_colaboradores;
create policy "rh_equipa_ve_todos_os_perfis"
on public.rh_colaboradores
for select
to authenticated
using ((select public.rh_eh_equipa()));

revoke all on public.rh_colaboradores from anon;
revoke insert, update, delete on public.rh_colaboradores from authenticated;
grant select on public.rh_colaboradores to authenticated;
grant execute on function public.rh_eh_equipa() to authenticated;

-- Importação inicial: 23 colaboradores.
-- Ewerton (195) é o único superadministrador; Judite (55) e Paula Fernandes (96) são RH.
insert into public.rh_colaboradores (matricula, nome, departamento, perfil)
values
  ('09','Vitor M.D. Rodrigues','Escritorio','colaborador'),
  ('10','Ana Cristina Souto','Escritorio','colaborador'),
  ('55','Maria Judite Lopes','Escritorio','rh'),
  ('96','Paula Fernandes','Escritorio','rh'),
  ('185','Antonio Caseiro','Escritorio','colaborador'),
  ('190','Nuno Justino','Escritorio','colaborador'),
  ('195','Ewerton Rezende','Escritorio','superadmin'),
  ('69','Rosa Felismina','Loja','colaborador'),
  ('191','Nuno Sabino','Loja','colaborador'),
  ('194','Gisele Santos','Loja','colaborador'),
  ('158','Carlos Pacheco','Loja','colaborador'),
  ('177','Luis Capote','Loja','colaborador'),
  ('192','Romulo Santos','Loja','colaborador'),
  ('53','Carlos Pombo','Loja','colaborador'),
  ('174','Fernando Batista','Loja','colaborador'),
  ('43','João Paulo Reis','Loja','colaborador'),
  ('179','Catia Vicente','Loja','colaborador'),
  ('60','Paula Grancho','Loja','colaborador'),
  ('188','Julieta Laureano','Loja','colaborador'),
  ('193','Rafael Monteiro','Loja','colaborador'),
  ('182','João Conceição','Loja','colaborador'),
  ('135','Marta Vieitas','Loja','colaborador'),
  ('151','Eduardo N. Monteiro','Loja','colaborador'),
  ('167','Luis Guilherme F Severiano','Loja','colaborador')
on conflict (matricula) do update
set nome = excluded.nome,
    departamento = excluded.departamento,
    perfil = excluded.perfil;

-- Verificação após execução:
-- select matricula, nome, departamento, perfil, ativo, auth_user_id
-- from public.rh_colaboradores order by departamento, matricula;
