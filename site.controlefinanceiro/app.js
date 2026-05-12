// ============================================================
// app.js — Lógica principal da aplicação
// Padrão: módulo ES com estado centralizado e separação clara
// de responsabilidades (Auth / UI / Charts / Transações).
// ============================================================

import {
  signUp,
  signIn,
  signOut,
  getUser,
  fetchTransactions,
  insertTransaction,
  deleteTransactionById,
} from './supabase.js';

// ─── Estado global ───────────────────────────────────────────

const state = {
  user: null,
  transactions: [],   // fonte única de verdade (dados do Supabase)
  filter: 'all',      // 'all' | 'income' | 'expense'
  charts: {
    expense: null,
    monthly: null,
  },
};

// ─── Utilitários ─────────────────────────────────────────────

/** Formata um número como moeda BRL. */
const formatBRL = (value) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Exibe uma notificação toast na tela. */
function showToast(message, type = 'success') {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  // Force reflow para a animação funcionar
  void toast.offsetWidth;
  toast.classList.add('toast--visible');

  setTimeout(() => {
    toast.classList.remove('toast--visible');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  }, 3500);
}

/** Alterna o estado de loading de um botão. */
function setButtonLoading(btn, loading, originalText) {
  btn.disabled = loading;
  btn.textContent = loading ? 'Aguarde…' : originalText;
}

// ─── Auth ────────────────────────────────────────────────────

async function handleSignUp() {
  const btn = document.getElementById('btnCadastrar');
  const email = document.getElementById('email').value.trim();
  const senha = document.getElementById('senha').value;

  if (!email || !senha) return showToast('Preencha e-mail e senha.', 'error');

  setButtonLoading(btn, true, 'Criar conta');
  try {
    await signUp(email, senha);
    showToast('Conta criada! Verifique seu e-mail para confirmar.');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonLoading(btn, false, 'Criar conta');
  }
}

async function handleSignIn() {
  const btn = document.getElementById('btnEntrar');
  const email = document.getElementById('email').value.trim();
  const senha = document.getElementById('senha').value;

  if (!email || !senha) return showToast('Preencha e-mail e senha.', 'error');

  setButtonLoading(btn, true, 'Entrar');
  try {
    const { user } = await signIn(email, senha);
    state.user = user;
    await initDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setButtonLoading(btn, false, 'Entrar');
  }
}

async function handleSignOut() {
  try {
    await signOut();
    state.user = null;
    state.transactions = [];
    destroyCharts();
    showAuth();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ─── Inicialização ───────────────────────────────────────────

/** Chamada ao carregar a página — restaura sessão existente, se houver. */
async function bootstrap() {
  try {
    const user = await getUser();
    if (user) {
      state.user = user;
      await initDashboard();
    } else {
      showAuth();
    }
  } catch {
    showAuth();
  }
}

async function initDashboard() {
  showDashboard();
  document.getElementById('userEmail').textContent = state.user?.email ?? '';

  try {
    state.transactions = await fetchTransactions();
  } catch (err) {
    showToast('Erro ao carregar transações: ' + err.message, 'error');
    state.transactions = [];
  }

  // Data padrão = hoje
  document.getElementById('date').valueAsDate = new Date();

  renderAll();
}

// ─── Visibilidade de telas ───────────────────────────────────

function showAuth() {
  document.getElementById('authScreen').style.display = 'flex';
  document.getElementById('sistema').style.display = 'none';
}

function showDashboard() {
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('sistema').style.display = 'block';
}

// ─── Transações ──────────────────────────────────────────────

async function handleAddTransaction() {
  const btn = document.getElementById('btnAdicionar');
  const description = document.getElementById('description').value.trim();
  const amount = parseFloat(document.getElementById('amount').value);
  const category = document.getElementById('category').value;
  const type = document.getElementById('type').value;
  const date = document.getElementById('date').value;

  if (!description || !amount || amount <= 0 || !date) {
    return showToast('Preencha todos os campos com valores válidos.', 'error');
  }

  setButtonLoading(btn, true, 'Adicionar');
  try {
    const saved = await insertTransaction({
      descricao: description,
      valor: amount,
      tipo: type,
      categoria: category,
      data: date,
      user_id: state.user.id,
    });

    // Mapeia para o formato interno e insere no topo
    state.transactions.unshift(normalizeTransaction(saved));
    clearForm();
    renderAll();
    showToast('Transação adicionada com sucesso!');
  } catch (err) {
    showToast('Erro ao salvar: ' + err.message, 'error');
  } finally {
    setButtonLoading(btn, false, 'Adicionar');
  }
}

async function handleDeleteTransaction(id) {
  try {
    await deleteTransactionById(id);
    state.transactions = state.transactions.filter((t) => t.id !== id);
    renderAll();
    showToast('Transação removida.');
  } catch (err) {
    showToast('Erro ao remover: ' + err.message, 'error');
  }
}

/**
 * Normaliza os campos do Supabase para o formato interno do app.
 * Isso desacopla o restante do código do schema do banco.
 */
function normalizeTransaction(raw) {
  return {
    id: raw.id,
    description: raw.descricao,
    amount: raw.valor,
    category: raw.categoria,
    type: raw.tipo,
    date: raw.data,
  };
}

function clearForm() {
  document.getElementById('description').value = '';
  document.getElementById('amount').value = '';
  document.getElementById('date').valueAsDate = new Date();
}

// ─── Filtros ─────────────────────────────────────────────────

function handleFilter(filter) {
  state.filter = filter;
  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.filter === filter);
  });
  renderTransactionList();
}

