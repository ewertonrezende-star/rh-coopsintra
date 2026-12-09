-- Coopsintra RH: calendário anual de férias
-- Executar no Supabase do projeto Coopsintra-RH:
-- pialrijbjtefydapmyll
-- Supabase > SQL Editor > New query > colar este ficheiro > Run.
--
-- A função disponibiliza apenas nome abreviado, datas e estado dos pedidos
-- de férias pendentes/aprovados. Não expõe motivos, observações ou documentos.

CREATE OR REPLACE FUNCTION public.rh_calendario_ferias(p_ano integer)
RETURNS TABLE (
  pedido_id uuid,
  colaborador text,
  data_inicio date,
  data_fim date,
  estado text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.';
  END IF;

  IF p_ano IS NULL OR p_ano < 2000 OR p_ano > 2100 THEN
    RAISE EXCEPTION 'Ano inválido.';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    CASE
      WHEN cardinality(string_to_array(trim(c.nome), ' ')) > 1 THEN
        split_part(trim(c.nome), ' ', 1) || ' ' ||
        left(split_part(trim(c.nome), ' ', cardinality(string_to_array(trim(c.nome), ' '))), 1) || '.'
      ELSE trim(c.nome)
    END,
    p.data_inicio,
    p.data_fim,
    p.estado
  FROM public.rh_pedidos AS p
  INNER JOIN public.rh_colaboradores AS c
    ON c.id = p.colaborador_id
  WHERE p.tipo = 'ferias'
    AND p.estado IN ('pendente', 'aprovado')
    AND p.data_inicio IS NOT NULL
    AND p.data_fim IS NOT NULL
    AND p.data_inicio <= make_date(p_ano, 12, 31)
    AND p.data_fim >= make_date(p_ano, 1, 1)
  ORDER BY p.data_inicio, c.nome;
END;
$$;

REVOKE ALL ON FUNCTION public.rh_calendario_ferias(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rh_calendario_ferias(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.rh_calendario_ferias(integer) TO authenticated;

-- DIAGNÓSTICO da validação de datas já existente (não altera a tabela).
-- Se o formulário continuar a apresentar o erro
-- "rh_pedidos_datas_validas", executar esta consulta separadamente
-- e enviar o resultado para corrigirmos a regra sem remover proteções.
-- SELECT conname, pg_get_constraintdef(oid) AS definicao
-- FROM pg_constraint
-- WHERE conrelid = 'public.rh_pedidos'::regclass
--   AND conname = 'rh_pedidos_datas_validas';
