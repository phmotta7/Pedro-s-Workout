// Gera out/sw.js depois do `next build` (export estático).
// Pré-cacheia todo o app (shell, JS/CSS, ícones, manifest e mídias dos exercícios)
// para funcionar 100% offline. Rode sempre depois do build do Next.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const outDir = join(root, 'out');

if (!existsSync(outDir)) {
  console.error('[build-sw] pasta out/ não encontrada. Rode `next build` antes.');
  process.exit(1);
}

/** @param {string} dir */
function walk(dir) {
  /** @type {string[]} */
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

const allFiles = walk(outDir)
  .map((full) => '/' + relative(outDir, full).split(sep).join('/'))
  .filter((urlPath) => urlPath !== '/sw.js')
  .sort();

const PRECACHE = allFiles;

function hashOf(list) {
  const h = createHash('sha256');
  for (const p of list) {
    h.update(p);
    try {
      h.update(readFileSync(join(outDir, p.slice(1))));
    } catch {
      // arquivo ausente: ignora
    }
  }
  return h.digest('hex').slice(0, 12);
}

const version = hashOf(PRECACHE);
const cacheName = `pedro-treino-${version}`;

const swSource = `/* Pedro Treino — service worker gerado automaticamente por scripts/build-sw.mjs */
const CACHE = ${JSON.stringify(cacheName)};
const PRECACHE = ${JSON.stringify(PRECACHE, null, 0)};
const INDEX = '/index.html';
const OFFLINE_FALLBACK = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Em lotes para não sobrecarregar a rede do celular de uma vez.
      const chunk = 12;
      for (let i = 0; i < PRECACHE.length; i += chunk) {
        const batch = PRECACHE.slice(i, i + chunk);
        await Promise.all(
          batch.map(async (url) => {
            try {
              const response = await fetch(new Request(url, { cache: 'reload' }));
              if (response && (response.ok || response.type === 'opaque')) {
                await cache.put(url, response);
              }
            } catch {
              // segue; o que faltar será buscado online depois
            }
          }),
        );
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      // Guarda o index também sem barra para navegações em /.
      const cache = await caches.open(CACHE);
      try {
        const index = await cache.match(INDEX);
        if (index) await cache.put('/', index.clone());
      } catch {
        // ignora
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navegações: app shell sempre disponível offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached =
          (await cache.match(INDEX)) ||
          (await cache.match('/')) ||
          (await cache.match(OFFLINE_FALLBACK));
        if (cached) return cached;
        try {
          return await fetch(request);
        } catch {
          return new Response(
            '<!doctype html><meta charset="utf-8"><title>Pedro Treino</title><body style="background:#111;color:#fff;font-family:sans-serif;padding:32px">Sem conexão. Abra o app uma vez com internet para baixar tudo.</body>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 503 },
          );
        }
      })(),
    );
    return;
  }

  // Demais arquivos do mesmo domínio: cache primeiro, rede depois.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const normalized = url.pathname.endsWith('/') && url.pathname !== '/' ? url.pathname.slice(0, -1) : url.pathname;
      const cached = (await cache.match(request, { ignoreSearch: false })) || (await cache.match(normalized));
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          cache.put(normalized, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        // Último recurso: devolve o index para navegações SPA e 504 para o resto.
        if (request.destination === 'document') {
          const index = await cache.match(INDEX);
          if (index) return index;
        }
        return new Response('Offline', { status: 504, statusText: 'Offline' });
      }
    })(),
  );
});
`;

writeFileSync(join(outDir, 'sw.js'), swSource, 'utf8');

const totalBytes = PRECACHE.reduce((sum, p) => {
  try {
    return sum + statSync(join(outDir, p.slice(1))).size;
  } catch {
    return sum;
  }
}, 0);

console.log(
  `[build-sw] ${cacheName}: ${PRECACHE.length} arquivos pré-cacheados (${(totalBytes / 1024 / 1024).toFixed(2)} MB)`,
);
