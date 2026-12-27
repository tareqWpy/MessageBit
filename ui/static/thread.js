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
      '<button class="isl-btn danger" id="islDel">'+tr("btn.delete")+'</button>'+
      '<span class="isl-count">'+tr("isl.selected",{n:n})+'</span>'+
      '<button class="isl-btn" id="islCancel">'+tr("btn.cancel")+'</button>';
    inner.querySelector("#islDel").onclick=(e)=>{e.stopPropagation();bulkDeleteMsgs();};
  }else{
    const sel=[...selChats].map(x=>convByNum[x]).filter(Boolean);
    const allBlocked=sel.length>0&&sel.every(c=>c.blocked);
    const allMuted=sel.length>0&&sel.every(c=>c.muted);
    inner.innerHTML=
      '<button class="isl-btn danger" id="islDel">'+tr("btn.delete")+'</button>'+
      '<button class="isl-btn" id="islMute">'+(allMuted?tr("isl.unmute"):tr("isl.mute"))+'</button>'+
      '<button class="isl-btn" id="islBlock">'+(allBlocked?tr("isl.unblock"):tr("isl.block"))+'</button>'+
      '<span class="isl-count">'+n+'</span>'+
      '<button class="isl-btn" id="islCancel">'+tr("btn.cancel")+'</button>';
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
    const ok=await confirmModal(tr("confirm.deleteConvs",{n:nums.length}),tr("confirm.deleteConvTitle"),tr("btn.delete"));
    if(!ok)return;
    const box=document.getElementById("list");
    box.querySelectorAll(".row-item").forEach(el=>{if(nums.includes(el.dataset.num))el.classList.add("removing");});
    await new Promise(r=>setTimeout(r,260));
    await post("/api/conversations/action",{numbers:nums,action:"delete"});
    if(nums.includes(active))closeThread();
    toast(tr("toast.convsDeleted",{n:nums.length}),"success");
  }else if(act==="block"){
    await post("/api/conversations/action",{numbers:nums,action:allBlocked?"unblock":"block"});
    if(!allBlocked&&nums.includes(active))closeThread();
    toast(allBlocked?tr("toast.unblocked"):tr("toast.blocked"));
  }else if(act==="mute"){
    await post("/api/conversations/action",{numbers:nums,action:allMuted?"unmute":"mute"});
    toast(allMuted?tr("toast.unmuted"):tr("toast.muted"));
  }
  clearSelection();convSig="";loadConvs();
}

