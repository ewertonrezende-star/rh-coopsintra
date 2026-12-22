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
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Sessão obrigatória." }, 401);

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "Sessão inválida." }, 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: operador } = await admin
    .from("rh_colaboradores")
    .select("id, perfil, ativo")
    .eq("auth_user_id", userData.user.id)
    .eq("ativo", true)
    .maybeSingle();

  if (!operador || !["rh", "superadmin"].includes(operador.perfil)) {
    return json({ error: "Sem permissões para gerar ativações." }, 403);
  }

  const { data: colaboradores, error } = await admin
    .from("rh_colaboradores")
    .select("id, matricula, nome, perfil")
    .eq("ativo", true)
    .is("auth_user_id", null)
    .order("matricula");

  if (error) return json({ error: "Não foi possível consultar os colaboradores." }, 500);

  const agora = new Date();
  const expira = new Date(agora.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const resultado = [];

  for (const colaborador of colaboradores ?? []) {
    const codigo = crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase();
    const codigo_hash = await sha256(codigo);
    const { error: saveError } = await admin
      .from("rh_ativacoes_contas")
      .upsert({
        colaborador_id: colaborador.id,
        codigo_hash,
        expira_em: expira,
        usado_em: null,
        criado_por: operador.id,
        criado_em: agora.toISOString(),
      }, { onConflict: "colaborador_id" });

    if (saveError) {
      return json({ error: "Falha ao gerar código para a matrícula " + colaborador.matricula + "." }, 500);
    }

    resultado.push({
      matricula: colaborador.matricula,
      nome: colaborador.nome,
      perfil: colaborador.perfil,
      codigo,
      expira_em: expira,
    });
  }

  return json({
    total: resultado.length,
    validade_dias: 7,
    aviso: "Os códigos são apresentados apenas nesta resposta. Guarde-os e entregue cada um ao respetivo colaborador por canal privado.",
    ativacoes: resultado,
  });
});
