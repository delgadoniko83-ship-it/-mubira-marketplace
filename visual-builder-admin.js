import {createClient} from "https://esm.sh/@supabase/supabase-js@2.119.2";
const db=createClient("https://ncfjussqankxpmcrhhij.supabase.co","sb_publishable_01DxOQWRyBJAdrUeXh7_gQ_j_qlTvtz");
const $=id=>document.getElementById(id),stage=$("vbStage"),status=$("vbStatus");
let pages=[{id:"inicio",name:"Inicio"},{id:"espacios",name:"Espacios"},{id:"coleccion",name:"Colección"},{id:"estudio",name:"Nuestro mundo"}];
let theme=null,session=null,canPublish=false,lastSavedSignature="",activePage="inicio",drafts={},pageMeta={},items=[],selected=null,mode="phone",previewing=false,drag=null,pendingFiles=new Map(),pendingBackgroundFiles=new Map(),historyByPage={},historyIndexByPage={};
const pageSlug=s=>s.toLocaleLowerCase("es-CO").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,42);
const say=t=>status.textContent=t,clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
const uid=()=>"vb-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7);
const url=p=>p?db.storage.from("mubira-products").getPublicUrl(p).data.publicUrl:"";
function clean(x){return {id:x.id||uid(),type:x.type||"text",left:clamp(x.left,0,100),top:clamp(x.top,0,100),width:clamp(x.width??80,8,100),height:clamp(x.height??90,30,600),text:String(x.text||""),font:clamp(x.font??24,10,64),color:x.color||"#30263a",background:x.background||"#ffffff",path:x.path||"",link:String(x.link||""),localUrl:x.localUrl||"",hidden:!!x.hidden,locked:!!x.locked};}
function snapshot(){
 drafts[activePage]=items.map(x=>({...x}));
 const state=JSON.stringify(items.map(({id,type,left,top,width,height,text,font,color,background,path,link,localUrl,hidden,locked})=>({id,type,left,top,width,height,text,font,color,background,path,link,localUrl,hidden,locked})));
 const history=historyByPage[activePage]||(historyByPage[activePage]=[]);
 let index=historyIndexByPage[activePage]??-1;
 if(index>=0&&history[index]===state)return;
 history.splice(index+1);history.push(state);if(history.length>60)history.shift();
 historyIndexByPage[activePage]=history.length-1;syncHistoryButtons();
}
function restoreHistory(next){
 const history=historyByPage[activePage]||[];let index=historyIndexByPage[activePage]??-1;
 if(next<0||next>=history.length)return;
 historyIndexByPage[activePage]=next;items=JSON.parse(history[next]).map(clean);selected=null;drafts[activePage]=items.map(x=>({...x}));render();syncProps();syncHistoryButtons();say(next===history.length-1?"Cambios restaurados.":"Historial recuperado.");
}
function syncHistoryButtons(){const i=historyIndexByPage[activePage]??-1,h=historyByPage[activePage]||[];$("vbUndo").disabled=i<=0;$("vbRedo").disabled=i<0||i>=h.length-1;}
function serializeVisualBuilder(){return {version:3,updated_at:new Date().toISOString(),page_list:pages.map(({id,name})=>({id,name})),page_meta:pageMeta,pages:Object.fromEntries(Object.entries(drafts).map(([id,list])=>[id,list.map(({id:elementId,type,left,top,width,height,text,font,color,background,path,link,hidden,locked})=>({id:elementId,type,left,top,width,height,text,font,color,background,path,link:String(link||""),hidden:!!hidden,locked:!!locked}))]))};}
function draftSignature(){return JSON.stringify({page_list:pages.map(({id,name})=>({id,name})),page_meta:pageMeta,pages:Object.fromEntries(Object.entries(drafts))});}
function bringLayer(front){const i=items.findIndex(x=>x.id===selected);if(i<0)return;const [x]=items.splice(i,1);items.splice(front?items.length:0,0,x);snapshot();render();syncProps();say(front?"Elemento al frente.":"Elemento al fondo.");}
function renderPageTabs(){
 const host=$("vbPages");host.innerHTML="";
 pages.forEach((p,i)=>{const b=document.createElement("button");b.type="button";b.dataset.vbPage=p.id;b.className=p.id===activePage?"active":"";b.textContent=String(i+1).padStart(2,"0")+" · "+p.name;host.append(b);});
 const index=pages.findIndex(p=>p.id===activePage);
 const left=$("vbMovePageLeft"),right=$("vbMovePageRight");
 if(left)left.disabled=index<=0;
 if(right)right.disabled=index<0||index>=pages.length-1;
}
function switchPage(id){
 if(!pages.some(p=>p.id===id))return;
 if(items.length||!historyByPage[activePage])snapshot();activePage=id;items=(drafts[id]||[]).map(clean);selected=null;
 $("vbCurrentPage").textContent=pages.find(p=>p.id===id).name.toLocaleUpperCase("es-CO");
 renderPageTabs();if(!historyByPage[id])snapshot();render();syncProps();say("Editando "+pages.find(p=>p.id===id).name+". El borrador de las demás pantallas se conserva.");
}
function render(){
 $("visualBuilderPanel").classList.toggle("vb-preview-mode",previewing);
 stage.classList.toggle("desktop",mode==="desktop");
 const oldBg=stage.querySelector(".vb-bg-video");if(oldBg)oldBg.remove();
 const meta=pageMeta[activePage]||{};
 if(meta.background_type==="video"&&(meta.background_local_url||meta.background_path)){const bg=document.createElement("video");bg.className="vb-bg-video";bg.muted=true;bg.autoplay=true;bg.loop=true;bg.playsInline=true;bg.setAttribute("aria-label","Video de fondo de la pantalla");bg.src=meta.background_local_url||url(meta.background_path);stage.insertBefore(bg,stage.firstChild);}
 stage.style.background=meta.background_type==="color"?(meta.background_color||"#eee7f4"):"linear-gradient(145deg,#f8f2fa,#eee7f4)";
 $("vbEmpty").hidden=items.length>0;
 stage.querySelectorAll(".vb-element").forEach(n=>n.remove());
 for(const x of items){
  if(x.hidden)continue;
  const el=document.createElement("div");el.className="vb-element"+(x.id===selected?" selected":"");el.dataset.id=x.id;
  Object.assign(el.style,{left:x.left+"%",top:x.top+"%",width:x.width+"%",height:x.height+"px",color:x.color,background:x.type==="panel"?x.background:"transparent",fontSize:x.font+"px"});
  if(x.type==="image"){const img=document.createElement("img");img.alt="Imagen";img.src=x.localUrl||url(x.path);el.append(img);}
  else {const child=document.createElement(x.type==="button"?"span":"div");child.className=x.type==="button"?"vb-button":"vb-copy";child.textContent=x.text||(x.type==="panel"?"Nueva sección":x.type==="button"?"Explorar":"Tu título");el.append(child);}
  el.addEventListener("pointerdown",e=>{if(e.target.closest(".vb-resize"))return;e.preventDefault();e.stopPropagation();if(x.locked){selected=x.id;syncProps();render();say("Este elemento está bloqueado. Desbloquéalo desde Capas para moverlo.");return;}selected=x.id;syncProps();render();const r=stage.getBoundingClientRect();drag={mode:"move",id:x.id,x:e.clientX,y:e.clientY,left:x.left,top:x.top,w:r.width,h:r.height};stage.setPointerCapture(e.pointerId);});
  el.addEventListener("click",e=>{e.stopPropagation();selected=x.id;syncProps();render();});
  if(x.id===selected){
   for(const corner of ["nw","ne","sw","se"]){const handle=document.createElement("button");handle.type="button";handle.className="vb-resize vb-resize-"+corner;handle.setAttribute("aria-label","Cambiar tamaño desde "+corner);handle.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();const r=stage.getBoundingClientRect();drag={mode:"resize",corner,id:x.id,x:e.clientX,y:e.clientY,left:x.left,top:x.top,width:x.width,height:x.height,w:r.width,h:r.height};stage.setPointerCapture(e.pointerId);});el.append(handle);}
  }
  stage.append(el);
 }
 renderLayers();
}
function renderLayers(){
 const host=$("vbLayers");if(!host)return;host.innerHTML="";
 const labels={image:"Fotografía",text:"Texto",button:"Botón",panel:"Bloque"};
 if(!items.length){const empty=document.createElement("p");empty.className="vb-layers-empty";empty.textContent="Aún no hay elementos en esta pantalla.";host.append(empty);return;}
 [...items].reverse().forEach((x,index)=>{
  const row=document.createElement("div");row.className="vb-layer"+(x.id===selected?" active":"")+(x.hidden?" is-hidden":"")+(x.locked?" is-locked":"");row.dataset.layerId=x.id;
  const pick=document.createElement("button");pick.type="button";pick.className="vb-layer-pick";pick.dataset.layerPick=x.id;
  const icon=document.createElement("span");icon.className="vb-layer-icon";icon.textContent=({image:"▧",text:"T",button:"▢",panel:"▤"})[x.type]||"•";
  const name=document.createElement("span");name.className="vb-layer-name";name.textContent=(x.text||labels[x.type]||"Elemento").slice(0,36);
  const order=document.createElement("small");order.textContent=String(items.length-index).padStart(2,"0");pick.append(icon,name,order);
  const visibility=document.createElement("button");visibility.type="button";visibility.className="vb-layer-action";visibility.dataset.layerAction="visibility";visibility.dataset.layerId=x.id;visibility.title=x.hidden?"Mostrar elemento":"Ocultar elemento";visibility.setAttribute("aria-label",visibility.title);visibility.textContent=x.hidden?"◌":"◉";
  const lock=document.createElement("button");lock.type="button";lock.className="vb-layer-action";lock.dataset.layerAction="lock";lock.dataset.layerId=x.id;lock.title=x.locked?"Desbloquear elemento":"Bloquear elemento";lock.setAttribute("aria-label",lock.title);lock.textContent=x.locked?"🔒":"🔓";
  row.append(pick,visibility,lock);host.append(row);
 });
}
function syncProps(){
 const x=items.find(v=>v.id===selected);
 for(const id of ["vbWidth","vbHeight","vbLeft","vbTop","vbText","vbFont","vbColor","vbBackground","vbLink"])$(id).disabled=!x;
 $("vbLink").closest("label").hidden=!x||x.type!=="button";
 if(!x)return;
 $("vbWidth").value=x.width;$("vbHeight").value=x.height;$("vbLeft").value=x.left;$("vbTop").value=x.top;$("vbText").value=x.text;$("vbFont").value=x.font;$("vbColor").value=x.color;$("vbBackground").value=x.background;$("vbLink").value=x.type==="button"?(x.link||""):"";$("vbLink").closest("label").hidden=x.type!=="button";
}
stage.addEventListener("pointermove",e=>{
 if(!drag)return;const x=items.find(v=>v.id===drag.id);if(!x)return;
 const dx=(e.clientX-drag.x)/drag.w*100,dy=e.clientY-drag.y;
 if(drag.mode==="resize"){
  const west=drag.corner.includes("w"),north=drag.corner.includes("n");
  x.width=clamp(drag.width+(west?-dx:dx),8,100);
  x.height=clamp(drag.height+(north?-dy:dy),30,600);
  if(west)x.left=clamp(drag.left+dx,0,100-x.width);
  if(north)x.top=clamp(drag.top+dy,0,100);
 }else{x.left=clamp(drag.left+dx,0,100-x.width);x.top=clamp(drag.top+dy,0,100);}
 const el=stage.querySelector('[data-id="'+drag.id+'"]');if(el){el.style.left=x.left+"%";el.style.top=x.top+"%";el.style.width=x.width+"%";el.style.height=x.height+"px";}
});
function stopDrag(){if(drag){drag=null;snapshot();}}
stage.addEventListener("pointerup",stopDrag);stage.addEventListener("pointercancel",stopDrag);
stage.addEventListener("click",e=>{if(e.target===stage){selected=null;syncProps();render();}});
function add(type){const x=clean({id:uid(),type,left:8,top:12+items.length*4,width:type==="image"?84:72,height:type==="panel"?140:type==="image"?160:70,text:type==="button"?"Explorar":type==="panel"?"Nueva sección":"Escribe tu título"});items.push(x);selected=x.id;snapshot();render();syncProps();say("Elemento agregado a "+activePage+".");}
$("vbAddImage").addEventListener("click",()=>$("vbImageFile").click());
$("vbImageFile").addEventListener("change",()=>{const f=$("vbImageFile").files?.[0];if(!f)return;if(!f.type.startsWith("image/")||f.size>8*1024*1024){say("Elige JPG, PNG o WebP de máximo 8 MB.");return;}const x=clean({id:uid(),type:"image",width:84,height:160,left:8,top:12});x.localUrl=URL.createObjectURL(f);items.push(x);pendingFiles.set(x.id,f);selected=x.id;snapshot();render();syncProps();$("vbImageFile").value="";say("Foto añadida. Se subirá al guardar el borrador.");});
$("vbAddText").addEventListener("click",()=>add("text"));$("vbAddButton").addEventListener("click",()=>add("button"));$("vbAddPanel").addEventListener("click",()=>add("panel"));
const props={vbWidth:["width",8,100],vbHeight:["height",30,600],vbLeft:["left",0,100],vbTop:["top",0,100],vbText:["text"],vbFont:["font",10,64],vbColor:["color"],vbBackground:["background"],vbLink:["link"]};
for(const [id,[key,min,max]] of Object.entries(props))$(id).addEventListener("input",()=>{const x=items.find(v=>v.id===selected);if(!x)return;x[key]=min===undefined?$(id).value:clamp($(id).value,min,max);snapshot();render();});
$("vbUndo").addEventListener("click",()=>restoreHistory((historyIndexByPage[activePage]??0)-1));
$("vbRedo").addEventListener("click",()=>restoreHistory((historyIndexByPage[activePage]??-1)+1));
$("vbBringFront").addEventListener("click",()=>bringLayer(true));$("vbSendBack").addEventListener("click",()=>bringLayer(false));
$("vbDuplicate").addEventListener("click",()=>{const x=items.find(v=>v.id===selected);if(!x)return;const y=clean({...x,id:uid(),left:clamp(x.left+4,0,90),top:clamp(x.top+5,0,95)});items.push(y);selected=y.id;snapshot();render();syncProps();});
$("vbDelete").addEventListener("click",()=>{if(!selected)return;items=items.filter(v=>v.id!==selected);pendingFiles.delete(selected);selected=null;snapshot();render();syncProps();});
$("vbClear").addEventListener("click",()=>{if(!confirm("¿Vaciar solamente "+pages.find(p=>p.id===activePage).name+"?"))return;for(const item of items)pendingFiles.delete(item.id);items=[];selected=null;snapshot();render();syncProps();});
$("vbPhone").addEventListener("click",()=>{mode="phone";render();});$("vbDesktop").addEventListener("click",()=>{mode="desktop";render();});
$("vbPreviewToggle").addEventListener("click",()=>{previewing=!previewing;if(previewing){selected=null;syncProps();}const b=$("vbPreviewToggle");b.textContent=previewing?"✎ Volver a editar":"▶ Vista previa";b.setAttribute("aria-pressed",String(previewing));render();say(previewing?"Vista previa limpia. El borrador sigue sin publicarse.":"Volviste al editor; puedes continuar ajustando elementos.");});
$("vbPages").addEventListener("click",e=>{const b=e.target.closest("[data-vb-page]");if(b)switchPage(b.dataset.vbPage);});
for(const [id,target] of [["vbOpenCards","cards"],["vbOpenThemes","themes"]])$(id).addEventListener("click",()=>{const tab=document.querySelector('[data-tech-target="'+target+'"]');if(tab)tab.click();});
$("vbLayers").addEventListener("click",e=>{
 const action=e.target.closest("[data-layer-action]");
 if(action){const item=items.find(x=>x.id===action.dataset.layerId);if(!item)return;
  if(action.dataset.layerAction==="visibility")item.hidden=!item.hidden;
  if(action.dataset.layerAction==="lock")item.locked=!item.locked;
  selected=item.id;snapshot();render();syncProps();
  say(item.hidden?"Elemento oculto en el lienzo.":item.locked?"Elemento bloqueado para evitar movimientos.":"Elemento actualizado.");return;
 }
 const pick=e.target.closest("[data-layer-pick]");if(!pick)return;selected=pick.dataset.layerPick;syncProps();render();
});
function moveActivePage(direction){
 const index=pages.findIndex(p=>p.id===activePage),next=index+direction;
 if(index<0||next<0||next>=pages.length)return;
 [pages[index],pages[next]]=[pages[next],pages[index]];
 renderPageTabs();
 say("Orden actualizado. Guarda los borradores para conservar el nuevo orden de la tienda.");
}
$("vbRenamePage").addEventListener("click",()=>{
 const page=pages.find(p=>p.id===activePage);if(!page)return;
 const proposed=prompt("Nuevo nombre para esta pantalla:",page.name);if(proposed===null)return;
 const name=proposed.trim().slice(0,48);if(name.length<2){say("Escribe un nombre de al menos 2 caracteres.");return;}
 if(pages.some(p=>p.id!==activePage&&p.name.toLocaleLowerCase("es-CO")===name.toLocaleLowerCase("es-CO"))){say("Ya existe otra pantalla con ese nombre.");return;}
 page.name=name;$("vbCurrentPage").textContent=name.toLocaleUpperCase("es-CO");renderPageTabs();
 say("Nombre actualizado. Guarda los borradores para conservarlo.");
});
$("vbMovePageLeft").addEventListener("click",()=>moveActivePage(-1));
$("vbMovePageRight").addEventListener("click",()=>moveActivePage(1));
$("vbDuplicatePage").addEventListener("click",()=>{
 const source=pages.find(p=>p.id===activePage);if(!source)return;
 snapshot();
 const name=(source.name+" copia").slice(0,48);
 let id=pageSlug(name),suffix=2;
 while(!id||pages.some(p=>p.id===id)){const tail="-"+suffix++;id=(pageSlug(name).slice(0,42-tail.length)+tail);}
 const copies=(drafts[activePage]||[]).map(item=>{
  const copy=clean({...item,id:uid()});
  const pending=pendingFiles.get(item.id);if(pending)pendingFiles.set(copy.id,pending);
  return copy;
 });
 drafts[id]=copies;
 pageMeta[id]={...(pageMeta[activePage]||{})};
 const backgroundFile=pendingBackgroundFiles.get(activePage);if(backgroundFile)pendingBackgroundFiles.set(id,backgroundFile);
 pages.splice(pages.findIndex(p=>p.id===activePage)+1,0,{id,name});
 switchPage(id);
 say("Pantalla duplicada con sus elementos y fondo. Revisa el contenido y guarda el borrador.");
});
$("vbAddPage").addEventListener("click",()=>{const name=prompt("Nombre de la nueva pantalla:");if(!name?.trim())return;const id=pageSlug(name);if(!id||pages.some(p=>p.id===id)){say("Ese nombre ya existe o no es válido. Prueba con otro.");return;}pages.push({id,name:name.trim().slice(0,48)});drafts[id]=[];pageMeta[id]={};switchPage(id);say("Pantalla creada como borrador. Todavía no aparece en la tienda pública.");});
$("vbRemovePage").addEventListener("click",()=>{const p=pages.find(x=>x.id===activePage);if(!p||["inicio","espacios","coleccion","estudio"].includes(p.id)){say("Las cuatro pantallas originales están protegidas.");return;}if(!confirm("¿Eliminar el borrador de «"+p.name+"»? Esta acción se guardará cuando pulses Guardar borradores."))return;snapshot();pages=pages.filter(x=>x.id!==p.id);delete drafts[p.id];delete pageMeta[p.id];pendingBackgroundFiles.delete(p.id);activePage="inicio";items=(drafts.inicio||[]).map(clean);selected=null;renderPageTabs();render();syncProps();say("Pantalla retirada del borrador. Guarda para confirmar el cambio.");});
$("vbBackgroundVideoButton").addEventListener("click",()=>$("vbBackgroundVideo").click());
$("vbBackgroundVideo").addEventListener("change",()=>{const f=$("vbBackgroundVideo").files?.[0];if(!f)return;if(!f.type.startsWith("video/")||f.size>30*1024*1024){say("Elige un video compatible de máximo 30 MB para cuidar la carga.");$("vbBackgroundVideo").value="";return;}const old=pageMeta[activePage]?.background_local_url;if(old)URL.revokeObjectURL(old);pageMeta[activePage]={...(pageMeta[activePage]||{}),background_type:"video",background_local_url:URL.createObjectURL(f),background_path:""};pendingBackgroundFiles.set(activePage,f);render();say("Video de fondo añadido. Se subirá al guardar el borrador.");$("vbBackgroundVideo").value="";});
$("vbClearBackground").addEventListener("click",()=>{delete pageMeta[activePage];pendingBackgroundFiles.delete(activePage);render();say("Fondo retirado de esta pantalla. Guarda para conservar el cambio.");});
async function load(){
 const {data:{session:s}}=await db.auth.getSession();session=s;
 if(!s?.user){say("Inicia sesión con Google en el administrador técnico.");return;}
 const [{data:p},{data:a}]=await Promise.all([db.from("admin_profiles").select("role").eq("user_id",s.user.id).maybeSingle(),db.from("admin_access").select("role").eq("user_id",s.user.id)]);
 if(!(p?.role==="owner"||(a||[]).some(v=>v.role==="technical_admin"))){say("Esta cuenta no tiene permiso para usar el Constructor Visual.");return;}
 canPublish=p?.role==="owner";const publishButton=$("vbPublish");if(publishButton){publishButton.disabled=!canPublish;publishButton.title=canPublish?"Publicar el último borrador guardado":"Solo el propietario puede publicar cambios";}
 const {data,error}=await db.from("site_themes").select("id,theme_key,name,settings").eq("is_active",true).maybeSingle();
 if(error||!data){say("No se encontró un ambiente activo. Abre Ambientes y selecciona uno.");return;}
 theme=data;const settings=data.settings||{};const saved=settings.visual_builder_draft||settings.visual_builder_published||settings.visual_builder||{};
 if(saved.pages)drafts=saved.pages;else if(saved.elements?.length)drafts.inicio=saved.elements;
 if(Array.isArray(saved.page_list)&&saved.page_list.length)pages=saved.page_list.filter(p=>p&&p.id&&p.name);
 pageMeta=saved.page_meta&&typeof saved.page_meta==="object"?saved.page_meta:{};
 renderPageTabs();switchPage("inicio");lastSavedSignature=draftSignature();say("Constructor listo. Los cambios nuevos se guardan como borrador y solo el propietario puede publicarlos.");
}
$("vbSave").addEventListener("click",async()=>{
 if(!theme||!session?.user){say("No hay un ambiente activo o una sesión autorizada.");return;}
 snapshot();const btn=$("vbSave");btn.disabled=true;say("Guardando borradores de "+pages.length+" pantallas...");
 const uploaded=[];
 try{
  for(const [page,list] of Object.entries(drafts))for(const x of list){const file=pendingFiles.get(x.id);if(!file)continue;const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";const path="site-themes/visual-builder/"+theme.theme_key+"/"+page+"/"+x.id+"-"+Date.now()+"."+ext;const {data,error}=await db.storage.from("mubira-products").upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;x.path=data.path;x.localUrl="";uploaded.push(data.path);}
  for(const [page,file] of pendingBackgroundFiles){const ext=(file.name.split(".").pop()||"mp4").toLowerCase().replace(/[^a-z0-9]/g,"")||"mp4";const path="site-themes/visual-builder/"+theme.theme_key+"/"+page+"/background-"+Date.now()+"."+ext;const {data,error}=await db.storage.from("mubira-products").upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;pageMeta[page]={...(pageMeta[page]||{}),background_type:"video",background_path:data.path};delete pageMeta[page].background_local_url;uploaded.push(data.path);}
  const {data:latest,error:readError}=await db.from("site_themes").select("settings").eq("id",theme.id).single();if(readError)throw readError;
  const settings={...(latest.settings||{}),visual_builder_draft:serializeVisualBuilder()};
  const {data:saved,error}=await db.from("site_themes").update({settings,updated_by:session.user.id}).eq("id",theme.id).select("id,settings").single();if(error)throw error;
  if(!saved?.settings?.visual_builder_draft?.pages)throw new Error("No se pudo verificar el guardado.");
  theme.settings=saved.settings;pendingFiles.clear();pendingBackgroundFiles.clear();items=(drafts[activePage]||[]).map(clean);renderPageTabs();render();lastSavedSignature=draftSignature();say("¡Borrador guardado! "+pages.length+" pantallas y sus fondos quedaron preparados. La tienda pública no cambia hasta publicar.");
 }catch(e){if(uploaded.length)await db.storage.from("mubira-products").remove(uploaded);say("No se pudo guardar: "+(e.message||"Error desconocido"));}
 finally{btn.disabled=false;}
});

$("vbPublish").addEventListener("click",async()=>{
 if(!theme||!session?.user||!canPublish){say("Solo el propietario puede publicar los cambios.");return;}
 snapshot();
 if(pendingFiles.size||pendingBackgroundFiles.size||draftSignature()!==lastSavedSignature){say("Primero guarda el borrador. Después podrás publicarlo.");return;}
 const btn=$("vbPublish");btn.disabled=true;say("Comprobando el último borrador guardado...");
 try{
  const {data:latest,error:readError}=await db.from("site_themes").select("settings").eq("id",theme.id).single();if(readError)throw readError;
  const draft=latest.settings?.visual_builder_draft;if(!draft?.pages)throw new Error("No hay un borrador guardado para publicar.");
  const settings={...(latest.settings||{}),visual_builder_published:draft,visual_builder_published_at:new Date().toISOString(),visual_builder_published_by:session.user.id};
  const {data:result,error}=await db.from("site_themes").update({settings,updated_by:session.user.id}).eq("id",theme.id).select("id,settings").single();if(error)throw error;
  if(!result?.settings?.visual_builder_published?.pages)throw new Error("No se pudo verificar la publicación.");
  theme.settings=result.settings;say("¡Publicado! La tienda pública ya puede mostrar la versión aprobada. El borrador se conserva para seguir editando.");
 }catch(e){say("No se pudo publicar: "+(e.message||"Error desconocido"));}
 finally{btn.disabled=!canPublish;}
});
db.auth.onAuthStateChange((_e,s)=>{if(s?.user&&!theme)load();});load();
