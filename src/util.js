// ---------- small helpers ----------
export const clamp=(v,a,b)=>v<a?a:v>b?b:v;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const rand=(a=0,b=1)=>a+Math.random()*(b-a);
export const randInt=(a,b)=>Math.floor(rand(a,b+1));
export const pick=a=>a[Math.floor(Math.random()*a.length)];
export const damp=(cur,target,lambda,dt)=>lerp(cur,target,1-Math.exp(-lambda*dt));

export function mulberry32(seed){
  let a=seed>>>0;
  return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
}

// value noise (deterministic)
const P=new Uint8Array(512);
(function(){ const r=mulberry32(1337); const p=new Uint8Array(256);
  for(let i=0;i<256;i++)p[i]=i;
  for(let i=255;i>0;i--){const j=Math.floor(r()*(i+1));const t=p[i];p[i]=p[j];p[j]=t;}
  for(let i=0;i<512;i++)P[i]=p[i&255];
})();
const fade=t=>t*t*(3-2*t);
const grad=(h,x,y)=>{const u=(h&1)?x:-x,v=(h&2)?y:-y;return u+v;};
export function noise2(x,y){
  const X=Math.floor(x)&255,Y=Math.floor(y)&255;
  x-=Math.floor(x);y-=Math.floor(y);
  const u=fade(x),v=fade(y);
  const A=P[X]+Y,B=P[X+1]+Y;
  return lerp(lerp(grad(P[A],x,y),grad(P[B],x-1,y),u),lerp(grad(P[A+1],x,y-1),grad(P[B+1],x-1,y-1),u),v)*0.7;
}
export function fbm(x,y,oct=4,lac=2.0,gain=0.5){
  let s=0,a=0.5,f=1;
  for(let i=0;i<oct;i++){ s+=a*noise2(x*f,y*f); f*=lac; a*=gain; }
  return s;
}

// arabic-indic digits
const AR='٠١٢٣٤٥٦٧٨٩';
export const ar=n=>String(n).replace(/\d/g,d=>AR[+d]);
export const arTime=s=>{ s=Math.max(0,Math.floor(s)); const m=Math.floor(s/60), r=s%60; return ar(m)+':'+ar(String(r).padStart(2,'0')); };

export function makeCanvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
