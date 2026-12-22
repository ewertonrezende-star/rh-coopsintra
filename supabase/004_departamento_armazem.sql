-- Coopsintra RH: adicionar departamento Armazem e separar calendário de férias por departamento
-- Executar no projeto Supabase pialrijbjtefydapmyll.
-- Mantém Loja e Escritorio, sem alterar marcações do ZKBio.

BEGIN;

-- 1) Permitir o terceiro departamento.
ALTER TABLE public.rh_colaboradores
  DROP CONSTRAINT IF EXISTS rh_colaboradores_departamento_check;

ALTER TABLE public.rh_colaboradores
  ADD CONSTRAINT rh_colaboradores_departamento_check
  CHECK (departamento IN ('Escritorio', 'Loja', 'Armazem'));

-- 2) Validar e atualizar/cadastrar os colaboradores conforme o ZKBio.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.rh_colaboradores
    WHERE matricula = '194' AND nome ILIKE '%Gisele Santos%'
  ) THEN
    RAISE EXCEPTION 'Não foi encontrada Gisele Santos com matrícula RH 194.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.rh_colaboradores
    WHERE matricula = '3'
      AND NOT (matricula = '194' AND nome ILIKE '%Gisele Santos%')
  ) THEN
    RAISE EXCEPTION 'A matrícula 3 já está atribuída a outro colaborador.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.rh_colaboradores
    WHERE matricula = '182' AND nome ILIKE '%João Conceição%'
  ) THEN
    RAISE EXCEPTION 'Não foi encontrado João Conceição com matrícula 182.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.rh_colaboradores WHERE matricula = '42' AND nome NOT ILIKE '%Luis Reis%') THEN
    RAISE EXCEPTION 'A matrícula 42 já está atribuída a outro colaborador.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.rh_colaboradores WHERE matricula = '198' AND nome NOT ILIKE '%Francisco Gancupe%') THEN
    RAISE EXCEPTION 'A matrícula 198 já está atribuída a outro colaborador.';
  END IF;
END $$;

UPDATE public.rh_colaboradores
SET matricula = '3',
    departamento = 'Loja',
    atualizado_em = NOW()
WHERE matricula = '194'
  AND nome ILIKE '%Gisele Santos%';

UPDATE public.rh_colaboradores
SET departamento = 'Armazem',
    atualizado_em = NOW()
WHERE matricula = '182'
  AND nome ILIKE '%João Conceição%';

INSERT INTO public.rh_colaboradores (matricula, nome, departamento, perfil, ativo)
VALUES ('42', 'Luis Reis', 'Armazem', 'colaborador', TRUE)
ON CONFLICT (matricula) DO UPDATE
SET nome = EXCLUDED.nome,
    departamento = EXCLUDED.departamento,
    atualizado_em = NOW()
WHERE public.rh_colaboradores.nome ILIKE '%Luis Reis%';

INSERT INTO public.rh_colaboradores (matricula, nome, departamento, perfil, ativo)
VALUES ('198', 'Francisco Gancupe', 'Loja', 'colaborador', TRUE)
ON CONFLICT (matricula) DO UPDATE
SET nome = EXCLUDED.nome,
    departamento = EXCLUDED.departamento,
    atualizado_em = NOW()
WHERE public.rh_colaboradores.nome ILIKE '%Francisco Gancupe%';

-- 3) O calendário passa a devolver apenas o departamento do colaborador autenticado.
-- RH e superadmin continuam a ver todos os departamentos.
DROP FUNCTION IF EXISTS public.rh_calendario_ferias(integer);

CREATE FUNCTION public.rh_calendario_ferias(p_ano integer)
RETURNS TABLE (
  pedido_id uuid,
  colaborador text,
  data_inicio date,
  data_fim date,
  estado text,
  departamento text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_departamento text;
  v_perfil text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.';
  END IF;

  IF p_ano IS NULL OR p_ano < 2000 OR p_ano > 2100 THEN
    RAISE EXCEPTION 'Ano inválido.';
  END IF;

  SELECT c.departamento, c.perfil
    INTO v_departamento, v_perfil
  FROM public.rh_colaboradores AS c
  WHERE c.auth_user_id = auth.uid()
    AND c.ativo = TRUE;

  IF v_departamento IS NULL THEN
    RAISE EXCEPTION 'Perfil RH do utilizador não encontrado ou inativo.';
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
    p.estado,
    c.departamento
  FROM public.rh_pedidos AS p
  INNER JOIN public.rh_colaboradores AS c
    ON c.id = p.colaborador_id
  WHERE p.tipo = 'ferias'
    AND p.estado IN ('pendente', 'aprovado')
    AND p.data_inicio IS NOT NULL
    AND p.data_fim IS NOT NULL
    AND p.data_inicio <= make_date(p_ano, 12, 31)
    AND p.data_fim >= make_date(p_ano, 1, 1)
    AND (
      v_perfil IN ('rh', 'superadmin')
      OR c.departamento = v_departamento
    )
  ORDER BY p.data_inicio, c.nome;
END;
$$;

REVOKE ALL ON FUNCTION public.rh_calendario_ferias(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rh_calendario_ferias(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.rh_calendario_ferias(integer) TO authenticated;

COMMIT;

-- Verificação:
-- SELECT matricula, nome, departamento, perfil, ativo
-- FROM public.rh_colaboradores
-- WHERE matricula IN ('3', '42', '182', '198')
-- ORDER BY matricula;
