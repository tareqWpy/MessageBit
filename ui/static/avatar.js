const TW_COLORS=[
  "#ef4444","#f97316","#f59e0b","#eab308","#84cc16","#22c55e","#10b981","#14b8a6",
  "#06b6d4","#0ea5e9","#3b82f6","#6366f1","#8b5cf6","#a855f7","#d946ef","#ec4899",
  "#f43f5e","#fb7185","#fbbf24","#4ade80","#2dd4bf","#38bdf8","#818cf8","#c084fc",
  "#64748b","#78716c","#a8a29e","#1f2937"
];
let MEMOJI=null;
async function loadMemoji(){if(MEMOJI)return MEMOJI;try{MEMOJI=await api("/api/memoji");}catch(e){MEMOJI=[];}return MEMOJI;}

function avatarBgStyle(number,name,avatar){
  if(avatar&&avatar.bg){
    if(avatar.bg.type==="gradient"&&avatar.bg.c1&&avatar.bg.c2)
      return "linear-gradient("+(avatar.bg.angle!=null?avatar.bg.angle:135)+"deg,"+avatar.bg.c1+","+avatar.bg.c2+")";
    if(avatar.bg.type==="color"&&avatar.bg.color)return avatar.bg.color;
  }
  return colorFor(number||name);
}
function avatarBorderStyle(avatar){
  if(avatar&&avatar.border&&avatar.border.width>0)
    return ";border:"+avatar.border.width+"px solid "+(avatar.border.color||"#ffffff");
  return "";
}
function avatarInner(number,name,avatar){
  const fg=avatar&&avatar.fg;
  if(fg){
    if(fg.type==="image"&&avatar.img_v)return '<img class="av-img" src="/avatar/'+encodeURIComponent(number)+'?v='+avatar.img_v+'" alt="">';
    if(fg.type==="memoji"&&fg.id)return '<img class="av-img" src="/memoji/'+encodeURIComponent(fg.id)+'.webp" alt="">';
    if(fg.type==="emoji"&&fg.emoji)return '<span class="av-emoji">'+esc(fg.emoji)+'</span>';
  }
  return esc(initial(name,number));
}
function avatarHtml(cls,number,name,avatar,extra){
  return '<div class="'+cls+'" style="background:'+avatarBgStyle(number,name,avatar)+avatarBorderStyle(avatar)+(extra||"")+'">'+avatarInner(number,name,avatar)+'</div>';
}
function applyAvatarEl(el,number,name,avatar){
  el.style.cssText="background:"+avatarBgStyle(number,name,avatar)+avatarBorderStyle(avatar);
  el.innerHTML=avatarInner(number,name,avatar);
}

let avDraft=null,avNumber="";
function avDefault(){return {bg:{type:"color",color:""},border:{color:"#ffffff",width:0},fg:{type:"initial"}};}
function avNormalize(a){
  const d=avDefault();
  if(a&&typeof a==="object"){
    if(a.bg)d.bg=Object.assign(d.bg,a.bg);
    if(a.border)d.border=Object.assign(d.border,a.border);
    if(a.fg)d.fg=Object.assign(d.fg,a.fg);
    if(a.img_v)d.img_v=a.img_v;
  }
  return d;
}
function avForSave(){
  let fgt=avDraft.fg.type;
  if(fgt==="image"&&!avDraft.img_v)fgt="initial";
  if(fgt==="memoji"&&!avDraft.fg.id)fgt="initial";
  const a={fg:{type:fgt},border:{color:avDraft.border.color,width:avDraft.border.width}};
  if(fgt==="emoji")a.fg.emoji=avDraft.fg.emoji||"";
  if(fgt==="memoji")a.fg.id=avDraft.fg.id;
  if(fgt==="image"&&avDraft.img_v)a.img_v=avDraft.img_v;
  if(avDraft.bg.type==="gradient")a.bg={type:"gradient",c1:avDraft.bg.c1,c2:avDraft.bg.c2,angle:avDraft.bg.angle!=null?avDraft.bg.angle:135};
  else a.bg={type:"color",color:avDraft.bg.color||colorFor(avNumber)};
  return a;
}
function avPreviewRefresh(){
  applyAvatarEl(document.getElementById("avPreview"),avNumber,document.getElementById("c_name").value,avForSave());
}

