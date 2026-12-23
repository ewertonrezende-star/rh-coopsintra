-- Ponto Digital: horário previsto do Escritório e marcações digitais.
-- Executar uma única vez no SQL Editor do projeto Supabase RH.

CREATE TABLE IF NOT EXISTS public.rh_ponto_horario_escritorio (
  id boolean PRIMARY KEY DEFAULT true CHECK (id IS TRUE),
  entrada time NOT NULL,
  saida_almoco time NOT NULL,
  entrada_almoco time NOT NULL,
  saida time NOT NULL,
  atualizado_por uuid REFERENCES auth.users(id),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rh_ponto_horario_escritorio ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rh_ponto_horario_ver_equipa ON public.rh_ponto_horario_escritorio;
CREATE POLICY rh_ponto_horario_ver_equipa
ON public.rh_ponto_horario_escritorio FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS rh_ponto_horario_gerir_rh ON public.rh_ponto_horario_escritorio;
CREATE POLICY rh_ponto_horario_gerir_rh
ON public.rh_ponto_horario_escritorio FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.rh_colaboradores c
  WHERE c.auth_user_id = auth.uid()
    AND c.ativo IS TRUE
    AND c.perfil IN ('rh','superadmin')
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.rh_colaboradores c
  WHERE c.auth_user_id = auth.uid()
    AND c.ativo IS TRUE
    AND c.perfil IN ('rh','superadmin')
));

CREATE TABLE IF NOT EXISTS public.rh_ponto_digitais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colaborador_id uuid NOT NULL REFERENCES public.rh_colaboradores(id) ON DELETE CASCADE,
  data_ponto date NOT NULL,
  batida text NOT NULL CHECK (batida IN ('entrada','saida_almoco','entrada_almoco','saida')),
  marcado_em timestamptz NOT NULL DEFAULT now(),
  origem text NOT NULL DEFAULT 'digital' CHECK (origem = 'digital'),
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rh_ponto_digitais_uma_batida_dia UNIQUE (colaborador_id,data_ponto,batida)
);

CREATE INDEX IF NOT EXISTS idx_rh_ponto_digitais_colaborador_data
ON public.rh_ponto_digitais (colaborador_id,data_ponto,marcado_em);

ALTER TABLE public.rh_ponto_digitais ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rh_ponto_digitais_ver_proprias ON public.rh_ponto_digitais;
CREATE POLICY rh_ponto_digitais_ver_proprias
ON public.rh_ponto_digitais FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.rh_colaboradores c
  WHERE c.id = rh_ponto_digitais.colaborador_id
    AND c.auth_user_id = auth.uid()
    AND c.ativo IS TRUE
));

DROP POLICY IF EXISTS rh_ponto_digitais_inserir_escritorio ON public.rh_ponto_digitais;
CREATE POLICY rh_ponto_digitais_inserir_escritorio
ON public.rh_ponto_digitais FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.rh_colaboradores c
  WHERE c.id = rh_ponto_digitais.colaborador_id
    AND c.auth_user_id = auth.uid()
    AND c.ativo IS TRUE
    AND lower(coalesce(c.departamento,'')) LIKE '%escrit%'
));

-- Publicar as duas tabelas para atualizações em tempo real, se a publicação existir.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'rh_ponto_digitais'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.rh_ponto_digitais;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'rh_ponto_horario_escritorio'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.rh_ponto_horario_escritorio;
    END IF;
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE ON public.rh_ponto_horario_escritorio TO authenticated;
GRANT SELECT, INSERT ON public.rh_ponto_digitais TO authenticated;
