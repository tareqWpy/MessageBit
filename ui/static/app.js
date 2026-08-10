const TOKEN=window.MB.token;
const APP_NAME=window.MB.appName;
let active=null,composing=false,view="messages";
let convSig="",threadSig="",threadNum=null,threadData=null;
let ATTENDING=true,menuOpen=false,REFRESH_MS=4000;
let hasUnread=false,unreadCount=0;
let selMode=null;
let selChats=new Set(),selMsgs=new Set();
let lastConvs=[],convByNum={};
let dragEl=null,dragging=false;
let selDrag=false,selDragState=true;
let blockedView=false,chatQ="";

const SVG={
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
function applyTheme(){
  const t=effTheme();
  document.documentElement.setAttribute("data-theme",t);
  document.getElementById("themeBtn").innerHTML=t==="dark"?SVG.sun:SVG.moon;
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
  if(c.pinned&&!c.blocked&&selMode!=="chats"&&!blockedView){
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
  const blocked=listData.filter(c=>c.blocked);
  const normal=listData.filter(c=>!c.blocked);
  if(blockedView){
    if(!blocked.length){blockedView=false;buildConvRows(box,listData);return;}
    const h=document.createElement("div");
    h.className="sec-header";
    h.innerHTML='<button class="back-btn" id="backBlocked">'+SVG.back+'</button><span>مسدودشده‌ها</span><span class="ln"></span>';
    box.appendChild(h);
    h.querySelector("#backBlocked").onclick=()=>setBlockedView(false);
    blocked.forEach(c=>convRow(box,c));
    return;
  }
  if(!normal.length&&!blocked.length){box.innerHTML='<div class="empty-list">هیچ پیامی نیست</div>';return;}
  normal.forEach(c=>convRow(box,c));
  if(blocked.length){
    const e=document.createElement("div");
    e.className="blocked-entry";
    e.innerHTML='<div class="be-ic">'+SVG.block+'</div><div class="be-t">مسدودشده‌ها</div>'+
      '<div class="be-count">'+blocked.length+'</div>';
    e.onclick=()=>setBlockedView(true);
    box.appendChild(e);
  }
}

function setBlockedView(v){
  blockedView=v;
  if(selMode)clearSelection();
  convSig="";loadConvs();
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
  if(view!=="messages"||dragging)return;
  const q=document.getElementById("search").value;
  const listData=await api("/api/conversations?q="+encodeURIComponent(q));
  const sig=JSON.stringify(listData)+"|"+active+"|"+selMode+"|"+blockedView+"|"+[...selChats].join(",");
  if(sig===convSig)return;
  convSig=sig;
  lastConvs=listData;convByNum={};listData.forEach(c=>convByNum[c.number]=c);
  const box=document.getElementById("list");
  flip(box,()=>buildConvRows(box,listData));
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
  const items=[
    {act:"select",icon:SVG.select,label:"انتخاب کردن"},
    {act:"pin",icon:SVG.pin,label:c.pinned?"برداشتن سنجاق":"سنجاق کردن"},
    {act:"mute",icon:c.muted?SVG.bell:SVG.mute,label:c.muted?"باصدا کردن":"بی‌صدا کردن"},
    {act:"block",icon:c.blocked?SVG.unblock:SVG.block,label:c.blocked?"رفع مسدودی":"مسدود کردن"},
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
  else if(act==="del"){deleteConv(c.number);}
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
  if(view==="messages")loadConvs();
}

async function loadContacts(){
  if(view!=="contacts")return;
  const data=await api("/api/contacts");
  const box=document.getElementById("list");
  box.classList.remove("selecting");
  box.innerHTML="";
  if(!data.length){box.innerHTML='<div class="empty-list">مخاطبی ثبت نشده</div>';return;}
  data.forEach(c=>{
    const div=document.createElement("div");
    div.className="row-item";
    div.innerHTML=
      '<div class="avatar" style="background:'+colorFor(c.number)+'">'+esc(initial(c.name,c.number))+"</div>"+
      '<div class="item-body"><div class="item-name">'+esc(c.name||c.number)+'</div>'+
      '<div class="item-last" style="direction:ltr;text-align:right">'+esc(c.number)+'</div></div>';
    const del=document.createElement("button");
    del.className="contact-del";del.textContent="🗑";
    del.onclick=async(e)=>{e.stopPropagation();await post("/api/contact/delete",{number:c.number,name:""});loadContacts();};
    div.appendChild(del);
    div.onclick=()=>openContactEdit(c.number,c.name);
    box.appendChild(div);
  });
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
  threadSig=sig;threadNum=data.number;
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
    const b=document.createElement("div");
    b.className="bubble "+(m.direction==="in"?"in":"out");
    if(m.id)b.dataset.id=m.id;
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
  applyMsgSelection();
  if(filtering){t.scrollTop=0;}
  else if(force){
    if(hasUnread&&sepEl)t.scrollTop=Math.max(0,sepEl.offsetTop-t.clientHeight);
    else t.scrollTop=t.scrollHeight;
  }else{
    if(atBottom&&activelyViewing())t.scrollTop=t.scrollHeight;
    else t.scrollTop=prevTop;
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
  composing=false;active=number;convSig="";
  document.getElementById("composeNum").style.display="none";
  document.getElementById("empty").style.display="none";
  document.getElementById("chatHead").style.display="flex";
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

async function exportData(){
  try{
    const res=await fetch("/api/export",{headers:{"X-Auth-Token":TOKEN}});
    const blob=await res.blob();const url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download="sms-export.json";a.click();URL.revokeObjectURL(url);
  }catch(e){toast("خروجی ناموفق");}
}

let isFs=false;
function toggleFullscreen(){
  try{if(window.pywebview&&pywebview.api&&pywebview.api.toggle_fullscreen){pywebview.api.toggle_fullscreen();isFs=!isFs;return;}}catch(e){}
  if(!document.fullscreenElement){document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();isFs=true;}
  else{document.exitFullscreen&&document.exitFullscreen();isFs=false;}
}
document.addEventListener("fullscreenchange",()=>{isFs=!!document.fullscreenElement;});

function setView(v){
  view=v;convSig="";
  if(selMode)clearSelection();
  blockedView=false;
  document.getElementById("tabMessages").classList.toggle("active",v==="messages");
  document.getElementById("tabContacts").classList.toggle("active",v==="contacts");
  document.getElementById("searchWrap").style.display=v==="messages"?"block":"none";
  document.getElementById("footBtn").textContent=v==="messages"?"پیام جدید":"مخاطب جدید";
  if(v==="messages")loadConvs();else loadContacts();
}

let editingContact=null;
function openContactAdd(){editingContact=null;document.getElementById("contactModalTitle").textContent="مخاطب جدید";
  document.getElementById("c_name").value="";document.getElementById("c_number").value="";
  document.getElementById("contactModal").classList.add("show");document.getElementById("c_name").focus();}
function openContactEdit(number,name){editingContact=number;document.getElementById("contactModalTitle").textContent="ویرایش مخاطب";
  document.getElementById("c_name").value=name||"";document.getElementById("c_number").value=number||"";
  document.getElementById("contactModal").classList.add("show");}
async function saveContact(){
  const name=document.getElementById("c_name").value.trim();
  const number=document.getElementById("c_number").value.trim();
  if(!number){toast("شماره لازم است");return;}
  const r=await post("/api/contact",{number:number,name:name});
  document.getElementById("contactModal").classList.remove("show");
  convSig="";
  if(view==="contacts")loadContacts();else{loadConvs();if(active!==null&&r.number)openThread(r.number);}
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
  document.getElementById("restartNote").textContent="";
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
    notify_sound:document.getElementById("s_sound").checked
  };
  const pass=document.getElementById("s_pass").value;
  if(pass)body.modem_pass=pass;
  const r=await post("/api/settings",body);
  if(r.restart_required)document.getElementById("restartNote").textContent="تغییر IP/رمز پس از بستن و باز کردن برنامه اعمال می‌شود.";
  else document.getElementById("settingsModal").classList.remove("show");
  toast("ذخیره شد");
}

document.getElementById("themeBtn").innerHTML=SVG.moon;
document.getElementById("paletteBtn").innerHTML=SVG.palette;
document.getElementById("fsBtn").innerHTML=SVG.fs;
document.getElementById("exportBtn").innerHTML=SVG.download;
document.getElementById("settingsBtn").innerHTML=SVG.gear;
document.getElementById("chatSearchBtn").innerHTML=SVG.search;
document.getElementById("renameBtn").innerHTML=SVG.edit;

document.getElementById("sendBtn").onclick=send;
document.getElementById("footBtn").onclick=()=>{if(view==="messages")newMessage();else openContactAdd();};
document.getElementById("renameBtn").onclick=rename;
document.getElementById("exportBtn").onclick=exportData;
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
document.getElementById("tabMessages").onclick=()=>setView("messages");
document.getElementById("tabContacts").onclick=()=>setView("contacts");
document.getElementById("search").oninput=()=>{convSig="";loadConvs();};
document.getElementById("text").oninput=updateCounter;
document.getElementById("text").onkeydown=e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();send();}};
document.addEventListener("keydown",e=>{if(e.key==="F11"){e.preventDefault();toggleFullscreen();}});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  if(menuOpen){closeMenu();return;}
  if(document.getElementById("palette").classList.contains("show")){document.getElementById("palette").classList.remove("show");return;}
  const cf=document.getElementById("confirmModal");
  if(cf.classList.contains("show")){document.getElementById("confirmNo").click();return;}
  if(selMode){clearSelection();return;}
  if(document.getElementById("chatSearch").classList.contains("show")){hideChatSearch();return;}
  const sm=document.getElementById("settingsModal"),cm=document.getElementById("contactModal");
  if(sm.classList.contains("show")){sm.classList.remove("show");return;}
  if(cm.classList.contains("show")){cm.classList.remove("show");return;}
  if(blockedView){setBlockedView(false);return;}
  if(active!==null||composing){e.preventDefault();closeThread();return;}
  if(isFs){e.preventDefault();toggleFullscreen();return;}
});
document.addEventListener("click",()=>{
  if(menuOpen)closeMenu();
  const p=document.getElementById("palette");
  if(p.classList.contains("show"))p.classList.remove("show");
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
function refreshAll(){loadStatus();if(view==="messages"){convSig="";loadConvs();refreshActive();}else loadContacts();sendPresence();}
window.addEventListener("focus",()=>{focused=true;lastActivity=Date.now();refreshAll();});
window.addEventListener("blur",()=>{focused=false;sendPresence();});
document.addEventListener("visibilitychange",()=>{focused=!document.hidden;if(!document.hidden)refreshAll();else sendPresence();});
window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{if(!localStorage.getItem("mb_theme"))applyTheme();});

function tickLoop(){
  loadStatus();
  if(view==="messages"){loadConvs();refreshActive();}
  sendPresence();
  setTimeout(tickLoop,REFRESH_MS);
}
applyTheme();applyAccent();
loadStatus();loadConvs();sendPresence();
setTimeout(tickLoop,REFRESH_MS);