function swatchRow(colors,current,onPick){
  const box=document.createElement("div");box.className="av-swatches";
  colors.forEach(col=>{
    const s=document.createElement("button");s.type="button";
    s.className="av-sw"+(col===current?" sel":"");s.style.background=col;
    s.onclick=()=>onPick(col,box);
    box.appendChild(s);
  });
  return box;
}

function buildAvatarEditor(number,avatar){
  avNumber=number;avDraft=avNormalize(avatar);
  if(!avDraft.bg.color)avDraft.bg.color=colorFor(number);
  if(!avDraft.bg.c1)avDraft.bg.c1="#6366f1";
  if(!avDraft.bg.c2)avDraft.bg.c2="#ec4899";
  const root=document.getElementById("avEditor");
  root.innerHTML="";

  const fgTabs=document.createElement("div");fgTabs.className="av-seg";
  [["initial",tr("avatar.letter")],["memoji",tr("avatar.memoji")],["image",tr("avatar.image")]].forEach(([k,lbl])=>{
    const b=document.createElement("button");b.type="button";b.textContent=lbl;
    b.className="av-seg-btn"+(avDraft.fg.type===k?" on":"");b.dataset.fg=k;
    b.onclick=()=>{avDraft.fg.type=k;renderFgPanel();fgTabs.querySelectorAll(".av-seg-btn").forEach(x=>x.classList.toggle("on",x.dataset.fg===k));avPreviewRefresh();};
    fgTabs.appendChild(b);
  });
  root.appendChild(fgTabs);
  const fgPanel=document.createElement("div");fgPanel.className="av-panel";root.appendChild(fgPanel);

  function renderFgPanel(){
    fgPanel.innerHTML="";
    if(avDraft.fg.type==="memoji"){
      const wrap=document.createElement("div");wrap.className="av-memoji-wrap";fgPanel.appendChild(wrap);
      loadMemoji().then(data=>{
        if(avDraft.fg.type!=="memoji")return;
        wrap.innerHTML="";
        const io=new IntersectionObserver((ents,obs)=>{
          ents.forEach(en=>{if(en.isIntersecting){en.target.src=en.target.dataset.src;obs.unobserve(en.target);}});
        },{root:wrap,rootMargin:"160px"});
        const cats=(data&&data.categories)||[];
        cats.forEach(catObj=>{
          const h=document.createElement("div");h.className="av-mem-cat";h.textContent=tr("memcat."+catObj.key);wrap.appendChild(h);
          const grid=document.createElement("div");grid.className="av-memoji-grid";wrap.appendChild(grid);
          catObj.items.forEach(id=>{
            const b=document.createElement("button");b.type="button";b.className="av-memoji-cell"+(avDraft.fg.id===id?" sel":"");
            const img=document.createElement("img");img.alt="";img.dataset.src="/memoji/"+encodeURIComponent(id)+".webp";
            b.appendChild(img);io.observe(img);
            b.onclick=()=>{avDraft.fg.id=id;wrap.querySelectorAll(".av-memoji-cell").forEach(x=>x.classList.remove("sel"));b.classList.add("sel");avPreviewRefresh();};
            grid.appendChild(b);
          });
        });
      });
    }else if(avDraft.fg.type==="image"){
      const row=document.createElement("div");row.className="av-img-row";
      const pick=document.createElement("button");pick.type="button";pick.className="btn ghost av-btn";pick.textContent=tr("avatar.chooseImage");
      pick.onclick=avPickImage;
      row.appendChild(pick);
      if(avDraft.img_v){
        const rm=document.createElement("button");rm.type="button";rm.className="btn ghost av-btn";rm.textContent=tr("avatar.removeImage");
        rm.onclick=avRemoveImage;
        row.appendChild(rm);
      }
      fgPanel.appendChild(row);
    }
  }
  renderFgPanel();

  const bgSeg=document.createElement("div");bgSeg.className="av-seg";
  [["color",tr("avatar.solid")],["gradient",tr("avatar.gradient")]].forEach(([k,lbl])=>{
    const b=document.createElement("button");b.type="button";b.textContent=lbl;
    b.className="av-seg-btn"+(avDraft.bg.type===k?" on":"");b.dataset.bg=k;
    b.onclick=()=>{avDraft.bg.type=k;renderBgPanel();bgSeg.querySelectorAll(".av-seg-btn").forEach(x=>x.classList.toggle("on",x.dataset.bg===k));avPreviewRefresh();};
    bgSeg.appendChild(b);
  });
  const bgLabel=document.createElement("div");bgLabel.className="av-lbl";bgLabel.textContent=tr("avatar.background");
  root.appendChild(bgLabel);root.appendChild(bgSeg);
  const bgPanel=document.createElement("div");bgPanel.className="av-panel";root.appendChild(bgPanel);

  function renderBgPanel(){
    bgPanel.innerHTML="";
    if(avDraft.bg.type==="gradient"){
      const g1=document.createElement("div");g1.className="av-lbl sub";g1.textContent="1";
      bgPanel.appendChild(swatchRow(TW_COLORS,avDraft.bg.c1,(c,box)=>{avDraft.bg.c1=c;box.querySelectorAll(".av-sw").forEach(x=>x.classList.toggle("sel",x.style.background===toRgb(c)));avPreviewRefresh();}));
      const g2=document.createElement("div");g2.className="av-lbl sub";g2.textContent="2";
      bgPanel.appendChild(swatchRow(TW_COLORS,avDraft.bg.c2,(c,box)=>{avDraft.bg.c2=c;box.querySelectorAll(".av-sw").forEach(x=>x.classList.toggle("sel",x.style.background===toRgb(c)));avPreviewRefresh();}));
      const ar=document.createElement("div");ar.className="av-range-row";
      ar.innerHTML='<span>'+esc(tr("avatar.angle"))+'</span>';
      const sl=document.createElement("input");sl.type="range";sl.min="0";sl.max="360";sl.step="15";sl.value=avDraft.bg.angle!=null?avDraft.bg.angle:135;
      sl.oninput=()=>{avDraft.bg.angle=+sl.value;avPreviewRefresh();};
      ar.appendChild(sl);bgPanel.appendChild(ar);
    }else{
      bgPanel.appendChild(swatchRow(TW_COLORS,avDraft.bg.color,(c,box)=>{avDraft.bg.color=c;box.querySelectorAll(".av-sw").forEach(x=>x.classList.toggle("sel",x.style.background===toRgb(c)));avPreviewRefresh();}));
    }
  }
  renderBgPanel();

  const bdLabel=document.createElement("div");bdLabel.className="av-lbl";bdLabel.textContent=tr("avatar.border");root.appendChild(bdLabel);
  root.appendChild(swatchRow(["#ffffff","#000000"].concat(TW_COLORS),avDraft.border.color,(c,box)=>{avDraft.border.color=c;box.querySelectorAll(".av-sw").forEach(x=>x.classList.toggle("sel",x.style.background===toRgb(c)));avPreviewRefresh();}));
  const wr=document.createElement("div");wr.className="av-range-row";
  wr.innerHTML='<span>'+esc(tr("avatar.borderWidth"))+'</span>';
  const ws=document.createElement("input");ws.type="range";ws.min="0";ws.max="6";ws.step="1";ws.value=avDraft.border.width||0;
  const wv=document.createElement("b");wv.className="av-range-val";
  const setWv=()=>{wv.textContent=(+ws.value)===0?tr("avatar.none"):(+ws.value);};
  setWv();
  ws.oninput=()=>{avDraft.border.width=+ws.value;setWv();avPreviewRefresh();};
  wr.appendChild(ws);wr.appendChild(wv);root.appendChild(wr);

  avPreviewRefresh();
}

