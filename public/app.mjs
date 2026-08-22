const tokenKey = 'gastolab-token';

const elements = typeof document === 'undefined' ? {} : {
  authForm: document.querySelector('#auth-form'),
  authMessage: document.querySelector('#auth-message'),
  authPanel: document.querySelector('#auth-panel'),
  authSubmit: document.querySelector('#auth-submit'),
  appShell: document.querySelector('#app-shell'),
  logoutButton: document.querySelector('#logout-button'),
  apiStatus: document.querySelector('#api-status'),
  apiMethod: document.querySelector('#api-method'),
  apiPath: document.querySelector('#api-path'),
  apiCode: document.querySelector('#api-code'),
};

function setApiStatus(method, path, status) {
  const state = status >= 200 && status < 300 ? 'success' : 'error';
  elements.apiStatus.dataset.state = state;
  elements.apiMethod.textContent = method;
  elements.apiPath.textContent = path;
  elements.apiCode.textContent = status || 'SIN RESPUESTA';
  elements.apiStatus.classList.remove('is-updated');
  requestAnimationFrame(() => elements.apiStatus.classList.add('is-updated'));
}

function setAuthenticated(authenticated) {
  elements.authPanel.hidden = authenticated;
  elements.appShell.hidden = !authenticated;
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
      setAuthenticated(false);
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
      setAuthenticated(true);
    } catch (error) {
      elements.authMessage.textContent = error.message;
    } finally {
      elements.authSubmit.disabled = false;
    }
  });

  elements.logoutButton.addEventListener('click', () => {
    sessionStorage.removeItem(tokenKey);
    setAuthenticated(false);
    elements.authMessage.textContent = '';
  });

  setAuthenticated(Boolean(sessionStorage.getItem(tokenKey)));
}
