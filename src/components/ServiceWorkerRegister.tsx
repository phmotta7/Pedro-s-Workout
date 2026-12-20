'use client';

import { useEffect } from 'react';

/**
 * Registra o service worker apenas na versão de produção (arquivo estático exportado).
 * Em desenvolvimento o Next serve os módulos sem o sw.js, então não registramos.
 * Quando uma versão nova é publicada, o worker novo assume e a página recarrega uma vez.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    let reloaded = false;
    let hadController = Boolean(navigator.serviceWorker.controller);
    let registration: ServiceWorkerRegistration | null = null;

    const onControllerChange = () => {
      if (!hadController) {
        // Primeira instalação: o worker assume o controle sem precisar recarregar.
        hadController = true;
        return;
      }
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    const promoteWaiting = (reg: ServiceWorkerRegistration) => {
      if (reg.waiting) {
        try {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          // ignorar
        }
      }
    };

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          registration = reg;
          promoteWaiting(reg);
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                promoteWaiting(reg);
              }
            });
          });
        })
        .catch((error) => {
          console.warn('Service worker não registrado:', error);
        });
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible' && registration) {
        registration.update().catch(() => undefined);
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', onVisible);

    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('load', register);
    };
  }, []);

  return null;
}
