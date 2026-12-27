function api(path,opts){
  opts=opts||{};
  opts.headers=Object.assign({"X-Auth-Token":TOKEN},opts.headers||{});
  return fetch(path,opts).then(r=>r.json());
}
function post(path,body){
  return api(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body||{})});
}
function esc(s){const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML;}
function toast(m,type){const t=document.getElementById("toast");t.textContent=m;t.classList.remove("info","success","error","warn");if(type)t.classList.add(type);t.classList.add("show");clearTimeout(t._tm);t._tm=setTimeout(()=>t.classList.remove("show"),2800);}
async function copyText(text){
  try{await navigator.clipboard.writeText(text);}
  catch(e){
    const ta=document.createElement("textarea");
    ta.value=text;ta.style.position="fixed";ta.style.opacity="0";
    document.body.appendChild(ta);ta.select();
    const ok=document.execCommand("copy");
    ta.remove();
    if(!ok){toast(tr("toast.copyFailed"),"error");return;}
  }
  toast(tr("toast.copied"),"success");
}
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
function label(c){return c.name||c.number||tr("label.unknown");}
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
  if(typeof closeMenu==="function")closeMenu();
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

function confirmModal(message,title,yesLabel,harmless){
  return new Promise(resolve=>{
    const bg=document.getElementById("confirmModal");
    document.getElementById("confirmTitle").textContent=title||tr("confirm.title");
    document.getElementById("confirmMsg").textContent=message;
    document.getElementById("confirmYes").textContent=yesLabel||tr("btn.confirm");
    document.getElementById("confirmYes").classList.toggle("danger",!harmless);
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
    if(s.poll_mode)pollMode=s.poll_mode;
    if(typeof s.poll_interval==="number")pollInterval=s.poll_interval;
    if(typeof s.poll_interval==="number")REFRESH_MS=Math.max(1000,Math.min(4000,s.poll_interval*1000));
    if(s.tab_counts){tabCounts=s.tab_counts;if(typeof updateTabBadges==="function")updateTabBadges();}
    document.title=(s.unread>0?"("+s.unread+") ":"")+APP_NAME;
  }catch(e){}
}

