// NMRE service worker build 20261211-titoli-casait-1
self.addEventListener("install",event=>{self.skipWaiting();});
self.addEventListener("activate",event=>{event.waitUntil(self.clients.claim());});
self.addEventListener("push",event=>{
  let data={title:"Nicholas Magi Real Estate",body:"Ha un nuovo aggiornamento.",url:"/"};
  try{if(event.data)data={...data,...event.data.json()};}catch(_){}
  event.waitUntil(self.registration.showNotification(data.title,{
    body:data.body||"",
    icon:"./icon.svg",
    badge:"./icon.svg",
    tag:data.notificationId||"nmre-update",
    requireInteraction:true,
    silent:false,
    renotify:true,
    data:{url:data.url||"./",notificationId:data.notificationId||null}
  }));
});
/* Il tocco su una notifica apre sempre NMRE (anche se il link del server è «/», cioè la radice del sito)
   e porta il riferimento della notifica: l'app apre la schermata giusta, dopo l'accesso se serve. */
function nmreNotificationTarget(raw,id,scope){
  const base=new URL(scope);let u;
  try{
    const s=String(raw||"").trim();
    u=/^https?:/i.test(s)?new URL(s):new URL(s.replace(/^\/+/,"./")||"./",base);
  }catch(_){u=new URL(base.href);}
  if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname)){const keep=u.searchParams.get("apri");u=new URL(base.href);if(keep)u.searchParams.set("apri",keep);}
  if(id)u.searchParams.set("notifica",String(id));
  return u.href;
}
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const data=event.notification.data||{};
  const target=nmreNotificationTarget(data.url,data.notificationId,self.registration.scope);
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(async list=>{
    const client=list.find(c=>c.url.startsWith(self.registration.scope));
    if(client){
      try{await client.focus();}catch(_){}
      client.postMessage({type:"nmre-open-notification",url:target});
      return;
    }
    if(self.clients.openWindow)return self.clients.openWindow(target);
  }));
});
