-- COOPSINTRA RH — auditoria de documentos e Storage (somente leitura)
-- Executar no SQL Editor do projeto Supabase pialrijbjtefydapmyll.
-- Este script NÃO altera tabelas, políticas, buckets ou ficheiros.
-- Envie os resultados das 5 consultas para validar o upload privado antes de o ativar.

-- 1) Estrutura da tabela de documentos, se existir.
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'rh_documentos'
ORDER BY ordinal_position;

-- 2) Restrições e chaves da tabela de documentos, se existir.
SELECT con.conname, con.contype, pg_get_constraintdef(con.oid) AS definicao
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'rh_documentos'
ORDER BY con.conname;

-- 3) RLS e políticas da tabela de documentos.
SELECT c.relname AS tabela, c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'rh_documentos'
  AND c.relkind = 'r';

SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename = 'rh_documentos')
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;

-- 4) Configuração do bucket RH (não mostra nomes nem conteúdos de ficheiros).
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'rh-documentos' OR name = 'rh-documentos';

-- 5) Funções RH relacionadas com documentos, se existirem.
SELECT routine_name, routine_type, data_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name ILIKE '%document%'
ORDER BY routine_name;
