const BUILD = '20261208g';
/* 只预缓存"应用外壳"+ 21KB 索引。详情分片按需加载后再缓存，
   首屏不抢带宽，进练习也只等当前题所在片 */
const CORE = [
  "./","index.html","app.js","hb.js",
  "data/mmeta.js","data/mlesson.js","data/magg.js",
  "data/mindex.js"
];
/* hb.js（手册正文 16KB）属"内容型"脚本：命中缓存直接用，不再每次回源。 */
const CONTENT_SCRIPTS = ["hb.js"];
self.addEventListener('install', e=>{
  e.waitUntil(caches.open(BUILD)
    .then(c=>Promise.all(CORE.map(u=>c.add(u).catch(()=>0))))
    .then(()=>self.skipWaiting()));
});
self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys()
    .then(ks=>Promise.all(ks.filter(k=>k!==BUILD).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
});
self.addEventListener('fetch', e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  const u=new URL(req.url);
  if(u.origin!==location.origin) return;
  /* 导航请求：网络优先，离线回退缓存首页 */
  if(req.mode==='navigate'){
    e.respondWith(fetch(req).catch(()=>caches.match('index.html')));
    return;
  }
  /* 脚本/页面：网络优先，后台回填缓存。避免旧 app.js 被缓存后永不更新，
     导致「点相似题跳转报没找到」这类新旧版本不一致的问题。
     图片等静态资源仍走缓存优先，节省带宽。 */
  /* 内容型脚本（手册正文）：缓存优先，回源后回填 */
  const isContent = CONTENT_SCRIPTS.indexOf(u.pathname.split('/').pop()) >= 0;
  if(isContent){
    e.respondWith(caches.match(req).then(function(hit){
      if(hit) return hit;
      return fetch(req).then(function(r){
        if(r && r.ok){ var cp=r.clone(); caches.open(BUILD).then(function(c){ c.put(req,cp); }); }
        return r;
      });
    }).catch(function(){ return fetch(req); }));
    return;
  }
  const isCode = u.pathname.endsWith('.js') || u.pathname.endsWith('.html');
  if(isCode){
    e.respondWith(fetch(req).then(r=>{
      if(r.ok){ const cp=r.clone(); caches.open(BUILD).then(c=>c.put(req,cp)); }
      return r;
    }).catch(()=>caches.match(req).then(hit=>hit||caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit=>{
    if(hit) return hit;
    return fetch(req).then(r=>{
      if(r.ok && (u.pathname.endsWith('.webp')
        ||u.pathname.endsWith('.jpg')||u.pathname.endsWith('.png'))){
        const cp=r.clone(); caches.open(BUILD).then(c=>c.put(req,cp));
      }
      return r;
    }).catch(()=>caches.match('index.html'));
  }));
});