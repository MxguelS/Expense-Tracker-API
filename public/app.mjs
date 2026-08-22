const tokenKey = 'gastolab-token';

const elements = typeof document === 'undefined' ? {} : {
  authForm: document.querySelector('#auth-form'),
  authMessage: document.querySelector('#auth-message'),
  authPanel: document.querySelector('#auth-panel'),
  authSubmit: document.querySelector('#auth-submit'),
  appShell: document.querySelector('#app-shell'),
  mainContent: document.querySelector('#main-content'),
  introPanel: document.querySelector('#intro-panel'),
  logoutButton: document.querySelector('#logout-button'),
  apiStatus: document.querySelector('#api-status'),
  apiMethod: document.querySelector('#api-method'),
  apiPath: document.querySelector('#api-path'),
  apiCode: document.querySelector('#api-code'),
  expenseForm: document.querySelector('#expense-form'),
  expenseSubmit: document.querySelector('#expense-submit'),
  cancelEdit: document.querySelector('#cancel-edit'),
  expenseMessage: document.querySelector('#expense-message'),
  filterForm: document.querySelector('#filter-form'),
  filterSelect: document.querySelector('#filter-select'),
  customDates: document.querySelector('#custom-dates'),
  expenseList: document.querySelector('#expense-list'),
  emptyState: document.querySelector('#empty-state'),
  expenseCount: document.querySelector('#expense-count'),
  expenseTotal: document.querySelector('#expense-total'),
};

const sessionState = {
  expenses: [],
  editingId: null,
};

const money = new Intl.NumberFormat('es-PA', {
  style: 'currency',
  currency: 'USD',
});

function setApiStatus(method, path, status) {
  const state = status >= 200 && status < 300 ? 'success' : 'error';
  elements.apiStatus.dataset.state = state;
  elements.apiMethod.textContent = method;
  elements.apiPath.textContent = path;
  elements.apiCode.textContent = status || 'SIN RESPUESTA';
  elements.apiStatus.classList.remove('is-updated');
  requestAnimationFrame(() => elements.apiStatus.classList.add('is-updated'));
}

function setAuthenticated(authenticated, moveFocus = false) {
  elements.authPanel.hidden = authenticated;
  elements.introPanel.hidden = authenticated;
  elements.appShell.hidden = !authenticated;
  elements.mainContent.classList.toggle('is-authenticated', authenticated);
  if (moveFocus) (authenticated ? elements.appShell : elements.authPanel).focus();
}

async function request(path, options = {}) {
  const method = options.method || 'GET';

  try {
    const token = sessionStorage.getItem(tokenKey);
    const response = await fetch(path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
        ...options.headers,
      },
    });
    const body = await response.json();
    setApiStatus(method, path, response.status);

    if (response.status === 401) {
      sessionStorage.removeItem(tokenKey);
      resetSession(elements, sessionState);
      elements.authMessage.textContent = body.error || 'La sesión expiró';
      setAuthenticated(false, true);
    }

    if (!response.ok) throw new Error(body.error || 'Error inesperado');
    return body.data;
  } catch (error) {
    if (error instanceof TypeError) {
      setApiStatus(method, path, 0);
      throw new Error('No se pudo conectar con la API. Comprueba que el servidor esté activo.');
    }
    throw error;
  }
}

export async function authenticate(mode, email, password, requestFn = request) {
  const options = {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  };

  if (mode === 'register') {
    await requestFn('/api/auth/register', options);
  }

  const result = await requestFn('/api/auth/login', options);
  return result.token;
}

export function expensePayload(data) {
  return {
    amount: Number(data.get('amount')),
    category: data.get('category'),
    description: data.get('description') || undefined,
    date: `${data.get('date')}T12:00:00.000Z`,
  };
}

export function filterQuery(filter, startDate, endDate) {
  if (!filter) return '';

  const params = new URLSearchParams({ filter });
  if (filter === 'custom') {
    params.set('startDate', `${startDate}T00:00:00.000Z`);
    params.set('endDate', `${endDate}T23:59:59.999Z`);
  }
  return `?${params}`;
}

export function sumExpenses(items) {
  return items.reduce((total, expense) => total + Number(expense.amount), 0);
}

function localDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function resetExpenseForm(ui, state, today = localDate()) {
  state.editingId = null;
  ui.expenseForm.reset();
  ui.expenseForm.date.value = today;
  ui.expenseSubmit.textContent = 'Guardar gasto';
  ui.cancelEdit.hidden = true;
}

export function resetSession(ui, state, today = localDate()) {
  state.expenses = [];
  state.editingId = null;
  ui.expenseList.replaceChildren();
  ui.emptyState.hidden = false;
  ui.expenseCount.textContent = '0 gastos';
  ui.expenseTotal.textContent = money.format(0);
  ui.expenseMessage.textContent = '';
  ui.filterForm.reset();
  ui.filterForm.startDate.required = false;
  ui.filterForm.endDate.required = false;
  ui.customDates.hidden = true;
  resetExpenseForm(ui, state, today);
}

