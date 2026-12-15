/* Local-only perspective correction, colour segmentation and silhouette analysis. */
(()=>{'use strict';const S=400, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function canvas(w,h){const c=typeof document==='undefined'?new OffscreenCanvas(w,h):document.createElement('canvas');c.width=w;c.height=h;return c}
function polygonArea(p){return Math.abs(p.reduce((s,v,i)=>s+v[0]*p[(i+1)%4][1]-v[1]*p[(i+1)%4][0],0))/2}
// A4 sheet ID: two asymmetric black/white code strips outside the 180 mm frame.
const SHEET_CODES=['11010010','10111001'];
function sheetOrientation(p,black,w,h){
  // Two different 8-bit strips identify our A4 template. Permit up to two
  // weak/unreadable cells in a low-resolution webcam while still requiring
  // the frame and both strips, rather than accepting any black rectangle.
  for(let turn=0;turn<4;turn++){
    const q=p.map((_,i)=>p[(i+turn)%4]),a=homography(q);
    let matches=0,darkHits=0,lightHits=0,valid=true;
    for(let row=0;row<2&&valid;row++)for(let i=0;i<8;i++){
      let dark=0,n=0;
      for(const dv of [-.009,0,.009])for(const du of [-.009,0,.009]){
        const u=.15+.1*i+du,v=(row?1.068:-.068)+dv,z=a[6]*u+a[7]*v+1;
        const x=Math.round((a[0]*u+a[1]*v+a[2])/z),y=Math.round((a[3]*u+a[4]*v+a[5])/z);
        if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>=w||y<0||y>=h){valid=false;break;}
        dark+=black[y*w+x];n++;
      }
      if(!valid||n!==9)break;
      if(SHEET_CODES[row][i]==='1'){
        if(dark>=4){matches++;darkHits++;}
      }else if(dark<=4){matches++;lightHits++;}
    }
    if(valid&&matches>=14&&darkHits>=7&&lightHits>=5)return q;
  }
  return null;
}
function detectFrame(im){const {width:w,height:h,data:d}=im,N=w*h,seen=new Uint8Array(N),black=new Uint8Array(N),q=new Int32Array(N),hist=new Uint32Array(256);for(let i=0;i<N;i++){const k=i*4;hist[Math.round(.299*d[k]+.587*d[k+1]+.114*d[k+2])]++}let white=255,acc=0;for(let j=0;j<256;j++){acc+=hist[j];if(acc>N*.82){white=j;break}}const th=clamp(white*.69,56,176);for(let i=0;i<N;i++){let k=i*4;black[i]=(.299*d[k]+.587*d[k+1]+.114*d[k+2]<th&&Math.max(d[k],d[k+1],d[k+2])-Math.min(d[k],d[k+1],d[k+2])<72)?1:0}let best=null,bscore=0;for(let i=0;i<N;i++){if(!black[i]||seen[i])continue;let a=0,b=1;q[0]=i;seen[i]=1;let ext=[Infinity,-Infinity,-Infinity,Infinity],p=[null,null,null,null],minX=w,maxX=0,minY=h,maxY=0;while(a<b){const j=q[a++],x=j%w,y=(j/w)|0, v=x+y,u=x-y;if(v<ext[0]){ext[0]=v;p[0]=[x,y]}if(u>ext[1]){ext[1]=u;p[1]=[x,y]}if(v>ext[2]){ext[2]=v;p[2]=[x,y]}if(u<ext[3]){ext[3]=u;p[3]=[x,y]}minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const n=yy*w+xx;if(black[n]&&!seen[n]){seen[n]=1;q[b++]=n}}}if(b<100||maxX-minX<w*.07||maxY-minY<h*.10||minX<2||minY<2||maxX>w-3||maxY>h-3)continue;const area=polygonArea(p);if(area<N*.014||area>N*.9||b/area>.29)continue;let lens=p.map((v,j)=>Math.hypot(v[0]-p[(j+1)%4][0],v[1]-p[(j+1)%4][1]));if(Math.min(...lens)<25||Math.max(...lens)/Math.min(...lens)>2.7)continue;let hit=0,total=0;for(let j=0;j<4;j++){const v=p[j],u=p[(j+1)%4];for(let k=0;k<=30;k++){const x=Math.round(v[0]+(u[0]-v[0])*k/30),y=Math.round(v[1]+(u[1]-v[1])*k/30);let yes=false;for(let dy=-4;dy<=4&&!yes;dy++)for(let dx=-4;dx<=4;dx++)if(x+dx>=0&&x+dx<w&&y+dy>=0&&y+dy<h&&black[(y+dy)*w+x+dx]){yes=true;break}hit+=yes?1:0;total++}}if(hit/total<.70)continue;const oriented=sheetOrientation(p,black,w,h);if(!oriented)continue;const score=area*(hit/total);if(score>bscore){best=oriented;bscore=score}}return best}
function homography(p){const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=p;const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1,g=Math.abs(det)>1e-8?(dx3*dy2-dx2*dy3)/det:0,h=Math.abs(det)>1e-8?(dx1*dy3-dx3*dy1)/det:0;return [x1-x0+g*x1,x3-x0+h*x3,x0,y1-y0+g*y1,y3-y0+h*y3,y0,g,h]}
function warp(im,p){const a=homography(p),out=new ImageData(S,S),{data:d,width:w,height:h}=im;for(let y=0;y<S;y++)for(let x=0;x<S;x++){let u=.037+.926*x/(S-1),v=.037+.926*y/(S-1),z=a[6]*u+a[7]*v+1,xx=clamp((a[0]*u+a[1]*v+a[2])/z,0,w-1.001),yy=clamp((a[3]*u+a[4]*v+a[5])/z,0,h-1.001),ix=Math.floor(xx),iy=Math.floor(yy),fx=xx-ix,fy=yy-iy,k=(y*S+x)*4,j=(iy*w+ix)*4;for(let c=0;c<3;c++)out.data[k+c]=d[j+c]*(1-fx)*(1-fy)+d[j+4+c]*fx*(1-fy)+d[j+w*4+c]*(1-fx)*fy+d[j+w*4+4+c]*fx*fy;out.data[k+3]=255}return out}
function segment(im){
  const {width:w,height:h,data:d}=im,N=w*h,tile=40,tw=Math.ceil(w/tile),th=Math.ceil(h/tile);
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  // A white reference is estimated separately across the sheet; gradual lamp shadows
  // must never become painted pixels solely because they are darker than white.
  const references=[];
  for(let ty=0;ty<th;ty++)for(let tx=0;tx<tw;tx++){
    const samples=[];
    for(let y=ty*tile;y<Math.min(h,(ty+1)*tile);y+=3)
      for(let x=tx*tile;x<Math.min(w,(tx+1)*tile);x+=3){
        const k=(y*w+x)*4,r=d[k],g=d[k+1],b=d[k+2];
        if(Math.max(r,g,b)-Math.min(r,g,b)<36)samples.push([r,g,b]);
      }
    samples.sort((a,b)=>(a[0]+a[1]+a[2])-(b[0]+b[1]+b[2]));
    references.push(samples.length>8?samples[Math.floor(samples.length*.88)]:null);
  }
  const valid=references.filter(Boolean).sort((a,b)=>(a[0]+a[1]+a[2])-(b[0]+b[1]+b[2]));
  if(!valid.length)return null;
  const ref=valid[Math.floor(valid.length*.76)];
  const refSum=ref[0]+ref[1]+ref[2];
  const whites=references.map(v=>!v||v[0]+v[1]+v[2]<refSum-164?ref:v);
  const colors=new Uint8Array(N*3),luma=new Float32Array(N),sat=new Uint8Array(N);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,k=i*4,j=i*3,ax=clamp(x/tile-.5,0,tw-1),ay=clamp(y/tile-.5,0,th-1),tx=Math.floor(ax),ty=Math.floor(ay),fx=ax-tx,fy=ay-ty,t1=Math.min(tw-1,tx+1),u1=Math.min(th-1,ty+1);
    let hi=0,lo=255;
    for(let ch=0;ch<3;ch++){
      const paper=(whites[ty*tw+tx][ch]*(1-fx)+whites[ty*tw+t1][ch]*fx)*(1-fy)+(whites[u1*tw+tx][ch]*(1-fx)+whites[u1*tw+t1][ch]*fx)*fy;
      const v=clamp(d[k+ch]*255/Math.max(80,paper),0,255);
      colors[j+ch]=v;hi=Math.max(hi,v);lo=Math.min(lo,v);
    }
    luma[i]=.299*colors[j]+.587*colors[j+1]+.114*colors[j+2];sat[i]=hi-lo;
  }
  // Box-blurred local reference: thin ink is high-frequency; broad sheet shadows
  // are low-frequency and must stay transparent, including inside the creature.
  const stride=w+1,integ=new Float64Array((h+1)*stride);
  for(let y=0;y<h;y++){let rowSum=0;for(let x=0;x<w;x++){
    rowSum+=luma[y*w+x];integ[(y+1)*stride+x+1]=integ[y*stride+x+1]+rowSum;
  }}
  const contrast=new Float32Array(N),ink=new Uint8Array(N);
  let inkCount=0,coloredCount=0,solidDarkCount=0;
  const r=8;
  for(let y=3;y<h-3;y++)for(let x=3;x<w-3;x++){
    const i=y*w+x,xa=Math.max(0,x-r),xb=Math.min(w-1,x+r),ya=Math.max(0,y-r),yb=Math.min(h-1,y+r);
    const total=integ[(yb+1)*stride+xb+1]-integ[ya*stride+xb+1]-integ[(yb+1)*stride+xa]+integ[ya*stride+xa];
    const local=total/((xb-xa+1)*(yb-ya+1)),edge=Math.max(0,local-luma[i]);
    contrast[i]=edge;
    const ch=sat[i],loss=255-luma[i];
    // Lower threshold only for narrow, genuinely high-contrast pencil strokes.
    // Avoid accepting grey shadow patches based on absolute darkness alone.
    const solidBlack=luma[i]<108&&loss>112;
    if(solidBlack||(edge>6.8&&loss>6)||(ch>19&&loss>8&&luma[i]<249)){
      ink[i]=1;inkCount++;if(ch>19)coloredCount++;if(solidBlack)solidDarkCount++;
    }
  }
  if(inkCount<45||inkCount>N*.67)return null;
  // Remove isolated sensor noise but keep disconnected small details, such as an eye.
  const queue=new Int32Array(N),seen=new Uint8Array(N),components=[];
  for(let i=0;i<N;i++){
    if(!ink[i]||seen[i])continue;
    let head=0,tail=1;queue[0]=i;seen[i]=1;
    while(head<tail){const n=queue[head++],x=n%w,y=(n/w)|0;
      for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)
        for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
          const z=yy*w+xx;
          if(ink[z]&&!seen[z]){seen[z]=1;queue[tail++]=z;}
        }
    }
    if(tail>=12)components.push(queue.slice(0,tail));
    else for(let j=0;j<tail;j++)ink[queue[j]]=0;
  }
  // Eliminate detached horizontal sheet-frame remnants BEFORE shape analysis.
  // Require a long, thin, nearly level line, low in the captured square. Never
  // delete dark interior paint or a horizontal stroke connected to the animal.
  for(let z=components.length-1;z>=0;z--){
    const comp=components[z];let lx=w,rx=-1,ty=h,by=-1;
    for(const i of comp){const x=i%w,y=(i/w)|0;lx=Math.min(lx,x);rx=Math.max(rx,x);ty=Math.min(ty,y);by=Math.max(by,y)}
    const bw=rx-lx+1,bh=by-ty+1;
    if(bw>w*.35&&bh<=Math.max(9,bw*.038)&&ty>h*.63&&comp.length>=bw*.5){
      for(const i of comp)ink[i]=0;
      components.splice(z,1);
    }
  }
  // Ignore a separate L-shaped sheet/crop boundary. It is not a creature:
  // most of its ink sits on one vertical edge and its bottom horizontal edge.
  // This was the dominant extraneous stroke in the supplied pencil photo.
  for(let z=components.length-1;z>=0;z--){
    const comp=components[z];let lx=w,rx=0,ty=h,by=0;
    for(const i of comp){let x=i%w,y=(i/w)|0;lx=Math.min(lx,x);rx=Math.max(rx,x);ty=Math.min(ty,y);by=Math.max(by,y)}
    const bw=rx-lx+1,bh=by-ty+1;
    if(bw<w*.19||bh<h*.34||comp.length<120)continue;
    let edgeX=0,edgeY=0;
    for(const i of comp){const x=i%w,y=(i/w)|0;if(x>=rx-7||x<=lx+7)edgeX++;if(y>=by-7||y<=ty+7)edgeY++;}
    if(edgeX/comp.length>.53&&edgeY/comp.length>.22){
      for(const i of comp)ink[i]=0;
      components.splice(z,1);
    }
  }
  if(!components.length)return null;
  const maxSize=Math.max(...components.map(a=>a.length));
  if(maxSize<40)return null;
  for(const comp of components)if(comp.length<Math.max(12,maxSize*.012))for(const i of comp)ink[i]=0;
  const dil=new Uint8Array(N),closed=new Uint8Array(N);
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
    const i=y*w+x;for(let dy=-1;dy<=1&&!dil[i];dy++)for(let dx=-1;dx<=1;dx++)if(ink[i+dy*w+dx]){dil[i]=1;break;}
  }
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
    const i=y*w+x;let ok=1;
    for(let dy=-1;dy<=1&&ok;dy++)for(let dx=-1;dx<=1;dx++)if(!dil[i+dy*w+dx]){ok=0;break;}
    closed[i]=ink[i]||ok;
  }
  // Exterior flood: white interiors are transparent in the displayed texture,
  // but remain part of the shape used for body/tail animation.
  let a=0,b=1;queue[0]=0;seen.fill(0);seen[0]=1;
  while(a<b){const i=queue[a++],x=i%w;
    const adj=[x>0?i-1:-1,x<w-1?i+1:-1,i>=w?i-w:-1,i<N-w?i+w:-1];
    for(const n of adj)if(n>=0&&!closed[n]&&!seen[n]){seen[n]=1;queue[b++]=n;}
  }
  let minX=w,maxX=0,minY=h,maxY=0,filled=0;
  for(let i=0;i<N;i++)if(!seen[i]){
    const x=i%w,y=(i/w)|0;
    if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;filled++;
  }
  if(filled<N*.0010||filled>N*.67||minX<3||minY<3||maxX>w-4||maxY>h-4)return null;
  // Secondary paint mask: preserve filled coloured areas inside a closed outline,
  // even when they have weak local edge contrast. White paper interiors remain
  // transparent because they stay too close to the per-sheet white reference.
  const paint=new Uint8Array(N);
  let paintCount=0;
  for(let i=0;i<N;i++){
    if(seen[i]||ink[i])continue;
    const j=i*3,dr=255-colors[j],dg=255-colors[j+1],db=255-colors[j+2];
    const power=Math.hypot(dr,dg,db),ch=sat[i],lum=luma[i];
    if((power>16&&(ch>7||lum<238))||power>28||(ch>14&&lum<247)){
      paint[i]=1;paintCount++;
    }
  }
  // Reject huge diffuse grey stains and shadow shapes. They may be safely retried
  // with improved illumination rather than appearing as a white 'cloud'.
  // Broad mid-grey patches are likely cast shadows. Dense near-black paint is
  // intentional artwork and must not be rejected as a shadow.
  let remainingInk=0,remainingDark=0,remainingColor=0;
  for(let i=0;i<N;i++)if(ink[i]||paint[i]){remainingInk++;if(luma[i]<108)remainingDark++;if(sat[i]>19)remainingColor++;}
  if(remainingInk>N*.15&&remainingColor<remainingInk*.08&&remainingDark<remainingInk*.30)return null;
  const pad=3,x0=minX-pad,y0=minY-pad,cw=maxX-minX+1+2*pad,ch=maxY-minY+1+2*pad;
  const c=canvas(cw,ch),ctx=c.getContext('2d'),out=ctx.createImageData(cw,ch),shape=ctx.createImageData(cw,ch);
  const offset=[[-2,0],[-1,0],[1,0],[2,0],[0,-2],[0,-1],[0,1],[0,2],[-1,-1],[1,-1],[-1,1],[1,1]];
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
    const xx=x+x0,yy=y+y0,i=yy*w+xx,k=(y*cw+x)*4;
    if(xx<0||yy<0||xx>=w||yy>=h||seen[i])continue;
    const j=i*3;
    shape.data[k]=colors[j];shape.data[k+1]=colors[j+1];shape.data[k+2]=colors[j+2];shape.data[k+3]=255;
    if(!ink[i]&&!paint[i])continue;
    const chroma=sat[i],edge=contrast[i];
    let alpha;
    if(!ink[i]){
      const dr=255-colors[j],dg=255-colors[j+1],db=255-colors[j+2],power=Math.hypot(dr,dg,db);
      alpha=clamp(Math.max((power-8)/34,(chroma-5)/20),.14,.96);
      for(let channel=0;channel<3;channel++)out.data[k+channel]=clamp((colors[j+channel]-255*(1-alpha))/Math.max(.001,alpha),0,255);
    }else if(chroma<18){
      // The faint pencil must be darkened, but the falling shadow is not ink.
      const solidBlack=luma[i]<108&&(255-luma[i])>112;
      alpha=solidBlack?clamp((160-luma[i])/100,.62,1):clamp((edge-3.1)/15.5,0,.94);
      if(alpha<.075)continue;
      const grey=solidBlack?clamp(luma[i],0,65):clamp(45+(18-edge)*1.25,35,88);
      out.data[k]=grey;out.data[k+1]=grey;out.data[k+2]=grey;
    }else{
      const dr=255-colors[j],dg=255-colors[j+1],db=255-colors[j+2],power=Math.hypot(dr,dg,db);
      let peak=power;
      for(const [dx,dy] of offset){const nx=xx+dx,ny=yy+dy;if(nx<0||nx>=w||ny<0||ny>=h)continue;
        const n=ny*w+nx;if(!ink[n]&&!paint[n])continue;
        const nj=n*3,rr=255-colors[nj],gg=255-colors[nj+1],bb=255-colors[nj+2],v=Math.hypot(rr,gg,bb);
        if(v>peak&&(dr*rr+dg*gg+db*bb)>power*v*.94)peak=v;
      }
      alpha=clamp((power-3)/Math.max(9,peak-3),.08,1);
      for(let channel=0;channel<3;channel++)out.data[k+channel]=clamp((colors[j+channel]-255*(1-alpha))/Math.max(.001,alpha),0,255);
    }
    out.data[k+3]=Math.round(alpha*255);
  }
  ctx.putImageData(out,0,0);
  return {canvas:c,image:typeof c.toDataURL==='function'?c.toDataURL('image/png'):null,scale:Math.max(cw/w,ch/h),features:analyse(shape),fingerprint:fingerprint(out)};
}

