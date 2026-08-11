const TOKEN=window.MB.token;
const APP_NAME=window.MB.appName;
let active=null,composing=false,view="messages";
let convSig="",threadSig="",threadNum=null,threadData=null;
let ATTENDING=true,menuOpen=false,REFRESH_MS=4000;
let hasUnread=false,unreadCount=0;
let readObserver=null;const pendingRead=new Set();let readTimer=null;
let selMode=null;
let selChats=new Set(),selMsgs=new Set();
let lastConvs=[],convByNum={};
let dragEl=null,dragging=false;
let selDrag=false,selDragState=true;
let chatQ="",currentTab="all";
let searchActive=false,searchQ="",searchConvs=[],msgResults=[];
let searchCursor=null,searchLoading=false,searchDone=false;
let dateFrom=null,dateTo=null,searchObserver=null,jumpMsgId=null,prevThreadIds=new Set();

const SVG={
  calendar:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 2v2H5a2 2 0 00-2 2v13a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2h-2V2h-2v2H9V2H7zM5 9h14v10H5V9zm2 2v2h2v-2H7zm4 0v2h2v-2h-2zm4 0v2h2v-2h-2z"/></svg>',
  compose:'<svg viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M4 2h16a2 2 0 012 2v12a2 2 0 01-2 2H8l-5 4V4a2 2 0 012-2zm9 5h-2v3H8v2h3v3h2v-3h3v-2h-3V7z"/></svg>',
  plus:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M13 5h-2v6H5v2h6v6h2v-6h6v-2h-6V5z"/></svg>',
  personAdd:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M15 12a4 4 0 100-8 4 4 0 000 8zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4zM6 8V5H4v3H1v2h3v3h2v-3h3V8H6z"/></svg>',
  folder:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M10 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V8a2 2 0 00-2-2h-8l-2-2z"/></svg>',
  check:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 16.2l-3.5-3.5L4 14.2 9 19.2 20 8.2l-1.5-1.5z"/></svg>',
  drag:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 5a2 2 0 11-4 0 2 2 0 014 0zm0 7a2 2 0 11-4 0 2 2 0 014 0zm0 7a2 2 0 11-4 0 2 2 0 014 0zm10-14a2 2 0 11-4 0 2 2 0 014 0zm0 7a2 2 0 11-4 0 2 2 0 014 0zm0 7a2 2 0 11-4 0 2 2 0 014 0z"/></svg>',
  moon:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>',
  sun:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 7a5 5 0 100 10 5 5 0 000-10zm0-6a1 1 0 011 1v1a1 1 0 01-2 0V2a1 1 0 011-1zm0 18a1 1 0 011 1v1a1 1 0 01-2 0v-1a1 1 0 011-1zM3 11h1a1 1 0 010 2H3a1 1 0 010-2zm18 0h1a1 1 0 010 2h-1a1 1 0 010-2zM5.05 4.05a1 1 0 011.41 0l.7.7A1 1 0 115.75 6.16l-.7-.7a1 1 0 010-1.41zm12.02 12.02a1 1 0 011.41 0l.7.7a1 1 0 01-1.41 1.41l-.7-.7a1 1 0 010-1.41zM4.05 18.95a1 1 0 010-1.41l.7-.7a1 1 0 011.41 1.41l-.7.7a1 1 0 01-1.41 0zM17.07 6.16a1 1 0 010-1.41l.7-.7a1 1 0 011.41 1.41l-.7.7a1 1 0 01-1.41 0z"/></svg>',
  palette:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3c-4.97 0-9 3.58-9 8 0 3.87 3.13 7 7 7h1.5a1.5 1.5 0 001.5-1.5c0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99a1.5 1.5 0 011.5-1.5H16c2.76 0 5-2.24 5-5 0-3.87-4.03-7-9-7zM6.5 12a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3-4a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm5 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3.5 4a1.5 1.5 0 110-3 1.5 1.5 0 010 3z"/></svg>',
  fs:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>',
  download:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>',
  gear:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.5.5 0 00.12-.61l-1.92-3.32a.5.5 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.5.5 0 00-.48-.41h-3.84a.5.5 0 00-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.5.5 0 00-.59.22L2.74 8.87a.5.5 0 00.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.5.5 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.5.5 0 00-.12-.61l-2.03-1.58zM12 15.6a3.6 3.6 0 110-7.2 3.6 3.6 0 010 7.2z"/></svg>',
  search:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 10-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0A4.5 4.5 0 119.5 5a4.5 4.5 0 010 9z"/></svg>',
  edit:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>',
  block:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 18a8 8 0 01-6.32-12.9L16.9 18.32A7.96 7.96 0 0112 20zm6.32-3.1L7.1 5.68A8 8 0 0118.32 16.9z"/></svg>',
  back:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9.29 6.71a1 1 0 000 1.41L13.17 12l-3.88 3.88a1 1 0 101.42 1.41l4.59-4.59a1 1 0 000-1.41L10.71 6.71a1 1 0 00-1.42 0z"/></svg>',
  select:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2zm-9 14l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg>',
  pin:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 3v2h-1v6l2 2v2h-4.2v5l-.8.8-.8-.8v-5H7v-2l2-2V5H8V3h8z"/></svg>',
  mute:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16.5 12A4.5 4.5 0 0014 7.97v2.2l2.45 2.45c.03-.2.05-.41.05-.62zM19 12c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0021 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 003.69-1.81L19.73 21 21 19.73 4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>',
  bell:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 22a2 2 0 002-2h-4a2 2 0 002 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4a1.5 1.5 0 00-3 0v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>',
  unblock:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 100 20 10 10 0 000-20zm-1.2 14.2L6.5 12l1.4-1.4 2.9 2.9 5.3-5.3L17.5 9.6l-6.7 6.6z"/></svg>',
  trash:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 3v1H4v2h16V4h-5V3H9zM6 7l1 13h10l1-13H6zm4 2h1v9h-1V9zm3 0h1v9h-1V9z"/></svg>'
};

function api(path,opts){
  opts=opts||{};
  opts.headers=Object.assign({"X-Auth-Token":TOKEN},opts.headers||{});
  return fetch(path,opts).then(r=>r.json());
}
function post(path,body){
  return api(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body||{})});
}
function esc(s){const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML;}
function toast(m){const t=document.getElementById("toast");t.textContent=m;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),3000);}
const PALETTE=["#2f7fe0","#53bdeb","#7c6cff","#e0669a","#20b3b3","#e0913a","#8b95a7","#5b8def"];
function colorFor(s){s=s||"?";let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return PALETTE[h%PALETTE.length];}
function initial(name,number){const s=(name||number||"?").trim();return (s.replace(/^[+]/,"")[0]||"?").toUpperCase();}
function tick(status){
  if(status==="delivered")return ' <span style="color:#53bdeb">✓✓</span>';
  if(status==="failed")return ' <span style="color:#ff8080">✗</span>';
  if(status==="sent")return ' <span style="color:var(--muted)">✓</span>';
  if(status==="pending")return " ⌛";
  return "";
}
function label(c){return c.name||c.number||"ناشناس";}
function activelyViewing(){return focused&&(Date.now()-lastActivity<5000);}

const ACCENTS=[
  {b:"#3b82f6",d:"#2563eb"},{b:"#6366f1",d:"#4f46e5"},
  {b:"#0ea5e9",d:"#0284c7"},{b:"#8b5cf6",d:"#7c3aed"},
  {b:"#14b8a6",d:"#0d9488"},{b:"#10b981",d:"#059669"},
  {b:"#f43f5e",d:"#e11d48"},{b:"#f59e0b",d:"#d97706"}
];
function systemDark(){return window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;}
function effTheme(){const s=localStorage.getItem("mb_theme");return s?s:(systemDark()?"dark":"light");}
function syncNativeTheme(){
  post("/api/theme",{theme:effTheme(),accent:currentAccent()}).catch(()=>{});
}
function applyTheme(){
  const t=effTheme();
  document.documentElement.setAttribute("data-theme",t);
  document.getElementById("themeBtn").innerHTML=t==="dark"?SVG.sun:SVG.moon;
  syncNativeTheme();
}
function toggleTheme(){
  const next=effTheme()==="dark"?"light":"dark";
  localStorage.setItem("mb_theme",next);applyTheme();
}
function currentAccent(){return localStorage.getItem("mb_accent")||ACCENTS[0].b;}
function applyAccent(){
  const b=currentAccent();
  const a=ACCENTS.find(x=>x.b===b)||ACCENTS[0];
  document.documentElement.style.setProperty("--accent",a.b);
  document.documentElement.style.setProperty("--accent2",a.d);
  syncNativeTheme();
}
function buildSwatches(){
  const box=document.getElementById("swatches");box.innerHTML="";
  const cur=currentAccent();
  ACCENTS.forEach(a=>{
    const s=document.createElement("div");
    s.className="swatch"+(a.b===cur?" sel":"");
    s.style.background=a.b;
    s.onclick=(e)=>{e.stopPropagation();localStorage.setItem("mb_accent",a.b);applyAccent();buildSwatches();};
    box.appendChild(s);
  });
}
function togglePalette(e){
  e.stopPropagation();
  const p=document.getElementById("palette");
  if(p.classList.contains("show")){p.classList.remove("show");return;}
  buildSwatches();
  const r=document.getElementById("paletteBtn").getBoundingClientRect();
  p.classList.add("show");
  let x=r.left,y=r.bottom+6;
  const pw=p.offsetWidth;
  if(x+pw>window.innerWidth-8)x=window.innerWidth-pw-8;
  p.style.left=Math.max(8,x)+"px";p.style.top=y+"px";
}

