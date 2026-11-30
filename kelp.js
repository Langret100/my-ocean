(()=>{'use strict';
/* Lightweight masked-art animation: base reef stays fixed; only isolated painted kelp moves. */
class KelpMotion {
 constructor(midId,frontId){this.layers={middle:document.getElementById(midId),front:document.getElementById(frontId)};
 this.ctx={};for(const layer of ['middle','front']){const c=this.layers[layer];this.ctx[layer]=c?.getContext('2d',{alpha:true})}
 this.items=(window.KELP_ASSETS||[]).map(data=>{const img=new Image();img.decoding='async';img.src=data.src;return {...data,img}});
 this.last=-Infinity;this.enabled=true;this.frames=0}
 draw(t){if(!this.enabled||t-this.last<1/24)return;this.last=t;this.frames++;
 for(let layer of ['middle','front']){const c=this.ctx[layer];if(!c)continue;c.clearRect(0,0,c.canvas.width,c.canvas.height);
 for(const p of this.items){if(p.layer!==layer||!p.img.complete||!p.img.naturalWidth)continue;
 const strips=20, h=p.h, w=p.w,step=h/strips;
 const gust=1+.16*Math.sin(t*.23+p.phase*1.7);
 for(let n=0;n<strips;n++){
 const srcY=n*step,high=1-(srcY+step*.5)/h;
 const rootFactor=Math.pow(Math.max(0,high),1.75);
 const delay=high*2.2;
 const wave=(Math.sin(t*p.speed+p.phase-delay)*.72+Math.sin(t*(p.speed*.48)+p.phase*2.31-delay*.55)*.25+Math.sin(t*(p.speed*1.8)+p.phase*.4-delay*1.4)*.08);
 const drift=wave*p.amp*rootFactor*gust;
 c.drawImage(p.img,0,srcY,w,step,p.x*.5+drift*.5,(p.y+srcY)*.5,w*.5,(step+1.3)*.5)
 }
 }}
 }
}
window.KelpMotion=KelpMotion;
})();