function fingerprint(im){let s='';const {width:w,height:h,data:d}=im;for(let y=0;y<12;y++)for(let x=0;x<12;x++){let x0=Math.floor(x*w/12),x1=Math.max(x0+1,Math.floor((x+1)*w/12)),y0=Math.floor(y*h/12),y1=Math.max(y0+1,Math.floor((y+1)*h/12)),r=0,g=0,b=0,a=0,n=0;for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){let k=(j*w+i)*4,q=d[k+3]/255;r+=d[k]*q;g+=d[k+1]*q;b+=d[k+2]*q;a+=q;n++}s+=a/n<.055?'0':String.fromCharCode(65+(Math.min(3,Math.floor(r/a/64))*16+Math.min(3,Math.floor(g/a/64))*4+Math.min(3,Math.floor(b/a/64))))}return s}
function distance(a,b){if(!a||!b||a.length!==b.length)return 1;let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n/a.length}

// Locate the narrow caudal peduncle, NOT an arbitrary 20%-wide tail rectangle.
// Uses silhouette span, so unfilled pencil-outline drawings are supported.
function fishTailRoot(profile,head){
  const w=profile.length, tailLeft=head===1;
  const span=(r)=>{
    const x=Math.max(0,Math.min(w-1,Math.round((tailLeft?r:1-r)*(w-1))));
    const vals=[];for(let j=-2;j<=2;j++)vals.push(profile[Math.max(0,Math.min(w-1,x+j))]);
    return vals.reduce((a,b)=>a+b,0)/vals.length;
  };
  const entries=[];for(let r=.10;r<=.27;r+=.012){let v=span(r);entries.push({r,v});}
  // Require fan expansion outward; otherwise refuse to invent an articulated joint.
  let best=null,bestScore=0;
  for(const e of entries){
    const outer=[e.r-.11,e.r-.08,e.r-.05].filter(r=>r>.025).map(span);
    const inner=[e.r+.07,e.r+.11].filter(r=>r<.55).map(span);
    if(!outer.length||!inner.length)continue;
    const expansion=Math.max(...outer)-e.v,body=Math.max(...inner);
    const score=expansion/(Math.max(.055,body));
    if(e.v>.035&&body>.12&&expansion>.09&&score>bestScore){best=e.r;bestScore=score;}
  }
  const rear=bestScore>.30?best:.17;
  return {root:tailLeft?rear:1-rear,confidence:Math.min(1,bestScore)};
}
function analyse(im){const {width:w,height:h,data:d}=im,N=w*h,dist=new Float32Array(N),mask=new Uint8Array(N),cols=new Float32Array(w),rows=new Float32Array(h);let count=0;for(let i=0;i<N;i++){if(d[i*4+3]>80){mask[i]=1;dist[i]=1e4;count++;cols[i%w]++;rows[(i/w)|0]++}}for(let y=1;y<h;y++)for(let x=1;x<w-1;x++){let i=y*w+x;if(mask[i])dist[i]=Math.min(dist[i],dist[i-1]+1,dist[i-w]+1,dist[i-w-1]+1.414,dist[i-w+1]+1.414)}for(let y=h-2;y>=0;y--)for(let x=w-2;x>=1;x--){let i=y*w+x;if(mask[i])dist[i]=Math.min(dist[i],dist[i+1]+1,dist[i+w]+1,dist[i+w+1]+1.414,dist[i+w-1]+1.414)}let max=0,cx=.5,cy=.5,sum=0,sx=0,sy=0;for(let i=0;i<N;i++)max=Math.max(max,dist[i]);for(let i=0;i<N;i++)if(dist[i]>max*.72){let v=dist[i]**2;sx+=(i%w)*v;sy+=((i/w)|0)*v;sum+=v}if(sum){cx=sx/sum/(w-1);cy=sy/sum/(h-1)}const tips=[];for(let i=0;i<12;i++){let ang=i*Math.PI/6, best=-1,p=null;for(let j=0;j<N;j+=2){if(!mask[j])continue;let x=(j%w)/(w-1),y=((j/w)|0)/(h-1),dx=(x-cx)*w,dy=(y-cy)*h, a=Math.atan2(dy,dx),delta=Math.abs(Math.atan2(Math.sin(a-ang),Math.cos(a-ang)));if(delta>.30)continue;let v=Math.hypot(dx,dy);if(v>best){best=v;p=[x,y]}}if(p)tips.push(p)}const mean=(a,l,r)=>{let s=0,n=0;for(let i=Math.floor(a.length*l);i<Math.ceil(a.length*r);i++){s+=a[i];n++}return s/Math.max(1,n)};let aspect=w/h,fill=count/N,top=mean(rows,.08,.34)/w,bottom=mean(rows,.65,.94)/w,mid=mean(rows,.34,.65)/w, leftNeck=mean(cols,.15,.30)/h,rightNeck=mean(cols,.70,.85)/h,head=rightNeck>leftNeck?1:-1;
// Eye cue: dark local compact marks in coloured body, towards side away from the narrow tail.
let eyeL=0,eyeR=0;for(let y=Math.floor(h*.12);y<h*.55;y++)for(let x=2;x<w-2;x++){let i=y*w+x,k=i*4;if(dist[i]>2&&Math.max(d[k],d[k+1],d[k+2])<90){if(x<w*.38)eyeL++;if(x>w*.62)eyeR++}}if(Math.max(eyeL,eyeR)>4&&Math.max(eyeL,eyeR)>2.7*Math.min(eyeL,eyeR))head=eyeR>eyeL?1:-1;
// A fish head is generally rounded; the caudal peduncle narrows BEFORE
// the tail fan opens again. Sample silhouette spans instead of counting ink
// strokes (a pencil outline has almost no filled pixels).
const profile=new Float32Array(w);
for(let x=0;x<w;x++){let first=h,last=-1;for(let y=0;y<h;y++)if(mask[y*w+x]){if(first===h)first=y;last=y;}profile[x]=last>=first?(last-first+1)/h:0;}
const binSpan=(lo,hi)=>{const a=Math.max(0,Math.floor(w*lo)),b=Math.min(w,Math.ceil(w*hi));let v=[];for(let x=a;x<b;x++)if(profile[x]>.035)v.push(profile[x]);if(!v.length)return 0;v.sort((a,b)=>a-b);return v[Math.floor((v.length-1)*.5)];};
// Evaluate both ends: neck (adjacent to body) must be narrower than
// fan (near the image edge). Reject an isolated stroke as a false tail.
const tailFan=(left)=>{let inner=left?binSpan(.18,.34):binSpan(.66,.82),outer=left?binSpan(.025,.14):binSpan(.86,.975),mid=binSpan(.38,.62);return outer>.16&&inner>.045&&mid>.15?Math.max(0,(outer-inner)/Math.max(.10,mid))*(outer/Math.max(.08,mid)):0;};
const leftTail=tailFan(true),rightTail=tailFan(false);
const forkStrong=Math.max(leftTail,rightTail)>.12&&Math.max(leftTail,rightTail)>1.55*Math.max(.015,Math.min(leftTail,rightTail));
// An unmistakably fanned tail outranks coarse neck-width and eye heuristics.
if(forkStrong)head=rightTail>leftTail?-1:1;
let branches=0,prev=0;const rowY=Math.floor(h*.76);for(let x=0;x<w;x++){let v=mask[rowY*w+x];if(v&&!prev)branches++;prev=v}let type='other',confidence=.42;
if(aspect<.66&&fill<.43&&top<.4&&branches<=3){type='plant';confidence=.72}else if(aspect<1.02&&top<mid*.88&&branches<=3&&cy<.62){type='human';confidence=.66}else if(aspect>1.42&&cy>.23&&cy<.77&&fill>.27&&branches<=3&&Math.min(leftNeck,rightNeck)<Math.max(leftNeck,rightNeck)*.78){type='fish';confidence=.81}else if(branches>=3&&top>bottom*1.12&&cy<.59){type=aspect<.94?'jelly':'octopus';confidence=.73}else if(aspect>1.22&&branches>=3){type='crab';confidence=.67}else if(cy<.43&&top>bottom*1.15&&aspect<1.1){type='jelly';confidence=.62}else if(aspect>1.35&&fill>.38){type='fish';confidence=.55}else if(aspect>.75&&aspect<1.4&&cy<.52&&branches>=2){type='octopus';confidence=.57}
let upperRuns=0,lowerRuns=0,upperSpan=0,lowerSpan=0,symBoth=0,symUnion=0,topCenter=0,lowerCenter=0;for(let y=0;y<h;y++){let runs=0,n=0,l=w,r=0;for(let x=0;x<w;x++){let v=mask[y*w+x],m=mask[y*w+w-1-x];symBoth+=(v&&m)?1:0;symUnion+=(v||m)?1:0;if(v){if(!n)runs++;n++;l=Math.min(l,x);r=Math.max(r,x)}else n=0}if(y>h*.10&&y<h*.45){upperRuns=Math.max(upperRuns,runs);upperSpan=Math.max(upperSpan,(r-l+1)/w);topCenter+=mask[y*w+Math.floor(w*.5)]}if(y>h*.60&&y<h*.93){lowerRuns=Math.max(lowerRuns,runs);lowerSpan=Math.max(lowerSpan,(r-l+1)/w);lowerCenter+=mask[y*w+Math.floor(w*.5)]}}let sym=symBoth/Math.max(1,symUnion),coreRadius=max/Math.min(w,h);topCenter/=(h*.35);lowerCenter/=(h*.33);
// Separate wide bilateral claws, vertical arms/tails and long thin leaves before generic elongation.
if(aspect>1.20&&cy>.43&&sym>.64&&(upperRuns>=3||lowerRuns>=4)&&topCenter<.84){type='crab';confidence=.78}
else if(aspect<1.04&&coreRadius<.185&&fill<.58&&(sym<.65||aspect<.51)){type='plant';confidence=.76}
else if(aspect<1.36&&cy<.59&&coreRadius>.18&&lowerRuns<=3&&topCenter>.60&&(lowerSpan<upperSpan*.77||(upperRuns>=2&&sym>.66))){type='human';confidence=.78}
else if(lowerRuns>=4&&cy<.61&&upperRuns<=3&&aspect<1.65){if(bottom<top*.72&&lowerCenter<.70){type='jelly';confidence=.81}else{type='octopus';confidence=.78}}
// Thin pen drawings have almost no filled core. A fish with a round head and triangular
// tail can otherwise be incorrectly labelled seaweed and bent like a plant.
const neckAsym=Math.max(leftNeck,rightNeck)/Math.max(.012,Math.min(leftNeck,rightNeck));
const strokeFish=fill<.23&&aspect>.74&&aspect<2.8&&neckAsym>1.65&&upperSpan>.48&&lowerSpan>.45&&sym<.65&&topCenter<.65;
if(strokeFish){type='fish';confidence=.74;
  // In outline drawings the pointed snout has *less* ink than the wide
  // triangular tail fan. The old neck heuristic reversed this pencil fish.
  if(!forkStrong)head=leftNeck<rightNeck?-1:1;
  if(!forkStrong&&Math.max(eyeL,eyeR)>7&&Math.max(eyeL,eyeR)>3*Math.min(eyeL,eyeR))head=eyeR>eyeL?1:-1;
}
// A clear constricted caudal peduncle plus expanded tail fan identifies a fish,
// even if outline strokes were counted as multiple crab-like branches.
if(forkStrong&&aspect>1.25&&aspect<3.8&&fill<.55){type='fish';confidence=Math.max(confidence,.84);}
// Long, sparsely inked horizontal animal outlines should not default to a waving generic creature.
if(type==='other'&&aspect>1.35&&fill<.32&&branches<=3&&sym<.9){type='fish';confidence=.53}
// Unusually symmetrical silhouettes may be other animals; don't undo a clear pen-fish cue.
if(type==='fish'&&!strokeFish&&(sym>.92||upperRuns>=6||lowerRuns>=6)){type='other';confidence=.50}
const tailJoint=fishTailRoot(profile,head);
return {cx,cy,head,tailRoot:tailJoint.root,tailConfidence:tailJoint.confidence,tips,aspect,fill,branches,type,confidence,metrics:{top,bottom,mid,leftNeck,rightNeck,upperRuns,lowerRuns,upperSpan,lowerSpan,sym,topCenter,lowerCenter,coreRadius}}}
function fromSource(source,{requireFrame=true,detectOnly=false}={}){let sw=source.videoWidth||source.naturalWidth||source.width,sh=source.videoHeight||source.naturalHeight||source.height;if(!sw||!sh)return {frame:null,result:null};let ratio=Math.min(1,720/Math.max(sw,sh)),w=Math.max(1,Math.round(sw*ratio)),h=Math.max(1,Math.round(sh*ratio)), c=canvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(source,0,0,w,h);let im=ctx.getImageData(0,0,w,h),frame=detectFrame(im);if((!frame&&requireFrame)||detectOnly)return {frame,result:null,w,h};let corrected;if(frame){const scale=Math.min(1,1500/Math.max(sw,sh)),hi=canvas(Math.round(sw*scale),Math.round(sh*scale)),hx=hi.getContext('2d',{willReadFrequently:true});hx.drawImage(source,0,0,hi.width,hi.height);corrected=warp(hx.getImageData(0,0,hi.width,hi.height),frame.map(p=>[p[0]*hi.width/w,p[1]*hi.height/h]))}else{const tmp=canvas(S,S),tc=tmp.getContext('2d');tc.fillStyle='white';tc.fillRect(0,0,S,S);let f=Math.min((S-20)/sw,(S-20)/sh);tc.drawImage(source,(S-sw*f)/2,(S-sh*f)/2,sw*f,sh*f);corrected=tc.getImageData(0,0,S,S)}return {frame,result:segment(corrected),w,h}}
globalThis.Vision={fromSource,detectFrame,warp,segment,analyse,fingerprint,distance,canvas};})();
