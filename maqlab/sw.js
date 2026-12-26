// The old web version is retired: clear its cache and step aside.
self.addEventListener('install',()=>skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('maqlab-')).map(x=>caches.delete(x)))).then(()=>registration.unregister())));
