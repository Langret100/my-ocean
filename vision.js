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
  // Fit a smooth, spatially varying paper reference. Dark tiles occupied by
  // paint are outliers, not a new white point; dark *paper* remains valid when
  // its brightness follows the surrounding illumination gradient.
  const references=[];
  const basis=(x,y)=>[1,x,y,x*x,x*y,y*y,x*x*x,x*x*y,x*y*y,y*y*y];
  const light=v=>.299*v[0]+.587*v[1]+.114*v[2];
  for(let ty=0;ty<th;ty++)for(let tx=0;tx<tw;tx++){
    const samples=[];
    for(let y=ty*tile;y<Math.min(h,(ty+1)*tile);y+=3)
      for(let x=tx*tile;x<Math.min(w,(tx+1)*tile);x+=3){
        const k=(y*w+x)*4,r=d[k],g=d[k+1],b=d[k+2];
        if(Math.max(r,g,b)-Math.min(r,g,b)<48)samples.push([r,g,b]);
      }
    samples.sort((a,b)=>light(a)-light(b));
    const ref=samples.length>=10?samples[Math.floor((samples.length-1)*.82)]:null;
    references.push({ref,f:basis(2*(tx+.5)/tw-1,2*(ty+.5)/th-1),tx,ty,weight:ref?1:0});
  }
  if(references.filter(v=>v.ref).length<12)return null;
  function fit(channel){
    const n=10,m=Array.from({length:n},()=>new Float64Array(n+1));
    for(const {ref,f,weight} of references){if(!ref||!weight)continue;
      for(let i=0;i<n;i++){for(let j=0;j<n;j++)m[i][j]+=weight*f[i]*f[j];m[i][n]+=weight*f[i]*ref[channel];}}
    for(let i=0;i<n;i++)m[i][i]+=.015;
    for(let i=0;i<n;i++){
      let k=i;for(let j=i+1;j<n;j++)if(Math.abs(m[j][i])>Math.abs(m[k][i]))k=j;
      [m[i],m[k]]=[m[k],m[i]];const v=m[i][i];if(Math.abs(v)<1e-8)return null;
      for(let j=i;j<=n;j++)m[i][j]/=v;
      for(let k=0;k<n;k++)if(k!==i){const v=m[k][i];for(let j=i;j<=n;j++)m[k][j]-=v*m[i][j];}
    }
    return m.map(r=>r[n]);
  }
  const predict=(f,c)=>f.reduce((sum,v,i)=>sum+v*c[i],0);
  let coeff;
  for(let pass=0;pass<5;pass++){
    coeff=[0,1,2].map(fit);if(coeff.some(v=>!v))return null;
    for(const v of references){if(!v.ref)continue;
      const expected=light(coeff.map(c=>predict(v.f,c))),error=light(v.ref)-expected;
      // Asymmetric robust weighting: ink lowers brightness, not vice versa.
      v.weight=error<0?Math.min(1,9/Math.max(9,-error))**3:Math.min(1,24/Math.max(24,error));
    }
  }
  const residuals=references.map(v=>{
    if(!v.ref||v.weight<.3)return null;
    return coeff.map((c,ch)=>clamp(v.ref[ch]-predict(v.f,c),-24,24));
  });
  const whites=references.map(v=>{
    let total=0,delta=[0,0,0];
    for(let yy=Math.max(0,v.ty-2);yy<=Math.min(th-1,v.ty+2);yy++)for(let xx=Math.max(0,v.tx-2);xx<=Math.min(tw-1,v.tx+2);xx++){
      const r=residuals[yy*tw+xx];if(!r)continue;
      const weight=1/(1+3*((xx-v.tx)**2+(yy-v.ty)**2));total+=weight;for(let c=0;c<3;c++)delta[c]+=r[c]*weight;
    }
    return coeff.map((c,ch)=>clamp(predict(v.f,c)+(total?delta[ch]/total:0),48,255));
  });
  const colors=new Uint8Array(N*3),luma=new Float32Array(N),sat=new Uint8Array(N);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,k=i*4,j=i*3,ax=clamp(x/tile-.5,0,tw-1),ay=clamp(y/tile-.5,0,th-1),tx=Math.floor(ax),ty=Math.floor(ay),fx=ax-tx,fy=ay-ty,t1=Math.min(tw-1,tx+1),u1=Math.min(th-1,ty+1);
    let hi=0,lo=255;
    for(let ch=0;ch<3;ch++){
      const paper=(whites[ty*tw+tx][ch]*(1-fx)+whites[ty*tw+t1][ch]*fx)*(1-fy)+(whites[u1*tw+tx][ch]*(1-fx)+whites[u1*tw+t1][ch]*fx)*fy;
      const v=clamp(d[k+ch]*255/Math.max(48,paper),0,255);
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
  const contrast=new Float32Array(N),ink=new Uint8Array(N),strong=new Uint8Array(N);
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
    const solidBlack=luma[i]<120&&loss>125;
    const j=i*3,deficit=255-Math.min(colors[j],colors[j+1],colors[j+2]);
    // Yellow and pastel ink can have almost white luminance but a distinct
    // deficit in one channel. Do not require both chroma and dark luminance.
    const pigment=ch>=18&&deficit>=21,stroke=edge>8&&loss>13;
    if(solidBlack||pigment||stroke||(ch>=10&&deficit>=14&&edge>2)){
      strong[i]=solidBlack||pigment||(edge>15&&loss>25)?1:0;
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
    let seeds=0;for(let j=0;j<tail;j++)seeds+=strong[queue[j]];
    if(tail>=12&&seeds>=Math.max(3,tail*.025))components.push(queue.slice(0,tail));
    else for(let j=0;j<tail;j++)ink[queue[j]]=0;
  }
  // A warped frame can be curved or tilted. Strip long detached lines at
  // ANY edge, not just the bottom. A line connected to a drawing is ambiguous:
  // refuse that scan rather than accidentally flooding the whole paper.
  for(let z=components.length-1;z>=0;z--){
    const comp=components[z];let lx=w,rx=-1,ty=h,by=-1,edge=0,dark=0,pigment=0;
    for(const i of comp){const x=i%w,y=(i/w)|0;lx=Math.min(lx,x);rx=Math.max(rx,x);ty=Math.min(ty,y);by=Math.max(by,y);
      if(x<12||x>=w-12||y<12||y>=h-12)edge++;
      if(luma[i]<120)dark++;if(sat[i]>=18)pigment++;
    }
    const bw=rx-lx+1,bh=by-ty+1,atEdge=lx<12||rx>=w-12||ty<12||by>=h-12;
    const longLine=(bw>w*.35&&bh<=Math.max(10,bw*.06)&&(ty>h*.63||by<h*.27))||
      (bh>h*.35&&bw<=Math.max(10,bh*.06)&&(lx>w*.73||rx<w*.27));
    let edgeX=0,edgeY=0;
    for(const i of comp){const x=i%w,y=(i/w)|0;if(x>=rx-7||x<=lx+7)edgeX++;if(y>=by-7||y<=ty+7)edgeY++;}
    const frameShape=bw>w*.19&&bh>h*.34&&comp.length>=120&&edgeX/comp.length>.53&&edgeY/comp.length>.22;
    const edgeRemnant=atEdge&&(bw>w*.48||bh>h*.48)&&edge/comp.length>.28;
    const diffuse=atEdge&&(bw>w*.35||bh>h*.35)&&comp.length/(bw*bh)>.27&&dark/comp.length<.10&&pigment/comp.length<.12;
    if(longLine||frameShape||edgeRemnant||diffuse){
      for(const i of comp)ink[i]=0;components.splice(z,1);
    }
  }
  if(!components.length)return null;
  const maxSize=Math.max(...components.map(a=>a.length));
  if(maxSize<40)return null;
  const main=components.reduce((a,b)=>a.length>=b.length?a:b);
  let ml=w,mr=0,mt=h,mb=0;
  for(const i of main){const x=i%w,y=(i/w)|0;ml=Math.min(ml,x);mr=Math.max(mr,x);mt=Math.min(mt,y);mb=Math.max(mb,y);}
  for(const comp of components){
    let near=false;for(const i of comp){const x=i%w,y=(i/w)|0;if(x>=ml-18&&x<=mr+18&&y>=mt-18&&y<=mb+18){near=true;break;}}
    if(comp.length<Math.max(12,maxSize*.012)||(!near&&comp.length<maxSize*.04))for(const i of comp)ink[i]=0;
  }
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
  // Reject huge diffuse grey stains and shadow shapes. They may be safely retried
  // with improved illumination rather than appearing as a white 'cloud'.
  // Broad mid-grey patches are likely cast shadows. Dense near-black paint is
  // intentional artwork and must not be rejected as a shadow.
  // Do not reject a large grey drawing solely because it has no chroma.
  // The frame/exterior checks above still reject page-sized artefacts.
  const pad=3,x0=minX-pad,y0=minY-pad,cw=maxX-minX+1+2*pad,ch=maxY-minY+1+2*pad;
  const c=canvas(cw,ch),ctx=c.getContext('2d'),out=ctx.createImageData(cw,ch),shape=ctx.createImageData(cw,ch);
  // Render independently of the contour seed mask. A continuous painted
  // interior need not contain a local gradient. Only the exterior edge is
  // anti-aliased; interior pigment retains its corrected RGB and opacity.
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
    const xx=x+x0,yy=y+y0,i=yy*w+xx,k=(y*cw+x)*4;
    if(xx<0||yy<0||xx>=w||yy>=h||seen[i])continue;
    const j=i*3,chroma=sat[i],loss=255-luma[i];
    const deficit=255-Math.min(colors[j],colors[j+1],colors[j+2]);
    shape.data[k]=colors[j];shape.data[k+1]=colors[j+1];shape.data[k+2]=colors[j+2];shape.data[k+3]=255;
    const interior=!seen[i-1]&&!seen[i+1]&&!seen[i-w]&&!seen[i+w];
    const pigment=chroma>=9&&deficit>=14;
    const neutral=loss>=24;
    const stroke=ink[i]&&contrast[i]>8&&loss>=13;
    // At the outside boundary only, use measured weak pigment to preserve AA.
    // Never extend the silhouette or fill unpainted regions by neighbour colour.
    const softEdge=!interior&&ink[i]&&deficit>=12&&(chroma>=7||loss>=13);
    if(!pigment&&!neutral&&!stroke&&!softEdge)continue;
    let alpha=1;
    if(!interior){
      alpha=clamp(Math.max((deficit-8)/24,(loss-8)/32),.15,1);
    }
    for(let c=0;c<3;c++)out.data[k+c]=clamp((colors[j+c]-255*(1-alpha))/alpha,0,255);
    out.data[k+3]=Math.round(alpha*255);
  }
  // Small white highlights inside genuinely painted regions (eyes, goggles)
  // must not become holes through to the ocean. Large unpainted interiors and
  // open spaces between limbs still stay transparent.
  const visited=new Uint8Array(cw*ch),holes=new Int32Array(cw*ch);
  for(let start=0;start<cw*ch;start++){
    if(visited[start]||!shape.data[start*4+3]||out.data[start*4+3]>=128)continue;
    let head=0,tail=1,boundary=0,painted=0,open=false;holes[0]=start;visited[start]=1;
    while(head<tail){const i=holes[head++],x=i%cw,y=(i/cw)|0;
      for(const n of [x>0?i-1:-1,x<cw-1?i+1:-1,y>0?i-cw:-1,y<ch-1?i+cw:-1]){
        if(n<0||!shape.data[n*4+3]){open=true;continue;}
        if(out.data[n*4+3]>=128){boundary++;const k=n*4;if(out.data[k+3]>200)painted++;continue;}
        if(!visited[n]){visited[n]=1;holes[tail++]=n;}
      }
    }
    if(!open&&tail<=Math.min(400,cw*ch*.009)&&boundary&&painted/boundary>.45){
      for(let j=0;j<tail;j++){const k=holes[j]*4;for(let c=0;c<3;c++)out.data[k+c]=shape.data[k+c];out.data[k+3]=255;}
    }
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
// Narrow upright figures: look for two substantial legs across many rows
// and a head/neck transition. Counting the maximum number of tiny runs alone
// mislabels divers as jellyfish when flippers or highlights split a few rows.
if(aspect<.95&&aspect>.27&&coreRadius>.17&&cy<.48&&topCenter>.67){
  let two=0,rowsTested=0,neck=1,headSpan=0;
  for(let y=Math.floor(h*.08);y<Math.floor(h*.92);y++){
    let runs=[],start=-1;
    for(let x=0;x<=w;x++){const on=x<w&&mask[y*w+x];if(on&&start<0)start=x;if(!on&&start>=0){if(x-start>=Math.max(3,w*.035))runs.push([start,x]);start=-1;}}
    const span=runs.length?(runs[runs.length-1][1]-runs[0][0])/w:0;
    if(y<h*.29)headSpan=Math.max(headSpan,span);
    if(y>h*.28&&y<h*.40&&span>0)neck=Math.min(neck,span);
    if(y>h*.67){rowsTested++;if(runs.length===2&&runs[1][0]-runs[0][1]>w*.035&&runs.every(r=>r[1]-r[0]>w*.055))two++;}
  }
  if(headSpan>.35&&neck<headSpan*.84&&two>rowsTested*.52){type='human';confidence=.82;}
}
const tailJoint=fishTailRoot(profile,head);
return {cx,cy,head,tailRoot:tailJoint.root,tailConfidence:tailJoint.confidence,tips,aspect,fill,branches,type,confidence,metrics:{top,bottom,mid,leftNeck,rightNeck,upperRuns,lowerRuns,upperSpan,lowerSpan,sym,topCenter,lowerCenter,coreRadius}}}
function fromSource(source,{requireFrame=true,detectOnly=false}={}){let sw=source.videoWidth||source.naturalWidth||source.width,sh=source.videoHeight||source.naturalHeight||source.height;if(!sw||!sh)return {frame:null,result:null};let ratio=Math.min(1,720/Math.max(sw,sh)),w=Math.max(1,Math.round(sw*ratio)),h=Math.max(1,Math.round(sh*ratio)), c=canvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(source,0,0,w,h);let im=ctx.getImageData(0,0,w,h),frame=detectFrame(im);if((!frame&&requireFrame)||detectOnly)return {frame,result:null,w,h};let corrected;if(frame){const scale=Math.min(1,1500/Math.max(sw,sh)),hi=canvas(Math.round(sw*scale),Math.round(sh*scale)),hx=hi.getContext('2d',{willReadFrequently:true});hx.drawImage(source,0,0,hi.width,hi.height);corrected=warp(hx.getImageData(0,0,hi.width,hi.height),frame.map(p=>[p[0]*hi.width/w,p[1]*hi.height/h]))}else{const tmp=canvas(S,S),tc=tmp.getContext('2d');tc.fillStyle='white';tc.fillRect(0,0,S,S);let f=Math.min((S-20)/sw,(S-20)/sh);tc.drawImage(source,(S-sw*f)/2,(S-sh*f)/2,sw*f,sh*f);corrected=tc.getImageData(0,0,S,S)}return {frame,result:segment(corrected),w,h}}
globalThis.Vision={fromSource,detectFrame,warp,segment,analyse,fingerprint,distance,canvas};})();
