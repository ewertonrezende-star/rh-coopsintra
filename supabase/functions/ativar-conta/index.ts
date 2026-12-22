import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const { matricula, codigo, password } = await req.json().catch(() => ({}));
  const matriculaNormalizada = String(matricula ?? "").trim();
  const codigoNormalizado = String(codigo ?? "").trim().toUpperCase();
  const palavraPasse = String(password ?? "");

  if (!/^\d{1,10}$/.test(matriculaNormalizada) || !/^[A-F0-9]{12}$/.test(codigoNormalizado)) {
    return json({ error: "Matrícula ou código de ativação inválido." }, 400);
  }
  if (palavraPasse.length < 10) {
    return json({ error: "A palavra-passe deve ter pelo menos 10 caracteres." }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const codigo_hash = await sha256(codigoNormalizado);

  const { data: colaborador, error: colabError } = await admin
    .from("rh_colaboradores")
    .select("id, matricula, nome, ativo, auth_user_id")
    .eq("matricula", matriculaNormalizada)
    .eq("ativo", true)
    .maybeSingle();

  if (colabError || !colaborador || colaborador.auth_user_id) {
    return json({ error: "Não existe uma ativação disponível para esta matrícula." }, 400);
  }

  const { data: ativacao, error: ativacaoError } = await admin
    .from("rh_ativacoes_contas")
    .select("id")
    .eq("colaborador_id", colaborador.id)
    .eq("codigo_hash", codigo_hash)
    .is("usado_em", null)
    .gt("expira_em", new Date().toISOString())
    .maybeSingle();

  if (ativacaoError || !ativacao) {
    return json({ error: "Código inválido, expirado ou já utilizado." }, 400);
  }

  const email = matriculaNormalizada + "@rh.coopsintra.pt";
  const { data: criado, error: createError } = await admin.auth.admin.createUser({
    email,
    password: palavraPasse,
    email_confirm: true,
    user_metadata: { matricula: matriculaNormalizada },
  });

  if (createError || !criado.user) {
    return json({ error: "Não foi possível criar a conta. Contacte os Recursos Humanos." }, 400);
  }

  const { data: finalizado, error: finishError } = await admin.rpc("rh_finalizar_ativacao_conta", {
    p_colaborador_id: colaborador.id,
    p_codigo_hash: codigo_hash,
    p_auth_user_id: criado.user.id,
  });

  if (finishError || finalizado !== true) {
    await admin.auth.admin.deleteUser(criado.user.id);
    return json({ error: "A ativação já foi utilizada ou expirou. Solicite um novo código aos Recursos Humanos." }, 409);
  }

  return json({
    success: true,
    message: "Conta ativada. Já pode entrar com a sua matrícula e palavra-passe.",
  });
});
