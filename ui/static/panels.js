function animateListSwap(){
  const box=document.getElementById("list");
  box.classList.remove("swap");void box.offsetWidth;box.classList.add("swap");
}

let foldersCache=[],tabDragEl=null;
function showAllTab(){return localStorage.getItem("mb_hideAll")!=="1";}
function showBlockedTab(){return localStorage.getItem("mb_hideBlocked")!=="1";}
function enabledFolders(){return foldersCache.filter(f=>f.enabled);}

async function loadFolders(){
  try{foldersCache=await api("/api/folders");}catch(e){foldersCache=[];}
  const valid=enabledFolders().map(f=>f.id);
  if(typeof currentTab==="number"&&!valid.includes(currentTab))currentTab="all";
  if(currentTab==="all"&&!showAllTab())currentTab=valid.length?valid[0]:(showBlockedTab()?"blocked":"all");
  if(currentTab==="blocked"&&!showBlockedTab())currentTab=defaultTab();
  renderTabs();
}

function openLangMenu(e){
  e.stopPropagation();
  document.getElementById("palette").classList.remove("show");
  const cur=currentLang();
  const r=document.getElementById("langBtn").getBoundingClientRect();
  const items=[
    {act:"fa",icon:cur==="fa"?SVG.check:"",label:"فارسی",on:cur==="fa"},
    {act:"en",icon:cur==="en"?SVG.check:"",label:"English",on:cur==="en"}
  ];
  popMenu(r.left,r.bottom+6,items,(act)=>setLang(act));
}

function everyLabel(sec){
  if(sec===1)return tr("refresh.everySecond");
  if(sec===60)return tr("refresh.everyMinute");
  return tr("refresh.everySeconds",{n:sec});
}
function pollLabel(){
  return pollMode==="fixed"?everyLabel(pollInterval):tr("refresh."+pollMode);
}
function openRefreshMenu(e){
  e.stopPropagation();
  document.getElementById("palette").classList.remove("show");
  const opt=(act,label,on)=>({act:act,icon:on?SVG.check:"",label:label,on:on});
  const items=[
    {head:tr("refresh.title"),sub:tr("refresh.current",{v:pollLabel()})},
    {sep:true},
    {act:"now",icon:SVG.refresh,label:tr("refresh.now")},
    {sep:true},
    opt("manual",tr("refresh.manual"),pollMode==="manual"),
    opt("adaptive",tr("refresh.adaptive"),pollMode==="adaptive")
  ];
  POLL_CHOICES.forEach(s=>items.push(opt(String(s),everyLabel(s),pollMode==="fixed"&&pollInterval===s)));
  const r=e.currentTarget.getBoundingClientRect();
  popMenu(r.left,r.bottom+6,items,(act)=>act==="now"?refreshNow():setPolling(act));
}
async function setPolling(act){
  const fixed=act!=="manual"&&act!=="adaptive";
  const body={poll_mode:fixed?"fixed":act};
  if(fixed)body.poll_interval=+act;
  let r=null;
  try{r=await post("/api/settings",body);}catch(e){}
  if(!r||!r.ok){toast(tr("refresh.saveFailed"),"error");return;}
  await loadStatus();
  toast(tr("refresh.current",{v:pollLabel()}),"success");
}
async function refreshNow(){
  if(refreshing)return;
  refreshing=true;
  const btn=document.getElementById("refreshBtn");
  btn.disabled=true;btn.classList.add("spin");
  let r=null;
  try{r=await post("/api/refresh");}catch(e){}
  refreshing=false;
  btn.disabled=false;btn.classList.remove("spin");
  if(!r||!r.ok){toast(tr("refresh.failed"),"error");return;}
  refreshAll();
  toast(r.new?tr("refresh.found",{n:r.new}):tr("refresh.none"),r.new?"success":"info");
}

function tabList(){
  const list=[];
  if(showAllTab())list.push({key:"all",name:tr("tab.all")});
  enabledFolders().forEach(f=>list.push({key:f.id,name:f.name,folder:f}));
  if(showBlockedTab())list.push({key:"blocked",name:tr("tab.blocked")});
  return list;
}
function defaultTab(){const en=enabledFolders();return showAllTab()?"all":(en.length?en[0].id:(showBlockedTab()?"blocked":"all"));}

