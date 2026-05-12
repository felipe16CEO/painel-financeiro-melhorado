// ============================================================
// supabase.js — Módulo de acesso ao banco de dados
// Não edite credenciais aqui em produção: use variáveis de
// ambiente via .env + ferramenta de build (Vite/Parcel).
// ============================================================

const SUPABASE_URL = 'https://kgjgeogdnojqlegciuqo.supabase.co';
const SUPABASE_KEY = 'sb_publishable_2S0l-EY6Z5xozm2u-QG72A_U5y3rLq1';

// Instância única (singleton) do cliente Supabase
export const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ─── Auth ────────────────────────────────────────────────────

/** Cria uma nova conta com e-mail e senha. */
export async function signUp(email, password) {
  const { data, error } = await db.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

/** Autentica um usuário existente. */
export async function signIn(email, password) {
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/** Encerra a sessão do usuário atual. */
export async function signOut() {
  const { error } = await db.auth.signOut();
  if (error) throw error;
}

/** Retorna o usuário autenticado no momento, ou null. */
export async function getUser() {
  const { data: { user } } = await db.auth.getUser();
  return user;
}

// ─── Transações ──────────────────────────────────────────────

/**
 * Busca todas as transações do usuário autenticado,
 * ordenadas da mais recente para a mais antiga.
 */
export async function fetchTransactions() {
  const { data, error } = await db
    .from('transacoes')
    .select('*')
    .order('data', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/**
 * Insere uma nova transação para o usuário autenticado.
 * @param {{ descricao: string, valor: number, tipo: string, categoria: string, data: string, user_id: string }} payload
 */
export async function insertTransaction(payload) {
  const { data, error } = await db
    .from('transacoes')
    .insert([payload])
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Remove uma transação pelo id.
 * @param {number|string} id
 */
export async function deleteTransactionById(id) {
  const { error } = await db
    .from('transacoes')
    .delete()
    .eq('id', id);

  if (error) throw error;
}
