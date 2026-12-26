import { ar, clamp } from './util.js';

const $=id=>document.getElementById(id);
const DIRS=['ش','ش.ج','ج','ج.ق','ق','ق.غ','غ','غ.ش'];
export class HUD{
  constructor(){
    this.el={
      hud:$('hud'), hpFill:$('hp-fill'), hpNum:$('hp-num'), armorFill:$('armor-fill'), armorNum:$('armor-num'),
      ammoMag:$('ammo-mag'), ammoRes:$('ammo-res'), wpn:$('wpn-name'), reloadHint:$('reload-hint'),
      waveNum:$('wave-num'), enemyLeft:$('enemy-left'), crosshair:$('crosshair'), hitmarker:$('hitmarker'),
      hitFloat:$('hit-float'), killfeed:$('killfeed'), damage:$('damage-flash'), compass:$('compass-strip'),
      botBtn:$('bot-btn'), botLbl:$('bot-lbl'), fps:$('opt-fps')
    };
    this.buildCompass();
    this.lastKf=0;
  }
  buildCompass(){
    const strip=this.el.compass; strip.innerHTML='';
    // 3 copies of 0..360 to allow scrolling
    for(let rep=0;rep<3;rep++){
      for(let deg=0;deg<360;deg+=15){
        const s=document.createElement('span');
        const d=((deg%360)+360)%360;
        if(d%90===0){ s.textContent=DIRS[d/45]||''; s.className='card'; }
        else s.textContent='·';
        s.dataset.deg=deg;
        strip.appendChild(s);
      }
    }
    this.compassSpan=34; this.compassTotal=strip.children.length;
  }
  show(name){ ['hud','loading','start','result'].forEach(n=>{ const e=$(n); if(e) e.classList.toggle('hidden',n!==name); }); }
  hideScreens(){ this.show('hud'); }
  compass(yawDeg){
    const strip=this.el.compass;
    const deg=((yawDeg%360)+360)%360;
    const idx=(deg/15);
    const off=-idx*this.compassSpan+ (strip.parentElement.clientWidth/2) - this.compassSpan/2;
    strip.style.transform=`translateX(${off+360*this.compassSpan}px)`;
  }
  health(hp,max=100){ this.el.hpFill.style.width=clamp(hp/max*100,0,100)+'%'; this.el.hpNum.textContent=ar(Math.round(hp)); }
  armor(a,max=50){ this.el.armorFill.style.width=clamp(a/max*100,0,100)+'%'; this.el.armorNum.textContent=ar(Math.round(a)); }
  ammo(mag,res,reloading){ this.el.ammoMag.textContent=ar(mag); this.el.ammoRes.textContent=ar(res);
    this.el.reloadHint.classList.toggle('hidden',!reloading); }
  wave(n,total=8){ this.el.waveNum.textContent=ar(n); }
  enemies(n){ this.el.enemyLeft.textContent= n===0?'المنطقة آمنة':ar(n)+' أعداء'; }
  crosshair(ads,spread=0){ this.el.crosshair.classList.toggle('ads',ads); }
  hit(kill=false){
    const h=this.el.hitmarker; h.classList.remove('show'); void h.offsetWidth;
    h.classList.toggle('kill',kill); h.classList.add('show');
  }
  float(txt){ const f=this.el.hitFloat; f.textContent=txt; f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); }
  kill(text){
    const d=document.createElement('div'); d.className='kf'; d.textContent=text;
    this.el.killfeed.prepend(d);
    setTimeout(()=>d.remove(),3200);
    while(this.el.killfeed.children.length>4) this.el.killfeed.lastChild.remove();
  }
  flashDamage(v=1){ const e=this.el.damage; e.style.opacity=String(clamp(v,0,1)*0.85);
    clearTimeout(this._dt); this._dt=setTimeout(()=>{ e.style.opacity='0'; },140); }
  bot(on){ this.el.botBtn.classList.toggle('on',on); this.el.botLbl.textContent=on?'البوت شغال':'شغّل البوت'; }
  fps(v){ if(this.el.fps) this.el.fps.textContent=String(v); }
}