function confirmModal(message,title,yesLabel){
  return new Promise(resolve=>{
    const bg=document.getElementById("confirmModal");
    document.getElementById("confirmTitle").textContent=title||"تأیید";
    document.getElementById("confirmMsg").textContent=message;
    document.getElementById("confirmYes").textContent=yesLabel||"تأیید";
    const yes=document.getElementById("confirmYes"),no=document.getElementById("confirmNo");
    function done(v){bg.classList.remove("show");yes.onclick=null;no.onclick=null;resolve(v);}
    yes.onclick=()=>done(true);
    no.onclick=()=>done(false);
    bg.classList.add("show");
  });
}

async function loadStatus(){
  try{
    const s=await api("/api/status");
    if(typeof s.attending==="boolean")ATTENDING=s.attending;
    if(typeof s.poll_interval==="number")REFRESH_MS=Math.max(1000,Math.min(4000,s.poll_interval*1000));
    document.title=(s.unread>0?"("+s.unread+") ":"")+APP_NAME;
  }catch(e){}
}

function chatCheck(){return '<span class="sel-check">✓</span>';}

function convRow(box,c){
  const lb=label(c);
  const div=document.createElement("div");
  div.className="row-item"+(active===c.number?" active":"")+(c.pinned?" pinned":"")+
    (c.blocked?" blocked":"")+(selChats.has(c.number)?" sel-on":"");
  div.dataset.num=c.number;
  if(c.pinned&&!c.blocked&&selMode!=="chats"&&currentTab==="all"){
    div.draggable=true;
    div.ondragstart=(e)=>{dragEl=div;dragging=true;div.classList.add("dragging");e.dataTransfer.effectAllowed="move";};
    div.ondragend=persistPinOrder;
    div.ondragover=(e)=>{
      if(!dragEl||dragEl===div)return;
      if(!div.classList.contains("pinned"))return;
      e.preventDefault();
      const rect=div.getBoundingClientRect();
      const after=(e.clientY-rect.top)>rect.height/2;
      box.insertBefore(dragEl,after?div.nextSibling:div);
    };
  }
  const badge=(c.unread>0&&!c.blocked)?'<span class="badge">'+c.unread+"</span>":"";
  const st=c.last_direction==="out"?tick(c.last_status):"";
  const pin=c.pinned?'<span class="ico pin" title="سنجاق‌شده">📌</span>':"";
  const mute=c.muted?'<span class="ico" title="بی‌صدا">🔇</span>':"";
  const blk=c.blocked?'<span class="ico" title="مسدود">🚫</span>':"";
  div.innerHTML=
    chatCheck()+
    '<div class="avatar" style="background:'+colorFor(c.number||lb)+'">'+esc(initial(c.name,c.number))+"</div>"+
    '<div class="item-body"><div class="item-top"><span class="item-name">'+esc(lb)+'</span>'+
    '<span class="row-icons">'+pin+'<span class="item-time">'+esc(c.ts||"")+'</span></span></div>'+
    '<div class="item-bot"><span class="item-last">'+st+esc(c.last)+'</span>'+
    '<span class="row-icons">'+blk+mute+badge+'</span></div></div>'+
    '<span class="drag-handle" title="جابه‌جایی">⠿</span>';
  if(selMode==="chats"){div.onclick=()=>toggleChat(c.number);}
  else{div.onclick=()=>openThread(c.number);}
  div.oncontextmenu=(e)=>{e.preventDefault();openRowMenu(e.clientX,e.clientY,c);};
  box.appendChild(div);
}

function buildConvRows(box,listData){
  box.innerHTML="";
  box.classList.toggle("selecting",selMode==="chats");
  let rows;
  if(currentTab==="blocked")rows=listData.filter(c=>c.blocked);
  else if(currentTab==="all")rows=listData.filter(c=>!c.blocked);
  else rows=listData;
  if(!rows.length){
    box.innerHTML='<div class="empty-list">'+(currentTab==="blocked"?"چت مسدودی نیست":"هیچ پیامی نیست")+'</div>';
    return;
  }
  rows.forEach(c=>convRow(box,c));
}

function flip(box,rebuild){
  const first={};
  box.querySelectorAll(".row-item").forEach(el=>{const n=el.dataset.num;if(n)first[n]=el.getBoundingClientRect().top;});
  rebuild();
  box.querySelectorAll(".row-item").forEach(el=>{
    const n=el.dataset.num;if(!n)return;
    if(first[n]!==undefined){
      const d=first[n]-el.getBoundingClientRect().top;
      if(d){el.style.transition="none";el.style.transform="translateY("+d+"px)";
        requestAnimationFrame(()=>{el.style.transition="";el.style.transform="";});}
    }else{el.classList.add("fresh");}
  });
}

async function loadConvs(){
  if(view!=="messages"||dragging||searchActive)return;
  const q=document.getElementById("search").value;
  let url="/api/conversations?q="+encodeURIComponent(q);
  if(typeof currentTab==="number")url+="&folder="+currentTab;
  const listData=await api(url);
  const sig=JSON.stringify(listData)+"|"+active+"|"+selMode+"|"+currentTab+"|"+[...selChats].join(",");
  if(sig===convSig)return;
  convSig=sig;
  lastConvs=listData;convByNum={};listData.forEach(c=>convByNum[c.number]=c);
  const box=document.getElementById("list");
  flip(box,()=>buildConvRows(box,listData));
}

function incl(hay,q){return (hay||"").toLowerCase().includes(q.toLowerCase());}

function onSearchInput(){
  const q=document.getElementById("search").value.trim();
  if(q===searchQ&&searchActive)return;
  searchQ=q;
  if(!q){exitSearch();return;}
  enterSearch();
}

function exitSearch(){
  searchActive=false;searchQ="";searchConvs=[];msgResults=[];
  searchCursor=null;searchDone=false;searchLoading=false;
  if(searchObserver){searchObserver.disconnect();searchObserver=null;}
  convSig="";loadConvs();
}

async function enterSearch(){
  searchActive=true;
  if(selMode)clearSelection();
  msgResults=[];searchCursor=null;searchDone=false;searchLoading=false;
  const q=searchQ;
  renderSearchSkeleton();
  const convs=await api("/api/conversations?q="+encodeURIComponent(q));
  if(q!==searchQ)return;
  searchConvs=convs.filter(c=>incl(label(c),q)||incl(c.number,q));
  convByNum={};convs.forEach(c=>convByNum[c.number]=c);
  renderSearchSkeleton();
  runSearch(true);
}

function secHeaderEl(text){
  const h=document.createElement("div");
  h.className="sec-header";
  h.innerHTML="<span>"+esc(text)+'</span><span class="ln"></span>';
  return h;
}

function renderSearchSkeleton(){
  const box=document.getElementById("list");
  box.classList.remove("selecting");
  box.innerHTML="";
  if(searchConvs.length){
    box.appendChild(secHeaderEl("چت‌ها"));
    searchConvs.forEach(c=>convRow(box,c));
  }
  box.appendChild(secHeaderEl("پیام‌ها"));
  const wrap=document.createElement("div");wrap.id="msgResults";box.appendChild(wrap);
  msgResults.forEach(r=>wrap.appendChild(msgResultRow(r)));
  const sent=document.createElement("div");sent.id="searchSentinel";sent.className="search-sentinel";
  box.appendChild(sent);
  setupObserver();
  updateSentinel();
}

function snippetHtml(r){
  const c=r.content||"";
  if(r.mstart<0)return esc(c.slice(0,64));
  const ctx=22;
  const s=Math.max(0,r.mstart-ctx);
  const pre=(s>0?"…":"")+c.slice(s,r.mstart);
  const mid=c.slice(r.mstart,r.mstart+r.mlen);
  const tail=r.mstart+r.mlen+ctx;
  const post=c.slice(r.mstart+r.mlen,tail)+(tail<c.length?"…":"");
  return esc(pre)+"<b>"+esc(mid)+"</b>"+esc(post);
}

function msgResultRow(r){
  const nm=r.name||r.number||"ناشناس";
  const div=document.createElement("div");
  div.className="msg-result res-fresh";
  const blk=r.blocked?'<span class="mr-blk" title="مسدود">🚫</span> ':"";
  div.innerHTML=
    '<div class="avatar" style="background:'+colorFor(r.number||nm)+'">'+esc(initial(r.name,r.number))+"</div>"+
    '<div class="mr-body"><div class="mr-top"><span class="mr-name">'+blk+esc(nm)+'</span>'+
    '<span class="mr-time">'+esc(r.ts||"")+'</span></div>'+
    '<div class="mr-snip">'+snippetHtml(r)+'</div></div>';
  div.onclick=()=>openThreadAt(r.number,r.id);
  return div;
}

function renderSkeletons(){
  const w=document.getElementById("msgResults");if(!w)return;
  w.innerHTML="";
  for(let i=0;i<6;i++){
    const s=document.createElement("div");s.className="skel-row";
    s.innerHTML='<div class="skel-av"></div><div class="skel-lines"><div class="skel-line"></div><div class="skel-line short"></div></div>';
    w.appendChild(s);
  }
}

async function runSearch(reset){
  if(searchLoading)return;
  if(reset){
    msgResults=[];searchCursor=null;searchDone=false;
    const w=document.getElementById("msgResults");if(w)w.innerHTML="";
  }
  if(searchDone)return;
  searchLoading=true;
  const initial=!msgResults.length;
  if(initial)renderSkeletons();
  updateSentinel();
  const q=searchQ;
  let url="/api/search?q="+encodeURIComponent(q)+"&limit=25";
  if(dateFrom!=null)url+="&after="+dateFrom;
  if(dateTo!=null)url+="&before="+dateTo;
  if(searchCursor!=null)url+="&cursor="+searchCursor;
  let res;
  try{res=await api(url);}catch(e){searchLoading=false;updateSentinel();return;}
  if(q!==searchQ){searchLoading=false;return;}
  const w=document.getElementById("msgResults");
  if(initial&&w)w.innerHTML="";
  res.results.forEach(r=>{msgResults.push(r);if(w)w.appendChild(msgResultRow(r));});
  searchCursor=res.next_cursor;
  if(res.next_cursor==null)searchDone=true;
  searchLoading=false;updateSentinel();
}