// ─── Renderização ────────────────────────────────────────────

function renderAll() {
  renderTotals();
  renderTransactionList();
  renderExpenseChart();
  renderMonthlyChart();
}

function renderTotals() {
  const { income, expense } = computeTotals();
  const balance = income - expense;

  document.getElementById('totalBalance').textContent = formatBRL(balance);
  document.getElementById('totalIncome').textContent = formatBRL(income);
  document.getElementById('totalExpense').textContent = formatBRL(expense);

  // Destaca saldo negativo em vermelho
  document.getElementById('totalBalance').closest('.card').classList.toggle('negative', balance < 0);
}

function computeTotals() {
  return state.transactions.reduce(
    (acc, t) => {
      if (t.type === 'income') acc.income += t.amount;
      else acc.expense += t.amount;
      return acc;
    },
    { income: 0, expense: 0 }
  );
}

function renderTransactionList() {
  const filtered =
    state.filter === 'all'
      ? state.transactions
      : state.transactions.filter((t) => t.type === state.filter);

  const list = document.getElementById('transactionList');

  if (filtered.length === 0) {
    list.innerHTML = '<div class="no-data">Nenhuma transação encontrada</div>';
    return;
  }

  list.innerHTML = filtered
    .map(
      (t) => `
      <div class="transaction-item" data-id="${t.id}">
        <div class="transaction-icon transaction-icon--${t.type}">
          ${t.type === 'income' ? '↑' : '↓'}
        </div>
        <div class="transaction-info">
          <div class="transaction-category">${escapeHtml(t.category)}</div>
          <div class="transaction-date">
            ${new Date(t.date + 'T00:00:00').toLocaleDateString('pt-BR')} — ${escapeHtml(t.description)}
          </div>
        </div>
        <div class="transaction-amount ${t.type}">
          ${t.type === 'income' ? '+' : '−'} ${formatBRL(t.amount)}
        </div>
        <button
          class="btn btn-danger"
          aria-label="Remover transação"
          data-delete="${t.id}"
        >✕</button>
      </div>`
    )
    .join('');
}

/** Previne XSS ao inserir texto do usuário no HTML. */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── Gráficos ────────────────────────────────────────────────

const CHART_COLORS = [
  '#6366f1', '#ec4899', '#14b8a6', '#f59e0b',
  '#10b981', '#3b82f6', '#8b5cf6', '#f97316',
  '#06b6d4', '#84cc16',
];

