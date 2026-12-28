// Layer paths and joints use the original 256 px sheet coordinates.
window.BastiCore.AllyMotion = (() => {
  const B=window.BastiCore, reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const rigs={
    allyFootman:{
      seams:[[85,180,58],[143,189,41],[186,189,12]],
      pivot:[102,127],tip:[122,13],base:230,feet:[143,181,190,85,198],
      arm:'M104 116 Q124 128 106 141 L83 141 49 120 50 70 95 19 131 5 132 42 100 89 108 98 99 104Z',
      shield:'M166 135 L202 109 236 118 232 209 189 200 171 170Z',
      backing:'M90 119 Q113 106 146 119 L169 126 186 129 186 165 165 187 101 178Z'
    },
    allyArcher:{
      seams:[[59,167,51],[110,165,49]],
      pivot:[84,109],tip:[236,84],base:218,feet:[110,168,166,49,185],
      arm:'M72 96 Q85 82 110 98 L112 82 128 80 159 61 161 47 240 48 247 128 170 122 149 127 141 119 141 101 129 102 128 119 Q84 137 72 112Z',
      backing:'M68 92 L108 82 136 78 145 95 147 130 72 134Z'
    },
    allyCavalry:{
      seams:[[44,182,64],[111,194,30],[144,194,22]],
      pivot:[78,105],tip:[225,18],base:230,feet:[108,183,195,36,185],
      arm:'M66 103 L76 95 99 106 120 91 135 76 134 34 182 21 212 11 236 10 227 41 142 88 119 105 100 124 72 117Z',
      backing:'M65 97 L94 87 117 91 120 115 95 129 67 119Z'
    },
    allyPaladin:{
      seams:[[45,170,51],[107,192,2],[119,192,49]],
      pivot:[84,133],tip:[197,87],base:219,feet:[96,171,193,45,177],
      arm:'M66 121 Q74 113 88 122 L105 128 136 111 149 98 161 100 166 94 152 76 150 40 210 29 246 81 244 136 191 139 173 116 165 118 159 131 146 128 141 122 109 141 90 156 56 171 53 151 71 143Z',
      backing:'M52 119 Q84 105 108 113 L136 103 154 96 166 111 164 138 139 150 110 163 89 167 53 169 44 156Z'
    }
  };
  function canvas(){
    const c=document.createElement('canvas');c.width=c.height=256;
    return c.getContext('2d');
  }
  function layer(c){return {normal:c.canvas,hit:B.Assets._makeHitBuffer(c.canvas)};}
  function bake(src,r){
    const body=canvas();
    body.drawImage(src,0,0,256,256);
    function cut(path){
      const ctx=canvas(),mask=new Path2D(path);
      ctx.clip(mask);ctx.drawImage(body.canvas,0,0);
      body.save();body.globalCompositeOperation='destination-out';body.fill(mask);body.restore();
      return layer(ctx);
    }
    const arm=cut(r.arm),shield=r.shield?cut(r.shield):null;
    const [split,l,rh,x0,x1]=r.feet;
    const left=cut(`M${x0} ${l}H${split}V256H${x0}Z`);
    const right=cut(`M${split} ${rh}H${x1}V256H${split}Z`);
    // Extend the tunic under the gauntlets and bridge the leg seams.
    body.globalCompositeOperation='destination-over';
    body.lineJoin='round';body.lineWidth=4;body.strokeStyle='#141820';
    const patch=new Path2D(r.backing);
    body.fillStyle='#243e79';body.fill(patch);body.stroke(patch);
    body.fillStyle='#141820';
    // Measured opaque spans at the leg seams. Local file canvases prohibit pixel reads.
    for(const [x,y,width] of r.seams)body.fillRect(x,y,width,4);
    return {body:layer(body),left,right,arm,shield,r};
  }
  function init(){
    for(const id in rigs){
      const sp=B.Assets.sprites[id],r=rigs[id];
      if(!sp)continue;
      sp.parts={};
      for(const tint of ['base','allyRoyalGold','allyAmethyst','allyDiamond']){
        sp.parts[tint]=bake(tint==='base'?sp.canvas:B.Assets.getTintedCanvas(id,tint),r);
      }
    }
  }
  const _poseBuf={};
  const smooth=t=>t*t*(3-2*t);
  function pose(a){
    const p=_poseBuf,k=a.k,horse=k===2,amp=reduced.matches ? .24:1;
    const t=a.walkPhase,walk=a.moving?amp:0,step=Math.sin(t)*walk;
    const wind=a.wind/a.d.windup,back=smooth(Math.min(1,(1-wind)*1.38));
    const strike=wind>0?smooth(Math.max(0,1-wind*3.4)):0;
    const follow=a.swing>0?smooth(Math.min(1,a.swing/a.d.recover*(k===3?1.26:1))):0;
    const load=wind>0?back*(1-strike):0,hit=strike+follow;
    const breath=a.moving||a.wind||a.swing>0?0:Math.sin(a.clock*2.7)*.018*amp;
    p.amp=amp;p.step=step;p.front=horse?Math.sin(t+2.18)*walk:-step;
    p.hop=horse?(1-Math.cos(t*2)*.7-Math.cos(t*3)*.3)*walk*2.7:Math.abs(step)*2.5;
    p.rot=(horse ? .08:.043)*step+walk*.035+amp*((a.charge ? .105:0)-load*.13+hit*(k===1?-.036:.105));
    p.sy=1+breath-.04*load*amp;
    p.x=amp*(hit*(k===1?-2:horse?6:8)-load*3-Math.max(0,a.hit)*38);
    p.y=-p.hop+amp*(load*2+(k===3?hit*3:0));
    p.ax=amp*(k===1?-2*hit-load:horse?(a.charged?10:7)*hit-load*3:hit*4);
    p.ay=horse?-hit*4:0;
    p.angle=k===0?-load*.33+hit*1.08:k===3?-load*1.12+hit*.72:
      horse?(a.charge ? .46:.02)+hit*.53-load*.15:-load*.045-hit*.028;
    p.angle*=reduced.matches ? .52:1;
    p.shield=amp*(load*5+hit*3);
    return p;
  }
  // Apply the same two joint transforms used for painting the weapon.
  function muzzle(a,b){
    if(!a.parts){b.x=a.x+34*a.face;b.y=a.y-42;return;}
    const p=pose(a),r=a.parts.r,s=a.d.size/256;
    const dx=r.tip[0]-r.pivot[0],dy=r.tip[1]-r.pivot[1];
    const x=(r.pivot[0]-128+dx*Math.cos(p.angle)-dy*Math.sin(p.angle))*s+p.ax;
    const y=((r.pivot[1]-r.base+dy*Math.cos(p.angle)+dx*Math.sin(p.angle))*s+p.ay)*p.sy;
    b.x=a.x+a.face*(p.x+x*Math.cos(p.rot)-y*Math.sin(p.rot));
    b.y=a.y+p.y+x*Math.sin(p.rot)+y*Math.cos(p.rot);
  }
  function paint(c,part,flash){
    c.drawImage(flash?part.hit:part.normal,0,0);
  }
  function foot(c,part,step,horse,flash){
    c.save();c.translate(step*(horse?7.5:6.5),-Math.max(0,step)*(horse?8.5:7.5));
    paint(c,part,flash);c.restore();
  }
  function draw(c,a){
    const parts=a.parts;
    if(!parts){
      const sp=B.Assets.sprites[a.d.id];
      if(sp){
        c.save();c.translate(a.x,a.y);c.scale(a.face,1);
        c.drawImage(sp.canvas,-sp.w/2,-sp.h*sp.anchorY,sp.w,sp.h);c.restore();
      }
      return;
    }
    const p=pose(a),r=parts.r,k=a.k,horse=k===2,s=a.d.size/256,flash=a.hit>0;
    c.save();c.translate(a.x,a.y);
    if(k===3||a.rank>=5||a.aura)B.V7.glow(c,'gold',0,-4,k===3?74:42,.36+.09*Math.sin(a.clock*4));
    c.beginPath();c.ellipse(k===0?10:horse?-9:-5,0,(horse?78:66)*s-p.hop*.5,20*s,0,0,Math.PI*2);
    c.fillStyle='#15182780';c.fill();
    if(a.rank>=2){c.strokeStyle='#ffda78';c.lineWidth=1.6;c.stroke();}
    if(a.hp<a.maxHp){
      const y=-Math.ceil(a.d.size*.9)-14;
      c.fillStyle='#151824';c.fillRect(-18,y,36,6);c.fillStyle='#65eeae';c.fillRect(-17,y+1,34*a.hp/a.maxHp,4);
    }
    c.scale(a.face,1);c.translate(p.x,p.y);c.rotate(p.rot);c.scale(s,s*p.sy);c.translate(-128,-r.base);
    paint(c,parts.body,flash);
    foot(c,parts.left,p.step,horse,flash);foot(c,parts.right,p.front,horse,flash);
    if(parts.shield){c.save();c.translate(p.shield/s,0);paint(c,parts.shield,flash);c.restore();}
    const px=r.pivot[0],py=r.pivot[1];
    c.save();c.translate(px+p.ax/s,py+p.ay/s);c.rotate(p.angle);c.translate(-px,-py);
    if(a.charge){
      c.beginPath();c.moveTo(217,28);c.lineTo(32,152);c.lineTo(-64,181);c.closePath();
      c.fillStyle='#78deff90';c.fill();c.strokeStyle='#ffe08a';c.lineWidth=3;c.stroke();
    }
    paint(c,parts.arm,flash);
    if((horse||k===1)&&a.swing>a.d.recover-.085)B.V7.glow(c,'gold',r.tip[0],r.tip[1],42,.95);
    c.restore();
    if((k===0||k===3)&&a.swing>a.d.recover-.14){
      c.globalAlpha=Math.max(0,1-(a.d.recover-a.swing)/.14)*p.amp;
      c.beginPath();c.arc(px,py,119,k===3?-1.42:-1.55,k===3 ? .37:-.19);
      c.strokeStyle='#141820';c.lineWidth=k===3?18:12;c.stroke();
      c.strokeStyle=k===3?'#ffd36a':'#bdeeff';c.lineWidth=k===3?13:8;c.stroke();
      c.strokeStyle='#fff';c.lineWidth=3;c.stroke();
    }
    c.restore();
  }
  return {init,draw,muzzle};
})();