function tabInfo(key){
  if(key==="all")return tabCounts.all;
  if(typeof key==="number")return (tabCounts.folders||{})[String(key)];
  return null;
}
function tabKeyOf(el){const k=el.dataset.tabkey;return (k==="all"||k==="blocked")?k:+k;}
function updateActiveTab(){
  document.querySelectorAll("#tabs .tab").forEach(el=>el.classList.toggle("active",tabKeyOf(el)===currentTab));
}
function updateTabBadges(){
  document.querySelectorAll("#tabs .tab").forEach(el=>{
    const info=tabInfo(tabKeyOf(el));
    let b=el.querySelector(".tab-badge");
    if(info&&info.unread>0){
      if(!b){b=document.createElement("span");b.className="tab-badge";el.appendChild(b);}
      b.textContent=info.unread;
      b.classList.toggle("muted",!info.unmuted);
    }else if(b){b.remove();}
  });
}

function renderTabs(){
  const bar=document.getElementById("tabs");
  bar.innerHTML="";bar.style.display="flex";
  tabList().forEach(t=>{
    const el=document.createElement("div");
    el.className="tab"+((currentTab===t.key)?" active":"");
    el.dataset.tabkey=String(t.key);
    const lbl=document.createElement("span");lbl.className="tab-lbl";lbl.textContent=t.name;el.appendChild(lbl);
    const info=tabInfo(t.key);
    if(info&&info.unread>0){
      const b=document.createElement("span");
      b.className="tab-badge"+(info.unmuted?"":" muted");
      b.textContent=info.unread;
      el.appendChild(b);
    }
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
  mng.className="tab-manage";mng.title=tr("tt.manageFolders");mng.innerHTML=SVG.plus;
  mng.onclick=()=>openManage();
  bar.appendChild(mng);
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
  updateActiveTab();animateListSwap();convSig="";loadConvs();
}

function openTabMenu(x,y,t){
  const items=[];
  if(typeof t.key==="number"){
    items.push({act:"edit",icon:SVG.edit,label:tr("menu.edit")});
    items.push({act:"toggle",icon:t.folder.enabled?SVG.block:SVG.unblock,label:t.folder.enabled?tr("menu.disable"):tr("menu.enable")});
    items.push({act:"del",icon:SVG.trash,label:tr("menu.deleteFolder"),danger:true});
  }
  items.push({act:"manage",icon:SVG.folder,label:tr("menu.manageFolders")});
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
    const ok=await confirmModal(tr("confirm.deleteFolder",{name:t.name}),tr("confirm.deleteFolderTitle"),tr("btn.delete"));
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
  if(!number){toast(tr("toast.numberRequired"),"error");return;}
  const r=await post("/api/contact",{number:number,name:name});
  pickContacts=await api("/api/contacts");
  pmShowAdd(false);renderPick(document.getElementById("pickSearch").value);
  toast(tr("toast.contactSaved"),"success");
}
function pickContactsFile(){
  const inp=document.createElement("input");inp.type="file";inp.accept=".csv,.vcf";
  inp.onchange=()=>{
    const f=inp.files&&inp.files[0];if(!f)return;
    const rd=new FileReader();
    rd.onerror=()=>toast(tr("import.failed"),"error");
    rd.onload=()=>importContacts(rd.result).catch(()=>toast(tr("import.failed"),"error"));
    rd.readAsDataURL(f);
  };
  inp.click();
}
async function importContacts(dataurl){
  const plan=await post("/api/contacts/import",{dataurl:dataurl,dry_run:true});
  if(!plan.ok){toast(tr("import.badFile"),"error");return;}
  const lines=[tr("import.added",{n:plan.added})];
  if(plan.existing)lines.push(tr("import.existing",{n:plan.existing}));
  if(plan.different_name)lines.push(tr("import.differentName",{n:plan.different_name}));
  if(plan.skipped)lines.push(tr("import.skipped",{n:plan.skipped}));
  if(!plan.added){toast(tr("import.nothing"),"info");return;}
  if(!await confirmModal(lines.join("\n"),tr("import.title"),tr("btn.add"),true))return;
  const r=await post("/api/contacts/import",{dataurl:dataurl});
  if(!r.ok){toast(tr("import.failed"),"error");return;}
  pickContacts=await api("/api/contacts");
  renderPick(document.getElementById("pickSearch").value);
  convSig="";loadConvs();
  toast(tr("import.done",{n:r.added}),"success");
}
function renderPick(q){
  const box=document.getElementById("pickList");
  box.innerHTML="";
  const ar=document.createElement("div");
  ar.className="pick-row";
  ar.innerHTML='<div class="pk-ic accent">'+SVG.personAdd+'</div>'+
    '<div class="pk-body"><div class="pk-name">'+esc(tr("pick.addContact"))+'</div>'+
    '<div class="pk-sub desc">'+esc(tr("pick.addContactSub"))+'</div></div>';
  ar.onclick=()=>pmShowAdd(true);
  box.appendChild(ar);
  const ir=document.createElement("div");
  ir.className="pick-row";
  ir.innerHTML='<div class="pk-ic accent">'+SVG.download+'</div>'+
    '<div class="pk-body"><div class="pk-name">'+esc(tr("import.title"))+'</div>'+
    '<div class="pk-sub desc">'+esc(tr("import.sub"))+'</div></div>';
  ir.onclick=pickContactsFile;
  box.appendChild(ir);
  const nr=document.createElement("div");
  nr.className="pick-row";
  nr.innerHTML='<div class="pk-ic accent">'+SVG.plus+'</div>'+
    '<div class="pk-body"><div class="pk-name">'+esc(tr("pick.newNumber"))+'</div>'+
    '<div class="pk-sub desc">'+esc(tr("pick.newNumberSub"))+'</div></div>';
  nr.onclick=()=>{closeNewMsg();newMessage();};
  box.appendChild(nr);
  const ql=(q||"").toLowerCase();
  const list=pickContacts.filter(c=>!ql||(c.name||"").toLowerCase().includes(ql)||(c.number||"").toLowerCase().includes(ql));
  if(list.length){
    const h=document.createElement("div");h.className="sheet-sec";h.textContent=tr("pick.contacts");box.appendChild(h);
    list.forEach(c=>{
      const row=document.createElement("div");
      row.className="pick-row";
      row.innerHTML=avatarHtml("pk-ic",c.number,c.name,c.avatar)+
        '<div class="pk-body"><div class="pk-name">'+esc(c.name||c.number)+'</div>'+
        '<div class="pk-sub">'+esc(c.number)+'</div></div>'+
        '<button class="pk-act pk-edit" title="'+esc(tr("tt.edit"))+'">'+SVG.edit+'</button>'+
        '<button class="pk-act pk-del" title="'+esc(tr("tt.delete"))+'">'+SVG.trash+'</button>';
      row.onclick=()=>{closeNewMsg();openThread(c.number);};
      row.querySelector(".pk-edit").onclick=(e)=>{e.stopPropagation();closeNewMsg();openContactEdit(c.number,c.name,c.avatar);};
      row.querySelector(".pk-del").onclick=async(e)=>{
        e.stopPropagation();
        const ok=await confirmModal(tr("confirm.deleteContact",{name:c.name||c.number}),tr("contact.delete"),tr("btn.delete"));
        if(!ok)return;
        await post("/api/contact/delete",{number:c.number,name:c.name||""});
        pickContacts=await api("/api/contacts");
        renderPick(document.getElementById("pickSearch").value);
        convSig="";loadConvs();
        toast(tr("toast.contactDeleted"),"success");
      };
      box.appendChild(row);
    });
  }else if(q){
    const e=document.createElement("div");e.className="sheet-sec";e.textContent=tr("pick.noContact");box.appendChild(e);
  }
}

let editingContact=null;
function openContactEdit(number,name,avatar){editingContact=number;document.getElementById("contactModalTitle").textContent=tr("contact.editTitle");
  document.getElementById("c_name").value=name||"";document.getElementById("c_number").value=number||"";
  document.getElementById("contactModal").classList.add("show");
  buildAvatarEditor(number,avatar||null);}
async function saveContact(){
  const name=document.getElementById("c_name").value.trim();
  const number=document.getElementById("c_number").value.trim();
  if(!number){toast(tr("toast.numberRequired"),"error");return;}
  const r=await post("/api/contact",{number:number,name:name});
  if(typeof avForSave==="function"&&avDraft){avNumber=number;await post("/api/contact/avatar",{number:number,avatar:avForSave()});}
  document.getElementById("contactModal").classList.remove("show");
  convSig="";loadConvs();
  if(active!==null&&r.number)openThread(r.number);
  toast(tr("toast.saved"),"success");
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
  document.getElementById("s_showblocked").checked=showBlockedTab();
  const _lb=document.querySelector('input[name="lang"][value="'+currentLang()+'"]');
  if(_lb)_lb.checked=true;
  document.getElementById("settingsModal").classList.add("show");
  const _b=document.querySelector("#settingsModal .modal-body");
  if(_b)_b.scrollTop=0;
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
  toast(tr("toast.saved"),"success");
}

