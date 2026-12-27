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
    {act:"select",icon:SVG.select,label:tr("menu.select")},
    {act:"block",icon:SVG.unblock,label:tr("menu.unblock")},
    {act:"del",icon:SVG.trash,label:tr("menu.deleteConv"),danger:true}
  ]:[
    {act:"select",icon:SVG.select,label:tr("menu.select")},
    {act:"pin",icon:SVG.pin,label:c.pinned?tr("menu.unpin"):tr("menu.pin")},
    {act:"mute",icon:c.muted?SVG.bell:SVG.mute,label:c.muted?tr("menu.unmute"):tr("menu.mute")},
    {act:"folder",icon:SVG.folder,label:tr("menu.addToFolder")},
    {act:"block",icon:SVG.block,label:tr("menu.block")},
    {act:"del",icon:SVG.trash,label:tr("menu.deleteConv"),danger:true}
  ];
  popMenu(x,y,items,(act)=>rowAction(act,c));
}

function popMenu(x,y,items,onSel){
  const m=document.getElementById("ctxMenu");
  m.innerHTML=items.map(it=>
    it.sep?'<div class="ctx-sep"></div>':
    it.head?'<div class="ctx-head">'+it.head+(it.sub?'<div>'+it.sub+'</div>':"")+'</div>':
    '<div class="ctx-item'+(it.danger?" danger":"")+(it.on?" on":"")+'" data-act="'+it.act+'">'+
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
  else if(act==="mute"){await post("/api/conversation/mute",{number:c.number,muted:!c.muted});toast(c.muted?tr("toast.unmuted"):tr("toast.muted"));convSig="";loadConvs();}
  else if(act==="block"){await post("/api/conversation/block",{number:c.number,blocked:!c.blocked});toast(c.blocked?tr("toast.unblocked"):tr("toast.blocked"));if(!c.blocked&&active===c.number)closeThread();convSig="";loadConvs();}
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
      '<div class="pk-sub desc">'+esc(tr("folder.convCount",{n:f.count}))+'</div></div>'+
      '<button class="row-pencil" title="'+esc(tr("tt.edit"))+'">'+SVG.edit+'</button>'+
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
      '<div class="pk-body"><input class="fold-input" id="newFolderInput" placeholder="'+esc(tr("ph.folderName"))+'"></div>'+
      '<button class="fold-ok" id="newFolderOk">'+esc(tr("btn.submit"))+'</button>';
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
      '<div class="pk-body"><div class="pk-name">'+esc(tr("folder.new"))+'</div></div>';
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
  cr.innerHTML='<input class="fold-input" id="mgNew" placeholder="'+esc(tr("ph.newFolderName"))+'"><button class="fold-ok" id="mgAdd">'+esc(tr("btn.add"))+'</button>';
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
        '<button class="fold-ok mg-save">'+esc(tr("btn.submit"))+'</button>';
    }else{
      row.innerHTML='<span class="mg-handle" title="'+esc(tr("tt.move"))+'">'+SVG.drag+'</span>'+
        '<div class="mg-name">'+esc(f.name)+'</div>'+
        '<span class="mg-count">'+f.count+'</span>'+
        '<button class="mg-btn mg-pencil" title="'+esc(tr("tt.edit"))+'">'+SVG.edit+'</button>'+
        '<label class="switch mg-switch"><input type="checkbox" '+(f.enabled?"checked":"")+'><span class="slider"></span></label>'+
        '<button class="mg-btn mg-del" title="'+esc(tr("tt.delete"))+'">'+SVG.trash+'</button>';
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
        const ok=await confirmModal(tr("confirm.deleteFolder",{name:f.name}),tr("confirm.deleteFolderTitle"),tr("btn.delete"));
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
    bulk.className="mg-bulk";bulk.textContent=tr("folder.deleteAll");
    bulk.onclick=async()=>{
      const ok=await confirmModal(tr("confirm.deleteAllFolders",{n:folders.length}),tr("confirm.deleteAllFoldersTitle"),tr("btn.deleteAll"));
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

