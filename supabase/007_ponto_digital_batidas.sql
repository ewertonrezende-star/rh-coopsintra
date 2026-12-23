-- Ponto Digital: identificar separadamente as quatro batidas nos pedidos de acerto.
-- Mantém o tipo_ajuste existente (entrada/saida/pausa/marcacao_em_falta/outro)
-- e acrescenta o campo batida para distinguir as duas batidas do intervalo.

ALTER TABLE public.rh_ponto_pedidos
  ADD COLUMN IF NOT EXISTS batida text;

UPDATE public.rh_ponto_pedidos
SET batida = CASE
  WHEN tipo_ajuste = 'entrada' THEN 'entrada'
  WHEN tipo_ajuste = 'saida' THEN 'saida'
  ELSE NULL
END
WHERE batida IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'rh_ponto_pedidos_batida_check'
      AND conrelid = 'public.rh_ponto_pedidos'::regclass
  ) THEN
    ALTER TABLE public.rh_ponto_pedidos
      ADD CONSTRAINT rh_ponto_pedidos_batida_check
      CHECK (batida IS NULL OR batida IN ('entrada','saida_almoco','entrada_almoco','saida'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_rh_ponto_pedidos_colaborador_data
  ON public.rh_ponto_pedidos (colaborador_id, data_marcacao);

