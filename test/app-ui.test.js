const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { spawn } = require('node:child_process');

const availablePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.on('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

const startServer = async (t) => {
  const port = await availablePort();
  const server = spawn(process.execPath, ['src/index.js'], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  t.after(() => server.kill());

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('El servidor no inició')), 3000);
    server.stdout.on('data', (chunk) => {
      if (chunk.includes(`puerto ${port}`)) {
        clearTimeout(timeout);
        resolve();
      }
    });
    server.on('exit', (code) => reject(new Error(`Servidor terminó con código ${code}`)));
  });

  return `http://127.0.0.1:${port}`;
};

test('Express sirve la pantalla de autenticación', async (t) => {
  const origin = await startServer(t);
  const response = await fetch(origin);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /id="auth-form"/);
  assert.match(html, /id="api-status"/);
});

test('crear cuenta registra antes de iniciar sesión', async () => {
  const { authenticate } = await import('../public/app.mjs');
  const calls = [];
  const request = async (path, options) => {
    calls.push([path, JSON.parse(options.body)]);
    return path.endsWith('/login') ? { token: 'jwt-de-prueba' } : { id: 1 };
  };

  const token = await authenticate('register', 'ana@example.com', 'secreto', request);

  assert.equal(token, 'jwt-de-prueba');
  assert.deepEqual(calls, [
    ['/api/auth/register', { email: 'ana@example.com', password: 'secreto' }],
    ['/api/auth/login', { email: 'ana@example.com', password: 'secreto' }],
  ]);
});

test('Express sirve controles para gestionar gastos', async (t) => {
  const origin = await startServer(t);
  const response = await fetch(origin);
  const html = await response.text();

  assert.match(html, /id="expense-form"/);
  assert.match(html, /id="filter-form"/);
  assert.match(html, /id="expense-list"/);
});

test('crea payload numérico con fecha ISO', async () => {
  const { expensePayload } = await import('../public/app.mjs');
  const data = new FormData();
  data.set('amount', '25.50');
  data.set('category', 'Comestibles');
  data.set('description', 'Compras del super');
  data.set('date', '2026-08-22');

  assert.deepEqual(expensePayload(data), {
    amount: 25.5,
    category: 'Comestibles',
    description: 'Compras del super',
    date: '2026-08-22T12:00:00.000Z',
  });
});

test('crea filtro personalizado con días completos', async () => {
  const { filterQuery } = await import('../public/app.mjs');

  assert.equal(
    filterQuery('custom', '2026-08-01', '2026-08-22'),
    '?filter=custom&startDate=2026-08-01T00%3A00%3A00.000Z&endDate=2026-08-22T23%3A59%3A59.999Z',
  );
});

test('suma montos serializados por Prisma', async () => {
  const { sumExpenses } = await import('../public/app.mjs');

  assert.equal(sumExpenses([{ amount: '12.25' }, { amount: 7.75 }]), 20);
});
