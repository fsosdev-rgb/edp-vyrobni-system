// Network-only service worker. Never cache authenticated screens, API data or mutations.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 if(event.request.mode==='navigate') event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bez připojení</title><body style="font:18px system-ui;padding:32px;color:#132e52"><h1>Jste bez připojení</h1><p>Výrobní evidence vyžaduje internet. Žádné potvrzení nebylo uloženo offline.</p><a href="/">Zkusit znovu</a></body></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
