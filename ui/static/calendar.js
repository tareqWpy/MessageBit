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