function updateSentinel(){
  const s=document.getElementById("searchSentinel");
  if(!s)return;
  if(searchLoading)s.textContent=msgResults.length?"در حال بارگذاری…":"";
  else if(!msgResults.length&&searchDone)s.textContent="پیامی یافت نشد";
  else s.textContent="";
}

function setupObserver(){
  if(searchObserver)searchObserver.disconnect();
  const s=document.getElementById("searchSentinel");
  if(!s)return;
  searchObserver=new IntersectionObserver((entries)=>{
    if(entries[0].isIntersecting&&searchActive&&!searchLoading&&!searchDone)runSearch(false);
  },{root:document.getElementById("list"),rootMargin:"120px"});
  searchObserver.observe(s);
}

async function openThreadAt(number,msgid){
  jumpMsgId=msgid;
  await openThread(number);
}

function jDiv(a,b){return Math.trunc(a/b);}
function jMod(a,b){return a-Math.trunc(a/b)*b;}
function gregToJdn(gy,gm,gd){
  let d=jDiv((gy+jDiv(gm-8,6)+100100)*1461,4)+jDiv(153*jMod(gm+9,12)+2,5)+gd-34840408;
  d=d-jDiv(jDiv(gy+100100+jDiv(gm-8,6),100)*3,4)+752;
  return d;
}
function jdnToGreg(jdn){
  let j=4*jdn+139361631;
  j=j+jDiv(jDiv(4*jdn+183187720,146097)*3,4)*4-3908;
  const i=jDiv(jMod(j,1461),4)*5+308;
  const gd=jDiv(jMod(i,153),5)+1;
  const gm=jMod(jDiv(i,153),12)+1;
  const gy=jDiv(j,1461)-100100+jDiv(8-gm,6);
  return {gy:gy,gm:gm,gd:gd};
}
function jalCal(jy){
  const breaks=[-61,9,38,199,426,686,756,818,1111,1181,1210,1635,2060,2097,2192,2262,2324,2394,2456,3178];
  const bl=breaks.length,gy=jy+621;
  let leapJ=-14,jp=breaks[0],jm=0,jump=0,leap,leapG,march,n,i;
  for(i=1;i<bl;i+=1){jm=breaks[i];jump=jm-jp;if(jy<jm)break;leapJ=leapJ+jDiv(jump,33)*8+jDiv(jMod(jump,33),4);jp=jm;}
  n=jy-jp;
  leapJ=leapJ+jDiv(n,33)*8+jDiv(jMod(n,33)+3,4);
  if(jMod(jump,33)===4&&jump-n===4)leapJ+=1;
  leapG=jDiv(gy,4)-jDiv((jDiv(gy,100)+1)*3,4)-150;
  march=20+leapJ-leapG;
  if(jump-n<6)n=n-jump+jDiv(jump+4,33)*33;
  leap=jMod(jMod(n+1,33)-1,4);
  if(leap===-1)leap=4;
  return {leap:leap,gy:gy,march:march};
}
function isLeapJ(jy){return jalCal(jy).leap===0;}
function jMonthLen(jy,jm){if(jm<=6)return 31;if(jm<=11)return 30;return isLeapJ(jy)?30:29;}
function jToJdn(jy,jm,jd){const r=jalCal(jy);return gregToJdn(r.gy,3,r.march)+(jm-1)*31-jDiv(jm,7)*(jm-7)+jd-1;}
function jdnToJ(jdn){
  const g=jdnToGreg(jdn);
  let jy=g.gy-621;
  const r=jalCal(jy),jdn1f=jToJdn(jy,1,1);
  let k=jdn-jdn1f,jm,jd;
  if(k>=0){
    if(k<=185){jm=1+jDiv(k,31);jd=jMod(k,31)+1;return {jy:jy,jm:jm,jd:jd};}
    k-=186;
  }else{jy-=1;k+=179;if(r.leap===1)k+=1;}
  jm=7+jDiv(k,30);jd=jMod(k,30)+1;
  return {jy:jy,jm:jm,jd:jd};
}
function dateToJ(d){return jdnToJ(gregToJdn(d.getFullYear(),d.getMonth()+1,d.getDate()));}
function jToDate(jy,jm,jd){const g=jdnToGreg(jToJdn(jy,jm,jd));return new Date(g.gy,g.gm-1,g.gd);}

