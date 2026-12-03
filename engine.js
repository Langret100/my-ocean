(()=>{'use strict';const CREATURE_SCALE=.7;const W=1920,H=1080,TAU=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),rnd=(a,b)=>a+Math.random()*(b-a),mix=(a,b,t)=>a+(b-a)*t, types={fish:0,human:1,crab:2,octopus:3,jelly:4,plant:5,other:6};
// One coordinate convention for both GPU and Canvas. The tail is at the
// opposite side of the original artwork from the detected head, regardless
// of how the sprite is flipped on screen.
function fishTailRoot(f){const left=(f.head||1)>0,raw=Number(f.tailRoot);return Number.isFinite(raw)&&raw>0&&raw<1?(left?clamp(raw,.12,.225):clamp(raw,.775,.88)):(left?.19:.81)}
// Continuous two-stage tail flex: a small bend in the narrow rear peduncle,
// graduating into a full flap in the fin. The broad torso receives no bend.
function fishTailWeight(u,root,head){
  // Tail-root is the fin/peduncle joint. At this joint the narrow body end
  // must flex visibly; fade ONLY across the short peduncle toward the torso.
  const left=head>0;
  const start=left?Math.min(.37,root+.14):Math.max(.63,root-.14);
  const q=clamp(left?(start-u)/(start-root):(u-start)/(root-start),0,1);
  const joint=q*q*(3-2*q);
  const finDepth=left?clamp((root-u)/Math.max(root,.01),0,1):clamp((u-root)/Math.max(1-root,.01),0,1);
  const fin=finDepth*finDepth*(3-2*finDepth);
  return joint*(.48+.52*fin);
}
class MeshRenderer{constructor(c){this.c=c;let gl=c.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:true,powerPreference:'high-performance'});if(!gl)throw Error('WebGL unavailable');this.gl=gl;const vs=`attribute vec2 aUV; uniform vec2 uSize,uPos,uCore;uniform float uTailRoot;uniform float uHead,uFacing,uTime,uType,uAngle,uAlpha,uSeed,uWave,uSpeed;uniform vec2 uTips[12];varying vec2 vUV;varying float vAlpha;void main(){vec2 p=aUV;vec2 d=p-uCore;float t=uTime+uSeed;float beat=t;vec2 tipMove=vec2(0.);
// Art-based tip rig: independently flex extremities while keeping the torso near the centroid stable.
for(int j=0;j<12;j++){vec2 tip=uTips[j];if(tip.x>1.5)continue;
  vec2 delta=(p-tip)*vec2(uSize.x/max(1.,uSize.y),1.);
  float r2=dot(delta,delta);float influence=exp(-r2/0.029)*smoothstep(.10,.36,length(tip-uCore));
  float beat=t*(uType<.5?5.2:uType<1.5?3.6:uType<2.5?5.6:3.3)+float(j)*1.67+tip.x*2.5;
  tipMove+=vec2(sin(beat)*.044,cos(beat*.86)*.064)*influence;
}

if(uType<.5){
  // Artwork-local tail only. uHead=+1 means tail at left, -1 at right.
  float start=uHead>0. ? min(.37,uTailRoot+.14) : max(.63,uTailRoot-.14);
  float q=uHead>0. ? (start-p.x)/max(.01,start-uTailRoot) : (p.x-start)/max(.01,uTailRoot-start);
  float joint=clamp(q,0.,1.);
  joint=joint*joint*(3.-2.*joint);
  float finDepth=uHead>0. ? clamp((uTailRoot-p.x)/max(.01,uTailRoot),0.,1.) : clamp((p.x-uTailRoot)/max(.01,1.-uTailRoot),0.,1.);
  float fin=finDepth*finDepth*(3.-2.*finDepth);
  float eased=joint*(.48+.52*fin);
  float tail=uHead>0. ? clamp((start-p.x)/max(.01,start),0.,1.) : clamp((p.x-start)/max(.01,1.-start),0.,1.);
  float flap=sin(t*(4.+uSpeed*1.5)+tail*1.8);
  p.y+=flap*.12*eased;
  p.x+=sin(t*4.+tail*1.8)*.012*eased;
}else if(uType<1.5){
  // Human/mermaid: stationary torso, arms at far sides, kicking legs below hips.
  float side=smoothstep(.21,.43,abs(p.x-uCore.x));
  float arm=side*(1.-smoothstep(.48,.68,p.y));
  float leg=smoothstep(.75,.91,p.y);
  float left=p.x<uCore.x?-1.:1.;
  p.y+=sin(beat*4.5+left*1.5)*.026*arm;
  p.x+=sin(beat*4.1+left*2.0)*.015*arm;
  p.x+=sin(beat*5.1+left*2.3)*.025*leg*side;
  if(uWave>0.)p.y-=uWave*.10*arm*smoothstep(.5,.86,p.x);
}else if(uType<2.5){
  // Crab/lobster: rigid shell, motion restricted to extremities outside its centre.
  float side=smoothstep(.26,.46,abs(p.x-uCore.x));
  float claw=side*(1.-smoothstep(.37,.55,p.y));
  float feet=side*smoothstep(.77,.90,p.y);
  float lr=p.x<uCore.x?-1.:1.;
  p.y+=sin(beat*5.0+lr*2.0)*.028*claw;
  p.x+=cos(beat*7.0+lr)*.014*feet;
  p.y+=sin(beat*6.0+lr)*.012*feet;
}else if(uType<3.5){
  // Octopus: stationary mantle/head; isolated lower tentacle tips curl.
  float t0=smoothstep(.66,.94,p.y);
  float lane=floor(p.x*7.0);
  p.x+=sin(beat*3.4+lane*1.2+p.y*4.0)*.033*t0;
  p.y+=cos(beat*2.6+lane*1.8)*.010*t0;
}else if(uType<4.5){
  // Jellyfish: slight bell contraction; thin lower tentacles drift independently.
  float cap=(1.-smoothstep(.32,.56,p.y));
  float fringe=smoothstep(.64,.96,p.y);
  p.x=uCore.x+(p.x-uCore.x)*(1.+sin(beat*2.8)*.025*cap);
  p.y+=sin(beat*2.8)*.012*cap;
  p.x+=sin(beat*2.5+floor(p.x*8.)*1.2+p.y*3.)*.030*fringe;
}else if(uType<5.5){
  // Plants are the only category allowed to sway from a fixed root at the bottom.
  float loose=pow(1.-smoothstep(.12,.96,p.y),1.7);
  p.x+=sin(beat*1.35+p.y*3.2)*.052*loose;
}else{
  // An unrecognised drawing does not receive arbitrary full-body deformation.
}
vec2 pos=(p-.5)*uSize;pos.x*=uFacing;float s=sin(uAngle),c=cos(uAngle);pos=mat2(c,s,-s,c)*pos+uPos;gl_Position=vec4(pos.x/960.-1.,1.-pos.y/540.,0.,1.);vUV=aUV;vAlpha=uAlpha;}`;const fs=`precision mediump float;uniform sampler2D uTex;varying vec2 vUV;varying float vAlpha;void main(){vec4 c=texture2D(uTex,vUV);if(c.a<.025)discard;gl_FragColor=vec4(c.rgb,c.a*vAlpha);}`;function shader(t,s){let a=gl.createShader(t);gl.shaderSource(a,s);gl.compileShader(a);if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a));return a}let pr=gl.createProgram();gl.attachShader(pr,shader(gl.VERTEX_SHADER,vs));gl.attachShader(pr,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);this.pr=pr;this.u={};for(let n of ['uSize','uPos','uCore','uTailRoot','uHead','uSpeed','uTips[0]','uFacing','uTime','uType','uAngle','uAlpha','uSeed','uWave','uTex'])this.u[n]=gl.getUniformLocation(pr,n);let vertices=[],idx=[],nx=27,ny=23;for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++)vertices.push(x/nx,y/ny);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){let i=y*(nx+1)+x;idx.push(i,i+1,i+nx+1,i+1,i+nx+2,i+nx+1)}let vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);let l=gl.getAttribLocation(pr,'aUV');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);let ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW);this.n=idx.length;gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);gl.uniform1i(this.u.uTex,0);this.mode='WebGL';}
tex(e){const gl=this.gl;if(e.texture)return;let t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,e.img);e.texture=t;}
remove(e){if(e.texture)this.gl.deleteTexture(e.texture);e.texture=null}
draw(items,t){let g=this.gl,u=this.u;g.viewport(0,0,this.c.width,this.c.height);g.clear(g.COLOR_BUFFER_BIT);g.useProgram(this.pr);g.uniform1f(u.uTime,t);for(let e of items){if(!e.img||!e.img.complete||!e.img.naturalWidth||e.alpha<=0||e.zoom<=0)continue;if(e.textureFailed)continue;try{this.tex(e)}catch(err){e.textureFailed=true;console.warn('texture decode',err);continue}g.bindTexture(g.TEXTURE_2D,e.texture);let f=e.data.features||{};g.uniform2f(u.uCore,f.cx??.5,f.cy??.5);g.uniform1f(u.uTailRoot,fishTailRoot(f));g.uniform2f(u.uSize,e.w*e.zoom,e.h*e.zoom);g.uniform2f(u.uPos,e.x,e.y);g.uniform1f(u.uHead,f.head||1);g.uniform1f(u.uSpeed,Math.hypot(e.vx,e.vy)/110);if(!e.tipUniform||e.tipSource!==f.tips){let arr=new Float32Array(24);arr.fill(4);(f.tips||[]).slice(0,12).forEach((p,j)=>{arr[j*2]=p[0];arr[j*2+1]=p[1]});e.tipUniform=arr;e.tipSource=f.tips}g.uniform2fv(u['uTips[0]'],e.tipUniform);g.uniform1f(u.uFacing,e.face);g.uniform1f(u.uType,types[e.data.type]??6);g.uniform1f(u.uAngle,e.angle);g.uniform1f(u.uAlpha,e.alpha);g.uniform1f(u.uSeed,e.seed);g.uniform1f(u.uWave,e.exit?.kind==='wave'?Math.pow(Math.sin(Math.PI*clamp((t-e.exit.start)/1.15,0,1)),.8):0);g.drawElements(g.TRIANGLES,this.n,g.UNSIGNED_SHORT,0)}}}
class CanvasRenderer{constructor(c){c.width=1440;c.height=810;this.ctx=c.getContext('2d',{alpha:true});this.ctx.setTransform(.75,0,0,.75,0,0);this.mode='Canvas 2D';this.count=0}remove(){}
// Reference-version continuous fish strips, with body sway reduced and tail beat preserved.
strips(c,e,t){const a=e.img,k=e.data.type,f=e.data.features||{},fish=k==='fish',plant=k==='plant',jelly=k==='jelly',octo=k==='octopus',n=this.count>12?16:24,w=e.w,h=e.h,phase=t+e.seed,vel=Math.hypot(e.vx,e.vy);const deform=u=>{if(fish){let root=fishTailRoot(f),tail=fishTailWeight(u,root,f.head||1);let depth=(f.head||1)>0?clamp((root-u)/root,0,1):clamp((u-root)/(1-root),0,1);return Math.sin(phase*(4+vel/80)+depth*1.8)*.12*tail*h}let q=plant?Math.pow(1-u,1.5):jelly||octo?clamp((u-(f.cy??.4))/.55,0,1):u*u;return Math.sin(phase*(plant?1.6:jelly?2.7:4)+u*8)*w*(plant?.16:.10)*q};const stretch=u=>jelly?1+Math.sin(phase*3.1)*.10*(1-clamp((u-(f.cy??.4))/.55,0,1)):octo?1+Math.sin(phase*3)*.035:1;const base=c.getTransform();for(let i=0;i<n;i++){let u=i/n,v=(i+1)/n,offset=deform(u),slope=(deform(v)-offset)/((fish?w:h)/n);c.setTransform(base);if(fish){c.translate(-w/2+w*u,-h/2+offset);c.transform(1,slope,0,1,0,0);let sw=a.width/n;c.drawImage(a,sw*i,0,sw,a.height,0,0,w/n+.85,h)}else{let sc=stretch((u+v)/2);c.translate(-w*sc/2+offset,-h/2+h*u);c.transform(1,0,slope,1,0,0);let sh=a.height/n;c.drawImage(a,0,sh*i,a.width,sh,0,0,w*sc,h/n+.85)}}c.setTransform(base)}
// Piecewise, joint-localized Canvas fallback. Unlike sheared full-body strips,
// source artwork is split once per frame into rigid pieces and only the limbs move.
rig(c,e,t){
  const a=e.img,w=e.w,h=e.h,k=e.data.type,f=e.data.features||{},phase=t+e.seed;
  const part=(x0,y0,x1,y1,pivotX,pivotY,angle)=>{
    x0=clamp(x0,0,1);x1=clamp(x1,0,1);y0=clamp(y0,0,1);y1=clamp(y1,0,1);
    if(x1<=x0||y1<=y0)return;
    let sx=a.width*x0,sy=a.height*y0,sw=a.width*(x1-x0),sh=a.height*(y1-y0);
    c.save();c.translate((pivotX-.5)*w,(pivotY-.5)*h);c.rotate(angle);
    c.drawImage(a,sx,sy,sw,sh,(x0-pivotX)*w,(y0-pivotY)*h,(x1-x0)*w,(y1-y0)*h);c.restore();
  };
  if(k==='fish'){c.drawImage(a,-w/2,-h/2,w,h);}else if(k==='jelly'){
    // Jellyfish: rigid bell plus independently drifting dangling tentacles.
    part(0,0,1,.63,.5,.5,0);
    for(let i=0;i<7;i++){
      const x0=i/7,x1=(i+1)/7, mid=(x0+x1)/2;
      part(x0,.63,x1,1,mid,.63,Math.sin(phase*2.6+i*1.18)*.095);
    }
  }else if(k==='octopus'){
    // Octopus: whole mantle is rigid; eight approximate tentacle zones swing below it.
    part(0,0,1,.66,.5,.5,0);
    for(let i=0;i<8;i++){
      let x0=i/8,x1=(i+1)/8,mid=(x0+x1)/2;
      part(x0,.66,x1,1,mid,.66,Math.sin(phase*3.1+i*1.07)*.105);
    }
  }else if(k==='human'){
    // Upright human/mermaid: torso never rotates, left/right arms and feet only.
    part(.22,0,.78,.72,.5,.5,0);
    part(0,0,.22,.58,.22,.25,Math.sin(phase*3.9)*.13);
    part(.78,0,1,.58,.78,.25,-Math.sin(phase*3.9)*.13);
    part(0,.72,.5,1,.43,.72,Math.sin(phase*4.3)*.065);
    part(.5,.72,1,1,.57,.72,-Math.sin(phase*4.3)*.065);
  }else if(k==='crab'){
    // Crab/lobster: shell static, side claws and outer walking legs articulate.
    part(.24,0,.76,.77,.5,.5,0);
    part(0,0,.24,.57,.24,.40,Math.sin(phase*5.2)*.13);
    part(.76,0,1,.57,.76,.40,-Math.sin(phase*5.2)*.13);
    part(0,.77,.5,1,.28,.77,Math.sin(phase*5.9)*.09);
    part(.5,.77,1,1,.72,.77,-Math.sin(phase*5.9)*.09);
  }else c.drawImage(a,-w/2,-h/2,w,h);
}
draw(items,t){let c=this.ctx;this.count=items.length;c.clearRect(0,0,W,H);for(let e of items){if(!e.img?.naturalWidth)continue;c.save();c.translate(e.x,e.y);c.rotate(e.angle);c.scale(e.face*e.zoom,e.zoom);c.globalAlpha=e.alpha;if(e.data.type==='fish')this.strips(c,e,t);else if(['human','crab','octopus','jelly'].includes(e.data.type))this.rig(c,e,t);else c.drawImage(e.img,-e.w/2,-e.h/2,e.w,e.h);c.restore()}}}
class AudioFX{constructor(){this.on=false;this._volume=.55;this._musicVolume=.48;this.ctx=null;this.bank={};for(let name of ['ambient','splash','bubbles','sand']){let a=new Audio('assets/'+name+'.mp3');a.preload='auto';a.loop=name==='ambient';this.bank[name]=a}this.music=new Audio('assets/bgm.mp3');this.music.loop=true;this.music.preload='auto';this.ambient=this.bank.ambient;this.trackURL=null;this.musicName='Zirty Aqua (기본 음악)';this.volume=.55;this.musicVolume=.48}
get volume(){return this._volume}
set volume(v){this._volume=clamp(v,0,1);for(let [k,a] of Object.entries(this.bank)){if(k==='ambient')continue;a.volume=this._volume*(k==='splash'?.87:.62)}this.ambient.volume=.025*this._volume}
get musicVolume(){return this._musicVolume}
set musicVolume(v){this._musicVolume=clamp(v,0,1);this.music.volume=this._musicVolume}
async setMusicFile(file){if(!file||!(file.type.startsWith('audio/')||/\.(mp3|m4a|wav|ogg|aac)$/i.test(file.name||'')))throw Error('음악 파일 형식이 아닙니다');const src=URL.createObjectURL(file),next=new Audio(src);next.preload='auto';next.loop=true;next.volume=this._musicVolume;const old=this.music,oldURL=this.trackURL;this.music=next;this.trackURL=src;this.musicName=file.name||'선택한 배경음악';old.pause();if(oldURL)URL.revokeObjectURL(oldURL);if(this.on){try{await next.play()}catch{ /* 브라우저 재생 허용 전이면 첫 터치에서 재생 */ }}return true}
async resetMusic(){const old=this.music,url=this.trackURL;this.music=new Audio('assets/bgm.mp3');this.music.preload='auto';this.music.loop=true;this.music.volume=this._musicVolume;this.trackURL=null;this.musicName='Zirty Aqua (기본 음악)';old.pause();if(url)URL.revokeObjectURL(url);if(this.on)try{await this.music.play()}catch{}return true}
async toggle(force){this.on=force??!this.on;if(!this.on){this.music.pause();for(let a of Object.values(this.bank))a.pause();return false}try{this.ctx=this.ctx||new (window.AudioContext||window.webkitAudioContext)();await Promise.all([this.ctx.resume(),this.music.play()]);this.ambient.volume=.025*this._volume;this.ambient.play().catch(()=>{});return true}catch(err){console.warn('음악 재생이 차단됐어요. 클릭 후 다시 켜 주세요.',err);this.on=false;this.music.pause();this.ambient.pause();for(let a of Object.values(this.bank))a.pause();return false}}
sample(k){let a=this.bank[k];if(!this.on||!a||a.readyState<2)return false;try{a.currentTime=0;a.play()?.catch(()=>{});return true}catch{return false}}
play(kind){if(!this.on||!this.ctx||this.ctx.state!=='running')return;let a=this.ctx,t=a.currentTime,vol=this.volume;const tone=(f1,f2,d,at=0,amp=.12,w='sine')=>{let o=a.createOscillator(),g=a.createGain();o.type=w;o.frequency.setValueAtTime(f1,t+at);o.frequency.exponentialRampToValueAtTime(f2,t+at+d);g.gain.setValueAtTime(.001,t+at);g.gain.linearRampToValueAtTime(amp*vol+.001,t+at+.018);g.gain.exponentialRampToValueAtTime(.001,t+at+d);o.connect(g).connect(a.destination);o.start(t+at);o.stop(t+at+d+.02)};const noise=(d,at,amp,from,to)=>{let b=a.createBuffer(1,Math.ceil(a.sampleRate*d),a.sampleRate),x=b.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/x.length);let s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=b;f.type='bandpass';f.frequency.setValueAtTime(from,t+at);f.frequency.exponentialRampToValueAtTime(to,t+at+d);g.gain.value=amp*vol;s.connect(f).connect(g).connect(a.destination);s.start(t+at)};if(kind==='arrive'){[523,659,784,1047].forEach((f,i)=>tone(f,f*.98,.32,i*.07,.075))}else if(kind==='splash'){if(!this.sample('splash')){noise(.22,0,.40,1500,350);noise(.46,.04,.50,540,95);tone(115,55,.27,0,.2)}}else if(kind==='fish'){tone(620,950,.16,0,.09);tone(950,300,.22,.16,.09);if(!this.sample('bubbles'))noise(.25,.2,.32,1200,270)}else if(kind==='burrow'){if(!this.sample('sand'))noise(.55,0,.43,500,100)}else if(kind==='wave'){[523,659,880].forEach((f,i)=>tone(f,f*.95,.38,i*.12,.07))}else if(kind==='touch'){if(!this.sample('bubbles')){tone(260,620,.19,0,.06);tone(400,790,.13,.08,.04)}}else{tone(500,220,.35,0,.06)}}}
// Independent moving illumination; no changes or filters to the original art or ink textures.
const LIGHT_VERTICES=[[16.48,-1.535],[16.159,-1.139],[16.972,-1.263],[16.24,-0.425],[16.501,-0.243],[17.106,-0.7],[17.147,0.419],[17.415,0.331],[16.58,0.033],[16.446,-2.059],[17.509,-1.553],[15.73,7.941],[16.691,7.684],[16.707,7.698],[17.011,1.327],[15.991,0.756],[16.128,1.239],[16.443,1.496],[15.581,6.98],[14.879,6.532],[15.392,7.631],[15.189,7.71],[14.499,7.573],[14.24,6.887],[16.41,6.826],[16.161,6.695],[-1.64,-0.558],[-1.542,0.345],[15.269,-1.339],[15.486,-1.961],[15.515,2.288],[15.427,1.477],[14.84,2.37],[14.722,2.214],[14.634,1.661],[14.969,1.326],[15.745,2.38],[16.339,1.985],[17.549,7.471],[16.899,2.676],[17.558,2.325],[17.339,1.497],[17.427,5.945],[17.123,6.607],[17.618,7.101],[17.381,5.148],[17.321,5.762],[14.148,8.04],[11.139,7.774],[10.672,7.646],[10.162,7.953],[13.163,7.777],[13.094,7.829],[12.437,7.693],[12.095,7.83],[11.466,7.597],[13.932,6.794],[13.435,7.033],[-0.919,-0.766],[-0.872,-1.488],[-1.754,-1.619],[3.609,6.887],[4.055,6.745],[3.223,6.556],[3.548,5.567],[3.126,5.889],[4.356,5.99],[3.546,5.167],[2.762,4.821],[2.539,4.932],[2.65,5.723],[4.003,2.459],[3.981,3.179],[4.656,2.479],[4.849,2.959],[4.434,3.605],[-1.677,6.983],[-1.41,7.685],[-1.923,8.077],[-1.831,1.232],[-1.557,1.542],[-1.145,0.421],[-0.891,1.396],[15.032,-1.177],[14.521,-1.505],[16.856,2.83],[17.627,3.602],[16.873,4.744],[16.895,4.115],[17.632,3.784],[14.926,5.871],[13.839,6.147],[14.469,5.415],[13.369,5.901],[13.332,5.148],[14.311,5.144],[14.416,5.196],[-0.94,7.844],[2.33,7.739],[1.274,7.561],[0.909,7.814],[9.089,8.064],[8.454,7.447],[8.133,7.8],[9.694,7.659],[2.81,7.729],[2.4,7.684],[3.453,7.306],[3.94,7.933],[12.32,6.844],[12.937,6.611],[12.906,6.172],[4.413,7.024],[4.443,7.745],[4.851,7.998],[-1.017,6.485],[-0.961,6.248],[-1.598,5.9],[1.992,4.085],[2.511,3.529],[1.336,3.969],[1.3,3.19],[2.319,3.249],[2.533,3.362],[3.032,4.247],[2.126,4.808],[0.922,4.292],[0.933,4.949],[1.589,5.14],[1.536,2.159],[1.109,2.518],[1.78,2.311],[1.027,2.871],[2.273,6.851],[1.378,6.942],[2.309,6.754],[2.081,6.086],[1.04,6.37],[1.803,5.972],[0.538,5.264],[0.538,5.924],[0.977,6.357],[6.335,2.076],[6.377,1.396],[6.968,2.472],[7.513,2.142],[7.011,1.114],[7.572,1.609],[5.06,1.246],[5.024,0.505],[5.394,1.544],[6.047,1.161],[5.813,0.504],[5.492,0.292],[4.524,1.598],[4.007,1.369],[4.401,0.504],[4.578,0.434],[4.798,2.218],[5.384,2.012],[5.853,2.303],[7.076,0.67],[6.674,0.264],[6.746,-0.337],[5.913,-0.562],[5.583,-0.417],[7.998,2.453],[8.638,2.203],[8.551,1.364],[8.102,1.306],[3.27,3.23],[3.846,4.168],[4.428,3.773],[3.92,4.733],[3.837,4.183],[2.93,3.033],[-1.769,2.145],[-1.126,2.536],[-1.136,3.157],[-1.423,3.416],[-0.569,1.563],[-0.607,2.135],[-0.449,3.301],[-0.143,2.5],[-0.004,3.059],[0.378,3.195],[0.486,2.066],[0.446,3.957],[4.478,-0.301],[3.849,-0.607],[5.076,-0.918],[4.338,-1.273],[5.071,-0.932],[13.958,-1.456],[13.56,-1.825],[7.809,-0.732],[7.428,-0.324],[8.479,-0.214],[7.695,0.342],[8.409,0.125],[7.867,0.378],[6.84,-0.412],[8.982,1.086],[9.061,0.746],[7.372,-2.053],[7.104,-1.448],[7.801,-1.011],[8.171,-2.195],[8.347,-1.374],[6.921,-1.367],[8.846,-0.537],[8.878,-1.134],[12.745,3.099],[12.995,2.471],[12.613,3.194],[12.432,2.078],[11.872,2.519],[11.955,2.922],[11.008,2.376],[11.554,2.242],[11.16,3.28],[11.311,3.356],[13.668,2.382],[13.831,1.403],[13.45,2.211],[13.529,1.52],[12.61,0.289],[12.971,0.862],[11.867,0.554],[11.824,1.354],[12.985,1.116],[12.297,1.463],[14.189,0.599],[13.636,0.311],[11.716,1.402],[6.696,-1.418],[6.228,-1.268],[5.485,-1.759],[4.383,-1.955],[4.264,-1.446],[14.632,3.881],[14.737,3.179],[13.857,4.075],[13.967,3.064],[13.66,3.413],[14.696,3.118],[13.698,4.008],[16.561,3.898],[16.378,3.247],[15.865,3.098],[15.555,3.312],[16.109,6.102],[15.592,5.726],[16.453,5.764],[16.389,4.998],[14.845,4.154],[15.572,4.034],[14.783,4.843],[15.738,4.891],[15.797,4.243],[15.785,4.853],[10.466,6.863],[9.938,6.758],[9.559,6.896],[8.483,7.066],[9.038,6.687],[8.087,3.118],[9.043,2.425],[8.854,3.186],[8.657,3.268],[6.917,2.987],[7.666,3.481],[0.419,7.115],[-0.044,6.965],[0.692,7.728],[0.236,7.915],[-0.561,7.525],[-0.445,7.165],[-0.03,6.209],[-0.722,6.025],[4.432,5.947],[4.706,5.131],[5.153,7.013],[4.933,6.126],[-1.485,3.945],[-1.516,5.162],[1.653,1.553],[0.312,1.378],[0.91,1.036],[-0.089,1.309],[3.642,0.181],[3.484,-0.472],[3.405,-1.539],[3.158,-0.648],[3.095,-1.144],[14.945,0.751],[14.403,0.503],[15.382,0.461],[14.47,-0.322],[15.391,-0.259],[14.995,-0.587],[13.505,-0.435],[13.757,-0.558],[13.034,-1.268],[13.143,-0.482],[12.348,-1.463],[12.023,-0.687],[11.999,-1.114],[12.67,-0.293],[11.517,-2.143],[11.588,-1.415],[9.37,-1.434],[9.84,-1.099],[10.641,-1.373],[10.561,-2.1],[10.738,-1.288],[10.95,1.259],[10.885,0.444],[11.52,0.244],[10.855,-0.609],[11.7,-0.463],[10.759,1.408],[10.145,1.231],[10.615,2.169],[9.574,1.643],[10.01,2.476],[9.637,2.241],[9.533,-0.207],[9.886,-0.384],[9.35,0.562],[10.464,-0.127],[9.961,0.679],[10.55,0.187],[12.53,3.89],[11.876,4.22],[13.121,4.32],[11.922,4.983],[13.093,4.984],[12.481,5.258],[11.511,4.015],[12.476,5.852],[8.565,4.016],[7.656,4.033],[8.082,4.245],[7.218,7.697],[7.115,7.764],[11.95,6.618],[12.013,6.185],[11.505,6.846],[11.378,5.69],[10.941,6.508],[10.927,5.981],[11.531,5.236],[-1.162,4.278],[-1.047,4.963],[-0.4,4.008],[-0.11,4.19],[-0.163,5.016],[-0.695,5.18],[2.348,1.471],[3.02,0.858],[2.982,2.351],[3.688,1.503],[3.028,0.859],[3.491,2.17],[3.076,2.415],[1.829,1.465],[2.023,0.433],[2.444,0.26],[2.537,-0.309],[1.337,0.195],[0.942,0.491],[9.409,3.483],[9.13,4.241],[9.538,4.047],[10.043,2.837],[10.511,3.364],[8.246,4.788],[8.9,4.968],[8.707,5.092],[7.048,4.405],[6.986,4.76],[7.511,5.303],[5.748,2.85],[5.438,3.064],[6.507,3.328],[6.404,3.825],[5.039,4.157],[4.868,5.046],[5.571,4.011],[5.746,4.072],[5.931,4.914],[5.532,5.265],[6.554,5.04],[5.69,5.948],[6.491,5.881],[5.774,6.015],[6.531,7.47],[6.521,6.935],[5.819,7.896],[5.789,6.659],[5.495,7.693],[5.353,7.113],[6.875,6.155],[6.832,6.601],[7.61,5.831],[7.496,7.006],[7.689,5.875],[7.983,6.821],[8.648,5.687],[8.998,6.074],[9.973,4.25],[10.255,4.097],[10.932,4.325],[10.942,4.902],[0.681,-1.353],[0.018,-1.189],[0.489,-2.22],[-0.573,-1.744],[-0.56,-1.789],[0.45,0.138],[0.403,-0.376],[-0.258,0.386],[-0.088,-0.638],[-0.581,-0.438],[-0.631,0.164],[2.036,-0.612],[1.409,-0.248],[0.918,-0.808],[0.951,-1.151],[10.314,5.225],[9.989,4.849],[10.339,5.634],[9.488,5.782],[10.111,5.796],[9.493,5.086],[1.926,-1.09],[1.386,-1.339],[2.443,-1.543],[1.565,-2.181]], LIGHT_EDGES=[[0,1],[0,2],[1,3],[3,4],[4,5],[2,5],[6,7],[6,8],[8,4],[9,0],[2,10],[11,12],[12,13],[6,14],[15,8],[15,16],[16,17],[14,17],[18,19],[18,20],[21,20],[21,22],[22,23],[23,19],[11,20],[12,24],[24,25],[25,18],[26,27],[1,28],[28,29],[30,31],[30,32],[32,33],[33,34],[34,35],[31,35],[16,31],[36,30],[36,37],[17,37],[13,38],[39,40],[39,37],[14,41],[42,43],[43,44],[45,46],[46,42],[24,43],[22,47],[48,49],[49,50],[51,52],[52,53],[54,53],[48,55],[54,55],[23,56],[51,57],[56,57],[26,58],[58,59],[60,59],[61,62],[61,63],[64,65],[64,66],[62,66],[63,65],[67,64],[67,68],[68,69],[69,70],[65,70],[71,72],[71,73],[73,74],[72,75],[74,75],[76,77],[78,77],[79,80],[81,27],[81,82],[80,82],[28,83],[83,84],[39,85],[85,86],[45,87],[87,88],[88,89],[19,90],[56,91],[91,92],[90,92],[91,93],[93,94],[95,94],[95,96],[92,96],[97,77],[98,99],[99,100],[101,102],[103,102],[50,104],[104,101],[105,106],[106,98],[105,107],[107,108],[53,109],[57,110],[109,110],[93,111],[110,111],[107,61],[62,112],[108,113],[112,113],[113,114],[115,76],[115,116],[116,117],[118,119],[118,120],[120,121],[121,122],[122,123],[119,123],[68,124],[124,119],[125,69],[125,118],[126,127],[126,120],[127,128],[128,125],[129,130],[129,131],[132,130],[132,121],[131,122],[133,134],[133,135],[135,136],[137,134],[137,138],[138,136],[106,133],[99,134],[63,135],[70,136],[128,138],[127,139],[139,140],[137,141],[140,141],[142,143],[142,144],[144,145],[146,143],[146,147],[147,145],[148,149],[148,150],[150,151],[151,152],[152,153],[149,153],[154,148],[154,155],[155,156],[157,156],[157,149],[158,159],[158,154],[159,150],[160,159],[160,142],[143,151],[161,162],[161,146],[162,152],[163,162],[163,164],[165,164],[165,153],[166,145],[166,167],[167,168],[147,169],[169,168],[72,170],[170,171],[75,172],[172,171],[67,173],[124,174],[173,174],[170,175],[175,123],[174,171],[176,177],[177,178],[179,178],[80,176],[82,180],[177,181],[181,180],[178,182],[181,183],[183,184],[182,184],[132,185],[130,186],[183,186],[185,184],[126,187],[185,187],[188,189],[188,190],[189,191],[191,192],[190,192],[157,188],[165,190],[84,193],[193,194],[195,196],[195,197],[196,198],[197,199],[199,200],[198,200],[161,198],[163,201],[201,196],[169,200],[168,202],[203,202],[203,199],[204,205],[205,206],[207,208],[208,206],[209,205],[209,201],[195,206],[197,210],[208,211],[210,211],[212,213],[212,214],[213,215],[216,215],[216,217],[214,217],[218,219],[218,220],[219,216],[220,221],[217,221],[33,222],[34,223],[222,224],[224,225],[223,225],[226,227],[226,228],[228,229],[227,230],[230,231],[229,231],[223,232],[225,230],[232,233],[233,227],[224,213],[215,231],[219,234],[234,229],[235,236],[236,237],[209,235],[164,236],[192,237],[238,239],[239,191],[240,241],[240,242],[243,244],[243,245],[245,241],[244,246],[246,242],[212,244],[222,243],[32,245],[88,247],[85,248],[247,248],[36,249],[248,249],[241,250],[249,250],[25,251],[90,252],[252,251],[46,253],[253,251],[87,254],[253,254],[255,256],[255,257],[257,258],[259,256],[259,260],[260,258],[240,255],[250,256],[95,242],[96,257],[252,258],[247,259],[254,260],[49,261],[261,262],[104,263],[262,263],[102,264],[263,265],[264,265],[166,266],[167,267],[267,268],[268,269],[266,269],[144,270],[266,271],[270,271],[272,273],[272,274],[275,274],[275,276],[273,277],[277,276],[140,278],[141,272],[278,273],[100,274],[97,276],[115,277],[116,279],[279,278],[66,280],[173,281],[281,280],[112,282],[282,283],[283,280],[179,284],[117,285],[129,286],[186,287],[286,288],[288,287],[180,289],[289,287],[156,290],[189,291],[291,290],[239,292],[291,293],[293,294],[292,294],[295,296],[295,297],[296,298],[297,299],[298,300],[299,300],[35,295],[232,296],[15,297],[301,302],[301,233],[302,298],[3,299],[83,300],[193,302],[303,304],[303,305],[306,307],[306,308],[308,304],[305,307],[194,303],[301,304],[226,308],[309,310],[310,307],[311,312],[312,313],[314,313],[211,311],[315,310],[315,313],[316,317],[316,234],[228,318],[317,318],[315,319],[306,320],[319,320],[318,320],[321,322],[321,323],[322,324],[323,325],[324,326],[325,326],[218,323],[316,321],[267,326],[202,324],[327,328],[327,329],[328,330],[329,331],[331,332],[330,332],[210,327],[312,328],[203,329],[319,330],[322,331],[317,332],[333,334],[333,335],[334,336],[335,337],[337,338],[336,338],[214,333],[221,339],[339,334],[246,335],[94,337],[111,340],[340,338],[269,341],[271,342],[342,343],[341,343],[103,344],[345,344],[346,347],[346,348],[347,349],[348,350],[350,351],[351,349],[109,346],[340,347],[55,348],[336,352],[352,349],[261,350],[353,354],[353,355],[356,355],[356,357],[354,358],[357,358],[284,353],[285,354],[182,355],[187,356],[139,357],[279,358],[359,360],[359,361],[362,363],[362,364],[363,360],[364,365],[361,365],[366,367],[366,359],[367,368],[368,360],[131,361],[286,366],[155,362],[290,363],[71,364],[158,73],[293,369],[369,368],[175,365],[367,370],[288,371],[370,371],[268,372],[341,373],[373,374],[374,372],[325,375],[372,375],[220,376],[375,376],[343,377],[373,378],[378,379],[379,377],[342,380],[381,380],[381,382],[377,382],[160,383],[74,384],[383,384],[270,385],[383,385],[380,386],[385,386],[387,388],[387,389],[389,390],[390,391],[388,392],[392,391],[172,387],[281,388],[384,389],[386,390],[381,393],[393,391],[283,394],[394,392],[393,395],[395,396],[396,394],[397,398],[397,399],[398,400],[399,401],[401,402],[402,400],[345,397],[114,401],[282,402],[396,400],[403,404],[403,405],[404,406],[405,407],[407,408],[408,406],[395,403],[398,404],[382,405],[344,406],[379,409],[409,407],[410,265],[410,409],[264,408],[374,411],[376,412],[412,411],[339,413],[412,413],[352,414],[413,414],[415,416],[415,417],[416,418],[418,419],[59,418],[420,421],[420,422],[421,423],[423,424],[424,425],[425,422],[289,422],[371,420],[58,424],[416,423],[81,425],[369,426],[370,427],[426,427],[421,428],[427,428],[415,429],[429,428],[430,431],[430,432],[433,434],[433,435],[435,431],[434,432],[411,431],[414,430],[351,432],[262,434],[410,433],[378,435],[436,437],[436,438],[437,439],[426,436],[429,437],[294,438]];
class WaterLight{
 constructor(){this.beam=document.createElement('canvas');this.beam.width=160;this.beam.height=420;let c=this.beam.getContext('2d'),im=c.createImageData(160,420);for(let y=0;y<420;y++){let v=y/419,w=.10+.72*v,fade=Math.pow(1-v,1.25)*Math.min(1,v*30+.3);for(let x=0;x<160;x++){let u=(x-79.5)/79.5,a=Math.exp(-Math.pow(Math.abs(u)/w,2.6))*fade;let k=(y*160+x)*4;im.data[k]=245;im.data[k+1]=255;im.data[k+2]=220;im.data[k+3]=Math.round(a*255)}}c.putImageData(im,0,0);this.floor=document.createElement('canvas');this.floor.width=640;this.floor.height=144;this.ctx=this.floor.getContext('2d');this.coord=new Float32Array(LIGHT_VERTICES.length*2);this.last=-1;this.beams=[[262,-.37,230,900,.24],[485,-.22,290,1060,.27],[680,-.11,220,900,.23],[855,.025,340,1110,.26],[1085,.17,280,1000,.24],[1350,.33,260,910,.20],[1555,.49,210,850,.17]];}
 rays(c,t){c.save();for(let i=0;i<this.beams.length;i++){let [x,r,w,h,a]=this.beams[i],phase=i*1.73;c.save();c.translate(x+Math.sin(t*.22+phase)*37,-32);c.rotate(r+Math.sin(t*.21+phase)*.12+Math.sin(t*.09+phase)*.045);c.globalAlpha=a*(.66+.34*Math.sin(t*.53+phase));c.drawImage(this.beam,-w*.5,0,w,h);c.restore()}let x=900+Math.sin(t*.22)*150;let g=c.createRadialGradient(x,2,5,x,24,410);g.addColorStop(0,`rgba(255,251,218,${.13+.055*Math.sin(t*.57)})`);g.addColorStop(1,'rgba(255,251,218,0)');c.fillStyle=g;c.fillRect(0,0,W,470);c.restore()}
 buildFloorTexture(time){
  const q=document.createElement('canvas');q.width=640;q.height=144;
  const c=q.getContext('2d');const coords=this.coord;
  for(let i=0;i<LIGHT_VERTICES.length;i++){
   const [u,v]=LIGHT_VERTICES[i],phase=u*.72+v*.64;
   const a=v+Math.sin(time*.62+phase)*.16+Math.cos(time*.31+u)*.08;
   const depth=Math.max(0,Math.min(1.4,(a+1.2)/8));
   const spread=31+depth*14;
   coords[i*2]=320+(u-7.8+Math.sin(time*.49+v*.9+u*.55)*.22+Math.cos(time*.28-u*.8)*.15)*spread;
   coords[i*2+1]=4+Math.pow(Math.max(0,a+.6)/7.2,1.55)*145;
  }
  const path=new Path2D();
  for(let i=0;i<LIGHT_EDGES.length;i++){
   const [a,b]=LIGHT_EDGES[i],x=coords[a*2],y=coords[a*2+1],X=coords[b*2],Y=coords[b*2+1];
   const bend=Math.sin(time*.53+i*.91)*.17;
   path.moveTo(x,y);
   path.quadraticCurveTo((x+X)*.5+(Y-y)*bend,(y+Y)*.5-(X-x)*bend,X,Y);
  }
  c.lineCap='round';c.lineJoin='round';
  c.save();c.translate(0,2.8);c.strokeStyle='rgba(8,53,77,.13)';c.lineWidth=4.3;c.stroke(path);c.restore();
  c.strokeStyle='rgba(170,255,232,.13)';c.lineWidth=4.2;c.stroke(path);
  c.strokeStyle='rgba(247,255,220,.23)';c.lineWidth=1.5;c.stroke(path);
  c.globalCompositeOperation='destination-in';
  const fade=c.createLinearGradient(0,0,0,144);
  fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(.23,'rgba(0,0,0,.22)');
  fade.addColorStop(.57,'rgba(0,0,0,.65)');fade.addColorStop(1,'rgba(0,0,0,.94)');
  c.fillStyle=fade;c.fillRect(0,0,640,144);
  return q;
 }
 floorDraw(c,t){
  // The expensive hundreds of quadratic curves are baked once at startup.
  // Slow row-wise displacement and two blended light maps keep the caustics alive.
  if(!this.floorMaps)this.floorMaps=[this.buildFloorTexture(0),this.buildFloorTexture(5.25)];
  const rows=9,sh=144/rows,dy=270/rows;
  c.save();
  for(let j=0;j<rows;j++){
   let y=810+j*dy,sy=j*sh,offset=Math.sin(t*.66+j*.53)*6+Math.cos(t*.34+j*.87)*3;
   c.globalAlpha=.75+.07*Math.sin(t*.43+j*.22);
   c.drawImage(this.floorMaps[0],0,sy,640,sh,offset,y,W,dy+1);
   c.globalAlpha=.19+.035*Math.cos(t*.37+j*.31);
   c.drawImage(this.floorMaps[1],0,sy,640,sh,-offset*.73,y,W,dy+1);
  }
  c.restore();
 }

}

