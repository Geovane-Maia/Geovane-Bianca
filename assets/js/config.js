/* ============================================================
   Configuração do Supabase
   ------------------------------------------------------------
   Enquanto estes dois campos estiverem vazios, o site funciona
   em MODO LOCAL: as fotos ficam salvas no seu navegador.
   Ao preencher, tudo passa a ser salvo na nuvem (Supabase).
   Veja o passo a passo no arquivo LEIA-ME.md
   ============================================================ */

// Ex.: "https://abcdefghijklmnop.supabase.co"
export const SUPABASE_URL = "https://rrsllofnjiaozpuifsuz.supabase.co";

// Ex.: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...." (a chave "anon public")
export const SUPABASE_ANON_KEY = "sb_publishable_auGRf4htfqoDxmPbyVB5Vg_qSb-Vy0g";

// Nome do bucket de imagens no Supabase (criado pelo schema.sql)
export const BUCKET = "memorias";

// Senha do modo local (usada apenas quando o Supabase NÃO está configurado)
export const LOCAL_PASS = "nossamor";
