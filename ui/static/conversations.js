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
  const badge=(c.unread>0&&!c.blocked)?'<span class="badge'+(c.muted?" muted":"")+'">'+c.unread+"</span>":"";
  const st=c.last_direction==="out"?tick(c.last_status):"";
  const pin=c.pinned?'<span class="ico pin" title="'+esc(tr("tt.pinned"))+'">📌</span>':"";
  const mute=c.muted?'<span class="ico" title="'+esc(tr("tt.muted"))+'">🔇</span>':"";
  const blk=c.blocked?'<span class="ico" title="'+esc(tr("tt.blockedIcon"))+'">🚫</span>':"";
  div.innerHTML=
    chatCheck()+
    '<div class="avatar" style="background:'+colorFor(c.number||lb)+'">'+esc(initial(c.name,c.number))+"</div>"+
    '<div class="item-body"><div class="item-top"><span class="item-name">'+esc(lb)+'</span>'+
    '<span class="row-icons">'+pin+'<span class="item-time">'+esc(c.ts||"")+'</span></span></div>'+
    '<div class="item-bot"><span class="item-last">'+st+esc(c.last)+'</span>'+
    '<span class="row-icons">'+blk+mute+badge+'</span></div></div>'+
    '<span class="drag-handle" title="'+esc(tr("tt.move"))+'">⠿</span>';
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
    box.innerHTML='<div class="empty-list">'+(currentTab==="blocked"?tr("list.noBlocked"):tr("list.noMessages"))+'</div>';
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
    box.appendChild(secHeaderEl(tr("sec.chats")));
    searchConvs.forEach(c=>convRow(box,c));
  }
  box.appendChild(secHeaderEl(tr("sec.messages")));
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
  const nm=r.name||r.number||tr("label.unknown");
  const div=document.createElement("div");
  div.className="msg-result res-fresh";
  const blk=r.blocked?'<span class="mr-blk" title="'+esc(tr("tt.blockedIcon"))+'">🚫</span> ':"";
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
  if(searchLoading)s.textContent=msgResults.length?tr("search.loading"):"";
  else if(!msgResults.length&&searchDone)s.textContent=tr("search.noResults");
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

