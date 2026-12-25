
(()=>{
 const nativo=window.requestAnimationFrame.bind(window),cancelar=window.cancelAnimationFrame.bind(window);
 const PASSO=1000/60,BASE=1e9;
 let fila=new Map(),id=BASE,proximo=0,agendado=false;
 function quadro(agora){
  if(agora<proximo-1){nativo(quadro);return}
  proximo+=PASSO;if(proximo<agora)proximo=agora+PASSO;
  const atual=fila;fila=new Map();agendado=false;
  atual.forEach(fn=>{try{fn(agora)}catch(e){console.error(e)}});
 }
 window.requestAnimationFrame=fn=>{fila.set(++id,fn);if(!agendado){agendado=true;nativo(quadro)}return id};
 window.cancelAnimationFrame=n=>{if(n>BASE)fila.delete(n);else cancelar(n)};
})();
