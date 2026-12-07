import { once } from 'node:events';
import { createSandbox } from './database.mjs';
import { createApp } from '../../backend/app.mjs';
import { createWebServer } from '../../frontend/server.mjs';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
}

async function stop(server) {
  if (!server?.listening) return;
  const closed = once(server, 'close');
  server.close();
  server.closeAllConnections();
  await closed;
}

export async function startSite({ seedOld, web = false, workNow, ...options } = {}) {
  const sandbox = await createSandbox(seedOld);
  let app, proxy, now = workNow;
  const clock = () => now ?? Date.now();
  async function start() {
    app = await createApp({ dbPath: sandbox.dbPath, clock, ...options });
    await listen(app.server);
    if (web) {
      proxy = createWebServer({ apiPort: app.server.address().port });
      await listen(proxy);
    }
  }
  async function stopApi() {
    if (!app) return;
    await stop(app.server);
    app.db.close();
    app = undefined;
  }
  async function close() {
    try { await stop(proxy); await stopApi(); } finally { await sandbox.dispose(); }
  }
  try { await start(); } catch (error) { await close(); throw error; }
  return {
    db: () => app.db, server: () => app.server,
    apiUrl: () => 'http://127.0.0.1:' + app.server.address().port,
    webUrl: () => 'http://127.0.0.1:' + proxy.address().port,
    setWorkTime(value) { now = value; },
    async restart() { await stop(proxy); await stopApi(); await start(); return app.db; },
    stopApi, close
  };
}

export async function withSite(options, fn) {
  const site = await startSite(options);
  try { return await fn(site); } finally { await site.close(); }
}
