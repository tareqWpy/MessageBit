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