class Aquarium{constructor({water,life,front,onChange,onArrival}){water.width=1440;water.height=810;front.width=1440;front.height=810;this.water=water.getContext('2d',{alpha:true});this.front=front.getContext('2d',{alpha:true});this.water.setTransform(.75,0,0,.75,0,0);this.front.setTransform(.75,0,0,.75,0,0);this.light=new WaterLight();this.lastAtmos=0;this.lastWater=0;this.kelp=window.KelpMotion?new KelpMotion('kelp-middle','kelp-front'):null;try{this.renderer=new MeshRenderer(life)}catch(err){console.warn('Mesh fallback',err);const c=document.createElement('canvas');c.id=life.id;c.width=W;c.height=H;life.replaceWith(c);this.renderer=new CanvasRenderer(c)}life.addEventListener('webglcontextlost',event=>{event.preventDefault();if(!(this.renderer instanceof MeshRenderer))return;const c=document.createElement('canvas');c.id=life.id;c.width=W;c.height=H;life.replaceWith(c);for(const e of this.items)e.texture=null;this.renderer=new CanvasRenderer(c);this.fit()},{once:true});this.waterCanvas=water;this.frontCanvas=front;this.fit=this.fit.bind(this);window.addEventListener('resize',this.fit);this.items=[];this.queue=[];this.held=null;this.audio=new AudioFX;this.onChange=onChange;this.onArrival=onArrival;this.particles=[];this.ripples=[];this.last=0;this.time=0;this.frameCount=0;this.fpsStart=0;this.fps=0;this.serial=0;this.max=50;this.bubbles=[];this.foods=[];this.hearts=[];this.backPlants=this.makePlants('back');this.plants=this.makePlants('front');this.dust=Array.from({length:100},()=>({x:rnd(0,W),y:rnd(0,H),r:rnd(.7,2.5),s:rnd(5,17),a:rnd(.08,.32)}));this.loop=this.loop.bind(this);this.fit();requestAnimationFrame(this.loop)}
// Draw only as many pixels as the screen shows: on smaller screens (e.g. 1366x768) the canvases shrink to
// the displayed size instead of rendering 1920x1080 and letting the browser scale it down. Full-HD screens
// keep exactly the previous sizes (creatures 1920x1080, other layers 1440x810).
fit(){const el=this.renderer?.c||this.renderer?.ctx?.canvas;if(!el)return;const r=el.getBoundingClientRect();if(!r.width)return;const k=clamp(r.width*(window.devicePixelRatio||1)/W,.3,1),set=(cv,ctx,s)=>{const w=Math.round(W*s),h=Math.round(H*s);if(cv.width===w&&cv.height===h)return false;cv.width=w;cv.height=h;ctx?.setTransform(s,0,0,s,0,0);return true};
 if(this.renderer instanceof MeshRenderer)set(el,null,k);else set(el,this.renderer.ctx,Math.min(.75,k));
 const s=Math.min(.75,k);if(set(this.waterCanvas,this.water,s))this.lastWater=0;if(set(this.frontCanvas,this.front,s))this.lastAtmos=0}
makePlants(mode='front'){let a=[],palette=['#0a5a56','#106866','#1b7b74','#2a907e','#46aa86','#6bc49a'],banks=mode==='back'?[[92,1036,3,52,128],[232,1028,3,62,108],[384,1034,2,44,90],[1540,1032,2,44,90],[1694,1028,3,62,108],[1838,1038,3,52,128]]:[[34,1102,4,46,188],[176,1097,3,48,138],[344,1112,2,35,86],[1532,1108,2,35,104],[1736,1098,3,45,134],[1892,1090,4,46,188]];for(const [x,y,count,spread,hei] of banks)for(let i=0;i<count;i++){let h=rnd(hei*.42,hei),base=x+rnd(-spread,spread),depth=mode==='back'?rnd(.66,.84):rnd(.92,1.12);a.push({x:base,y:y+rnd(-12,10),h,b:rnd(-h*.18,h*.18),w:rnd(mode==='back'?8:10,mode==='back'?18:24),p:rnd(0,TAU),c:palette[(i+Math.floor(x/100))%palette.length],a:rnd(mode==='back'?.18:.54,mode==='back'?.34:.88),amp:rnd(h*.08,h*(mode==='back'?.11:.17)),speed:rnd(mode==='back'?.55:.72,mode==='back'?.92:1.18),lag:rnd(.16,.34),curl:rnd(.08,.22)*(Math.random()<.5?-1:1),depth})}return a}drawPlant(c,p,t,alphaMul=1){let q=t*p.speed+p.p,s1=Math.sin(q),s2=Math.sin(q*1.9+p.p*.7),s3=Math.sin(q*.57+p.p*1.3),x=p.x,y=p.y,h=p.h,w=p.w,tipX=x+p.b+s1*p.amp+s2*p.amp*.28+s3*h*.03,midX=x+p.b*.4+s1*p.amp*.42+s2*p.amp*.10,shoulder=x+p.b*.14+s1*p.amp*.16,pull=Math.max(-h*.18,Math.min(h*.18,(tipX-x)*.26+p.curl*h*.12));c.save();c.globalAlpha=p.a*alphaMul;let leaf=c.createLinearGradient(x-w,y,x+tipX*.04,y-h);leaf.addColorStop(0,'#073840');leaf.addColorStop(.38,p.c);leaf.addColorStop(1,'#b8e6a8');c.fillStyle=leaf;c.beginPath();c.moveTo(x-w*.46,y);c.bezierCurveTo(x-w*1.35,y-h*.18,shoulder-w*.72,y-h*.46,midX-pull*.14,y-h*.70);c.bezierCurveTo(midX+pull*.04,y-h*.86,tipX-w*.12,y-h*.95,tipX,y-h);c.bezierCurveTo(tipX+pull*.34+w*.24,y-h*.84,midX+w*.78,y-h*.42,x+w*.48,y);c.quadraticCurveTo(x+w*.14,y+h*.02,x-w*.46,y);c.closePath();c.fill();c.strokeStyle=`rgba(198,250,219,${.16*alphaMul})`;c.lineWidth=1.1*p.depth;c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+shoulder*.04,y-h*.22,x+midX*.06,y-h*.58,tipX,y-h);c.stroke();c.strokeStyle=`rgba(18,92,85,${.20*alphaMul})`;c.lineWidth=.8*p.depth;c.beginPath();c.moveTo(x-w*.1,y-h*.18);c.quadraticCurveTo(x+midX*.03,y-h*.48,tipX-pull*.18,y-h*.84);c.stroke();c.restore()}
notify(){if(!this.batch)this.onChange?.()}
add(data,silent=false){if(this.queue.length>=8)return false;if(this.items.length<this.max&&!this.queue.length){this.spawn(data,silent)}else{this.queue.push(data);this.notify()}return true}
spawn(data,silent=false){let f=data.features||{};if(data.type==='other'&&!data.manual&&!data.demo&&(f.aspect||1)>1.35&&(f.fill??.1)<.32){data.type='fish';} if(data.type==='fish'&&f.head!==-1&&f.head!==1)f.head=1;let ratio=clamp(f.aspect||1,.18,6),size=clamp((data.scale||.45)*530,62,420)*(data.type==='plant'?1:.70),w=ratio>=1?size:size*ratio,h=ratio>=1?size/ratio:size,kind=data.type, x=kind==='plant'?rnd(140,1780):rnd(300,1620),y=kind==='plant'?975-h/2:kind==='crab'?960-h/2:kind==='octopus'?960-h*.43-rnd(0,70):rnd(250,735);if(data.type==='fish'){let limit=210,fac=Math.min(1,limit/Math.max(w,h));w*=fac;h*=fac;}if(kind!=='plant'){w*=CREATURE_SCALE;h*=CREATURE_SCALE;}let img=new Image();img.src=data.image;let e={data,img,w,h,x,y,vx:rnd(-20,20),vy:0,tx:rnd(80,1840),ty:rnd(130,900),face:(kind==='fish'?(f.head===-1?-1:1):1),desired:1,angle:0,seed:rnd(0,60),zoom:silent?1:.32,alpha:silent?1:0,born:this.time-(silent?100:0),think:0,pace:rnd(.8,1.25),dashUntil:0,exit:null,entry:silent?null:{x,y,startX:clamp(x*.35+624,300,1620),lastBubble:0}};if(e.entry){e.x=e.entry.startX;e.y=145};if(kind==='fish'){e.vx=(e.tx>e.x?1:-1)*Math.max(65,Math.abs(e.vx));e.desired=(e.vx>0?1:-1)*(f.head||1);e.face=e.desired;}// Re-evaluate stored silhouettes once on image decode. Older saves can carry
// an incorrect head direction or lack the new tail-root metadata entirely.
// Done once per drawing: the result is stored in its features (rig=2), so reloads and restores skip it.
if(kind==='fish'&&f.rig!==2){
  const refreshRig=()=>{
    if(!img.naturalWidth||!window.Vision?.analyse||f.rig===2)return;
    try{
      const factor=Math.min(1,360/Math.max(img.naturalWidth,img.naturalHeight));
      const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*factor));c.height=Math.max(1,Math.round(img.naturalHeight*factor));
      const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,c.width,c.height);
      const detected=Vision.analyse(g.getImageData(0,0,c.width,c.height));
      if(detected.type==='fish'){
        f.head=detected.head;
        f.tailRoot=detected.tailRoot;
        f.tailConfidence=detected.tailConfidence;
        e.face=(e.vx>=0?1:-1)*f.head;
        e.desired=e.face;
      }
      f.rig=2;if(this.items.includes(e))this.notify();
    }catch(err){console.warn('Fish silhouette fallback',err)}
  };
  if(img.complete&&img.naturalWidth)refreshRig();else img.addEventListener('load',refreshRig,{once:true});
}
this.items.push(e);if(!silent){this.burst(e.x,e.y,36,'arrive');this.ripples.push({x:e.x,y:e.y,age:0});this.audio.play('arrive');this.onArrival?.(data)}this.notify();return e}
restore(state){this.batch=true;try{this.clear(false);for(let d of (state.active||[]).slice(0,this.max))this.spawn(d,true);this.queue=(state.pending||[]).slice(0,8)}finally{this.batch=false}this.notify()}
state(){return{active:this.items.map(e=>e.data),pending:this.queue.slice()}}
clear(notify=true){this.held=null;for(let e of this.items)this.renderer.remove(e);this.items=[];this.queue=[];this.particles=[];this.ripples=[];if(notify)this.notify()}
removeById(id){let i=this.items.findIndex(e=>e.data.id===id);if(i>=0){if(this.held===this.items[i])this.held=null;this.renderer.remove(this.items[i]);this.items.splice(i,1);this.notify();return true}i=this.queue.findIndex(d=>d.id===id);if(i>=0){this.queue.splice(i,1);this.notify();return true}return false}
clearDemo(){if(this.held?.data.demo)this.held=null;for(let e of this.items.filter(e=>e.data.demo))this.renderer.remove(e);this.items=this.items.filter(e=>!e.data.demo);this.queue=this.queue.filter(d=>!d.demo);this.notify()}
correct(id,type){let e=this.items.find(e=>e.data.id===id);let d=e?.data||this.queue.find(x=>x.id===id);if(!d)return false;d.type=type;d.manual=true;if(e){e.exit=null;e.alpha=1;e.zoom=1;e.think=0}this.notify();return true}
burst(x,y,n,kind='bubble'){for(let i=0;i<n;i++){let a=rnd(0,TAU),r=rnd(12,135);this.particles.push({x,y,vx:Math.cos(a)*r,vy:Math.sin(a)*r-(kind==='sand'?10:45),r:rnd(2,kind==='arrive'?10:7),age:0,life:rnd(.5,1.9),kind})}if(this.particles.length>650)this.particles.splice(0,this.particles.length-650)}
// The closest visible ink creature is selectable; decorations and plants are not.
pick(x,y){let chosen=null,score=Infinity;for(const e of this.items){if(e.exit||e.entry||e.data.type==='plant'||e.alpha<.6||!e.img?.naturalWidth)continue;const dx=x-e.x,dy=y-e.y,a=Math.cos(e.angle),b=Math.sin(e.angle),lx=(dx*a+dy*b)/Math.max(.2,Math.abs(e.face)),ly=-dx*b+dy*a;let rx=Math.max(44,e.w*e.zoom*.69),ry=Math.max(44,e.h*e.zoom*.75),d=(lx/rx)**2+(ly/ry)**2;if(d<=1.25&&d<score){chosen=e;score=d}}return chosen}
// Grabbing never modifies the saved picture or entity count.
grab(e,x,y){if(!e||!this.items.includes(e)||e.exit||e.entry||this.held)return false;this.held=e;e.grab={x,y,startX:x,startY:y,originX:e.x,originY:e.y,dragged:false,targetZoom:clamp(Math.min(3.0,1176/Math.max(80,e.w),852/Math.max(80,e.h)),1.50,3.0),started:this.time};e.vx=0;e.vy=0;e.dashUntil=0;this.audio.play('touch');this.burst(e.x,e.y,12);return true}
moveGrab(x,y){let e=this.held;if(!e?.grab)return false;e.grab.x=clamp(x,90,1830);e.grab.y=clamp(y,125,870);e.grab.dragged=true;return true}
releaseGrab(){let e=this.held;if(!e)return false;this.held=null;if(!e.grab)return false;const px=e.grab.x,py=e.grab.y,originX=e.grab.originX,originY=e.grab.originY;e.grab=null;if(!this.items.includes(e)||e.exit)return true;let dx=e.x-originX,dy=e.y-originY;if(Math.hypot(dx,dy)<55){dx=e.x<960?-1:1;dy=e.y<540?-.30:.30}let a=Math.atan2(dy,dx);if(Math.abs(dx)<35)a=e.face>0?-.32:Math.PI+.32;e.tx=clamp(e.x+Math.cos(a)*850,Math.max(55,e.w*.5),W-Math.max(55,e.w*.5));e.ty=clamp(e.y+Math.sin(a)*430,130,900-e.h*.25);e.think=this.time+2.8;e.dashUntil=this.time+1.5;e.vx=Math.cos(a)*260;e.vy=Math.sin(a)*140;e.pace=Math.max(e.pace,1.05);this.burst(e.x,e.y,23);this.audio.play('touch');return true}
feed(x,y){
  // Tap release only: one pellet, one winning fish. Other invited fish abandon
  // the chase immediately when the first bite happens.
  if(this.foods.length>=5){const old=this.foods.shift();for(const e of old.fish)if(e.feedTarget===old)e.feedTarget=null;}
  const fish=this.items.filter(e=>e.data.type==='fish'&&!e.entry&&!e.exit&&!e.grab&&e.alpha>.6)
    .map(e=>({e,d:Math.hypot(e.x-x,e.y-y)})).filter(a=>a.d<780)
    .sort((a,b)=>a.d-b.d).slice(0,5).map(a=>a.e);
  const food={x:clamp(x,28,W-28),y:clamp(y,40,H-80),age:0,vy:32,fish,consumed:false};
  this.foods.push(food);this.burst(food.x,food.y,5);this.audio.play('touch');
  for(const e of fish){
    if(e.feedTarget&&e.feedTarget!==food){const old=e.feedTarget;old.fish=old.fish.filter(o=>o!==e);}
    e.feedTarget=food;e.feedStyle=Math.random()<.55?'snatch':'cruise';e.think=this.time+9;
    e.dashUntil=this.time+(e.feedStyle==='snatch'?rnd(1.6,2.6):rnd(.8,1.4));
  }
  return food;
}
fishMouth(e){const f=e.data.features||{},dir=(f.head||1)*(e.face||1);
  const px=dir*e.w*e.zoom*.40,py=-e.h*e.zoom*.04,a=e.angle||0;
  return {x:e.x+px*Math.cos(a)-py*Math.sin(a),y:e.y+px*Math.sin(a)+py*Math.cos(a)};
}
// Collision uses the drawn fish envelope, not just an idealized mouth point.
// This catches a pellet overlapping the fish body, including after a fast dash.
foodTouchesFish(e,food){
  const m=this.fishMouth(e),radius=Math.max(10,Math.min(e.w*.12,24));
  if(Math.hypot(m.x-food.x,m.y-food.y)<=radius+5)return true;
  const a=e.angle||0,dx=food.x-e.x,dy=food.y-e.y;
  const lx=dx*Math.cos(a)+dy*Math.sin(a),ly=-dx*Math.sin(a)+dy*Math.cos(a);
  const rx=Math.max(16,e.w*e.zoom*.46),ry=Math.max(12,e.h*e.zoom*.43);
  return (lx/rx)**2+(ly/ry)**2<=1;
}
updateFood(dt){
  for(let i=this.foods.length-1;i>=0;i--){const food=this.foods[i];food.age+=dt;
    food.y=Math.min(958,food.y+food.vy*dt);food.vy=Math.min(53,food.vy+5*dt);
    let eater=null;
    // A physical bite is independent of whether the fish was invited to chase.
    // Fish arriving later must also consume the pellet upon contact.
    for(const e of this.items){if(e.data.type!=='fish'||e.exit||e.entry||e.grab||e.alpha<.6)continue;
      if(this.foodTouchesFish(e,food)){eater=e;break;}
    }
    if(eater){
      food.consumed=true;
      const m=this.fishMouth(eater);
      this.hearts.push({e:eater,age:0,life:1.15,offset:rnd(-12,12)});this.burst(m.x,m.y,3);
      this.audio.play('touch');
      for(const e of (food.fish.includes(eater)?food.fish:[...food.fish,eater])){if(e.feedTarget===food||e===eater){e.feedTarget=null;e.feedStyle=null;
        // Winning fish turns away after the bite; other fish scatter or resume swimming.
        const sign=e===eater?(e.vx>=0?-1:1):(Math.random()<.5?-1:1);
        e.tx=clamp(e.x+sign*rnd(330,610),90,1830);e.ty=clamp(e.y+rnd(-180,180),140,850);
        e.think=this.time+rnd(2.2,3.5);e.dashUntil=this.time+(e===eater?1.45:.65);
        e.vx=sign*(e===eater?180:95);
      }}
      this.foods.splice(i,1);continue;
    }
    if(food.age>12||food.y>=958||!food.fish.some(e=>e.feedTarget===food&&!e.exit&&!e.grab)){
      for(const e of food.fish)if(e.feedTarget===food)e.feedTarget=null;
      this.foods.splice(i,1);
    }
  }
  for(let i=this.hearts.length-1;i>=0;i--){this.hearts[i].age+=dt;if(this.hearts[i].age>=this.hearts[i].life||!this.items.includes(this.hearts[i].e))this.hearts.splice(i,1)}
  for(const e of this.items){if(e.data.type!=='fish'||e.exit||e.entry||e.grab)continue;
    if(!Number.isFinite(e.nextBreath))e.nextBreath=this.time+rnd(2,7);
    if(this.time>=e.nextBreath){e.nextBreath=this.time+rnd(4,9);const m=this.fishMouth(e),n=2+(Math.random()<.5?1:0);
      for(let j=0;j<n;j++)this.bubbles.push({x:m.x+rnd(-4,4),y:m.y+rnd(-4,4),r:rnd(1.7,3.6),s:rnd(28,55),p:rnd(0,TAU),mouth:true});
    }
  }
}
drawFeeding(c){
  for(const f of this.foods){c.save();c.globalAlpha=Math.min(1,(12-f.age)*1.6);c.fillStyle='#f5d07b';c.strokeStyle='rgba(106,72,31,.75)';c.lineWidth=1.3;c.beginPath();c.arc(f.x,f.y,5.0,0,TAU);c.fill();c.stroke();c.fillStyle='#fff3bf';c.beginPath();c.arc(f.x-1.3,f.y-1.5,1.6,0,TAU);c.fill();c.restore()}
  for(const h of this.hearts){const m=this.fishMouth(h.e),q=h.age/h.life,x=m.x+h.offset,y=m.y-h.e.h*h.e.zoom*.30-q*37,a=Math.min(1,(1-q)*2.7);c.save();c.globalAlpha=a;c.translate(x,y);c.scale(9,9);c.fillStyle='#ff7194';c.beginPath();c.moveTo(0,.9);c.bezierCurveTo(-1.7,-.15,-1.25,-1.1,0,-.34);c.bezierCurveTo(1.25,-1.1,1.7,-.15,0,.9);c.fill();c.restore()}
}
touch(x,y){this.burst(x,y,18);this.audio.play('touch');for(let e of this.items){if(e.exit||e.grab||e.data.type==='plant')continue;if(Math.hypot(x-e.x,y-e.y)<370){let a=Math.atan2(e.y-y,e.x-x);e.tx=clamp(e.x+Math.cos(a)*450,70,1850);e.ty=clamp(e.y+Math.sin(a)*280,120,900);e.think=this.time+3;e.vx+=Math.cos(a)*105;e.vy+=Math.sin(a)*80}}}
startExit(e){let type=e.data.type,kind=type==='human'?'wave':['crab','octopus'].includes(type)?'burrow':type==='fish'?'fish':type==='plant'?'plant':type==='jelly'?'float':'swim';e.exit={kind,start:this.time,x:e.x,y:e.y,side:e.x>W/2?1:-1,hook:clamp(e.x+(e.data.features?.head||1)*(e.face<0?-1:1)*e.w*.36,35,1885),mouth:(e.data.features?.head||1)*(e.face<0?-1:1)*e.w*.36,sound:false};if(kind==='wave')this.audio.play('wave')}
update(e,dt){const t=this.time,k=e.data.type,age=t-e.born;if(!e.exit){if(e.entry){const en=e.entry,p=clamp(age/1.18,0,1),q=p*p*(3-2*p);e.x=mix(en.startX,en.x,q)+Math.sin(p*Math.PI)*45*Math.sin(e.seed);e.y=mix(145,en.y,q);e.zoom=mix(.28,1,Math.min(1,p*1.7));e.alpha=clamp(p*5,0,1);e.angle=Math.sin(p*Math.PI)*.24;if(p>=.29&&!en.splashed){en.splashed=true;this.audio.play('splash');this.ripples.push({x:e.x,y:e.y,age:0});this.burst(e.x,e.y,30,'arrive')}if(age-en.lastBubble>.16){en.lastBubble=age;this.burst(e.x,e.y,3,'arrive')}if(p<1)return false;e.entry=null;this.burst(e.x,e.y,22,'arrive');this.ripples.push({x:e.x,y:e.y,age:0});for(let other of this.items){if(other!==e&&!other.exit&&other.data.type!=='plant'&&Math.hypot(other.x-e.x,other.y-e.y)<520){other.tx=clamp(e.x+(other.x-e.x)*1.7,80,1840);other.ty=clamp(e.y+(other.y-e.y)*1.7,120,900);other.think=t+2}}}if(e.grab){const g=e.grab,s=Math.min(1,dt*10),z=Math.min(1,dt*8);e.x=mix(e.x,g.dragged?clamp(960+(g.x-g.startX)*.80,260,1660):960,s);e.y=mix(e.y,g.dragged?clamp(540+(g.y-g.startY)*.80,180,840):540,s);e.zoom=mix(e.zoom,g.targetZoom,z);e.angle=mix(e.angle,Math.sin(t*2+e.seed)*.045,Math.min(1,dt*6));e.alpha=1;e.vx=0;e.vy=0;return false}e.alpha=Math.min(1,age*2);e.zoom=mix(e.zoom,1,Math.min(1,dt*5));if(k==='plant'){e.y=968-e.h*.47;e.angle=0;return}let bottom=k==='crab',low=k==='octopus',upper=k==='jelly';let minX=Math.max(35,e.w*.40),maxX=W-minX,minY=bottom?935-e.h*.42:upper?125:low?Math.max(630,960-e.h*.42-115):120,maxY=bottom?970-e.h*.42:upper?745:low?960-e.h*.42:925-e.h*.35;
if(k==='fish'&&e.feedTarget&&this.foods.includes(e.feedTarget)){
  const f=e.feedTarget,dir=f.x>=e.x?1:-1;
  // Approach through the food without braking to a near-zero velocity.
  e.tx=clamp(f.x-dir*Math.max(24,e.w*e.zoom*.39),minX,maxX);
  e.ty=clamp(f.y,minY,maxY);e.think=t+1;
  e.dashUntil=Math.max(e.dashUntil||0,t+.16);
}
if((!e.feedTarget||!this.foods.includes(e.feedTarget))&&(t>e.think||Math.hypot(e.tx-e.x,e.ty-e.y)<70)){e.think=t+rnd(4.0,8.5);e.tx=rnd(minX,maxX);e.ty=rnd(minY,maxY);if(!bottom&&!low&&Math.random()<.24){e.dashUntil=t+rnd(.55,1.3)}if(k==='fish'&&Math.random()<.20){let mates=this.items.filter(o=>o!==e&&!o.exit&&o.data.type==='fish'&&Math.hypot(o.x-e.x,o.y-e.y)<620);if(mates.length){let m=mates[Math.floor(Math.random()*mates.length)];e.tx=clamp(m.tx+rnd(-160,160),minX,maxX);e.ty=clamp(m.ty+rnd(-100,100),minY,maxY)}}if(Math.random()<.16&&!bottom&&!low){e.tx=clamp(e.x+rnd(-210,210),minX,maxX);e.ty=clamp(e.y+rnd(-170,170),minY,maxY)}}if(e.feedTarget&&!this.foods.includes(e.feedTarget))e.feedTarget=null;let dx=e.tx-e.x,dy=e.ty-e.y,dis=Math.max(1,Math.hypot(dx,dy)),speed=(bottom?105:upper?84:low?72:k==='human'?145:150)*(e.pace||1)*(t<e.dashUntil?1.75:1)*(1+.23*Math.sin(t*.7+e.seed)),slow=e.feedTarget?1:clamp(dis/95,.26,1);if(e.feedTarget)speed*=e.feedStyle==='snatch'?2.25:1.5;let vx=dx/dis*speed*slow,vy=dy/dis*speed*slow;if(upper)vy+=Math.sin(t*3.1+e.seed)*22;if(bottom)vy*=.44;for(let other of this.items){if(other===e||other.exit||other.data.type==='plant')continue;let ax=e.x-other.x,ay=e.y-other.y,r=(e.w+other.w)*.24+42,d2=ax*ax+ay*ay;if(d2>=r*r||d2<=1)continue;let d=Math.sqrt(d2);{vx+=ax/d*(r-d)*.55;vy+=ay/d*(r-d)*.45}}e.vx=mix(e.vx,vx,Math.min(1,dt*1.8));e.vy=mix(e.vy,vy,Math.min(1,dt*1.6));e.x=clamp(e.x+e.vx*dt,minX,maxX);e.y=clamp(e.y+e.vy*dt,minY,maxY);if(Math.abs(e.vx)>12&&k!=='jelly'&&k!=='crab')e.desired=(e.vx>0?1:-1)*(k==='fish'?(e.data.features?.head||1):1);else if(k==='crab'||k==='jelly')e.desired=1;e.face=e.desired<0?-1:1;e.angle=mix(e.angle,clamp(e.vy/(Math.abs(e.vx)+85)*.35,-.35,.35)*(k==='fish'?(e.vx>=0?1:-1):.55)+Math.sin(t*2+e.seed)*.012,dt*3);return false}
let ex=e.exit,d=t-ex.start,smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};if(ex.kind==='fish'){if(d<1){e.x=mix(ex.x,ex.hook-ex.mouth,smooth(d));e.y=ex.y+Math.sin(d*7)*8}else{if(!ex.sound){ex.sound=true;this.audio.play('fish');this.burst(e.x,e.y,14)}e.y=mix(ex.y,-e.h-30,smooth((d-1)/1.8));e.x=ex.hook-ex.mouth+Math.sin(d*15)*5;e.angle=Math.sin(d*9)*.10}return d>=2.9}if(ex.kind==='wave'||ex.kind==='swim'){let delay=ex.kind==='wave'?1.15:.2;if(d<delay){e.y=ex.y+Math.sin(d*3)*6;e.angle=Math.sin(d*3.5)*.035;if(ex.kind==='wave'&&d<1.05&&Math.random()<dt*7)this.burst(e.x+e.w*.24*(e.face<0?-1:1),e.y-e.h*.22,1,'bubble')}else{let p=smooth((d-delay)/2.1);e.x=mix(ex.x,ex.side>0?W+e.w: -e.w,p);e.y=ex.y-100*p;e.face=ex.side*(e.data.features?.head||1)<0?-1:1;e.angle=-.10*ex.side}return d>=delay+2.15}if(ex.kind==='burrow'){if(d<1.3){e.y=mix(ex.y,958-e.h*.45,smooth(d/1.3));e.x=ex.x+Math.sin(d*7)*6;if(d>.85&&Math.random()<dt*11)this.burst(e.x,965,1,'sand')}else{if(!ex.sound){ex.sound=true;this.audio.play('burrow');this.burst(e.x,965,36,'sand')}let p=smooth((d-1.3)/1.25);e.y=mix(958-e.h*.45,1040+e.h*.45,p);e.alpha=1-p;e.zoom=1-.23*p}return d>=2.6}if(ex.kind==='plant'){let p=smooth(d/1.7);e.y=ex.y+e.h*.5*p;e.zoom=1-p;e.alpha=1-p;if(!ex.sound){ex.sound=true;this.burst(e.x,970,13,'sand');this.audio.play('burrow')}return d>=1.75}if(ex.kind==='float'){let p=smooth(d/2.75);e.y=mix(ex.y,-e.h,p);e.x=ex.x+Math.sin(d*2)*45;e.alpha=1-p*.6;return d>=2.8}return true}
waterDraw(dt){let c=this.water,t=this.time;c.clearRect(0,0,W,H);this.light.rays(c,t);for(let p of this.dust){p.y-=p.s*dt;p.x+=Math.sin(t*.4+p.y*.021)*dt*8;if(p.y<0){p.y=H;p.x=rnd(0,W)}c.fillStyle=p.fill||(p.fill=`rgba(208,253,247,${p.a})`);c.beginPath();c.arc(p.x,p.y,p.r,0,TAU);c.fill()}for(let p of this.backPlants)this.drawPlant(c,p,t,.9)}
foreground(dt){let c=this.front,t=this.time;c.clearRect(0,0,W,H);this.light.floorDraw(c,t);for(let i=this.ripples.length-1;i>=0;i--){let r=this.ripples[i];r.age+=dt;if(r.age>1.15){this.ripples.splice(i,1);continue}let p=r.age/1.15;for(let j=0;j<3;j++){let q=Math.max(0,p-j*.13);if(!q)continue;c.strokeStyle=`rgba(206,255,247,${(1-p)*.65})`;c.lineWidth=3*(1-p)+.8;c.beginPath();c.ellipse(r.x,r.y,9+q*155,6+q*56,0,0,TAU);c.stroke()}}for(let e of this.items){if(e.exit?.kind==='fish'){let ex=e.exit,d=t-ex.start, py=d<1?mix(-15,e.y,clamp(d,0,1)):e.y+Math.sin(e.angle)*ex.mouth;c.save();c.strokeStyle='rgba(236,251,245,.78)';c.lineWidth=2.1;c.beginPath();c.moveTo(ex.hook,0);c.lineTo(ex.hook,py);c.stroke();c.strokeStyle='#dfecdb';c.lineWidth=3;c.beginPath();c.arc(ex.hook+8,py+7,8,Math.PI,Math.PI*2.5);c.stroke();c.restore()}}
this.drawFeeding(c);
// Near foliage sits in front of all sprites.
for(let p of this.plants)this.drawPlant(c,p,t,1)
if(Math.random()<dt*3.6){let bx=Math.random()<.5?rnd(65,395):rnd(1540,1880);this.bubbles.push({x:bx,y:rnd(990,1070),r:rnd(3,12),s:rnd(30,80),p:rnd(0,TAU)})}for(let i=this.bubbles.length-1;i>=0;i--){let b=this.bubbles[i];b.y-=b.s*dt;b.x+=Math.sin(t*1.6+b.p)*dt*11;if(b.y<-20){this.bubbles.splice(i,1);continue}this.drawBubble(c,b.x,b.y,b.r,.44)}for(let i=this.particles.length-1;i>=0;i--){let p=this.particles[i];p.age+=dt;if(p.age>=p.life){this.particles.splice(i,1);continue}p.x+=p.vx*dt;p.y+=p.vy*dt;let a=(1-p.age/p.life);if(p.kind==='sand'){p.vy+=25*dt;c.fillStyle=`rgba(233,212,151,${a*.65})`;c.beginPath();c.arc(p.x,p.y,p.r,0,TAU);c.fill()}else{this.drawBubble(c,p.x,p.y,p.r,a*.8);if(p.kind==='arrive'&&p.age<.7){c.fillStyle=`rgba(246,255,201,${a*.65})`;c.fillRect(p.x-1,p.y-5,2,10);c.fillRect(p.x-5,p.y-1,10,2)}}}}
drawBubble(c,x,y,r,a){c.strokeStyle=`rgba(197,250,255,${a})`;c.fillStyle=`rgba(160,239,251,${a*.14})`;c.lineWidth=1.5;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.stroke();c.fillStyle=`rgba(242,255,255,${a*.83})`;c.beginPath();c.ellipse(x-r*.28,y-r*.32,r*.24,r*.13,-.6,0,TAU);c.fill()}
loop(now){let dt=this.last?Math.min(.10,Math.max(0,(now-this.last)/1000)):.016;this.last=now;this.time+=dt;if(this.queue.length&&this.items.length<this.max){this.spawn(this.queue.shift())}else if(this.queue.length&&!this.items.some(e=>e.exit)){let old=this.items.filter(e=>!e.entry&&!e.grab&&this.time-e.born>=8).sort((a,b)=>(a.data.created||0)-(b.data.created||0))[0];if(old)this.startExit(old)}for(let i=this.items.length-1;i>=0;i--){let e=this.items[i];if(this.update(e,dt)){this.renderer.remove(e);this.items.splice(i,1);this.notify()}}this.updateFood(dt);this.kelp?.draw(this.time);if(!this.lastWater||this.time-this.lastWater>=1/24){const waterDt=Math.min(.1,Math.max(dt,this.time-this.lastWater));this.lastWater=this.time;this.waterDraw(waterDt)}if(!this.lastAtmos||this.time-this.lastAtmos>=1/30){const envDt=Math.min(.1,Math.max(dt,this.time-this.lastAtmos));this.lastAtmos=this.time;this.foreground(envDt)}this.renderer.draw(this.items.slice().sort((a,b)=>Boolean(a.grab)-Boolean(b.grab)||a.y-b.y),this.time);if(!this.fpsStart)this.fpsStart=now;if(++this.frameCount&&now-this.fpsStart>=1000){this.fps=Math.round(this.frameCount*1000/Math.max(1,now-this.fpsStart));this.frameCount=0;this.fpsStart=now;const perf=document.getElementById('perfStatus');if(perf)perf.textContent=`현재 ${this.renderer.mode} · ${this.fps}FPS · 생물 ${this.items.length}/${this.max}마리`;}requestAnimationFrame(this.loop)}
}
window.Aquarium=Aquarium;})();