function toRgb(hex){
  const h=hex.replace("#","");
  const n=h.length===3?h.split("").map(x=>x+x).join(""):h;
  const r=parseInt(n.slice(0,2),16),g=parseInt(n.slice(2,4),16),b=parseInt(n.slice(4,6),16);
  return "rgb("+r+", "+g+", "+b+")";
}

function avPickImage(){
  const inp=document.createElement("input");inp.type="file";inp.accept="image/*";
  inp.onchange=()=>{
    const f=inp.files&&inp.files[0];if(!f)return;
    const rd=new FileReader();
    rd.onload=()=>openCropper(rd.result,async(dataurl)=>{
      const num=document.getElementById("c_number").value.trim();
      if(!num){toast(tr("toast.numberRequired"),"error");return;}
      const r=await post("/api/contact/avatar/image",{number:num,dataurl:dataurl});
      if(r&&r.ok){avNumber=num;avDraft=avNormalize(r.avatar);avDraft.fg.type="image";buildAvatarEditor(num,avDraft);}
    });
    rd.readAsDataURL(f);
  };
  inp.click();
}
async function avRemoveImage(){
  const num=document.getElementById("c_number").value.trim();if(!num)return;
  await post("/api/contact/avatar/remove_image",{number:num});
  avDraft.fg={type:"initial"};delete avDraft.img_v;
  buildAvatarEditor(num,avDraft);
}