const J_MONTHS=["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
const WD_J=["ش","ی","د","س","چ","پ","ج"];
const WD_G=["Su","Mo","Tu","We","Th","Fr","Sa"];
let calJalali=localStorage.getItem("mb_cal")!=="g";
let calViewY=0,calViewM=0,calFrom=null,calTo=null;

function faDigits(v){return String(v).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[+d]);}
function calMidnight(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
function calPartsOf(date){if(calJalali){const j=dateToJ(date);return {y:j.jy,m:j.jm};}return {y:date.getFullYear(),m:date.getMonth()+1};}
function calDateOf(y,m,day){return calJalali?jToDate(y,m,day):new Date(y,m-1,day);}
function calMonthLen(y,m){return calJalali?jMonthLen(y,m):new Date(y,m,0).getDate();}
function calFirstCol(y,m){const wd=calDateOf(y,m,1).getDay();return calJalali?(wd+1)%7:wd;}
function calResetView(){const anchor=calFrom||calTo||new Date();const p=calPartsOf(anchor);calViewY=p.y;calViewM=p.m;}

function toggleCal(e){
  e.stopPropagation();
  const p=document.getElementById("calPop");
  if(p.classList.contains("show")){closeCal();return;}
  calResetView();renderCal();
  const r=document.getElementById("calBtn").getBoundingClientRect();
  p.classList.add("show");
  let x=r.left,y=r.bottom+8;const pw=p.offsetWidth;
  if(x+pw>window.innerWidth-8)x=window.innerWidth-pw-8;
  p.style.left=Math.max(8,x)+"px";p.style.top=y+"px";
}
function closeCal(){document.getElementById("calPop").classList.remove("show");}
function setCalMode(j){calJalali=j;localStorage.setItem("mb_cal",j?"j":"g");calResetView();renderCal();updateDateChip();}
function calShift(delta){let m=calViewM+delta,y=calViewY;if(m<1){m=12;y--;}else if(m>12){m=1;y++;}calViewM=m;calViewY=y;renderCal();}

function renderCal(){
  document.getElementById("calModeJ").classList.toggle("on",calJalali);
  document.getElementById("calModeG").classList.toggle("on",!calJalali);
  const wk=document.getElementById("calWeek");wk.innerHTML="";
  (calJalali?WD_J:WD_G).forEach(w=>{const s=document.createElement("span");s.textContent=w;wk.appendChild(s);});
  let lbl;
  if(calJalali)lbl=J_MONTHS[calViewM-1]+" "+faDigits(calViewY);
  else lbl=new Date(calViewY,calViewM-1,1).toLocaleString("en-US",{month:"long"})+" "+calViewY;
  document.getElementById("calLabel").textContent=lbl;
  const grid=document.getElementById("calGrid");grid.innerHTML="";
  const first=calFirstCol(calViewY,calViewM),len=calMonthLen(calViewY,calViewM);
  for(let i=0;i<first;i++){const e=document.createElement("span");e.className="cal-cell empty";grid.appendChild(e);}
  const today=calMidnight(new Date()).getTime();
  const f=calFrom?calFrom.getTime():null,to=calTo?calTo.getTime():null;
  for(let d=1;d<=len;d++){
    const cell=document.createElement("button");cell.type="button";cell.className="cal-cell";
    const t=calDateOf(calViewY,calViewM,d).getTime();
    if(f!==null&&(t===f||t===to))cell.classList.add("edge");
    else if(f!==null&&to!==null&&t>f&&t<to)cell.classList.add("inrange");
    else if(t===today)cell.classList.add("today");
    cell.textContent=calJalali?faDigits(d):String(d);
    cell.onclick=()=>calPick(calViewY,calViewM,d);
    grid.appendChild(cell);
  }
}

function calPick(y,m,day){
  const d=calDateOf(y,m,day);
  if(!calFrom||calTo){calFrom=d;calTo=null;}
  else if(d.getTime()<calFrom.getTime()){calTo=calFrom;calFrom=d;}
  else{calTo=d;}
  renderCal();applyDateFilter();
  if(calFrom&&calTo)closeCal();
}

function applyDateFilter(){
  if(!calFrom){dateFrom=null;dateTo=null;}
  else{
    dateFrom=Math.floor(calMidnight(calFrom).getTime()/1000);
    const end=calTo?calTo:calFrom;
    dateTo=Math.floor((calMidnight(end).getTime()+86400000)/1000);
  }
  updateDateChip();
  if(searchActive)runSearch(true);
}

function clearDateFilter(){
  calFrom=null;calTo=null;dateFrom=null;dateTo=null;
  updateDateChip();renderCal();
  if(searchActive)runSearch(true);
}

function fmtCalDate(d){
  const p=n=>String(n).padStart(2,"0");
  if(calJalali){const j=dateToJ(d);return faDigits(j.jy+"/"+p(j.jm)+"/"+p(j.jd));}
  return d.getFullYear()+"/"+p(d.getMonth()+1)+"/"+p(d.getDate());
}
function updateDateChip(){
  const chip=document.getElementById("dateChip");
  const btn=document.getElementById("calBtn");
  if(!calFrom){chip.style.display="none";btn.classList.remove("on");return;}
  const txt=calTo?fmtCalDate(calFrom)+" – "+fmtCalDate(calTo):fmtCalDate(calFrom);
  chip.innerHTML="<span>"+esc(txt)+"</span><button id='chipX'>×</button>";
  chip.querySelector("#chipX").onclick=(e)=>{e.stopPropagation();clearDateFilter();};
  chip.style.display="inline-flex";
  btn.classList.add("on");
}

function persistPinOrder(){
  if(dragEl)dragEl.classList.remove("dragging");
  dragEl=null;
  const box=document.getElementById("list");
  const nums=[...box.querySelectorAll(".row-item.pinned")].map(el=>el.dataset.num);
  dragging=false;
  post("/api/conversations/reorder",{order:nums}).then(()=>{convSig="";loadConvs();});
}

function openRowMenu(x,y,c){
  const items=c.blocked?[
    {act:"select",icon:SVG.select,label:"انتخاب کردن"},
    {act:"block",icon:SVG.unblock,label:"رفع مسدودی"},
    {act:"del",icon:SVG.trash,label:"حذف گفتگو",danger:true}
  ]:[
    {act:"select",icon:SVG.select,label:"انتخاب کردن"},
    {act:"pin",icon:SVG.pin,label:c.pinned?"برداشتن سنجاق":"سنجاق کردن"},
    {act:"mute",icon:c.muted?SVG.bell:SVG.mute,label:c.muted?"باصدا کردن":"بی‌صدا کردن"},
    {act:"folder",icon:SVG.folder,label:"افزودن به پوشه"},
    {act:"block",icon:SVG.block,label:"مسدود کردن"},
    {act:"del",icon:SVG.trash,label:"حذف گفتگو",danger:true}
  ];
  popMenu(x,y,items,(act)=>rowAction(act,c));
}

function popMenu(x,y,items,onSel){
  const m=document.getElementById("ctxMenu");
  m.innerHTML=items.map(it=>
    '<div class="ctx-item'+(it.danger?" danger":"")+'" data-act="'+it.act+'">'+
    '<span class="ci-ico">'+it.icon+'</span>'+it.label+'</div>').join("");
  m.querySelectorAll(".ctx-item").forEach(el=>el.onclick=(ev)=>{ev.stopPropagation();onSel(el.dataset.act);closeMenu();});
  m.classList.add("show");menuOpen=true;
  const bw=m.offsetWidth,bh=m.offsetHeight;
  let px=x,py=y;
  if(px+bw>window.innerWidth-8)px=window.innerWidth-bw-8;
  if(py+bh>window.innerHeight-8)py=window.innerHeight-bh-8;
  m.style.left=Math.max(8,px)+"px";m.style.top=Math.max(8,py)+"px";
}
function closeMenu(){document.getElementById("ctxMenu").classList.remove("show");menuOpen=false;}

async function rowAction(act,c){
  if(act==="select"){enterChatSelect(c.number);}
  else if(act==="pin"){await post("/api/conversation/pin",{number:c.number,pinned:!c.pinned});convSig="";loadConvs();}
  else if(act==="mute"){await post("/api/conversation/mute",{number:c.number,muted:!c.muted});toast(c.muted?"صدا فعال شد":"بی‌صدا شد");convSig="";loadConvs();}
  else if(act==="block"){await post("/api/conversation/block",{number:c.number,blocked:!c.blocked});toast(c.blocked?"رفع مسدودی شد":"مسدود شد");if(!c.blocked&&active===c.number)closeThread();convSig="";loadConvs();}
  else if(act==="folder"){openFolderSheet(c.number);}
  else if(act==="del"){deleteConv(c.number);}
}

let folderTarget=null,folderCreating=false;
async function openFolderSheet(number){
  folderTarget=number;folderCreating=false;
  document.getElementById("folderModal").classList.add("show");
  await renderFolderSheet();
}
function closeFolderSheet(){document.getElementById("folderModal").classList.remove("show");}
async function renderFolderSheet(){
  const box=document.getElementById("folderList");
  const [folders,mine]=await Promise.all([api("/api/folders"),api("/api/folders/for?number="+encodeURIComponent(folderTarget))]);
  foldersCache=folders;
  const member=new Set(mine);
  box.innerHTML="";
  folders.forEach(f=>{
    const row=document.createElement("div");
    row.className="pick-row";
    const on=member.has(f.id);
    row.innerHTML='<div class="pk-ic" style="background:var(--panel2);color:var(--muted)">'+SVG.folder+'</div>'+
      '<div class="pk-body"><div class="pk-name">'+esc(f.name)+'</div>'+
      '<div class="pk-sub" style="direction:rtl">'+f.count+' گفتگو</div></div>'+
      '<button class="row-pencil" title="ویرایش">'+SVG.edit+'</button>'+
      '<span class="fold-check'+(on?" on":"")+'">'+SVG.check+'</span>';
    row.onclick=async()=>{
      if(on){await post("/api/folder/remove",{id:f.id,number:folderTarget});}
      else{await post("/api/folder/add",{id:f.id,number:folderTarget});}
      await renderFolderSheet();loadFolders();convSig="";loadConvs();
    };
    row.querySelector(".row-pencil").onclick=(e)=>{e.stopPropagation();closeFolderSheet();openManage(f.id);};
    box.appendChild(row);
  });
  const nf=document.createElement("div");
  nf.className="pick-row";
  if(folderCreating){
    nf.innerHTML='<div class="pk-ic accent">'+SVG.plus+'</div>'+
      '<div class="pk-body"><input class="fold-input" id="newFolderInput" placeholder="نام پوشه…"></div>'+
      '<button class="fold-ok" id="newFolderOk">ثبت</button>';
    box.appendChild(nf);
    const inp=nf.querySelector("#newFolderInput");inp.focus();
    const submit=async()=>{
      const name=inp.value.trim();if(!name){folderCreating=false;renderFolderSheet();return;}
      const r=await post("/api/folder/create",{name:name});
      await post("/api/folder/add",{id:r.id,number:folderTarget});
      folderCreating=false;await renderFolderSheet();loadFolders();convSig="";loadConvs();
    };
    nf.querySelector("#newFolderOk").onclick=(e)=>{e.stopPropagation();submit();};
    inp.onkeydown=(e)=>{if(e.key==="Enter"){e.preventDefault();submit();}};
    inp.onclick=(e)=>e.stopPropagation();
  }else{
    nf.innerHTML='<div class="pk-ic accent">'+SVG.plus+'</div>'+
      '<div class="pk-body"><div class="pk-name">پوشه‌ی جدید</div></div>';
    nf.onclick=()=>{folderCreating=true;renderFolderSheet();};
    box.appendChild(nf);
  }
}

let manageEditId=null,manageDragEl=null;
function openManage(editId){
  manageEditId=editId||null;
  document.getElementById("manageModal").classList.add("show");
  renderManage();
}
function closeManage(){document.getElementById("manageModal").classList.remove("show");manageEditId=null;}

async function renderManage(){
  const folders=await api("/api/folders");
  foldersCache=folders;
  const box=document.getElementById("manageList");
  box.innerHTML="";
  const cr=document.createElement("div");
  cr.className="manage-create";
  cr.innerHTML='<input class="fold-input" id="mgNew" placeholder="نام پوشه‌ی جدید…"><button class="fold-ok" id="mgAdd">افزودن</button>';
  box.appendChild(cr);
  const addNew=async()=>{
    const name=cr.querySelector("#mgNew").value.trim();if(!name)return;
    await post("/api/folder/create",{name:name});renderManage();loadFolders();
  };
  cr.querySelector("#mgAdd").onclick=addNew;
  cr.querySelector("#mgNew").onkeydown=(e)=>{if(e.key==="Enter"){e.preventDefault();addNew();}};
  folders.forEach(f=>{
    const row=document.createElement("div");
    row.className="manage-row"+(f.enabled?"":" disabled");
    row.dataset.fid=f.id;
    const editing=manageEditId===f.id;
    if(editing){
      row.innerHTML='<span class="mg-handle">'+SVG.drag+'</span>'+
        '<input class="fold-input mg-edit" value="'+esc(f.name)+'">'+
        '<button class="fold-ok mg-save">ثبت</button>';
    }else{
      row.innerHTML='<span class="mg-handle" title="جابه‌جایی">'+SVG.drag+'</span>'+
        '<div class="mg-name">'+esc(f.name)+'</div>'+
        '<span class="mg-count">'+f.count+'</span>'+
        '<button class="mg-btn mg-pencil" title="ویرایش">'+SVG.edit+'</button>'+
        '<label class="switch mg-switch"><input type="checkbox" '+(f.enabled?"checked":"")+'><span class="slider"></span></label>'+
        '<button class="mg-btn mg-del" title="حذف">'+SVG.trash+'</button>';
    }
    box.appendChild(row);
    if(editing){
      const inp=row.querySelector(".mg-edit");inp.focus();inp.select();
      const save=async()=>{const n=inp.value.trim();if(n)await post("/api/folder/rename",{id:f.id,name:n});manageEditId=null;renderManage();loadFolders();convSig="";loadConvs();};
      row.querySelector(".mg-save").onclick=save;
      inp.onkeydown=(e)=>{if(e.key==="Enter"){e.preventDefault();save();}else if(e.key==="Escape"){e.preventDefault();manageEditId=null;renderManage();}};
    }else{
      row.querySelector(".mg-pencil").onclick=()=>{manageEditId=f.id;renderManage();};
      row.querySelector(".mg-del").onclick=async()=>{
        const ok=await confirmModal("پوشه «"+f.name+"» حذف شود؟ چت‌ها حذف نمی‌شوند.","حذف پوشه","حذف");
        if(!ok)return;
        await post("/api/folder/delete",{id:f.id});
        if(currentTab===f.id)currentTab="all";
        renderManage();loadFolders();convSig="";loadConvs();
      };
      row.querySelector(".mg-switch input").onchange=async(e)=>{
        await post("/api/folder/enable",{id:f.id,enabled:e.target.checked});
        if(!e.target.checked&&currentTab===f.id)currentTab="all";
        loadFolders();convSig="";loadConvs();
      };
      row.draggable=true;
      row.ondragstart=(ev)=>{manageDragEl=row;row.classList.add("mg-drag");ev.dataTransfer.effectAllowed="move";};
      row.ondragend=persistManageOrder;
      row.ondragover=(ev)=>{
        if(!manageDragEl||manageDragEl===row)return;
        ev.preventDefault();
        const r=row.getBoundingClientRect();
        const after=(ev.clientY-r.top)>r.height/2;
        box.insertBefore(manageDragEl,after?row.nextSibling:row);
      };
    }
  });
  if(folders.length){
    const bulk=document.createElement("button");
    bulk.className="mg-bulk";bulk.textContent="حذف همه‌ی پوشه‌ها";
    bulk.onclick=async()=>{
      const ok=await confirmModal(folders.length+" پوشه حذف شود؟ چت‌ها حذف نمی‌شوند.","حذف همه پوشه‌ها","حذف همه");
      if(!ok)return;
      await post("/api/folders/delete",{ids:folders.map(f=>f.id)});
      currentTab="all";renderManage();loadFolders();convSig="";loadConvs();
    };
    box.appendChild(bulk);
  }
}

function persistManageOrder(){
  if(manageDragEl)manageDragEl.classList.remove("mg-drag");
  manageDragEl=null;
  const ids=[...document.getElementById("manageList").querySelectorAll(".manage-row[data-fid]")].map(e=>+e.dataset.fid);
  post("/api/folders/reorder",{order:ids}).then(()=>loadFolders());
}

function enterChatSelect(number){
  selMode="chats";selMsgs.clear();selChats=new Set();
  if(number)selChats.add(number);
  convSig="";loadConvs();updateIsland();
}
function toggleChat(number){
  if(selChats.has(number))selChats.delete(number);else selChats.add(number);
  const box=document.getElementById("list");
  box.querySelectorAll(".row-item").forEach(el=>{if(el.dataset.num===number)el.classList.toggle("sel-on",selChats.has(number));});
  if(selChats.size===0){clearSelection();return;}
  updateIsland();
}

function enterMsgSelect(id){
  selMode="msgs";selChats.clear();selMsgs=new Set();
  if(id)selMsgs.add(id);
  document.getElementById("thread").classList.add("selecting");
  applyMsgSelection();updateIsland();
}
function setMsgSel(id,el,state){
  if(state)selMsgs.add(id);else selMsgs.delete(id);
  if(el)el.classList.toggle("selected",state);
  if(selMsgs.size===0){clearSelection();return;}
  updateIsland();
}
function applyMsgSelection(){
  const t=document.getElementById("thread");
  t.classList.toggle("selecting",selMode==="msgs");
  t.querySelectorAll(".bubble").forEach(b=>{
    const id=b.dataset.id;
    b.classList.toggle("selected",!!id&&selMsgs.has(id));
  });
}

function clearSelection(){
  const wasMode=selMode;
  selMode=null;selChats.clear();selMsgs.clear();selDrag=false;
  document.getElementById("island").classList.remove("show");
  const t=document.getElementById("thread");
  t.classList.remove("selecting");
  t.querySelectorAll(".bubble.selected").forEach(el=>el.classList.remove("selected"));
  const box=document.getElementById("list");
  box.classList.remove("selecting");
  box.querySelectorAll(".row-item.sel-on").forEach(el=>el.classList.remove("sel-on"));
  if(wasMode==="chats"){convSig="";loadConvs();}
}

function updateIsland(){
  const isl=document.getElementById("island");
  const inner=document.getElementById("islandInner");
  const n=selMode==="chats"?selChats.size:selMsgs.size;
  if(!selMode||n===0){isl.classList.remove("show");return;}
  if(selMode==="msgs"){
    inner.innerHTML=
      '<button class="isl-btn danger" id="islDel">حذف</button>'+
      '<span class="isl-count">'+n+' انتخاب‌شده</span>'+
      '<button class="isl-btn" id="islCancel">لغو</button>';
    inner.querySelector("#islDel").onclick=(e)=>{e.stopPropagation();bulkDeleteMsgs();};
  }else{
    const sel=[...selChats].map(x=>convByNum[x]).filter(Boolean);
    const allBlocked=sel.length>0&&sel.every(c=>c.blocked);
    const allMuted=sel.length>0&&sel.every(c=>c.muted);
    inner.innerHTML=
      '<button class="isl-btn danger" id="islDel">حذف</button>'+
      '<button class="isl-btn" id="islMute">'+(allMuted?"باصدا":"بی‌صدا")+'</button>'+
      '<button class="isl-btn" id="islBlock">'+(allBlocked?"رفع مسدودی":"مسدود")+'</button>'+
      '<span class="isl-count">'+n+'</span>'+
      '<button class="isl-btn" id="islCancel">لغو</button>';
    inner.querySelector("#islDel").onclick=(e)=>{e.stopPropagation();chatBulkAction("del",allBlocked,allMuted);};
    inner.querySelector("#islMute").onclick=(e)=>{e.stopPropagation();chatBulkAction("mute",allBlocked,allMuted);};
    inner.querySelector("#islBlock").onclick=(e)=>{e.stopPropagation();chatBulkAction("block",allBlocked,allMuted);};
  }
  inner.querySelector("#islCancel").onclick=(e)=>{e.stopPropagation();clearSelection();};
  isl.classList.add("show");
}

async function chatBulkAction(act,allBlocked,allMuted){
  const nums=[...selChats];
  if(act==="del"){
    const ok=await confirmModal(nums.length+" گفتگو و همه‌ی پیام‌هایشان حذف شوند؟","حذف گفتگو","حذف");
    if(!ok)return;
    const box=document.getElementById("list");
    box.querySelectorAll(".row-item").forEach(el=>{if(nums.includes(el.dataset.num))el.classList.add("removing");});
    await new Promise(r=>setTimeout(r,260));
    await post("/api/conversations/action",{numbers:nums,action:"delete"});
    if(nums.includes(active))closeThread();
    toast(nums.length+" گفتگو حذف شد");
  }else if(act==="block"){
    await post("/api/conversations/action",{numbers:nums,action:allBlocked?"unblock":"block"});
    if(!allBlocked&&nums.includes(active))closeThread();
    toast(allBlocked?"رفع مسدودی شد":"مسدود شد");
  }else if(act==="mute"){
    await post("/api/conversations/action",{numbers:nums,action:allMuted?"unmute":"mute"});
    toast(allMuted?"صدا فعال شد":"بی‌صدا شد");
  }
  clearSelection();convSig="";loadConvs();
}

async function bulkDeleteMsgs(){
  const ids=[...selMsgs];
  if(!ids.length)return;
  const ok=await confirmModal(ids.length+" پیام حذف شود؟","حذف پیام","حذف");
  if(!ok)return;
  const t=document.getElementById("thread");
  t.querySelectorAll(".bubble").forEach(b=>{if(b.dataset.id&&ids.includes(b.dataset.id))b.classList.add("removing");});
  await new Promise(r=>setTimeout(r,200));
  await post("/api/messages/delete",{ids:ids});
  clearSelection();
  threadSig="";
  if(active!==null){const data=await api("/api/thread?number="+encodeURIComponent(active));buildThread(data,false);}
  convSig="";loadConvs();
}

async function deleteConv(number){
  const ok=await confirmModal("این گفتگو و همه‌ی پیام‌هایش حذف شود؟","حذف گفتگو","حذف");
  if(!ok)return;
  const box=document.getElementById("list");
  let row=null;box.querySelectorAll(".row-item").forEach(el=>{if(el.dataset.num===number)row=el;});
  const finish=async()=>{
    await post("/api/conversation/delete",{number:number});
    if(active===number)closeThread();
    convSig="";loadConvs();toast("گفتگو حذف شد");
  };
  if(row){row.classList.add("removing");setTimeout(finish,260);}else finish();
}

function closeThread(){
  active=null;composing=false;threadNum=null;threadData=null;convSig="";
  hasUnread=false;document.getElementById("unreadPill").classList.remove("show");
  document.getElementById("chatHead").style.display="none";
  document.getElementById("composer").style.display="none";
  document.getElementById("thread").innerHTML="";
  document.getElementById("empty").style.display="flex";
  document.getElementById("composeNum").style.display="none";
  hideChatSearch();
  if(selMode==="msgs")clearSelection();
  loadConvs();
}

function hlText(text){
  if(!chatQ)return esc(text);
  const q=chatQ.toLowerCase(),low=(text||"").toLowerCase();
  let out="",i=0;
  while(true){
    const idx=low.indexOf(q,i);
    if(idx<0){out+=esc(text.slice(i));break;}
    out+=esc(text.slice(i,idx))+"<mark>"+esc(text.slice(idx,idx+q.length))+"</mark>";
    i=idx+q.length;
  }
  return out;
}

function buildThread(data,force){
  threadData=data;
  const t=document.getElementById("thread");
  const filtering=!!chatQ;
  const msgs=filtering?data.messages.filter(m=>(m.content||"").toLowerCase().includes(chatQ.toLowerCase())):data.messages;
  const sig=JSON.stringify(data.messages)+"|"+data.name+"|"+chatQ;
  if(!force&&data.number===threadNum&&sig===threadSig)return;
  const prevTop=t.scrollTop;
  const atBottom=t.scrollTop+t.clientHeight>=t.scrollHeight-70;
  const chatChanged=data.number!==threadNum;
  threadSig=sig;threadNum=data.number;
  if(force){t.classList.remove("opening");void t.offsetWidth;t.classList.add("opening");}
  document.getElementById("headAvatar").style.background=colorFor(data.number);
  document.getElementById("headAvatar").textContent=initial(data.name,data.number);
  document.getElementById("headName").textContent=data.name||data.number||"ناشناس";
  document.getElementById("headNum").textContent=data.number||"";
  t.innerHTML="";
  if(filtering&&!msgs.length){
    const e=document.createElement("div");e.className="date-sep";e.textContent="نتیجه‌ای یافت نشد";t.appendChild(e);
    updatePill();return;
  }
  let lastDay="",sepEl=null;
  unreadCount=0;
  msgs.forEach(m=>{
    const day=(m.ts||"").split(" ")[0];
    if(day&&day!==lastDay){lastDay=day;const s=document.createElement("div");s.className="date-sep";s.textContent=day;t.appendChild(s);}
    if(!filtering&&m.direction==="in"&&!m.read){
      if(unreadCount===0){sepEl=document.createElement("div");sepEl.className="unread-sep";t.appendChild(sepEl);}
      unreadCount++;
    }
    const isUnread=!filtering&&m.direction==="in"&&!m.read;
    const b=document.createElement("div");
    b.className="bubble "+(m.direction==="in"?"in":"out");
    if(m.id){b.dataset.id=m.id;if(isUnread)b.dataset.unread="1";if(!force&&!chatChanged&&!filtering&&!prevThreadIds.has(m.id))b.classList.add("msg-fresh");}
    const time=(m.ts||"").split(" ")[1]||"";
    const mark=m.direction==="out"?tick(m.status):"";
    b.innerHTML="<div>"+hlText(m.content)+'</div><div class="meta">'+esc(time)+mark+'</div><span class="bub-check">✓</span>';
    if(m.id){
      b.oncontextmenu=(e)=>{e.preventDefault();openMsgMenu(e.clientX,e.clientY,m.id,b);};
    }
    t.appendChild(b);
  });
  if(sepEl)sepEl.textContent=unreadCount+" پیام خوانده‌نشده";
  hasUnread=!filtering&&unreadCount>0;
  prevThreadIds=new Set(data.messages.map(m=>m.id).filter(Boolean));
  observeUnread(t);
  applyMsgSelection();
  let jumped=false;
  if(jumpMsgId){
    const target=t.querySelector('.bubble[data-id="'+jumpMsgId+'"]');
    if(target){
      target.scrollIntoView({block:"center"});
      target.classList.remove("flash");void target.offsetWidth;target.classList.add("flash");
      jumped=true;
    }
    jumpMsgId=null;
  }
  if(!jumped){
    if(filtering){t.scrollTop=0;}
    else if(force){
      if(hasUnread&&sepEl)t.scrollTop=Math.max(0,sepEl.offsetTop-t.clientHeight);
      else t.scrollTop=t.scrollHeight;
    }else{
      if(atBottom&&activelyViewing())t.scrollTop=t.scrollHeight;
      else t.scrollTop=prevTop;
    }
  }
  updatePill();
  checkSeen();
}

function openMsgMenu(x,y,id,el){
  const items=[
    {act:"select",icon:SVG.select,label:"انتخاب"},
    {act:"del",icon:SVG.trash,label:"حذف",danger:true}
  ];
  popMenu(x,y,items,(act)=>{
    if(act==="select")enterMsgSelect(id);
    else deleteMessage(id,el);
  });
}

function updatePill(){
  const p=document.getElementById("unreadPill");
  const t=document.getElementById("thread");
  const atBottom=t.scrollTop+t.clientHeight>=t.scrollHeight-4;
  if(hasUnread&&!atBottom){p.textContent=unreadCount+" پیام خوانده‌نشده ↓";p.classList.add("show");}
  else p.classList.remove("show");
}

function observeUnread(t){
  if(readObserver)readObserver.disconnect();
  const targets=t.querySelectorAll('.bubble.in[data-unread="1"]');
  if(!targets.length){readObserver=null;return;}
  readObserver=new IntersectionObserver((ents)=>{
    let hit=false;
    ents.forEach(en=>{
      if(en.isIntersecting&&en.target.dataset.id){
        pendingRead.add(en.target.dataset.id);
        en.target.removeAttribute("data-unread");
        readObserver.unobserve(en.target);
        hit=true;
      }
    });
    if(hit)scheduleReadFlush();
  },{root:t,threshold:0.6});
  targets.forEach(b=>readObserver.observe(b));
}

function scheduleReadFlush(){
  if(readTimer)clearTimeout(readTimer);
  readTimer=setTimeout(flushRead,350);
}

function flushRead(){
  if(!pendingRead.size)return;
  const ids=[...pendingRead];pendingRead.clear();
  unreadCount=Math.max(0,unreadCount-ids.length);
  hasUnread=unreadCount>0;
  const sep=document.querySelector("#thread .unread-sep");
  if(sep)sep.textContent=unreadCount+" پیام خوانده‌نشده";
  if(!hasUnread&&sep)sep.remove();
  updatePill();
  post("/api/messages/read",{ids:ids}).then(()=>{convSig="";loadConvs();loadStatus();});
}

function checkSeen(){
  const t=document.getElementById("thread");
  if(active===null||!hasUnread||chatQ)return;
  if(t.scrollTop+t.clientHeight>=t.scrollHeight-4){
    hasUnread=false;
    post("/api/conversation/read",{number:active}).then(()=>{convSig="";loadConvs();loadStatus();});
    updatePill();
  }
}

async function deleteMessage(id,el){
  if(!id)return;
  const ok=await confirmModal("این پیام حذف شود؟","حذف پیام","حذف");
  if(!ok)return;
  if(el){el.classList.add("removing");}
  await new Promise(r=>setTimeout(r,200));
  await post("/api/message/delete",{id:id});
  threadSig="";
  if(active!==null){const data=await api("/api/thread?number="+encodeURIComponent(active));buildThread(data,false);}
  convSig="";loadConvs();
}

function showChatSearch(){
  document.getElementById("chatSearch").classList.add("show");
  const i=document.getElementById("chatSearchInput");i.value=chatQ;i.focus();
}
function hideChatSearch(){
  document.getElementById("chatSearch").classList.remove("show");
  document.getElementById("chatSearchInput").value="";
  if(chatQ){chatQ="";threadSig="";if(threadData)buildThread(threadData,true);}
}
function toggleChatSearch(){
  if(document.getElementById("chatSearch").classList.contains("show"))hideChatSearch();
  else showChatSearch();
}

async function openThread(number){
  if(selMode==="msgs")clearSelection();
  hideChatSearch();
  const changed=active!==number;
  composing=false;active=number;convSig="";
  document.getElementById("composeNum").style.display="none";
  document.getElementById("empty").style.display="none";
  const head=document.getElementById("chatHead");
  head.style.display="flex";
  if(changed){head.classList.remove("hswap");void head.offsetWidth;head.classList.add("hswap");}
  document.getElementById("composer").style.display="block";
  updateCounter();
  const data=await api("/api/thread?number="+encodeURIComponent(number));
  buildThread(data,true);
  loadConvs();
}

async function refreshActive(){
  if(active===null||composing||view!=="messages")return;
  const data=await api("/api/thread?number="+encodeURIComponent(active));
  buildThread(data,false);
}

function newMessage(){
  composing=true;active=null;convSig="";threadNum=null;
  hideChatSearch();
  document.getElementById("empty").style.display="none";
  document.getElementById("chatHead").style.display="none";
  document.getElementById("composer").style.display="block";
  document.getElementById("composeNum").style.display="block";
  document.getElementById("thread").innerHTML="";
  document.getElementById("numInput").value="";
  document.getElementById("text").value="";
  updateCounter();
  document.getElementById("numInput").focus();
}

async function send(){
  const text=document.getElementById("text").value.trim();
  if(!text)return;
  let number=active;
  if(composing||!number)number=document.getElementById("numInput").value.trim();
  if(!number){toast("شماره گیرنده را وارد کن");return;}
  const btn=document.getElementById("sendBtn");btn.disabled=true;
  try{
    const r=await post("/api/send",{number:number,text:text});
    if(r.ok){document.getElementById("text").value="";updateCounter();composing=false;convSig="";openThread(r.number||number);}
    else toast("ارسال ناموفق"+(r.error?": "+r.error:""));
  }catch(e){toast("خطا در ارسال");}
  btn.disabled=false;
}

function rename(){if(active!==null)openContactEdit(active,document.getElementById("headName").textContent);}

function updateCounter(){
  const el=document.getElementById("text");const n=el.value.length;
  el.style.height="46px";
  const h=Math.min(el.scrollHeight,150);
  el.style.height=h+"px";
  el.style.overflowY=el.scrollHeight>150?"auto":"hidden";
  const seg=n===0?0:(n<=70?1:Math.ceil(n/67));
  const cnt=document.getElementById("counter");
  if(n===0){cnt.innerHTML="";return;}
  cnt.innerHTML='<span class="cc"><b>'+n+'</b> نویسه</span><span class="cc"><b>'+seg+'</b> بخش</span>';
}

let isFs=false;
function toggleFullscreen(){
  try{if(window.pywebview&&pywebview.api&&pywebview.api.toggle_fullscreen){pywebview.api.toggle_fullscreen();isFs=!isFs;return;}}catch(e){}
  if(!document.fullscreenElement){document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();isFs=true;}
  else{document.exitFullscreen&&document.exitFullscreen();isFs=false;}
}
document.addEventListener("fullscreenchange",()=>{isFs=!!document.fullscreenElement;});

function animateListSwap(){
  const box=document.getElementById("list");
  box.classList.remove("swap");void box.offsetWidth;box.classList.add("swap");
}

let foldersCache=[],tabDragEl=null;
function showAllTab(){return localStorage.getItem("mb_hideAll")!=="1";}
function enabledFolders(){return foldersCache.filter(f=>f.enabled);}

async function loadFolders(){
  try{foldersCache=await api("/api/folders");}catch(e){foldersCache=[];}
  const valid=enabledFolders().map(f=>f.id);
  if(typeof currentTab==="number"&&!valid.includes(currentTab))currentTab="all";
  if(currentTab==="all"&&!showAllTab())currentTab=valid.length?valid[0]:"blocked";
  renderTabs();
}

function tabList(){
  const list=[];
  if(showAllTab())list.push({key:"all",name:"همه"});
  enabledFolders().forEach(f=>list.push({key:f.id,name:f.name,folder:f}));
  return list;
}
function defaultTab(){const en=enabledFolders();return showAllTab()?"all":(en.length?en[0].id:"all");}
function updateBlockedBtn(){
  const b=document.getElementById("blockedBtn");
  if(b)b.classList.toggle("on",currentTab==="blocked");
}
function toggleBlockedView(){
  if(currentTab==="blocked"){selectTab(defaultTab());}
  else{
    currentTab="blocked";
    if(selMode)clearSelection();
    renderTabs();animateListSwap();convSig="";loadConvs();
  }
  updateBlockedBtn();
}

function renderTabs(){
  const bar=document.getElementById("tabs");
  bar.innerHTML="";bar.style.display="flex";
  tabList().forEach(t=>{
    const el=document.createElement("div");
    el.className="tab"+((currentTab===t.key)?" active":"");
    el.textContent=t.name;
    el.onclick=()=>selectTab(t.key);
    el.oncontextmenu=(e)=>{e.preventDefault();openTabMenu(e.clientX,e.clientY,t);};
    if(typeof t.key==="number"){
      el.dataset.fid=t.key;
      el.draggable=true;
      el.ondragstart=(ev)=>{tabDragEl=el;el.classList.add("tab-drag");ev.dataTransfer.effectAllowed="move";};
      el.ondragend=persistTabOrder;
      el.ondragover=(ev)=>{
        if(!tabDragEl||tabDragEl===el||!el.dataset.fid)return;
        ev.preventDefault();
        const r=el.getBoundingClientRect();
        const after=(ev.clientX-r.left)>r.width/2;
        bar.insertBefore(tabDragEl,after?el.nextSibling:el);
      };
    }
    bar.appendChild(el);
  });
  const mng=document.createElement("button");
  mng.className="tab-manage";mng.title="مدیریت پوشه‌ها";mng.innerHTML=SVG.plus;
  mng.onclick=()=>openManage();
  bar.appendChild(mng);
  updateBlockedBtn();
}

function persistTabOrder(){
  if(tabDragEl)tabDragEl.classList.remove("tab-drag");
  tabDragEl=null;
  const ids=[...document.getElementById("tabs").querySelectorAll(".tab[data-fid]")].map(e=>+e.dataset.fid);
  post("/api/folders/reorder",{order:ids}).then(()=>loadFolders());
}

function selectTab(key){
  if(currentTab===key)return;
  currentTab=key;
  if(selMode)clearSelection();
  renderTabs();animateListSwap();convSig="";loadConvs();
}

function openTabMenu(x,y,t){
  const items=[];
  if(typeof t.key==="number"){
    items.push({act:"edit",icon:SVG.edit,label:"ویرایش"});
    items.push({act:"toggle",icon:t.folder.enabled?SVG.block:SVG.unblock,label:t.folder.enabled?"غیرفعال کردن":"فعال کردن"});
    items.push({act:"del",icon:SVG.trash,label:"حذف پوشه",danger:true});
  }
  items.push({act:"manage",icon:SVG.folder,label:"مدیریت پوشه‌ها"});
  popMenu(x,y,items,(act)=>tabAction(act,t));
}

async function tabAction(act,t){
  if(act==="manage"){openManage();return;}
  if(act==="edit"){openManage(t.key);return;}
  if(act==="toggle"){
    await post("/api/folder/enable",{id:t.key,enabled:!t.folder.enabled});
    if(currentTab===t.key)currentTab="all";
    loadFolders();convSig="";loadConvs();
  }else if(act==="del"){
    const ok=await confirmModal("پوشه «"+t.name+"» حذف شود؟ چت‌ها حذف نمی‌شوند.","حذف پوشه","حذف");
    if(!ok)return;
    await post("/api/folder/delete",{id:t.key});
    if(currentTab===t.key)currentTab="all";
    loadFolders();convSig="";loadConvs();
  }
}

let pickContacts=[];
function pmShowAdd(on){
  document.getElementById("pmPanes").classList.toggle("show-add",on);
  if(on){document.getElementById("pm_name").value="";document.getElementById("pm_number").value="";
    setTimeout(()=>document.getElementById("pm_name").focus(),80);}
}
async function openNewMsg(){
  document.getElementById("pickSearch").value="";
  pmShowAdd(false);
  document.getElementById("newMsgModal").classList.add("show");
  renderPick("");
  const data=await api("/api/contacts");
  pickContacts=data;
  renderPick("");
  document.getElementById("pickSearch").focus();
}
function closeNewMsg(){document.getElementById("newMsgModal").classList.remove("show");pmShowAdd(false);}
async function pmSaveContact(){
  const name=document.getElementById("pm_name").value.trim();
  const number=document.getElementById("pm_number").value.trim();
  if(!number){toast("شماره لازم است");return;}
  const r=await post("/api/contact",{number:number,name:name});
  pickContacts=await api("/api/contacts");
  pmShowAdd(false);renderPick(document.getElementById("pickSearch").value);
  toast("مخاطب ذخیره شد");
}
function renderPick(q){
  const box=document.getElementById("pickList");
  box.innerHTML="";
  const ar=document.createElement("div");
  ar.className="pick-row";
  ar.innerHTML='<div class="pk-ic accent">'+SVG.personAdd+'</div>'+
    '<div class="pk-body"><div class="pk-name">افزودن مخاطب</div>'+
    '<div class="pk-sub" style="direction:rtl">نام و شماره را ذخیره کن</div></div>';
  ar.onclick=()=>pmShowAdd(true);
  box.appendChild(ar);
  const nr=document.createElement("div");
  nr.className="pick-row";
  nr.innerHTML='<div class="pk-ic accent">'+SVG.plus+'</div>'+
    '<div class="pk-body"><div class="pk-name">پیام به شماره‌ی جدید</div>'+
    '<div class="pk-sub" style="direction:rtl">یک شماره وارد کن</div></div>';
  nr.onclick=()=>{closeNewMsg();newMessage();};
  box.appendChild(nr);
  const ql=(q||"").toLowerCase();
  const list=pickContacts.filter(c=>!ql||(c.name||"").toLowerCase().includes(ql)||(c.number||"").toLowerCase().includes(ql));
  if(list.length){
    const h=document.createElement("div");h.className="sheet-sec";h.textContent="مخاطبین";box.appendChild(h);
    list.forEach(c=>{
      const row=document.createElement("div");
      row.className="pick-row";
      row.innerHTML='<div class="pk-ic" style="background:'+colorFor(c.number)+'">'+esc(initial(c.name,c.number))+'</div>'+
        '<div class="pk-body"><div class="pk-name">'+esc(c.name||c.number)+'</div>'+
        '<div class="pk-sub">'+esc(c.number)+'</div></div>';
      row.onclick=()=>{closeNewMsg();openThread(c.number);};
      box.appendChild(row);
    });
  }else if(q){
    const e=document.createElement("div");e.className="sheet-sec";e.textContent="مخاطبی یافت نشد";box.appendChild(e);
  }
}

let editingContact=null;
function openContactEdit(number,name){editingContact=number;document.getElementById("contactModalTitle").textContent="ویرایش مخاطب";
  document.getElementById("c_name").value=name||"";document.getElementById("c_number").value=number||"";
  document.getElementById("contactModal").classList.add("show");}
async function saveContact(){
  const name=document.getElementById("c_name").value.trim();
  const number=document.getElementById("c_number").value.trim();
  if(!number){toast("شماره لازم است");return;}
  const r=await post("/api/contact",{number:number,name:name});
  document.getElementById("contactModal").classList.remove("show");
  convSig="";loadConvs();
  if(active!==null&&r.number)openThread(r.number);
  toast("ذخیره شد");
}

async function openSettings(){
  const s=await api("/api/settings");
  document.getElementById("s_ip").value=s.modem_ip||"";
  document.getElementById("s_user").value=s.modem_user||"";
  document.getElementById("s_pass").value="";
  document.getElementById("s_interval").value=s.poll_interval||15;
  document.getElementById("s_keep").value=s.keep_on_device||0;
  document.getElementById("s_keepsent").value=s.keep_sent_on_device||0;
  document.getElementById("s_idle").value=(s.idle_notify_seconds!=null?s.idle_notify_seconds:30);
  document.getElementById("s_autodel").checked=!!s.auto_delete;
  document.getElementById("s_drainout").checked=!!s.drain_outbox;
  document.getElementById("s_sound").checked=s.notify_sound!==false;
  document.getElementById("s_customnotif").checked=s.notify_custom!==false;
  document.getElementById("s_notifdur").value=(s.notify_duration!=null?s.notify_duration:6);
  const _pos=s.notify_position||"top-right";
  const _rb=document.querySelector('input[name="notifpos"][value="'+_pos+'"]');
  if(_rb)_rb.checked=true;
  document.getElementById("s_showall").checked=showAllTab();
  document.getElementById("settingsModal").classList.add("show");
}
async function saveSettings(){
  const body={
    modem_ip:document.getElementById("s_ip").value.trim(),
    modem_user:document.getElementById("s_user").value.trim(),
    poll_interval:parseInt(document.getElementById("s_interval").value)||15,
    keep_on_device:parseInt(document.getElementById("s_keep").value)||0,
    keep_sent_on_device:parseInt(document.getElementById("s_keepsent").value)||0,
    idle_notify_seconds:parseInt(document.getElementById("s_idle").value)||0,
    auto_delete:document.getElementById("s_autodel").checked,
    drain_outbox:document.getElementById("s_drainout").checked,
    notify_sound:document.getElementById("s_sound").checked,
    notify_custom:document.getElementById("s_customnotif").checked,
    notify_duration:Math.min(30,Math.max(2,parseInt(document.getElementById("s_notifdur").value)||6)),
    notify_position:(document.querySelector('input[name="notifpos"]:checked')||{}).value||"top-right"
  };
  const pass=document.getElementById("s_pass").value;
  if(pass)body.modem_pass=pass;
  await post("/api/settings",body);
  document.getElementById("settingsModal").classList.remove("show");
  toast("ذخیره شد");
}

document.getElementById("themeBtn").innerHTML=SVG.moon;
document.getElementById("paletteBtn").innerHTML=SVG.palette;
document.getElementById("fsBtn").innerHTML=SVG.fs;
document.getElementById("blockedBtn").innerHTML=SVG.block;
document.getElementById("settingsBtn").innerHTML=SVG.gear;
document.getElementById("chatSearchBtn").innerHTML=SVG.search;
document.getElementById("renameBtn").innerHTML=SVG.edit;
document.getElementById("calBtn").innerHTML=SVG.calendar;
document.getElementById("calPrev").innerHTML=SVG.back;
document.getElementById("calNext").innerHTML=SVG.back;
document.getElementById("calNext").style.transform="scaleX(-1)";
document.getElementById("fab").innerHTML=SVG.compose;

document.getElementById("pmBack").innerHTML=SVG.back;

document.getElementById("sendBtn").onclick=send;
document.getElementById("fab").onclick=openNewMsg;
document.getElementById("pickSearch").oninput=(e)=>renderPick(e.target.value);
document.getElementById("newMsgModal").onclick=(e)=>{if(e.target.id==="newMsgModal")closeNewMsg();};
document.getElementById("pmBack").onclick=()=>pmShowAdd(false);
document.getElementById("pmSave").onclick=pmSaveContact;
document.getElementById("folderModal").onclick=(e)=>{if(e.target.id==="folderModal")closeFolderSheet();};
document.getElementById("s_showall").onchange=(e)=>{localStorage.setItem("mb_hideAll",e.target.checked?"0":"1");if(!e.target.checked&&currentTab==="all"){const en=enabledFolders();currentTab=en.length?en[0].id:"blocked";}renderTabs();convSig="";loadConvs();};
document.getElementById("manageModal").onclick=(e)=>{if(e.target.id==="manageModal")closeManage();};
document.getElementById("renameBtn").onclick=rename;
document.getElementById("blockedBtn").onclick=toggleBlockedView;
document.getElementById("settingsBtn").onclick=openSettings;
document.getElementById("fsBtn").onclick=toggleFullscreen;
document.getElementById("themeBtn").onclick=toggleTheme;
document.getElementById("paletteBtn").onclick=togglePalette;
document.getElementById("chatSearchBtn").onclick=toggleChatSearch;
document.getElementById("chatSearchInput").oninput=(e)=>{chatQ=e.target.value;threadSig="";if(threadData)buildThread(threadData,true);};
document.getElementById("saveSettings").onclick=saveSettings;
document.getElementById("closeSettings").onclick=()=>document.getElementById("settingsModal").classList.remove("show");
document.getElementById("saveContact").onclick=saveContact;
document.getElementById("closeContact").onclick=()=>document.getElementById("contactModal").classList.remove("show");
document.getElementById("search").oninput=onSearchInput;
document.getElementById("calBtn").onclick=toggleCal;
document.getElementById("calPop").addEventListener("click",(e)=>e.stopPropagation());
document.getElementById("calPrev").onclick=()=>calShift(-1);
document.getElementById("calNext").onclick=()=>calShift(1);
document.getElementById("calModeJ").onclick=()=>setCalMode(true);
document.getElementById("calModeG").onclick=()=>setCalMode(false);
document.getElementById("calClear").onclick=clearDateFilter;
document.getElementById("text").oninput=updateCounter;
document.getElementById("text").onkeydown=e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();send();}};
document.addEventListener("keydown",e=>{if(e.key==="F11"){e.preventDefault();toggleFullscreen();}});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  if(menuOpen){closeMenu();return;}
  if(document.getElementById("palette").classList.contains("show")){document.getElementById("palette").classList.remove("show");return;}
  const cf=document.getElementById("confirmModal");
  if(cf.classList.contains("show")){document.getElementById("confirmNo").click();return;}
  if(document.getElementById("calPop").classList.contains("show")){closeCal();return;}
  if(document.getElementById("newMsgModal").classList.contains("show")){closeNewMsg();return;}
  if(document.getElementById("folderModal").classList.contains("show")){closeFolderSheet();return;}
  if(document.getElementById("manageModal").classList.contains("show")){closeManage();return;}
  if(selMode){clearSelection();return;}
  if(document.getElementById("chatSearch").classList.contains("show")){hideChatSearch();return;}
  const sm=document.getElementById("settingsModal"),cm=document.getElementById("contactModal");
  if(sm.classList.contains("show")){sm.classList.remove("show");return;}
  if(cm.classList.contains("show")){cm.classList.remove("show");return;}
  if(currentTab==="blocked"){selectTab(defaultTab());return;}
  if(active!==null||composing){e.preventDefault();closeThread();return;}
  if(isFs){e.preventDefault();toggleFullscreen();return;}
});
document.addEventListener("click",(e)=>{
  if(menuOpen)closeMenu();
  const p=document.getElementById("palette");
  if(p.classList.contains("show"))p.classList.remove("show");
  const cp=document.getElementById("calPop");
  if(cp.classList.contains("show")&&!cp.contains(e.target)&&!document.getElementById("calBtn").contains(e.target))closeCal();
});
document.addEventListener("mouseup",()=>{selDrag=false;lastDragId=null;});
window.addEventListener("scroll",()=>{if(menuOpen)closeMenu();},true);
function bubbleAtY(y){
  const bubs=document.getElementById("thread").querySelectorAll(".bubble[data-id]");
  for(const b of bubs){const r=b.getBoundingClientRect();if(y>=r.top&&y<=r.bottom)return b;}
  return null;
}
let lastDragId=null;
(function(){
  const t=document.getElementById("thread");
  t.addEventListener("mousedown",(e)=>{
    if(selMode!=="msgs")return;
    const b=bubbleAtY(e.clientY);
    if(!b)return;
    e.preventDefault();
    selDrag=true;selDragState=!selMsgs.has(b.dataset.id);lastDragId=b.dataset.id;
    setMsgSel(b.dataset.id,b,selDragState);
  });
  t.addEventListener("mousemove",(e)=>{
    if(!selDrag||selMode!=="msgs")return;
    const b=bubbleAtY(e.clientY);
    if(!b||b.dataset.id===lastDragId)return;
    lastDragId=b.dataset.id;
    setMsgSel(b.dataset.id,b,selDragState);
  });
})();
document.getElementById("thread").addEventListener("scroll",()=>{updatePill();checkSeen();});
document.getElementById("unreadPill").onclick=()=>{const t=document.getElementById("thread");t.scrollTo({top:t.scrollHeight,behavior:"smooth"});};
window.addEventListener("resize",()=>{updatePill();checkSeen();});

