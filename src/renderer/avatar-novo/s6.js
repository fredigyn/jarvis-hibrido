
(()=>{
 const layer=document.getElementById('layer-4');if(!layer)return;
 const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg');
 svg.id='camada4-fx';svg.setAttribute('viewBox','0 0 1024 1024');svg.setAttribute('aria-hidden','true');
 const C=512,R=363,P=2*Math.PI*R;
 const add=(tag,a,cls,css)=>{const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);if(cls)e.setAttribute('class',cls);if(css)e.style.cssText=css;return e};
 const pt=(r,g)=>[C+r*Math.cos(g*Math.PI/180),C+r*Math.sin(g*Math.PI/180)];
 svg.appendChild(add('circle',{cx:C,cy:C,r:R},'aura'));
 /* segmentos: 24 divisoes de 15 graus */
 for(let i=0;i<24;i++){const [x1,y1]=pt(R,i*15+1.8),[x2,y2]=pt(R,i*15+13.2);
  svg.appendChild(add('path',{d:`M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}`,fill:'none'},'seg',`animation-delay:calc(${-(24-i)/24*4.8}s*var(--t))`))}
 /* plasma: dois feixes com cauda */
 const g=add('g',{},'plasma');
 [[.17,10,.18],[.11,16,.3],[.06,20,.55],[.02,13,1]].forEach(([len,w,op])=>{
  const half=P/2,d=len*P;
  g.appendChild(add('circle',{cx:C,cy:C,r:R},'',`stroke:${w<14?'var(--hot)':'var(--c)'};stroke-width:${w};opacity:${op};stroke-dasharray:${d} ${half-d};stroke-dashoffset:${d};filter:blur(${w<14?1:3}px)`))});
 svg.appendChild(g);
 /* tracos externos: varredura no sentido contrario */
 for(let i=0;i<48;i++){const [x1,y1]=pt(427,i*7.5),[x2,y2]=pt(i%4?455:465,i*7.5);
  svg.appendChild(add('line',{x1,y1,x2,y2},'tick',`animation-delay:calc(${-i/48*5.4}s*var(--t))`))}
 layer.after(svg);
 /* acompanha posicao, tamanho e visibilidade da camada 4 */
 (function sync(){const s=getComputedStyle(layer),o=svg.style;
  o.left=layer.offsetLeft+'px';o.top=layer.offsetTop+'px';o.width=layer.offsetWidth+'px';o.height=layer.offsetHeight+'px';
  o.zIndex=s.zIndex;o.transform=s.transform;o.translate=s.translate;o.rotate=s.rotate;o.scale=s.scale;o.opacity=s.opacity;o.visibility=s.visibility;
  o.display=s.display==='none'?'none':'block';requestAnimationFrame(sync)})();
})();
