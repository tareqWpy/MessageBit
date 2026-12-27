applyStaticI18n();
document.getElementById("themeBtn").innerHTML=SVG.moon;
document.getElementById("paletteBtn").innerHTML=SVG.palette;
document.getElementById("fsBtn").innerHTML=SVG.fs;
document.getElementById("langBtn").innerHTML=SVG.globe;
document.getElementById("settingsBtn").innerHTML=SVG.gear;
document.getElementById("chatSearchBtn").innerHTML=SVG.search;
document.getElementById("renameBtn").innerHTML=SVG.edit;
document.getElementById("calBtn").innerHTML=SVG.calendar;
document.getElementById("refreshBtn").innerHTML=SVG.refresh;
document.getElementById("refreshMenuBtn").innerHTML=SVG.chevron;
document.getElementById("calPrev").innerHTML=SVG.back;
document.getElementById("calNext").innerHTML=SVG.back;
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
document.getElementById("s_showblocked").onchange=(e)=>{localStorage.setItem("mb_hideBlocked",e.target.checked?"0":"1");if(!e.target.checked&&currentTab==="blocked")currentTab=defaultTab();renderTabs();convSig="";loadConvs();};
document.getElementById("manageModal").onclick=(e)=>{if(e.target.id==="manageModal")closeManage();};
document.getElementById("renameBtn").onclick=rename;
document.getElementById("langBtn").onclick=openLangMenu;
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
document.getElementById("bgChoose").onclick=pickBackground;
document.getElementById("bgRemove").onclick=removeBackground;
document.querySelectorAll(".modal-x").forEach(b=>b.onclick=()=>{const m=b.closest(".modal-bg");if(!m)return;m.classList.remove("show");if(m.id==="cropModal"&&typeof closeCropper==="function")closeCropper();});
document.getElementById("c_name").addEventListener("input",()=>{if(avDraft)avPreviewRefresh();});
initCropperEvents();
document.getElementById("search").oninput=onSearchInput;
document.getElementById("refreshBtn").onclick=refreshNow;
document.getElementById("refreshMenuBtn").onclick=openRefreshMenu;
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
document.addEventListener("mouseup",()=>{textDragging=false;selDrag=false;lastDragId=null;});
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
    if(selMode!=="msgs"){textDragging=e.button===0;return;}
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
document.querySelectorAll('input[name="lang"]').forEach(r=>r.onchange=(e)=>{if(e.target.checked)setLang(e.target.value);});
function onLangChange(){
  applyStaticI18n();
  renderTabs();
  convSig="";loadConvs();
  if(searchActive){renderSearchSkeleton();runSearch(true);}
  if(active!==null&&threadData){threadSig="";buildThread(threadData,true);}
  updateCounter();
  updateDateChip();
  if(selMode)updateIsland();
  const cp=document.getElementById("calPop");
  if(cp&&cp.classList.contains("show"))renderCal();
}
applyTheme();applyAccent();loadBackground();
loadStatus();loadConvs();loadFolders();sendPresence();
setTimeout(tickLoop,REFRESH_MS);
