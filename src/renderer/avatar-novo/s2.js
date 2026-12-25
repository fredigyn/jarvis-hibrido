
(()=>{
 const key="jarvis-layer-leds-by-state-v1";
 const modes=["activated","working","rest"];
 const ids=["layer-1","layer-2","layer-3","layer-4","layer-5","layer-6","layer-7","layer-8","core"];
 const empty=()=>({enabled:{},colors:{}});
 let settings={activated:empty(),working:empty(),rest:empty()};
 try{
  const saved=JSON.parse(localStorage.getItem(key)||"null");
  if(saved){modes.forEach(m=>{if(saved[m])settings[m]=saved[m]})}
  else{
   const legacy=JSON.parse(localStorage.getItem("jarvis-layer-panel-settings-v1")||"null")||{};
   modes.forEach(m=>{settings[m]={enabled:{...(legacy.ledEnabled||{})},colors:{...(legacy.ledColors||{})}}});
  }
 }catch(e){console.warn("LEDs por modo: leitura de ajustes falhou",e)}
 const mode=()=>modes.includes(document.body.dataset.state)?document.body.dataset.state:"activated";
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(settings))}catch(e){console.warn("LEDs por modo: gravaÃ§Ã£o falhou",e)}};
 const targets=id=>id==="core"?[...document.querySelectorAll(".core")]:[document.getElementById(id)].filter(Boolean);
 function layerId(row){
  const thumb=row?.querySelector(".layer-thumb")?.getAttribute("src")||"";
  if(/core-normal\.png/i.test(thumb))return "core";
  const name=row?.querySelector(".layer-name")?.textContent||"";
  if(/N[ÃšU]CLEO|CORE/i.test(name))return "core";
  const m=name.match(/CAMADA\s*0?(\d+)/i);
  return m?"layer-"+Number(m[1]):null;
 }
 function apply(){
  const m=mode(),cfg=settings[m];
  ids.forEach(id=>targets(id).forEach(el=>{
   const on=!!cfg.enabled[id],color=cfg.colors[id]||"#55dfff";
   el.classList.toggle("custom-led",on);
   el.style.setProperty("--led-color",color);
  }));
  document.querySelectorAll("#layerPanel .layer-row").forEach(row=>{
   const id=layerId(row);if(!id)return;
   const on=!!cfg.enabled[id],color=cfg.colors[id]||"#55dfff";
   const led=row.querySelector(".layer-action.led"),picker=row.querySelector(".layer-color");
   if(led){led.classList.toggle("active",on);led.style.setProperty("--led-color",color);led.title=on?"Desligar LED desta camada":"Ligar LED desta camada";led.setAttribute("aria-label",led.title)}
   if(picker)picker.value=color;
  });
 }
 document.addEventListener("click",e=>{
  const led=e.target.closest?.("#layerPanel .layer-action.led");if(!led)return;
  const id=layerId(led.closest(".layer-row"));if(!id)return;
  e.preventDefault();e.stopImmediatePropagation();
  const cfg=settings[mode()];cfg.enabled[id]=!cfg.enabled[id];save();apply();
 },true);
 document.addEventListener("input",e=>{
  const picker=e.target.closest?.("#layerPanel .layer-color");if(!picker)return;
  const id=layerId(picker.closest(".layer-row"));if(!id)return;
  e.stopImmediatePropagation();
  settings[mode()].colors[id]=picker.value;save();apply();
 },true);
 const observer=new MutationObserver(()=>apply());
 observer.observe(document.body,{attributes:true,attributeFilter:["data-state"]});
 apply();
})();