function destroyCharts() {
  Object.keys(state.charts).forEach((key) => {
    state.charts[key]?.destroy();
    state.charts[key] = null;
  });
}

function renderExpenseChart() {
  const container = document.getElementById('expenseChartContainer');
  const expenses = state.transactions.filter((t) => t.type === 'expense');

  if (expenses.length === 0) {
    destroyChart('expense');
    container.innerHTML = '<p class="no-data">Sem despesas para exibir</p>';
    return;
  }

  // Agrega por categoria
  const totals = expenses.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount;
    return acc;
  }, {});

  // Garante que o canvas existe
  if (!document.getElementById('expenseChart')) {
    container.innerHTML = '<canvas id="expenseChart"></canvas>';
  }

  destroyChart('expense');

  state.charts.expense = new Chart(
    document.getElementById('expenseChart').getContext('2d'),
    {
      type: 'doughnut',
      data: {
        labels: Object.keys(totals),
        datasets: [
          {
            data: Object.values(totals),
            backgroundColor: CHART_COLORS,
            borderColor: 'rgba(255,255,255,0.8)',
            borderWidth: 3,
            hoverOffset: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { padding: 16, font: { size: 13 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${formatBRL(ctx.raw)}`,
            },
          },
        },
      },
    }
  );
}

function renderMonthlyChart() {
  const container = document.getElementById('monthlyChartContainer');

  // Últimos 6 meses
  const months = buildMonthSlots(6);

  state.transactions.forEach((t) => {
    // Usa T00:00:00 para evitar off-by-one de fuso
    const key = new Date(t.date + 'T00:00:00').toLocaleDateString('pt-BR', {
      month: 'short',
      year: '2-digit',
    });
    if (months[key]) {
      months[key][t.type] += t.amount;
    }
  });

  if (!document.getElementById('monthlyChart')) {
    container.innerHTML = '<canvas id="monthlyChart"></canvas>';
  }

  destroyChart('monthly');

  state.charts.monthly = new Chart(
    document.getElementById('monthlyChart').getContext('2d'),
    {
      type: 'bar',
      data: {
        labels: Object.keys(months),
        datasets: [
          {
            label: 'Receitas',
            data: Object.values(months).map((m) => m.income),
            backgroundColor: '#10b981cc',
            borderColor: '#10b981',
            borderWidth: 2,
            borderRadius: 8,
          },
          {
            label: 'Despesas',
            data: Object.values(months).map((m) => m.expense),
            backgroundColor: '#ef4444cc',
            borderColor: '#ef4444',
            borderWidth: 2,
            borderRadius: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { callback: (v) => formatBRL(v) },
            grid: { color: 'rgba(0,0,0,0.05)' },
          },
          x: { grid: { display: false } },
        },
        plugins: {
          legend: { position: 'bottom', labels: { padding: 16 } },
          tooltip: {
            callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${formatBRL(ctx.raw)}` },
          },
        },
      },
    }
  );
}

function buildMonthSlots(count) {
  const slots = {};
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
    slots[key] = { income: 0, expense: 0 };
  }
  return slots;
}

function destroyChart(key) {
  if (state.charts[key]) {
    state.charts[key].destroy();
    state.charts[key] = null;
  }
}

// ─── Eventos (delegação) ─────────────────────────────────────

function bindEvents() {
  // Auth
  document.getElementById('btnCadastrar').addEventListener('click', handleSignUp);
  document.getElementById('btnEntrar').addEventListener('click', handleSignIn);
  document.getElementById('btnSair').addEventListener('click', handleSignOut);

  // Permitir Enter no formulário de login
  document.getElementById('authScreen').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSignIn();
  });

  // Transação
  document.getElementById('btnAdicionar').addEventListener('click', handleAddTransaction);

  // Filtros — delegação no container
  document.getElementById('filterGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (btn) handleFilter(btn.dataset.filter);
  });

  // Deletar — delegação na lista
  document.getElementById('transactionList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-delete]');
    if (btn) handleDeleteTransaction(Number(btn.dataset.delete));
  });
}

// ─── Entry point ─────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  bootstrap();
});
