// Static terrain and the independent, walkable moat. All distances are in world units.
window.BastiCore.Landscape = (() => {
  const tau = Math.PI * 2;
  // Ground, shade, path, mineral/foliage, highlight. Same order as Game.WORLDS.
  const themes = [
    ['#76a555','#416739','#c7a466','#4e863d','#e1d88e','meadow'],
    ['#d3a565','#955b39','#ad7147','#bc8246','#f6d69a','dunes'],
    ['#97bfd3','#546f98','#668da9','#6e9dbd','#e2f5ff','glacier'],
    ['#506c58','#283f40','#938362','#33615a','#b8c780','marsh'],
    ['#574a53','#302634','#957469','#773e38','#f19d57','basalt'],
    ['#565579','#343858','#9086ac','#61b7ca','#b5e0dc','quartz'],
    ['#487975','#254a54','#a59c7c','#6ebca6','#b0d7c0','tide'],
    ['#78454a','#482c3d','#bc8059','#c45339','#efa550','maple'],
    ['#8399ad','#566680','#c3ae89','#debd78','#f5e7cc','cloud'],
    ['#504264','#302941','#90769a','#8e65bd','#d1b3fc','nebula'],
    ['#83824a','#475632','#c8a05e','#c3812e','#ffce66','amber'],
    ['#60717a','#35424f','#a3816b','#a95836','#f6af61','slag'],
    ['#416967','#26464e','#99916f','#56896b','#95e1bd','spores'],
    ['#a18165','#715044','#d2b88b','#925c41','#eed9aa','bones'],
    ['#484f75','#292e51','#877a87','#76699c','#e4bc75','eclipse'],
    ['#55846c','#305449','#b1a77b','#33715b','#b8d586','bamboo'],
    ['#aa624b','#753739','#df9963','#884030','#efba86','strata'],
    ['#aa858f','#705d76','#dbbcab','#61abae','#d4efdc','brine'],
    ['#4e697f','#2b4056','#988e82','#649ea6','#b3dcdf','foam'],
    ['#3d6078','#263752','#7b94ad','#549f9b','#9cdece','aurora'],
    ['#79956e','#445942','#a8bc84','#c38798','#e4c3c6','blossom'],
    ['#426f61','#203e3b','#649782','#7fb79c','#accabb','jade'],
    ['#92725b','#563e36','#bc9571','#bb975f','#d8c295','bells'],
    ['#634863','#352338','#916581','#b55f76','#d29dac','briar'],
    ['#494053','#231f30','#736079','#b17a50','#d4b477','sunGate']
  ];
  function brushes(c, seed) {
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    function oval(x,y,w,h,color,alpha=1,angle=0) {
      c.globalAlpha=alpha; c.fillStyle=color;
      c.beginPath(); c.ellipse(x,y,w,h,angle,0,tau); c.fill();
    }
    function line(points,color,width,alpha=1,fill=false) {
      c.globalAlpha=alpha; c.beginPath();
      for (const [x,y] of points) c.lineTo(x,y);
      if (fill) { c.fillStyle=color; c.closePath(); c.fill(); }
      else { c.lineWidth=width; c.strokeStyle=color; c.stroke(); }
    }
    function island(x,y,w,h,color,alpha,phase) {
      const pts=[];
      for(let i=0;i<64;i++){
        const a=i*tau/64, k=1+.12*Math.sin(3*a+phase)+.07*Math.cos(5*a-phase)+.04*Math.sin(11*a+phase);
        pts.push([x+w*k*Math.cos(a),y+h*k*Math.sin(a)]);
      }
      line(pts,color,0,alpha,true);
    }
    c.lineCap=c.lineJoin='round';
    return {rand,oval,line,island};
  }

  function paint(c,world,props) {
    const [ground,dark,road,accent,light,kind]=themes[world];
    const half=c.canvas.width/2;
    c.save(); c.translate(half,half);
    const {rand,oval,line,island}=brushes(c,9137*(world+1));
    const grad=c.createRadialGradient(0,-90,50,0,0,half);
    grad.addColorStop(0,ground); grad.addColorStop(.42,ground); grad.addColorStop(1,dark);
    c.fillStyle=grad; c.fillRect(-half,-half,half*2,half*2);

    // Low contrast shelves with a lit lip, broken into smaller outcrops.
    for(let i=0;i<185;i++){
      const x=(rand()-.5)*2150,y=(rand()-.5)*2100,p=rand()*tau;
      const w=42+rand()*177,h=w*(.22+rand()*.45);
      island(x,y+5,w,h,dark,.14,p);
      island(x,y,w,h,i%3?accent:road,.115,p);
      island(x-w*.08,y-h*.09,w*.84,h*.78,ground,.4,p);
    }
    function motif(x,y,s) {
      c.save(); c.translate(x,y); c.scale(s,s);
      const arc=(r,h,start,end,col,width,alpha)=>{
        c.beginPath(); c.ellipse(0,0,r,h,0,start,end);
        c.strokeStyle=col;c.lineWidth=width;c.globalAlpha=alpha;c.stroke();
      };
      switch(kind){
        case 'blossom':
          for(let j=0;j<8;j++){
            const x=rand()*50-25,y=rand()*23-12;
            oval(x,y+2,5,2,dark,.24);
            oval(x,y,5,2.4,j%3?accent:light,.73,rand()*tau);
          }
          break;
        case 'jade':
          for(let j=0;j<4;j++){
            const x=j*13-24,y=Math.sin(j*1.6)*6;
            line([[x-8,y],[x,y-6],[x+8,y],[x,y+6]],dark,0,.4,true);
            line([[x-6,y],[x,y-4],[x+6,y]],accent,2,.56);
          }
          break;
        case 'bells': case 'sunGate':
          oval(0,0,19,12,dark,.42);
          arc(20,13,0,tau,accent,2,.67);
          arc(15,9,.2,3.8,light,1.5,.4);
          for(let j=0;j<12;j++){
            const a=j*tau/12,x=Math.cos(a),y=Math.sin(a);
            line([[22*x,15*y],[(kind==='bells'?26:32)*x,20*y]],accent,kind==='bells'?6:2,.52);
          }
          if(kind==='sunGate') oval(-3,-2,15,10,dark,.9);
          break;
        case 'briar':
          line([[-32,6],[-14,-3],[9,4],[32,-7]],dark,4,.65);
          for(let j=-1;j<=1;j++){
            const x=j*17;
            line([[x,1],[x-8,-12],[x+6,0]],dark,0,.73,true);
            oval(x,1,5,4,accent,.65);
            oval(x-1,0,2,1,light,.7);
          }
          break;
        case 'meadow': {
          island(0,1,30,11,accent,.26,rand()*tau);
          for(let j=0;j<3;j++){
            const u=rand()*40-20,v=rand()*13-6;
            oval(u,v,10,2,dark,.24);
            for(let k=-1;k<=1;k++){
              line([[u-2,v],[u+k*9,v-6-rand()*8],[u+2,v]],k===1?light:dark,0,.49,true);
            }
          }
          if(rand()<.38){
            for(let j=0;j<5;j++) oval(9+3*Math.cos(j*tau/5),4+2.6*Math.sin(j*tau/5),2,2,'#fff5cd',.78);
            oval(9,4,2,2,'#e3ac40',.94);
          }
          break;
        }
        case 'dunes':
          c.rotate(-.25+rand()*.32);
          for(let j=0;j<3;j++){
            const w=56-j*10,v=j*8;
            line([[-w,v],[-w*.35,v-5],[w*.28,v-4],[w,v+4],[0,v+2]],dark,0,.15,true);
            line([[-w,v],[-w*.35,v-5],[w*.28,v-4],[w,v+4]],light,2,.48);
          }
          break;
        case 'glacier':
          c.rotate(rand()*1.2-.6);
          island(0,0,42,16,light,.22,rand()*tau);
          line([[-33,3],[-9,-4],[4,2],[34,-8],[9,6],[-8,1]],accent,0,.7,true);
          line([[-33,3],[-9,-4],[4,2],[34,-8]],light,2,.72);
          line([[4,2],[10,10],[22,14]],dark,1.5,.4);
          break;
        case 'marsh': {
          const phase=rand()*tau;
          island(0,1,39,16,light,.2,phase);
          island(0,-1,38,15,dark,.52,phase);
          island(1,0,33,12,accent,.74,phase);
          arc(26,8,.35,2.38,'#9cc0ab',1.8,.57);
          for(let j=0;j<3;j++) oval(-18+j*8,rand()*9-7,5,3,light,.56);
          for(let j=-1;j<=1;j++)line([[17,0],[20+j*8,-11-rand()*12],[21,0]],j?dark:light,0,.68,true);
          break;
        }
        case 'basalt': {
          c.rotate(rand()*2-.8);
          const split=[[-41,2],[-16,-3],[-4,3],[8,-6],[15,-4],[35,-11]];
          island(0,0,39,14,dark,.33,rand()*tau);
          line(split,dark,6,.78);
          line(split,accent,3,.94);
          line(split.slice(1,4),light,1.7,.67);
          line([[-4,3],[1,11],[18,16]],dark,2,.75);
          oval(9,-10,2,1.5,light,.7);
          break;
        }
        case 'quartz':
        case 'amber':
          for(let j=0;j<3;j++){
            const l=kind==='amber'?10:20;
            c.rotate(rand()*2);
            line([[0,0],[6,-6],[l,-4],[l+5,0],[7,4]],accent,0,.52,true);
            line([[0,0],[6,-6],[l,-4],[7,0]],light,0,.38,true);
          } break;
        case 'tide': case 'foam':
          for(let j=0;j<3;j++){
            arc(16+j*11,5+j*5,.25+j*.38,2.7+j*.16,light,2,.34);
            oval(24-j*5,9+j*5,3,1.5,light,.4);
          } break;
        case 'maple': case 'bamboo':
          for(let j=0;j<7;j++){
            const u=rand()*48-24,v=rand()*24-12;
            c.save();c.translate(u,v);c.rotate(rand()*tau);
            const l=kind==='maple'?10:18;
            line([[-l,0],[2,-4],[l,0],[0,3]],j%3?accent:light,0,.6,true);
            line([[-l,0],[4,0]],dark,1,.4);c.restore();
          } break;
        case 'cloud': case 'aurora': case 'strata':
          c.rotate(rand()*.7-.35);
          for(let j=0;j<3;j++){
            const pts=[];
            for(let k=-9;k<=9;k++) pts.push([k*10,j*9+Math.sin(k*.45+j*.24)*10]);
            line(pts,j===1?light:accent,kind==='aurora'?11:3,.19);
          } break;
        case 'nebula': case 'eclipse':
          if(kind==='eclipse'){
            arc(33,21,.2,4.7,light,2,.34);arc(27,16,2,6,accent,5,.55);
          } else {
            island(0,0,60,21,accent,.19,rand()*tau);
            for(let j=0;j<13;j++) oval(rand()*90-45,rand()*32-16,1.5,1.2,light,.45);
            line([[-5,0],[0,-2],[1,-7],[2,-2],[7,0],[2,1],[0,6],[-1,1]],light,0,.48,true);
          } break;
        case 'slag':
          line([[-30,8],[-11,1],[-5,5],[8,-6],[19,-4],[27,-10]],dark,6,.45);
          line([[-11,1],[-5,5],[8,-6],[19,-4]],accent,3,.75);
          oval(8,-5,4,1,light,.6);break;
        case 'spores':
          for(let j=0;j<6;j++){
            const u=rand()*44-22,v=rand()*24-12,r=2+rand()*5;
            oval(u,v,r,r*.75,accent,.65);oval(u-1,v-1,r*.48,r*.32,light,.55);
          } break;
        case 'bones':
          c.rotate(rand()*tau);
          for(let j=0;j<5;j++){arc(10+j*3,14+j*3,3.3,4.65,light,2.5,.4);c.translate(4,0);}
          break;
        case 'brine':
          island(0,0,39,14,light,.42,1);island(0,0,35,11,accent,.74,1);
          oval(-8,-3,14,1,light,.65);break;
      }
      c.restore();
    }
    const motifCount = kind==='sunGate' || kind==='bells' ? 100 : 180;
    for(let i=0;i<motifCount;i++){
      const a=rand()*tau,r=220+rand()*830;
      motif(Math.cos(a)*r,Math.sin(a)*r,.4+rand()*.85);
    }
    // One winding fill for all five roads and the courtyard. Overlapping
    // translucent polygons would otherwise leave seams across the junction.
    const lanes=[],surface=new Path2D();
    surface.ellipse(0,0,119,84,0,0,tau);
    function fadeAtJunction(color) {
      const fade=c.createRadialGradient(0,0,112,0,0,201);
      fade.addColorStop(0,color+'00');fade.addColorStop(1,color);
      return fade;
    }
    const verge=fadeAtJunction(dark),sun=fadeAtJunction(light);
    // Continuous curved lanes. Pick the least obstructed route past the landmarks.
    // Two northern approaches frame the tower. Alternate the broader route
    // and vary the bend and exit angles with the world's deterministic seed.
    const north = [-2.26+rand()*.36, -1.28+rand()*.39];
    for(const angle of [Math.PI/2,-2.86,-.27,2.65,.53,...north]){
      const upper=north.includes(angle);
      const laneWidth=upper ? (angle===north[world%2]?34:26) : angle===Math.PI/2?46:35;
      let best,score=Infinity;
      const phase=rand()*tau;
      const offset=i=>Math.sin(i*.115+phase)*18+Math.sin(i*.045)*26
        +(upper?Math.sin(i*.069+phase)*Math.min(i*1.1,34):0);
      for(const bend of [-.24,-.12,0,.12,.24]){
        const a=angle+bend*(upper ? .64:1),dx=Math.cos(a),dy=Math.sin(a);
        let penalty=Math.abs(bend)*100;
        for(const p of props) {
          const along=p.x*dx+p.y*dy;
          if(along<=0) continue;
          const across=p.y*dx-p.x*dy-offset(along/10);
          penalty+=Math.max(0,45+55*p.scale-Math.abs(across))**2;
        }
        if(penalty<score){score=penalty;best=a;}
      }
      const dx=Math.cos(best),dy=Math.sin(best);
      const left=[],right=[],track=[];
      for(let i=0;i<=145;i++){
        const x=i*10,y=offset(i);
        const w=laneWidth-Math.min(i,100)*(upper ? .105:.16)+4*Math.sin(i*.26)+rand()*4+53*Math.max(0,1-x/189)**2;
        left.push([x,y-w]); right.push([x,y+w]);track.push([x,y]);
      }
      const border=left.concat(right.reverse(),[left[0]]);
      surface.moveTo(-left[0][1]*dy,left[0][1]*dx);
      for(const [x,y] of border) surface.lineTo(x*dx-y*dy,x*dy+y*dx);
      surface.closePath();
      lanes.push({best,left,track});
      c.save();c.rotate(best);
      line(border,verge,18,.18);line(border,verge,6,.33);
      c.restore();
    }
    c.fillStyle=road;c.globalAlpha=.74;c.fill(surface);
    for(const {best,left,track} of lanes){
      c.save();c.rotate(best);
      line(track,sun,22,.12);
      // A broken border of worn stones, with the sunlit edge on top.
      const paved=['eclipse','sunGate','cloud','tide','slag'].includes(kind);
      for(let j=16;j<91;j+=2){
        if(rand()>(paved ? .68 : .22)) continue;
        const [x,y]=track[j],side=rand()<.5?-1:1;
        const edge=y+side*(y-left[j][1]-4),w=paved?10:6;
        const chips=[[x-w,edge],[x-w*.6,edge-5],[x+w,edge-3],[x+w*.8,edge+3],[x-w*.4,edge+4]];
        line(chips,dark,0,.42,true);
        line(chips.slice(0,3),light,2,.48);
      }
      for(let i=0;i<250;i++){
        const k=Math.floor(rand()*100),[x,y]=track[k],w=y-left[k][1];
        const v=(rand()-.5)*2.5*w;
        oval(x+rand()*10,y+v,1+rand()*6,1+rand()*2,rand()<.5?dark:light,Math.abs(v)>w*.78 ? .29 : .15);
      }
      c.restore();
    }
    for(const {x,y,scale} of props){
      const w=scale*81,h=w*.48,p=rand()*tau;
      island(x+6,y+5,w*1.17,h*1.2,dark,.33,p);
      island(x,y,w,h,accent,.39,p);
      island(x,y,w*.8,h*.82,dark,.53,p);
      oval(x+6,y,w*.61,h*.47,dark,.72);
      for(let i=0;i<12;i++){
        const a=rand()*tau,u=x+w*Math.cos(a),v=y+h*Math.sin(a);
        if(i<2) motif(u,v,scale*.65);
        else {oval(u,v,6,3,dark,.55);oval(u-1,v-2,5,2,light,.39);}
      }
    }
    const fade=c.createRadialGradient(0,0,800,0,0,half);
    fade.addColorStop(0,dark+'00');fade.addColorStop(1,dark);
    c.globalAlpha=1;c.fillStyle=fade;c.fillRect(-half,-half,half*2,half*2);
    c.restore();
    return dark;
  }

  const rx=374,ry=290,width=82;
  function contains(x,y) {
    return (x/(rx+width/2))**2+(y/(ry+width/2))**2<=1 &&
           (x/(rx-width/2))**2+(y/(ry-width/2))**2>=1;
  }
  let water;
  function drawMoat(ctx) {
    if(!water){
      water=document.createElement('canvas');water.width=900;water.height=740;
      const c=water.getContext('2d');c.translate(450,370);
      const {rand,line,oval}=brushes(c,7331);
      const shore=(a,d)=>[(rx+d)*Math.cos(a),(ry+d)*Math.sin(a)];
      const contour=d=>Array.from({length:361},(_,i)=>{
        const a=i*tau/360;
        return shore(a,d+3*Math.sin(a*15)+2*Math.cos(a*31));
      });
      for(const [d,color,alpha] of [[54,'#181826',.42],[50,'#3b3330',1],[47,'#957446',1],[44,'#58623d',1],[41,'#152f34',1],[36,'#205253',1],[29,'#28706a',1],[21,'#348079',1]]){
        line(contour(d).concat(contour(-d).reverse()),color,0,alpha,true);
      }
      for(let i=0;i<240;i++){
        const a=rand()*tau,d=rand()*68-34,[x,y]=shore(a,d);
        oval(x,y,2+rand()*11,1+rand(),i%3?'#8cd8b1':'#143f46',.38,rand()*.2);
        if(i%7===0){
          oval(x,y+2,9,5,'#18483b');oval(x,y,9,5,'#7aa344');
          oval(x-2,y-2,5,1,'#c7cd68');
          line([[x,y],[x+10,y-2],[x+9,y+2]],'#26665e',0,1,true);
        }
        if(i%5===0){
          const [u,v]=shore(a,i%2?44:-44);
          oval(u,v,12,4,'#405031');
          for(let j=-2;j<=2;j++){
            const h=10+rand()*19;
            line([[u+j*3-2,v],[u+j*6,v-h],[u+j*3+2,v]],j%2?'#9aad53':'#577a40',0,1,true);
            if(!j) line([[u,v-h],[u,v-h-7]],'#a77139',4);
          }
        }
      }
    }
    ctx.drawImage(water,-450,-370);
  }
  return {paint,contains,drawMoat,bankExtent:ry+60};
})();