let lastActivity=Date.now(),focused=true;
["mousemove","keydown","mousedown","scroll","touchstart","wheel"].forEach(ev=>
  document.addEventListener(ev,()=>{lastActivity=Date.now();},{passive:true}));
function sendPresence(){
  const num=(composing||view!=="messages")?null:active;
  post("/api/presence",{focused:focused,active:num,last_activity:lastActivity/1000}).catch(()=>{});
}
function refreshAll(){loadStatus();convSig="";loadConvs();refreshActive();loadFolders();sendPresence();}
window.openChatFromNotif=function(number){
  try{
    number=String(number||"");
    if(!number)return;
    if(typeof searchActive!=="undefined"&&searchActive){
      const sb=document.querySelector(".searchbar input");
      if(sb)sb.value="";
      exitSearch();
    }
    focused=true;lastActivity=Date.now();
    openThread(number);
  }catch(e){}
};
window.addEventListener("focus",()=>{focused=true;lastActivity=Date.now();refreshAll();});
window.addEventListener("blur",()=>{focused=false;sendPresence();});
document.addEventListener("visibilitychange",()=>{focused=!document.hidden;if(!document.hidden)refreshAll();else sendPresence();});
window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{if(!localStorage.getItem("mb_theme"))applyTheme();});

function tickLoop(){
  loadStatus();
  loadConvs();refreshActive();
  sendPresence();
  setTimeout(tickLoop,REFRESH_MS);
}
applyTheme();applyAccent();
loadStatus();loadConvs();loadFolders();sendPresence();
setTimeout(tickLoop,REFRESH_MS);
