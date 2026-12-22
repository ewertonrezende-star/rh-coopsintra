-- Índice completo necessário para o upsert do PostgREST.
-- O índice parcial anterior pode continuar a existir; este índice permite
-- ao Supabase reconhecer o alvo on_conflict=origem,registo_externo_id.
CREATE UNIQUE INDEX IF NOT EXISTS rh_ponto_marcacoes_upsert_uidx
ON public.rh_ponto_marcacoes (origem, registo_externo_id);
