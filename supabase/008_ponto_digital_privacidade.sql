-- Ponto Digital: cada utilizador só pode consultar as próprias marcações ZKBio.
-- Inclui utilizadores com perfil RH/superadmin: para consultar marcações de terceiros,
-- o RH deve usar exclusivamente a caixa de pedidos de acerto.

DROP POLICY IF EXISTS rh_ponto_marcacoes_consultar ON public.rh_ponto_marcacoes;
DROP POLICY IF EXISTS rh_ponto_marcacoes_ver ON public.rh_ponto_marcacoes;

CREATE POLICY rh_ponto_marcacoes_ver_proprias
ON public.rh_ponto_marcacoes
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.rh_colaboradores c
    WHERE c.id = rh_ponto_marcacoes.colaborador_id
      AND c.auth_user_id = auth.uid()
      AND c.ativo IS TRUE
  )
);

