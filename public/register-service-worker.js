if ('serviceWorker' in navigator) {
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => registration.unregister());
    });
    caches.keys().then((keys) => keys.forEach((key) => caches.delete(key)));
  } else {
    // Wait for the page to finish loading so the worker's precache does not
    // compete with the app's own first download on a slow phone connection.
    const register = () => navigator.serviceWorker.register('/sw.js')
      .then((registration) => registration.update())
      .catch((error) => console.warn('[SW] Registration failed:', error));
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }
}