function renderExpenses(items) {
  elements.expenseList.replaceChildren();
  elements.emptyState.hidden = items.length > 0;
  elements.expenseCount.textContent = `${items.length} ${items.length === 1 ? 'gasto' : 'gastos'}`;
  elements.expenseTotal.textContent = money.format(sumExpenses(items));

  items.forEach((expense) => {
    const row = document.createElement('li');
    row.className = 'expense-row';

    const copy = document.createElement('div');
    copy.className = 'expense-copy';

    const category = document.createElement('span');
    category.className = 'category-tag';
    category.textContent = expense.category;

    const description = document.createElement('strong');
    description.textContent = expense.description || 'Sin descripción';

    const date = document.createElement('small');
    date.textContent = new Intl.DateTimeFormat('es-PA', { dateStyle: 'medium' }).format(new Date(expense.date));

    const amount = document.createElement('span');
    amount.className = 'expense-amount';
    amount.textContent = money.format(Number(expense.amount));

    const actions = document.createElement('div');
    actions.className = 'row-actions';
    actions.innerHTML = `
      <button class="row-button" type="button" data-action="edit" data-id="${expense.id}">Editar</button>
      <button class="row-button" type="button" data-action="delete" data-id="${expense.id}">Eliminar</button>
    `;

    copy.append(category, description, date);
    row.append(copy, amount, actions);
    elements.expenseList.append(row);
  });
}

async function loadExpenses() {
  const data = new FormData(elements.filterForm);
  const query = filterQuery(data.get('filter'), data.get('startDate'), data.get('endDate'));
  sessionState.expenses = await request(`/api/expenses${query}`);
  renderExpenses(sessionState.expenses);
}

function startEditing(id) {
  const expense = sessionState.expenses.find((item) => item.id === id);
  if (!expense) return;

  sessionState.editingId = id;
  elements.expenseForm.amount.value = expense.amount;
  elements.expenseForm.category.value = expense.category;
  elements.expenseForm.description.value = expense.description || '';
  elements.expenseForm.date.value = expense.date.slice(0, 10);
  elements.expenseSubmit.textContent = 'Guardar cambios';
  elements.cancelEdit.hidden = false;
  elements.expenseForm.amount.focus();
}

if (typeof document !== 'undefined') {
  document.querySelectorAll('input[name="mode"]').forEach((input) => {
    input.addEventListener('change', () => {
      const register = input.value === 'register' && input.checked;
      elements.authSubmit.textContent = register ? 'Crear cuenta y entrar' : 'Entrar a GastoLab';
      elements.authForm.password.autocomplete = register ? 'new-password' : 'current-password';
      elements.authMessage.textContent = '';
    });
  });

  elements.authForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    elements.authSubmit.disabled = true;
    elements.authMessage.textContent = '';

    const data = new FormData(elements.authForm);

    try {
      const token = await authenticate(
        data.get('mode'),
        data.get('email'),
        data.get('password'),
      );
      sessionStorage.setItem(tokenKey, token);
      elements.authForm.reset();
      elements.authSubmit.textContent = 'Entrar a GastoLab';
      elements.authForm.password.autocomplete = 'current-password';
      resetSession(elements, sessionState);
      await loadExpenses();
      setAuthenticated(true, true);
    } catch (error) {
      elements.authMessage.textContent = error.message;
    } finally {
      elements.authSubmit.disabled = false;
    }
  });

  elements.logoutButton.addEventListener('click', () => {
    sessionStorage.removeItem(tokenKey);
    resetSession(elements, sessionState);
    setAuthenticated(false, true);
    elements.authMessage.textContent = '';
  });

  elements.expenseForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    elements.expenseSubmit.disabled = true;
    elements.expenseMessage.textContent = '';

    const method = sessionState.editingId ? 'PUT' : 'POST';
    const path = sessionState.editingId ? `/api/expenses/${sessionState.editingId}` : '/api/expenses';

    try {
      await request(path, {
        method,
        body: JSON.stringify(expensePayload(new FormData(elements.expenseForm))),
      });
      resetExpenseForm(elements, sessionState);
      await loadExpenses();
    } catch (error) {
      elements.expenseMessage.textContent = error.message;
    } finally {
      elements.expenseSubmit.disabled = false;
    }
  });

  elements.cancelEdit.addEventListener('click', () => resetExpenseForm(elements, sessionState));

  elements.expenseList.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;

    const id = Number(button.dataset.id);
    if (button.dataset.action === 'edit') {
      startEditing(id);
      return;
    }

    if (!confirm('¿Eliminar este gasto? Esta acción no se puede deshacer.')) return;

    try {
      await request(`/api/expenses/${id}`, { method: 'DELETE' });
      await loadExpenses();
    } catch (error) {
      elements.expenseMessage.textContent = error.message;
    }
  });

  elements.filterSelect.addEventListener('change', () => {
    const custom = elements.filterSelect.value === 'custom';
    elements.customDates.hidden = !custom;
    elements.filterForm.startDate.required = custom;
    elements.filterForm.endDate.required = custom;
  });

  elements.filterForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await loadExpenses();
    } catch (error) {
      elements.expenseMessage.textContent = error.message;
    }
  });

  resetSession(elements, sessionState);
  const authenticated = Boolean(sessionStorage.getItem(tokenKey));
  setAuthenticated(false);
  if (authenticated) {
    loadExpenses()
      .then(() => setAuthenticated(true, true))
      .catch((error) => { elements.authMessage.textContent = error.message; });
  }
}