let cropState=null;
function openCropper(src,onDone){
  const bg=document.getElementById("cropModal");
  const cv=document.getElementById("cropCanvas");
  const img=new Image();
  img.onload=()=>{
    const view=cv.width;
    const cover=Math.max(view/img.width,view/img.height);
    cropState={img:img,view:view,scale:cover,min:cover,ox:0,oy:0,onDone:onDone};
    cropCenter();
    const sl=document.getElementById("cropZoom");sl.min="1";sl.max="3";sl.step="0.01";sl.value="1";
    cropDraw();
    bg.classList.add("show");
  };
  img.src=src;
}
function cropCenter(){
  const s=cropState;
  s.ox=(s.view-s.img.width*s.scale)/2;
  s.oy=(s.view-s.img.height*s.scale)/2;
}
function cropClamp(){
  const s=cropState;
  const w=s.img.width*s.scale,h=s.img.height*s.scale;
  s.ox=Math.min(0,Math.max(s.view-w,s.ox));
  s.oy=Math.min(0,Math.max(s.view-h,s.oy));
}
function cropDraw(){
  const s=cropState;const cv=document.getElementById("cropCanvas");const ctx=cv.getContext("2d");
  ctx.clearRect(0,0,cv.width,cv.height);
  ctx.drawImage(s.img,s.ox,s.oy,s.img.width*s.scale,s.img.height*s.scale);
}
function cropZoom(v){
  const s=cropState;const cx=s.view/2,cy=s.view/2;
  const ratio=(s.min*v)/s.scale;
  s.ox=cx-(cx-s.ox)*ratio;s.oy=cy-(cy-s.oy)*ratio;
  s.scale=s.min*v;cropClamp();cropDraw();
}
function cropExport(){
  const s=cropState;const out=256;const k=out/s.view;
  const c=document.createElement("canvas");c.width=out;c.height=out;
  const ctx=c.getContext("2d");
  ctx.drawImage(s.img,s.ox*k,s.oy*k,s.img.width*s.scale*k,s.img.height*s.scale*k);
  return c.toDataURL("image/png");
}
function closeCropper(){document.getElementById("cropModal").classList.remove("show");cropState=null;}

function initCropperEvents(){
  const cv=document.getElementById("cropCanvas");
  let drag=false,lx=0,ly=0;
  cv.addEventListener("mousedown",e=>{if(!cropState)return;drag=true;lx=e.clientX;ly=e.clientY;});
  window.addEventListener("mousemove",e=>{if(!drag||!cropState)return;cropState.ox+=e.clientX-lx;cropState.oy+=e.clientY-ly;lx=e.clientX;ly=e.clientY;cropClamp();cropDraw();});
  window.addEventListener("mouseup",()=>{drag=false;});
  document.getElementById("cropZoom").oninput=e=>cropZoom(+e.target.value);
  document.getElementById("cropConfirm").onclick=()=>{const d=cropExport();const cb=cropState.onDone;closeCropper();if(cb)cb(d);};
  document.getElementById("cropCancel").onclick=closeCropper;
  document.getElementById("cropModal").onclick=e=>{if(e.target.id==="cropModal")closeCropper();};
}

function applyBackground(on){
  const main=document.querySelector(".main");
  if(!main)return;
  if(on){main.style.backgroundImage="url(/background?v="+Date.now()+")";main.classList.add("has-bg");}
  else{main.style.backgroundImage="";main.classList.remove("has-bg");}
}
async function loadBackground(){
  try{const s=await api("/api/settings");applyBackground(!!s.background);}catch(e){}
}
function pickBackground(){
  const inp=document.createElement("input");inp.type="file";inp.accept="image/*";
  inp.onchange=()=>{
    const f=inp.files&&inp.files[0];if(!f)return;
    const rd=new FileReader();
    rd.onload=async()=>{
      const r=await post("/api/background",{dataurl:rd.result});
      if(r&&r.ok){applyBackground(true);toast(tr("toast.saved"),"success");}
    };
    rd.readAsDataURL(f);
  };
  inp.click();
}
async function removeBackground(){
  await post("/api/background/clear",{});
  applyBackground(false);toast(tr("toast.saved"),"success");
}
