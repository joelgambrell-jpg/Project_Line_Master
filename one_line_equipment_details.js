/**
 * Unified read-only equipment inspector. Values come from supplied equipment
 * records and persisted operational stores; diagram demo values are excluded.
 */
(function () {
"use strict";
let selected = null, previousFocus = null, dialog;
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function time(v) {
 if (v == null || v === "") return "Unknown date/time";
 // A date without an explicit offset is not a recorded UTC instant.
 if (typeof v !== "string" || !/T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(v)) return "Unknown date/time (stored: "+esc(v)+")";
 const d = new Date(v);
 if (!Number.isFinite(d.getTime())) return "Unknown date/time (stored: "+esc(v)+")";
 return esc(new Intl.DateTimeFormat(undefined,{year:"numeric",month:"long",day:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",timeZoneName:"long"}).format(d))+
 "<br><small>UTC: "+esc(d.toISOString())+" · Stored timestamp: "+esc(v)+"</small>";
}
function fields(o) {
 if (!o || typeof o !== "object" || !Object.keys(o).length) return "<p>No persisted details available.</p>";
 return "<dl>"+Object.entries(o).map(([k,v])=>"<dt>"+esc(k)+"</dt><dd>"+
 (/At$|timestamp$|date$/i.test(k) ? time(v) : v && typeof v==="object" ? "<pre>"+esc(JSON.stringify(v,null,2))+"</pre>" : esc(v == null || v === "" ? "Unknown" : v))+"</dd>").join("")+"</dl>";
}
function section(title,content) {return "<section><h3>"+esc(title)+"</h3>"+content+"</section>";}
function read(key) {try {return JSON.parse(localStorage.getItem(key)||"null");}catch(e){return null;}}
// Explicit milestone records only: missing values stay unknown.
const milestones=[
 ["Receipt inspection",["receiptInspection","rif","RIF"]],
 ["Installation verification",["installationVerification","installationInspection"]],
 ["Torque documentation",["torqueDocumentation","torque"]],
 ["Megger testing",["meggerTesting","megger"]],
 ["Point-to-point verification",["pointToPoint","p2p"]],
 ["TILT",["tilt","TILT"]],
 ["Construction Complete Walk",["constructionCompleteWalk","ccw","CCW"]],
 ["GC / Customer FOD",["customerFod","gcFod","fod","FOD"]]
];
function milestoneStatus(value){
 const v=value&&typeof value==="object"?(value.status??value.complete??value.completed):value;
 if(v===true)return "Complete";
 if(v===false)return "Outstanding";
 const t=typeof v==="string"?v.trim().toLowerCase().replace(/[_-]/g," "):"";
 if(["complete","completed","pass","passed","verified"].includes(t))return "Complete";
 if(["not applicable","n/a","na"].includes(t))return "Not applicable";
 if(["pending","incomplete","outstanding","not started","failed","fail","in progress","pending review"].includes(t))return "Outstanding";
 return "Not recorded";
}
function milestoneRows(equipment){
 const containers=[equipment?.milestones,equipment?.qc?.milestones,equipment?.readiness?.milestones,equipment?.qc,equipment?.readiness,equipment].filter(o=>o&&typeof o==="object");
 return milestones.map(([label,keys])=>{
  let value;
  for(const container of containers){const key=keys.find(k=>Object.prototype.hasOwnProperty.call(container,k));if(key!==undefined){value=container[key];break;}}
  return {label,status:milestoneStatus(value)};
 });
}
function dependencyRows(items){
 if(!items?.length)return "<p>No modeled equipment in this direction in the current diagram.</p>";
 const incomplete=items.filter(x=>x.percent!==null&&x.percent<100).length;
 const unknown=items.filter(x=>x.percent===null).length;
 return '<p class="c2-dependency-summary">'+items.length+' connected · '+incomplete+' below 100% · '+unknown+' without completion data</p><div class="c2-dependency-list">'+items.map(x=>'<button type="button" class="c2-dependency-item" data-record-id="'+esc(x.id)+'"><span><strong>'+esc(x.id)+'</strong><small>'+esc(x.type||"Equipment")+'</small></span><span class="c2-record-status">'+(x.percent===null?"Not recorded":esc(x.percent)+"% complete")+'</span></button>').join("")+'</div>';
}
function render() {
 if(!selected || !dialog.open) return;
 const {equipmentId:id,context:c}=selected;
 const controller=window.nexusOneLineWorkspace;
 const candidate=controller?.getEquipmentRecord?.(id);
 const snapshot=candidate&&["projectId","buildingId","diagramId"].every(k=>String(candidate.context[k])===String(c[k]))?candidate:null;
 const equipment=snapshot?snapshot.equipment:selected.equipment;
 const percent=snapshot?.percent??null;
 const energy=read("nexus-one-line-energized-v1:"+c.projectId+":"+c.buildingId);
 const record=energy&&Object.prototype.hasOwnProperty.call(energy,id)?energy[id]:null;
 const scroll=dialog.querySelector(".nx-equipment-body");
 const top=scroll ? scroll.scrollTop : 0;
 const rows=milestoneRows(equipment);
 const summary='<div class="c2-record-summary"><div><small>Recorded QC completion</small><strong>'+(percent===null?"Not recorded":esc(percent)+"%")+'</strong>'+(percent===null?"":'<progress max="100" value="'+esc(percent)+'" aria-label="Recorded QC completion"></progress>')+'</div><div><small>Recorded energization</small><strong>'+(record?.energized===true?"Energized":record?.energized===false?"Recorded not energized":"Unknown")+'</strong></div></div>';
 let html=summary;
 html+=section("QC / readiness",(!equipment?"<p>No persisted QC / readiness data available. Diagram sample colors are not records.</p>":"")+'<div class="c2-milestones">'+rows.map(x=>'<div class="c2-milestone"><span>'+esc(x.label)+'</span><span data-status="'+esc(x.status)+'">'+esc(x.status)+'</span></div>').join("")+'</div><p class="c2-record-note">Milestones are shown only from explicit records. Missing information does not mean incomplete or complete.</p>');
 html+=section("Recorded energization",record?fields(record):"<p>Unknown — no persisted energization record. Absence does not establish a de-energized state.</p>");
 html+=section("Connected equipment",'<p class="c2-record-note">Based on modeled connection direction in this diagram only. Completion does not authorize energization or establish actual power flow.</p>'+(snapshot?'<details open><summary>Toward source ('+snapshot.upstream.length+')</summary>'+dependencyRows(snapshot.upstream)+'</details><details><summary>Toward loads ('+snapshot.downstream.length+')</summary>'+dependencyRows(snapshot.downstream)+'</details>':"<p>Diagram relationships unavailable.</p>"));
 html+=section("Equipment identity",fields({equipmentId:id,...c})+'<details><summary>All supplied record fields</summary>'+fields(equipment)+'</details>');
 dialog.querySelector("h2").textContent=id;
 scroll.innerHTML=html;
 scroll.scrollTop=top;
}
function close() {if(!dialog || !dialog.open)return;if(typeof dialog.close==="function"){try{dialog.close();}catch(e){dialog.removeAttribute("open");}}else dialog.removeAttribute("open");selected=null;document.body.classList.remove("nx-equipment-open");if(previousFocus&&previousFocus.isConnected)previousFocus.focus();}
function open(detail) {
 if(!detail || !detail.equipmentId)return;
 const api=window.NEXUSOneLineLayers;
 const c=detail.context||(api&&typeof api.context==="function"&&api.context())||{projectId:new URLSearchParams(location.search).get("project")||"sample-project",buildingId:new URLSearchParams(location.search).get("building")||"A",diagramId:new URLSearchParams(location.search).get("diagram")||"overall"};
 if(!c)return;
 selected={...detail,context:c};
 if(!dialog.open){previousFocus=document.activeElement;try{dialog.showModal();}catch(error){dialog.setAttribute("open","");console.error("[NEXUS] Native modal unavailable; using visible dialog fallback",error);}document.body.classList.add("nx-equipment-open");}
 render();dialog.querySelector("[data-equipment-close]").focus();
}
function install() {
 dialog=document.createElement("dialog");dialog.className="nx-equipment-dialog";
 dialog.setAttribute("aria-labelledby","nx-equipment-title");
 dialog.innerHTML='<header><div><small>EQUIPMENT RECORDS</small><h2 id="nx-equipment-title"></h2></div><button type="button" data-equipment-close aria-label="Close equipment details">× Close</button></header><p class="nx-equipment-notice">Recorded information only. This display does not establish physical isolation, absence of voltage, or safety to work. Missing dates are unknown.</p><div class="nx-equipment-body"></div><footer><button type="button" data-equipment-close>Close · Back to diagram</button></footer>';
 document.body.appendChild(dialog);
 document.body.classList.add("nx-equipment-popout-enabled");
 dialog.querySelectorAll("[data-equipment-close]").forEach(button=>button.addEventListener("click",close));

 dialog.addEventListener("click",e=>{const button=e.target.closest?.("[data-record-id]");if(!button||!selected)return;const id=button.dataset.recordId;const c=selected.context;open({equipmentId:id,context:c});dialog.querySelector(".nx-equipment-body").scrollTop=0;});
 dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
 dialog.addEventListener("click",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
 // Capture equipment pointer gestures independently of SVG click synthesis.
 // Redraws during pointerup can destroy the original click target.
 let press=null;
 document.addEventListener("pointerdown",e=>{
  const node=e.target.closest&&e.target.closest(".nexus-one-line .node");
  if(node?.closest(".nexus-one-line")?.querySelector('[data-tool="connect"].active')){press=null;return;}
  if(!node || e.button!==0)return;
  const id=node.querySelector(".id");
  press=id?{id:String(id.textContent||"").trim(),x:e.clientX,y:e.clientY,pointerId:e.pointerId}:null;
 },true);
 document.addEventListener("pointerup",e=>{
  const p=press;press=null;
  if(!p||p.pointerId!==e.pointerId||Math.hypot(e.clientX-p.x,e.clientY-p.y)>8)return;
  const context=window.NEXUSOneLineLayers&&window.NEXUSOneLineLayers.context();
  try{open({equipmentId:p.id,context});}catch(error){console.error("[NEXUS] Equipment inspector failed",error);}
 },true);
 document.addEventListener("pointercancel",()=>{press=null;},true);
 window.addEventListener("nexus:equipment-selected",e=>open(e.detail));
 window.addEventListener("nexus:open-equipment",e=>open(e.detail));
 ["storage","nexus-one-line-energized-change"].forEach(type=>window.addEventListener(type,render));
 // Existing operational workflows regain their drawers when invoked.
 window.addEventListener("nexus:layerchange",close);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install);else install();
})();
