-- COOPSINTRA RH — diagnóstico somente de leitura
-- Executar no SQL Editor do projeto Supabase pialrijbjtefydapmyll.
-- Este script NÃO altera tabelas, dados, políticas ou ficheiros.

-- 1) Tabelas RH existentes
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name LIKE 'rh_%'
ORDER BY table_name;

-- 2) Colunas das tabelas RH
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name LIKE 'rh_%'
ORDER BY table_name, ordinal_position;

-- 3) Funções RH disponíveis
SELECT routine_name, routine_type, data_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name LIKE 'rh_%'
ORDER BY routine_name;

-- 4) Políticas RLS das tabelas RH
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename LIKE 'rh_%'
ORDER BY tablename, policyname;

-- 5) Estado RLS e FORCE RLS
SELECT n.nspname AS schema_name, c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname LIKE 'rh_%'
  AND c.relkind = 'r'
ORDER BY c.relname;

-- 6) Buckets de armazenamento (não mostra documentos)
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id LIKE 'rh%' OR name ILIKE '%rh%' OR name ILIKE '%atestado%';

-- 7) Constraints de datas e integridade dos pedidos
SELECT n.nspname AS esquema,
       c.relname AS tabela,
       con.conname,
       pg_get_constraintdef(con.oid) AS definicao
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname LIKE 'rh_%'
ORDER BY c.relname, con.conname;
