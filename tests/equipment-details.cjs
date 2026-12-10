const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
(async()=>{
 const root=process.cwd();
 const server=http.createServer((req,res)=>{
  const file=path.resolve(root,"."+new URL(req.url,"http://localhost").pathname);
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader("Content-Type",file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html");res.end(data);});
 }).listen(0,"127.0.0.1");
 await new Promise(r=>server.once("listening",r));
 try {
 for(const [browserName,browserType] of [["Chromium",chromium],["WebKit",webkit]]) {
 const browser=await browserType.launch();
 try{
 const page=await browser.newPage({viewport:{width:768,height:1024},isMobile:true,hasTouch:true});
 const errors=[];page.on("pageerror",e=>{errors.push(e.message);console.log("BROWSER ERROR",browserName,e.message);});
 await page.goto("http://127.0.0.1:"+server.address().port+"/one_line_diagram.html?mode=view&viewer=1");
 await page.waitForSelector(".node");
 for(const viewport of [{width:768,height:1024},{width:1024,height:768},{width:1440,height:900}]) {
 await page.setViewportSize(viewport);
 for(const layer of ["base","readiness","energization","everything"]){
  console.log("CHECK",browserName,viewport.width+"x"+viewport.height,layer);
  await page.evaluate(layer=>window.NEXUSOneLineLayers.setLayer(layer),layer);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.evaluate(()=>window.nexusOneLineWorkspace.fitEquipment(["1A01A"]));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
  if(browserName==="WebKit")console.log("LAYOUT",JSON.stringify(await page.evaluate(()=>{
   const selectors=[".one-line-host",".one-line-view-shell",".one-line-view-toolbar",".canvas-wrap",".canvas-viewport",'svg[data-role="diagram-svg"]',".node",".nx-display-identity"];
   return {errors:window.__testErrors||[],size:[innerWidth,innerHeight],scroll:[scrollX,scrollY],elements:selectors.map(selector=>{
    const el=document.querySelector(selector);if(!el)return {selector,missing:true};
    const r=el.getBoundingClientRect(),style=getComputedStyle(el);
    return {selector,rect:[r.x,r.y,r.width,r.height],display:style.display,position:style.position,transform:el.getAttribute("transform")};
   })};
  })));
  await page.locator(".node").filter({has:page.locator(".id",{hasText:"1A01A"})}).first().tap({timeout:10000});
  const popup=page.locator(".nx-equipment-dialog");
  await popup.waitFor({state:"visible"});
  const text=await popup.innerText();
  for(const value of ["Equipment identity","Recorded energization","does not establish physical isolation"])assert(text.includes(value),value+" missing in "+layer);
  assert(text.includes("No persisted QC / readiness"),"sample QC must be excluded");
  const bounds=await popup.boundingBox();
  assert(Math.abs(bounds.x+bounds.width/2-viewport.width/2)<2,"pop-out centered horizontally");
  assert(Math.abs(bounds.y+bounds.height/2-viewport.height/2)<2,"pop-out centered vertically");
  const close=popup.locator("header [data-equipment-close]");
  const before=await close.boundingBox();
  await popup.locator(".nx-equipment-body").evaluate(el=>{el.scrollTop=el.scrollHeight;});
  const after=await close.boundingBox();
  assert.equal(after.y,before.y,"Close remains visible while content scrolls");
  await close.tap();
  assert.equal(await popup.isVisible(),false);
  assert(await page.locator(".one-line-host").evaluate(el=>{
   const style=getComputedStyle(el);
   return parseFloat(style.marginRight)===0&&parseFloat(style.marginBottom)===0;
  }),"no space reserved for retired drawer");
  assert.equal(await page.evaluate(()=>document.body.classList.contains("nx-equipment-open")),false);
 }
 }
 await page.evaluate(()=>window.nexusOneLineWorkspace.setEquipment([{equipmentId:"1A01A",type:"UPS",progress:{percent:75},qcStatus:"Pending review"}]));
 await page.evaluate(()=>window.nexusOneLineWorkspace.openEquipment("1A01A"));
 assert((await page.locator(".nx-equipment-dialog").innerText()).includes("Pending review"),"controller must use shared equipment data");
 await page.keyboard.press("Escape");
 assert.deepEqual(errors,[]);
 console.log("PASS "+browserName+": real taps in all four layers at iPad portrait/landscape and desktop sizes; centered pop-out, fixed Close, full diagram restored, persisted data and Escape.");
 // Isolated edit context: no production or existing browser data is touched.
 const editor=await browser.newPage({viewport:{width:1440,height:900}});
 const url="http://127.0.0.1:"+server.address().port+"/one_line_diagram.html?mode=edit&project=save-regression&building=A&diagram=overall";
 await editor.goto(url);
 await editor.locator(".more-menu summary").click();
 await editor.waitForSelector('[data-action="add-label"]');
 assert(await editor.locator('[data-action="add-label"]').isVisible(),"Add label must be discoverable in More tools");
 const outcome=await editor.evaluate(()=>{
  const api=window.nexusOneLineWorkspace, storage=window.NexusOneLineStorage;
  const context=api.getEquipmentRecord("1A01A").context;
  const add=()=>document.querySelector('[data-action="add-label"]').click();
  const status=()=>document.querySelector('[data-role="save-state"]').dataset.status;
  const originalSave=storage.save;
  const before=api.getState().labels.length;
  add(); const dirty=status();
  api.setDiagram("phase-1");
  const saved=storage.load(context);
  api.setDiagram("overall");
  const restored=api.getState().labels.length;
  add();
  storage.save=()=>false;
  const rejected=api.save();
  const failure=status();
  api.setDiagram("phase-1");
  const blocked=api.getEquipmentRecord("1A01A").context.diagramId;
  const retained=api.getState().labels.length;
  storage.save=originalSave;
  const retry=api.save();
  const recovered=status();
  return {before,dirty,saved:saved?.labels?.length,restored,rejected,failure,blocked,retained,retry,recovered};
 });
 assert.equal(outcome.dirty,"unsaved","editing must indicate unsaved work");
 assert.equal(outcome.saved,outcome.before+1,"switch must flush original diagram");
 assert.equal(outcome.restored,outcome.before+1,"original diagram must restore saved edit");
 assert.equal(outcome.rejected,false,"rejected storage save must report failure");
 assert.equal(outcome.failure,"failed","rejected save must not show Saved");
 assert.equal(outcome.blocked,"overall","failed save must block diagram switch");
 assert.equal(outcome.retained,outcome.before+2,"failed save must retain edits");
 assert.equal(outcome.retry,true,"retry must succeed after storage recovers");
 assert.equal(outcome.recovered,"saved","successful retry must show Saved");
 await editor.reload();
 await editor.waitForSelector('[data-action="add-label"]',{state:"attached"});
 assert.equal(await editor.evaluate(()=>window.nexusOneLineWorkspace.getState().labels.length),outcome.before+2,"saved work must survive reload");
 await editor.close();
 console.log("PASS "+browserName+": pending save before diagram switch, rejected save, blocked switch, retry and reload recovery.");
 // Actual editing interactions on an isolated three-equipment fixture.
 const interaction=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
 const interactionErrors=[];interaction.on("pageerror",e=>interactionErrors.push(e.message));
 await interaction.goto("http://127.0.0.1:"+server.address().port+"/one_line_diagram.html?mode=edit&project=interaction-regression&building=A&diagram=overall");
 await interaction.waitForSelector(".node");
 await interaction.evaluate(()=>{
  const api=window.nexusOneLineWorkspace;
  const projectId="interaction-fixture",equipment=["SOURCE","LOAD","SPARE"].map(equipmentId=>({equipmentId,type:"UPS",building:"A",phase:1}));
  const nodes=[{id:"SOURCE",x:0,y:0,w:140,h:80,shape:"auto"},{id:"LOAD",x:500,y:0,w:140,h:80,shape:"auto"}];
  const layout={nodes,connections:[],zones:[],labels:[],collapsed:false};
  if(!window.NexusOneLineStorage.save({projectId,buildingId:"A",diagramId:"overall"},layout))throw Error("fixture save failed");
  api.setContext({projectId,buildingId:"A",diagramId:"overall",equipment});
 });
 const state=()=>interaction.evaluate(()=>window.nexusOneLineWorkspace.getState());
 const source=interaction.locator('.node[data-equipment-id="SOURCE"] .body');
 const load=interaction.locator('.node[data-equipment-id="LOAD"] .body');
 await source.tap();
 assert.equal(await interaction.locator(".nx-equipment-dialog").isVisible(),false,"editor selection must not open the record");
 const advancedProperties=interaction.locator('[data-role="advanced-properties"]');
 assert.equal(await advancedProperties.evaluate(el=>el.open),false,"drawing appearance must start collapsed");
 assert.equal(await interaction.locator('[data-role="property-locked"]').isVisible(),true,"position lock must remain directly accessible");
 await advancedProperties.locator("summary").tap();
 assert.equal(await interaction.locator('[data-role="property-width"]').isVisible(),true,"advanced drawing dimensions must remain available");
 await advancedProperties.locator("summary").tap();
 await interaction.locator('[data-action="multi-select"]').tap();
 // The existing source selection remains selected when entering multi-selection.
 await load.tap();
 assert.equal(await interaction.locator('[data-role="multi-count"]').innerText(),"2 selected","touch multi-selection must not require modifier keys");
 assert.equal(await interaction.locator('[data-action="align-top"]').isEnabled(),true);
 assert.equal(await interaction.locator('[data-action="distribute-horizontal"]').isEnabled(),false,"spacing requires at least three movable items");
 assert.equal(await interaction.locator('[data-role="context-properties"]').isVisible(),false,"single-item properties must be hidden in multi-select mode");
 await interaction.locator('[data-action="finish-multiple"]').tap();
 assert.equal(await interaction.locator('[data-role="multi-actions"]').isVisible(),false);
 await source.tap();

 await interaction.locator('[data-action="selected-record"]').tap();
 await interaction.locator(".nx-equipment-dialog").waitFor({state:"visible"});
 await interaction.locator(".nx-equipment-dialog header [data-equipment-close]").tap();
 await interaction.locator('[data-action="connect-selected"]').tap();
 await load.tap();
 assert.equal((await state()).connections.length,1,"source and receiving taps must create a connection");
 assert.equal((await state()).connections[0].from,"SOURCE");
 assert.equal((await state()).connections[0].to,"LOAD");
 await interaction.locator('[data-action="adjust-route"]').tap();
 assert((await state()).connections[0].bends.length>0,"adjust route creates handles");
 await interaction.locator('[data-action="reset-route"]').tap();
 assert.equal((await state()).connections[0].bends.length,0,"automatic route clears manual bends");
 await interaction.locator('[data-action="close-connection"]').tap();
 await source.tap();
 await interaction.locator('[data-action="connect-selected"]').tap();
 await load.tap();
 assert.equal((await state()).connections.length,1,"duplicate links must not be added");
 assert(await interaction.locator('[data-role="canvas-hint"]').innerText().then(t=>t.includes("SOURCE")),"invalid target keeps source selected");
 await interaction.locator('[data-action="cancel-placement"]').tap();
 const spare=interaction.locator('.pool-item[aria-label="Place SPARE"]');
 await spare.tap();
 await source.tap();
 assert.equal((await state()).nodes.length,2,"tapping occupied equipment must not place or move it");
 await interaction.locator('[data-action="cancel-placement"]').tap();
 assert.equal((await state()).nodes.length,2,"cancel must not add equipment");
 await spare.tap();
 const blank=await interaction.evaluate(()=>{
  const svg=document.querySelector('[data-role="diagram-svg"]'),r=svg.getBoundingClientRect();
  const world=document.querySelector('[data-role="world-layer"]'),m=world.getScreenCTM();
  const nodes=Array.from(document.querySelectorAll(".node")).map(n=>n.getBoundingClientRect());
  for(const y of [.72,.28,.85])for(const x of [.5,.25,.75]){
   const px=r.left+r.width*x,py=r.top+r.height*y;
   if(px<0||py<0||px>=innerWidth||py>=innerHeight)continue;
   if(nodes.every(n=>px<n.left-80||px>n.right+80||py<n.top-60||py>n.bottom+60)&&document.elementFromPoint(px,py)?.closest('[data-role="diagram-svg"]'))return {x:px,y:py};
  }
  throw Error("No blank canvas target");
 });
 await interaction.touchscreen.tap(blank.x,blank.y);
 assert.equal((await state()).nodes.filter(n=>n.id==="SPARE").length,1,"tap on empty canvas places exactly one equipment item");
 await interaction.locator('[data-pool-tab="unplaced"]').tap();
 assert((await interaction.locator(".pool-empty").innerText()).includes("All equipment in this view has been placed"));
 assert.equal(await interaction.locator('[data-role="workspace"]').evaluate(el=>el.classList.contains("pool-hidden")),false,"completed queue must stay open");
 const poolSearchField=interaction.locator('[data-role="pool-search"]');
 await poolSearchField.fill("NO-SUCH-EQUIPMENT");
 assert((await interaction.locator(".pool-empty").innerText()).includes("No matching equipment"),"empty search must not be presented as a completed queue");
 await poolSearchField.fill("");
 const worldTransform=()=>interaction.locator('[data-role="world-layer"]').getAttribute("transform");
 const beforeToggle=await worldTransform();
 await interaction.locator('[data-action="hide-pool"]').tap();
 await interaction.locator('[data-action="show-pool"]').waitFor({state:"visible"});
 await interaction.locator('[data-action="show-pool"]').tap();
 assert.equal(await worldTransform(),beforeToggle,"opening and closing equipment list must not refit diagram");
 await interaction.locator('[data-pool-tab="all"]').tap();

 await interaction.locator('[data-action="undo"]').tap();
 assert.equal((await state()).nodes.length,2,"undo restores pre-placement drawing");
 // A cancelled multi-item removal must be atomic.
 await source.click();
 await load.click({modifiers:["Control"]});
 const beforeRemoval=await state();
 interaction.once("dialog",dialog=>dialog.dismiss());
 await interaction.keyboard.press("Delete");
 assert.deepEqual(await state(),beforeRemoval,"cancelled multi-item removal must preserve every item and connection");
 // Locking equipment must prevent deletion.
 await source.click();
 const lock=interaction.locator('[data-role="property-locked"]');
 await lock.check();
 const lockedState=await state();
 await interaction.keyboard.press("Escape");
 await source.click();
 await interaction.keyboard.press("Delete");
 assert.deepEqual(await state(),lockedState,"locked equipment must not be deleted");
 await lock.uncheck();
 await source.click();
 const beforeMove=await state();
 const bounds=await source.boundingBox();
 const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
 await interaction.mouse.move(x,y);
 await interaction.mouse.down();
 await interaction.mouse.move(x+35,y+45,{steps:4});
 assert.notDeepEqual((await state()).nodes,beforeMove.nodes,"drag must move equipment before cancellation");
 await interaction.keyboard.press("Escape");
 await interaction.mouse.up();
 assert.deepEqual(await state(),beforeMove,"Escape must restore original position and topology");
 // Confirm removal once, then restore it as a single undoable transaction.
 await source.click();
 await load.click({modifiers:["Control"]});
 interaction.once("dialog",dialog=>dialog.accept());
 await interaction.keyboard.press("Delete");
 assert.equal((await state()).nodes.length,0,"confirmed multi-item removal removes both selected nodes");
 assert.equal((await state()).connections.length,0,"confirmed removal removes attached connection");
 await interaction.locator('[data-action="undo"]').click();
 assert.deepEqual(await state(),beforeMove,"undo must restore all removed equipment and attached links");
 assert.deepEqual(interactionErrors,[]);
 await interaction.close();
 console.log("PASS "+browserName+": contextual equipment selection, record, connection, routing, duplicate rejection, placement cancellation and undo.");
 // Performance benchmark: independent synthetic contexts, never real project data.
 const bench=await browser.newPage({viewport:{width:1440,height:900}});
 const benchErrors=[];bench.on("pageerror",e=>benchErrors.push(e.message));
 const base="http://127.0.0.1:"+server.address().port+"/one_line_diagram.html?mode=edit&project=performance-regression&building=A&diagram=overall";
 await bench.goto(base);
 await bench.waitForSelector(".node");
 for(const count of [100,500,1000,2500,5000]){
  const result=await bench.evaluate(async count=>{
   const api=window.nexusOneLineWorkspace;
   const storage=window.NexusOneLineStorage;
   const projectId="benchmark-"+count;
   const equipment=Array.from({length:count},(_,i)=>({equipmentId:"BENCH-"+i,type:"UPS",building:"A",phase:1,progress:{percent:i%101}}));
   const nodes=equipment.map((e,i)=>({id:e.equipmentId,x:(i%50)*250,y:Math.floor(i/50)*150,w:140,h:80,shape:"auto",locked:false}));
   // Horizontal distribution chains plus vertical trunks; not a complete mesh.
   const connections=[];
   for(let i=1;i<count;i++){const from=i%50===0?i-50:i-1;connections.push({id:"edge-"+i,from:nodes[from].id,to:nodes[i].id,arrow:false,bends:[]});}
   const layout={nodes,connections,zones:[],labels:[],collapsed:false};
   if(!storage.save({projectId,buildingId:"A",diagramId:"overall"},layout))throw Error("Fixture storage failed");
   const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const elapsed=start=>Math.round((performance.now()-start)*10)/10;
   let t=performance.now();api.setContext({projectId,buildingId:"A",diagramId:"overall",equipment});await frame();const loadMs=elapsed(t);
   const poolCount=document.querySelectorAll(".pool-item").length;
   const poolSearch=document.querySelector('[data-role="pool-search"]');
   poolSearch.value="BENCH-"+(count-1);poolSearch.dispatchEvent(new Event("input",{bubbles:true}));
   const poolFound=Array.from(document.querySelectorAll(".pool-name")).some(el=>el.textContent==="BENCH-"+(count-1));
   poolSearch.value="";poolSearch.dispatchEvent(new Event("input",{bubbles:true}));
   const renderedNodes=document.querySelectorAll(".node").length;
   const renderedEdges=document.querySelectorAll(".connection[data-connection-id]").length;
   t=performance.now();api.refresh();await frame();const redrawMs=elapsed(t);
   const input=document.querySelector('[data-role="quick-search"]');
   t=performance.now();input.value="BENCH-"+(count-1);input.dispatchEvent(new Event("input",{bubbles:true}));await frame();const searchMs=elapsed(t);
   const searchFound=Array.from(document.querySelector('[data-role="quick-result"]').options).some(o=>o.value==="BENCH-"+(count-1));
   t=performance.now();api.fitEquipment(["BENCH-"+(count-1)]);await frame();const fitMs=elapsed(t);
   const svg=document.querySelector('[data-role="diagram-svg"]');
   t=performance.now();svg.dispatchEvent(new WheelEvent("wheel",{deltaY:-100,bubbles:true,cancelable:true}));await frame();const zoomMs=elapsed(t);
   const state=api.getState();
   return {count,poolCount,poolFound,renderedNodes,renderedEdges,searchFound,loadMs,redrawMs,searchMs,fitMs,zoomMs,modelNodes:state.nodes.length,modelEdges:state.connections.length};
  },count);
  console.log("BENCHMARK "+browserName+" "+JSON.stringify(result));
  assert.equal(result.renderedNodes,count,"all synthetic equipment must render");
  assert.equal(result.renderedEdges,count-1,"all synthetic connections must render");
  assert.equal(result.modelNodes,count,"no nodes lost during navigation");
  assert.equal(result.modelEdges,count-1,"no connections lost during navigation");
  assert(result.searchFound,"search must find the final equipment record");
  assert.equal(result.poolCount,Math.min(count,100),"equipment panel must limit initial rendering");
  assert(result.poolFound,"equipment panel search must include records beyond the initial display");
 }
 assert.deepEqual(benchErrors,[],"benchmark must not produce runtime errors");
 await bench.close();
 }finally{await browser.close();}
 }
 } finally {server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
