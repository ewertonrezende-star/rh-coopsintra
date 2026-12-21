// Configuração do cliente Supabase para o RH-Coopsintra.
// A chave publishable é própria para utilização no frontend; a segurança depende das políticas RLS.
const SUPABASE_URL = "https://pialrijbjtefydapmyll.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_cKO3edIxRECsvU4XT38IMw_z3_yLRYC";
window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
