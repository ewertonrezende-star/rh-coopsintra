-- COOPSINTRA RH — diagnóstico da integração de ponto ZKBio
-- Somente leitura. Executar no SQL Editor do projeto Supabase pialrijbjtefydapmyll.
-- Não altera tabelas, políticas nem marcações.

-- 1) Confirmar estrutura e tipos das colunas usadas pelo sincronizador e pelo RH.
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'rh_ponto_marcacoes'
ORDER BY ordinal_position;

-- 2) Confirmar volume e intervalo de datas importado.
SELECT
  COUNT(*) AS total_marcacoes,
  COUNT(DISTINCT colaborador_id) AS colaboradores_com_marcacoes,
  MIN(punch_time) AS primeira_marcacao,
  MAX(punch_time) AS ultima_marcacao,
  COUNT(*) FILTER (WHERE colaborador_id IS NULL) AS sem_colaborador_associado
FROM public.rh_ponto_marcacoes;

-- 3) Distribuição por código de colaborador e estado do terminal.
SELECT
  emp_code,
  COUNT(*) AS total,
  COUNT(*) FILTER (WHERE punch_state::text = '255') AS estado_desconhecido
FROM public.rh_ponto_marcacoes
GROUP BY emp_code
ORDER BY emp_code;

SELECT
  punch_state,
  punch_state_display,
  COUNT(*) AS total
FROM public.rh_ponto_marcacoes
GROUP BY punch_state, punch_state_display
ORDER BY punch_state::text, punch_state_display;

-- 4) Confirmar associação à tabela oficial de colaboradores.
SELECT
  c.matricula,
  c.nome,
  COUNT(m.id) AS total_marcacoes,
  MIN(m.punch_time) AS primeira_marcacao,
  MAX(m.punch_time) AS ultima_marcacao
FROM public.rh_colaboradores c
LEFT JOIN public.rh_ponto_marcacoes m ON m.colaborador_id = c.id
WHERE c.ativo = TRUE
GROUP BY c.id, c.matricula, c.nome
ORDER BY c.nome;

-- 5) Segurança: RLS e políticas atualmente aplicadas à tabela de marcações.
SELECT
  n.nspname AS schema_name,
  t.relname AS table_name,
  t.relrowsecurity AS rls_enabled,
  t.relforcerowsecurity AS force_rls
FROM pg_class t
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
  AND t.relname = 'rh_ponto_marcacoes';

SELECT policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'rh_ponto_marcacoes'
ORDER BY policyname;
