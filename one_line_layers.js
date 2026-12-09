/*
 * NEXUS ONE-LINE OPERATIONAL LAYERS
 * The SME-built topology is never rewritten by an operational layer.
 */
(function(){
  "use strict";
  const LAYERS=["base","readiness","energization","everything"];
  const OWNERS={base:"SME / Engineering",readiness:"Quality / Readiness",energization:"Energization",everything:"Multiple operational owners"};
  function params(){return new URLSearchParams(location.search);}
  function context(){const q=params();return{projectId:q.get("project")||"sample-project",buildingId:q.get("building")||"A",diagramId:q.get("diagram")||"overall"};}
  function getRequestedLayer(){const q=params().get("layer");return LAYERS.includes(q)?q:"base";}
  function permissionName(layer,action){return(action||"view")+"_"+(layer==="base"?"oneline":layer);}
  function can(layer,action){const hook=window.NEXUS_LAYER_PERMISSIONS;if(!hook)return true;if(hook.superUser===true)return true;return hook[permissionName(layer,action)]!==false;}
  function install(){
    const host=document.getElementById("oneLineWorkspaceHost");if(!host||document.querySelector(".nx-layer-bar"))return;
    const bar=document.createElement("nav");bar.className="nx-layer-bar";bar.setAttribute("aria-label","One-Line operational layers");
    bar.innerHTML='<span class="nx-layer-label">View Layer</span><div class="nx-layer-tabs"></div><span class="nx-layer-spacer"></span><span class="nx-layer-mode">Data owner: <strong></strong></span>';
    const tabs=bar.querySelector(".nx-layer-tabs");
    [["base","One-Line"],["readiness","Readiness"],["energization","Energization"],["everything","Everything"]].forEach(([id,label])=>{const b=document.createElement("button");b.type="button";b.className="nx-layer-tab";b.dataset.layer=id;b.textContent=label;b.disabled=!can(id,"view");b.addEventListener("click",()=>setLayer(id));tabs.appendChild(b);});
    const drawer=document.createElement("section");drawer.className="nx-layer-drawer";drawer.setAttribute("aria-live","polite");
    host.parentNode.insertBefore(bar,host);host.parentNode.insertBefore(drawer,host);
    function renderDrawer(layer){
      if(layer==="base"){drawer.innerHTML="";return;}
      if(layer==="readiness"){drawer.innerHTML='<div class="nx-layer-summary"><strong>Readiness</strong><span>QC completion status over the approved SME One-Line. Topology remains read-only to this layer.</span></div>';return;}
      if(layer==="everything"){drawer.innerHTML='<div class="nx-layer-summary"><strong>Everything</strong><span>Combined project view: electrical topology, readiness, energization. Use Building / Phase / Area filters to narrow the view.</span></div>';return;}if(layer==="energization"){drawer.innerHTML='<div class="nx-layer-summary"><strong>Energization</strong><span>Shows confirmed energized state independently from QC completion. Topology remains owned by SME / Engineering.</span></div>';return;}
    }
    function setLayer(layer){
      if(!LAYERS.includes(layer)||!can(layer,"view"))return;
      document.body.dataset.nexusLayer=layer;
      tabs.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.layer===layer)));
      bar.querySelector(".nx-layer-mode strong").textContent=OWNERS[layer];
      drawer.classList.toggle("is-open",layer!=="base");renderDrawer(layer);
      const url=new URL(location.href);if(layer==="base")url.searchParams.delete("layer");else url.searchParams.set("layer",layer);history.replaceState(null,"",url);
      window.dispatchEvent(new CustomEvent("nexus:layerchange",{detail:{layer,owner:OWNERS[layer]}}));
    }
    window.NEXUSOneLineLayers={setLayer,can,owners:{...OWNERS},getLayer:()=>document.body.dataset.nexusLayer||"base",context:()=>({...context()})};
    setLayer(getRequestedLayer());
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install);else install();
})();