async function bulkDeleteMsgs(){
  const ids=[...selMsgs];
  if(!ids.length)return;
  const ok=await confirmModal(tr("confirm.deleteMsgs",{n:ids.length}),tr("confirm.deleteMsgTitle"),tr("btn.delete"));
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
  const ok=await confirmModal(tr("confirm.deleteConv"),tr("confirm.deleteConvTitle"),tr("btn.delete"));
  if(!ok)return;
  const box=document.getElementById("list");
  let row=null;box.querySelectorAll(".row-item").forEach(el=>{if(el.dataset.num===number)row=el;});
  const finish=async()=>{
    await post("/api/conversation/delete",{number:number});
    if(active===number)closeThread();
    convSig="";loadConvs();toast(tr("toast.convDeleted"),"success");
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

// The thread is rebuilt when a message arrives or is marked read, so the text
// the user selected is remembered as (message id, offset) and selected again.
let textDragging=false;
function saveTextSelection(t){
  const sel=window.getSelection();
  if(!sel.rangeCount||sel.isCollapsed)return null;
  const range=sel.getRangeAt(0);
  const els=[...t.querySelectorAll(".bubble[data-id] .bub-text")].filter(el=>range.intersectsNode(el));
  if(!els.length)return null;
  const point=(el,node,offset,outside)=>{
    if(!el.contains(node))return {id:el.parentNode.dataset.id,at:outside};
    const r=document.createRange();r.selectNodeContents(el);r.setEnd(node,offset);
    return {id:el.parentNode.dataset.id,at:r.toString().length};
  };
  const last=els[els.length-1];
  return {
    start:point(els[0],range.startContainer,range.startOffset,0),
    end:point(last,range.endContainer,range.endOffset,last.textContent.length)
  };
}
function restoreTextSelection(t,saved){
  const locate=(p)=>{
    const b=[...t.querySelectorAll(".bubble[data-id]")].find(el=>el.dataset.id===p.id);
    if(!b)return null;
    const walker=document.createTreeWalker(b.querySelector(".bub-text"),NodeFilter.SHOW_TEXT);
    let left=p.at,node;
    while((node=walker.nextNode())){
      if(left<=node.length)return [node,left];
      left-=node.length;
    }
    return null;
  };
  const a=locate(saved.start),b=locate(saved.end);
  if(a&&b)window.getSelection().setBaseAndExtent(a[0],a[1],b[0],b[1]);
}

function buildThread(data,force){
  if(textDragging&&!force)return;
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
  applyAvatarEl(document.getElementById("headAvatar"),data.number,data.name,data.avatar);
  document.getElementById("headName").textContent=data.name||data.number||tr("label.unknown");
  document.getElementById("headNum").textContent=data.number||"";
  const selected=chatChanged?null:saveTextSelection(t);
  t.innerHTML="";
  if(filtering&&!msgs.length){
    const e=document.createElement("div");e.className="date-sep";e.textContent=tr("thread.noResults");t.appendChild(e);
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
    b.innerHTML='<div class="bub-text">'+hlText(m.content)+'</div><div class="meta">'+esc(time)+mark+'</div><span class="bub-check">✓</span>';
    if(m.id){
      b.oncontextmenu=(e)=>{e.preventDefault();openMsgMenu(e.clientX,e.clientY,m,b);};
    }
    t.appendChild(b);
  });
  if(sepEl)sepEl.textContent=tr("thread.unread",{n:unreadCount});
  hasUnread=!filtering&&unreadCount>0;
  prevThreadIds=new Set(data.messages.map(m=>m.id).filter(Boolean));
  observeUnread(t);
  applyMsgSelection();
  if(selected)restoreTextSelection(t,selected);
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

function openMsgMenu(x,y,m,el){
  const id=m.id;
  const sel=window.getSelection();
  const selected=sel.rangeCount&&sel.getRangeAt(0).intersectsNode(el.querySelector(".bub-text"))?sel.toString().trim():"";
  const items=[
    {act:"copy",icon:SVG.copy,label:selected?tr("menu.copySelection"):tr("menu.copy")},
    {act:"select",icon:SVG.select,label:tr("menu.selectShort")},
    {act:"del",icon:SVG.trash,label:tr("menu.delete"),danger:true}
  ];
  popMenu(x,y,items,(act)=>{
    if(act==="copy")copyText(selected||m.content||"");
    else if(act==="select"){sel.removeAllRanges();enterMsgSelect(id);}
    else deleteMessage(id,el);
  });
}

function updatePill(){
  const p=document.getElementById("unreadPill");
  const t=document.getElementById("thread");
  const atBottom=t.scrollTop+t.clientHeight>=t.scrollHeight-4;
  if(hasUnread&&!atBottom){p.textContent=tr("thread.unreadDown",{n:unreadCount});p.classList.add("show");}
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
  if(sep)sep.textContent=tr("thread.unread",{n:unreadCount});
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
  const ok=await confirmModal(tr("confirm.deleteMsg"),tr("confirm.deleteMsgTitle"),tr("btn.delete"));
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
  if(!number){toast(tr("toast.enterRecipient"),"error");return;}
  const btn=document.getElementById("sendBtn");btn.disabled=true;
  try{
    const r=await post("/api/send",{number:number,text:text});
    if(r.ok){document.getElementById("text").value="";updateCounter();composing=false;convSig="";openThread(r.number||number);}
    else toast(tr("toast.sendFailed")+(r.error?": "+r.error:""),"error");
  }catch(e){toast(tr("toast.sendError"),"error");}
  btn.disabled=false;
}

function rename(){if(active!==null)openContactEdit(active,document.getElementById("headName").textContent,threadData?threadData.avatar:null);}

function updateCounter(){
  const el=document.getElementById("text");const n=el.value.length;
  el.style.height="46px";
  const h=Math.min(el.scrollHeight,150);
  el.style.height=h+"px";
  el.style.overflowY=el.scrollHeight>150?"auto":"hidden";
  const seg=n===0?0:(n<=70?1:Math.ceil(n/67));
  const cnt=document.getElementById("counter");
  if(n===0){cnt.innerHTML="";return;}
  cnt.innerHTML='<span class="cc"><b>'+n+'</b> '+tr("counter.chars")+'</span><span class="cc"><b>'+seg+'</b> '+tr("counter.parts")+'</span>';
}

let isFs=false;
function toggleFullscreen(){
  try{if(window.pywebview&&pywebview.api&&pywebview.api.toggle_fullscreen){pywebview.api.toggle_fullscreen();isFs=!isFs;return;}}catch(e){}
  if(!document.fullscreenElement){document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();isFs=true;}
  else{document.exitFullscreen&&document.exitFullscreen();isFs=false;}
}
document.addEventListener("fullscreenchange",()=>{isFs=!!document.fullscreenElement;});

