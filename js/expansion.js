// Expansion logic v7.6. All gameplay timers run on simulation time.
((B)=>{
 const D=B.RelicData, el=id=>document.getElementById(id), lang=()=>B.I18N.lang==='en'?1:0;
 const t=(ru,en)=>lang()?en:ru, tr=k=>B.I18N.t(k);
 const card=id=>D.cards.find(c=>c.id===id);
 const icon=id=>B.Icons.url(id);
 const sq=(a,b)=>a*a+b*b;
 const MAX_ART_LEVEL=30;
 const level=(g,key)=>g.runCards?.['card_'+key]||0;
 const relicMult=()=>1+.08*(B.SDK.data?.meta?.relicPower||0);
 const deckMastery=()=>1+.18*(B.SDK.data?.meta?.cardMastery||0);
 const guildMult=()=>1+.15*(B.SDK.data?.meta?.tacticalGuild||0);
 const thiefGuildMult=()=>1+.12*(B.SDK.data?.meta?.tacticalGuild||0);
 const img={}, glows={};
 let scorchTex=null, heatTex=null, moatOilTex=null;

 function artRankMult(rank){return 1+.14*Math.max(0,(rank||1)-1);}
 function artUpgradeCost(worldIdx,rank){
  const r=Math.max(1,rank||1), base=6+Math.floor(worldIdx*.45);
  return Math.round((base+r*3.8+r*r*.42)*(1+Math.min(.65,Math.max(0,r-4)*.04)));
 }
 function isArtAdUsed(id){return !!(B.SDK.data?.artAdUsed&&B.SDK.data.artAdUsed[id]);}

 function bake(){
  for(const a of D.artifacts.concat(D.cards)){img[a.id]=B.Icons.warm(icon(a.id));}
  for(const [key,color] of Object.entries({gold:'#ffcd51',red:'#ff5722',blue:'#6adfff',purple:'#bd83ff',green:'#56f3af',shield:'#88dfff'})){
   const c=document.createElement('canvas');c.width=c.height=128;
   const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
   if(key==='shield'){
    g.addColorStop(0,color+'00');
    g.addColorStop(.72,color+'18');
    g.addColorStop(.90,color+'88');
    g.addColorStop(.97,color+'cc');
    g.addColorStop(1,color+'00');
    ctx.fillStyle=g;
    ctx.beginPath();ctx.arc(64,64,63.5,0,Math.PI*2);ctx.fill();
   }else{
    g.addColorStop(0,'#fff9db');g.addColorStop(.32,color+'99');g.addColorStop(1,color+'00');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
   }
   glows[key]=c;
  }

  scorchTex=document.createElement('canvas');scorchTex.width=256;scorchTex.height=192;
  const sctx=scorchTex.getContext('2d');
  sctx.save();sctx.translate(128,96);sctx.scale(1,.72);
  const sg=sctx.createRadialGradient(0,0,8,0,0,118);
  sg.addColorStop(0,'rgba(22,10,6,0.72)');sg.addColorStop(.40,'rgba(36,15,8,0.56)');
  sg.addColorStop(.68,'rgba(64,24,10,0.24)');sg.addColorStop(.88,'rgba(92,34,12,0.06)');sg.addColorStop(1,'rgba(92,34,12,0)');
  sctx.fillStyle=sg;sctx.beginPath();sctx.arc(0,0,118,0,Math.PI*2);sctx.fill();
  for(const [px,py,pr] of [[-28,-12,38],[30,10,34],[-10,26,32],[18,-22,28],[-36,14,26],[2,2,42]]){
   const pg=sctx.createRadialGradient(px,py,2,px,py,pr);
   pg.addColorStop(0,'rgba(18,8,5,0.34)');pg.addColorStop(.65,'rgba(30,12,6,0.14)');pg.addColorStop(1,'rgba(30,12,6,0)');
   sctx.fillStyle=pg;sctx.beginPath();sctx.arc(px,py,pr,0,Math.PI*2);sctx.fill();
  }
  sctx.restore();

  heatTex=document.createElement('canvas');heatTex.width=256;heatTex.height=192;
  const hctx=heatTex.getContext('2d');
  hctx.save();hctx.translate(128,96);hctx.scale(1,.72);
  const hg=hctx.createRadialGradient(0,0,4,0,0,108);
  hg.addColorStop(0,'rgba(255,168,46,0.58)');hg.addColorStop(.32,'rgba(245,104,24,0.34)');
  hg.addColorStop(.64,'rgba(196,52,12,0.12)');hg.addColorStop(1,'rgba(196,52,12,0)');
  hctx.fillStyle=hg;hctx.beginPath();hctx.arc(0,0,108,0,Math.PI*2);hctx.fill();
  hctx.restore();

  // 2D органическая текстура горящей нефти строго по волнистым берегам болотистого рва
  moatOilTex=document.createElement('canvas');moatOilTex.width=900;moatOilTex.height=740;
  const mctx=moatOilTex.getContext('2d');
  mctx.save();mctx.translate(450,370);
  const rx=374, ry=290, tau=Math.PI*2;
  const shore=(a,d)=>[(rx+d)*Math.cos(a),(ry+d)*Math.sin(a)];
  const ringPoly=d=>{const pts=[];for(let i=0;i<=180;i++){const a=i*tau/180;pts.push(shore(a,d+3*Math.sin(a*15)+2*Math.cos(a*31)));}return pts;};
  const fillBand=(d,col)=>{
   const outer=ringPoly(d), inner=ringPoly(-d).reverse();
   mctx.fillStyle=col;mctx.beginPath();
   for(let i=0;i<outer.length;i++){if(i===0)mctx.moveTo(outer[i][0],outer[i][1]);else mctx.lineTo(outer[i][0],outer[i][1]);}
   for(let i=0;i<inner.length;i++)mctx.lineTo(inner[i][0],inner[i][1]);
   mctx.closePath();mctx.fill();
  };
  fillBand(36,'rgba(28,12,8,0.42)');
  fillBand(29,'rgba(196,48,12,0.34)');
  fillBand(20,'rgba(255,118,22,0.40)');
  fillBand(10,'rgba(255,198,62,0.36)');
  for(let i=0;i<44;i++){
   const a=i*tau/44+Math.sin(i*3.7)*.05, d=Math.sin(i*5.3)*14, [px,py]=shore(a,d);
   const g=mctx.createRadialGradient(px,py,2,px,py,30);
   g.addColorStop(0,'rgba(255,184,58,0.42)');g.addColorStop(.5,'rgba(235,76,16,0.22)');g.addColorStop(1,'rgba(235,76,16,0)');
   mctx.fillStyle=g;mctx.beginPath();mctx.arc(px,py,30,0,tau);mctx.fill();
  }
  mctx.restore();
 }

 function glow(ctx,key,x,y,r,alpha=1){
  if(!glows[key])return;
  const was=ctx.globalAlpha;ctx.globalAlpha*=Math.max(0,Math.min(1,alpha));ctx.drawImage(glows[key],x-r,y-r,2*r,2*r);ctx.globalAlpha=was;
 }
 function bonuses(){
  const stats={}, rm=relicMult();
  for(const a of D.artifacts){
   const rank=B.SDK.data?.artifacts?.[a.id];
   if(rank)for(const [key,n] of Object.entries(a.effects))stats[key]=(stats[key]||0)+n*artRankMult(rank)*rm/100;
  }
  return stats;
 }
 const percent=n=>+(n*100).toFixed(1)+'%';
 function effect(a,rank){
  const rm=relicMult();
  return Object.entries(a.effects).map(([k,n])=>D.labels[k][lang()]+' '+(k==='cd'?'−':'+')+percent(n*artRankMult(rank)*rm/100)).join(' • ');
 }
 function applyArtifactDelta(g,prev){
  if(!g)return;
  g.buffs=bonuses();
  if(g.player){
   for(const [key,field,cur] of [['shield','maxShield','shield'],['hp','maxHp','hp']]){
    const p=g.player, base=key==='hp'?g.getMetaBaseHp():(p[field]/Math.max(.1,1+(prev[key]||0)));
    const delta=Math.round(base*((g.buffs[key]||0)-(prev[key]||0)));
    if(delta){p[field]=Math.max(1,p[field]+delta);p[cur]=Math.min(p[field],Math.max(1,p[cur]+delta));}
   }
  }
  if(g.ringWalls&&g.ringWalls.length){
   const ratio=(1+(g.buffs.wall||0))/Math.max(.1,1+(prev.wall||0));
   if(Math.abs(ratio-1)>.0005){
    for(const r of g.ringWalls){
     const oldM=r.maxHp;r.maxHp=Math.max(1,Math.round(r.maxHp*ratio));
     if(r.hp>0)r.hp=Math.min(r.maxHp,Math.round(r.hp+(r.maxHp-oldM)));
    }
   }
  }
 }
 function badge(){
  const count=Object.keys(B.SDK.data.artifacts||{}).length, elCnt=el('art-count');
  if(elCnt)elCnt.textContent=count+'/25';
  return count;
 }
 function ownedArtifactIds(){
  const owned=B.SDK.data?.artifacts||{};
  return D.artifacts.filter(a=>(owned[a.id]||0)>0).map(a=>a.id);
 }
 function getArtifactUpgradeSummary(){
  const owned=B.SDK.data?.artifacts||{}, bank=B.SDK.data?.crystals||0;
  const canAd=!!(B.SDK.canShowRewarded&&B.SDK.canShowRewarded());
  let ownedCount=0, affordableCount=0, minMissing=Infinity;
  let firstAffordableId=null, firstAdId=null, firstAffordableName=null;
  const affordableList=[];
  const l=lang();
  for(let i=0;i<D.artifacts.length;i++){
   const a=D.artifacts[i], rank=owned[a.id]||0;
   if(rank<=0)continue;
   ownedCount++;
   if(rank>=MAX_ART_LEVEL)continue;
   const cost=artUpgradeCost(i,rank);
   if(bank>=cost){
    affordableCount++;
    affordableList.push({id:a.id,name:a.name[l],rank,idx:i});
   }else{
    minMissing=Math.min(minMissing,cost-bank);
   }
   if(canAd&&!isArtAdUsed(a.id)&&!firstAdId)firstAdId=a.id;
  }
  if(affordableList.length){
   affordableList.sort((a,b)=>(a.rank-b.rank)||(a.idx-b.idx));
   firstAffordableId=affordableList[0].id;
   firstAffordableName=affordableList[0].name;
  }
  return {ownedCount,affordableCount,minMissing,firstAffordableId,firstAdId,firstAffordableName};
 }
 function collection(g){
  const count=badge(),stats=bonuses(),l=lang(),all=stats.all||0,bank=B.SDK.data?.crystals||0;
  const canAd=!!(B.SDK.canShowRewarded&&B.SDK.canShowRewarded()), I=k=>B.Icons.html(k);
  const pills=['gun','tower','wall','gold','gem','skill'].map(k=>{
   const val=(stats[k]||0)+(['gun','tower','skill'].includes(k)?all:0);
   return '<span class="relic-stat-pill'+(val>0?' is-active':'')+'">'+D.labels[k][l]+' <b>+'+percent(val)+'</b></span>';
  }).join('');
  const list=D.artifacts.map((a,i)=>({a,i,rank:B.SDK.data.artifacts[a.id]||0}));
  list.sort((x,y)=>((y.rank>0?1:0)-(x.rank>0?1:0))||(x.i-y.i));
  const cardsHtml=list.map(({a,i,rank})=>{
   const boss=tr(g.WORLD_BOSSES[i].nameKey);
   const realmTag=tr('world_short')+' '+(i+1)+' • '+tr('wave')+' '+5*(i+1);
   let actionsHtml='';
   if(rank>0){
    const pct=Math.min(100,Math.round(rank/MAX_ART_LEVEL*100));
    const progBar='<div class="relic-lvl-bar"><div style="width:'+pct+'%"></div></div>';
    if(rank>=MAX_ART_LEVEL){
     actionsHtml=progBar+'<div class="relic-max-pill">★ '+tr('art_max_badge')+'</div>';
    }else{
     const cost=artUpgradeCost(i,rank), canBuy=bank>=cost, adUsed=isArtAdUsed(a.id), nextEff=effect(a,rank+1);
     const buyBtn='<button type="button" class="relic-up-btn'+(canBuy?' affordable':'')+'" data-art-buy="'+a.id+'"><span>+1 • '+g.formatNum(cost)+'</span><span class="btn-crys-ico">'+I('crystal')+'</span></button>';
     const adBtn=canAd
      ?(adUsed?'<button type="button" class="relic-ad-btn is-used" disabled><span>✓ '+tr('meta_ad_after_battle')+'</span></button>'
        :'<button type="button" class="relic-ad-btn is-ready" data-art-ad="'+a.id+'"'+(g._adBusy?' disabled':'')+'><span class="meta-ad-tag">'+tr('ad_badge_txt')+'</span><span>+1 '+tr('lvl_short')+'</span></button>')
      :'';
     actionsHtml=progBar+'<div class="relic-next-preview">'+tr('lvl_short')+' '+(rank+1)+': <b>'+nextEff+'</b></div>'
      +'<div class="relic-act-row'+(canAd?'':' is-single')+'">'+buyBtn+adBtn+'</div>';
    }
   }
   return '<div class="relic-item '+(rank?'owned':'locked')+'">'
    +'<div class="relic-top-row">'
    +'<div class="relic-ico-ped"><img src="'+icon(a.id)+'" alt="" draggable="false">'
    +(rank?'<span class="relic-rank-tag">'+tr('lvl_short')+' '+rank+'/'+MAX_ART_LEVEL+'</span>':'<span class="relic-lock-tag" aria-hidden="true">🔒</span>')
    +'</div><div class="relic-body">'
    +'<div class="relic-meta-row"><span class="relic-world-tag">'+realmTag+'</span></div>'
    +'<b class="relic-name">'+(rank?a.name[l]:t('Трофей босса','Boss Trophy'))+'</b>'
    +'<small class="relic-boss">'+boss+'</small>'
    +(rank?'<div class="relic-fx-pill">'+effect(a,rank)+'</div>':'<div class="relic-fx-locked">'+t('Победите босса мира','Defeat the realm boss')+'</div>')
    +'</div></div>'+actionsHtml+'</div>';
  }).join('');
  return '<section class="relic-summary">'
   +'<div class="relic-sum-head"><b>★ '+t('Артефакты боссов • Навсегда','Boss Artifacts • Permanent')+'</b><span class="relic-sum-cnt">'+count+' / 25</span></div>'
   +'<progress max="25" value="'+count+'"></progress>'
   +'<div class="relic-stat-pills">'+pills+'</div>'
   +'</section><div class="relic-grid">'+cardsHtml+'</div>';
 }
 function bindCollection(g,container){
  if(!container)return;
  const rerenderKeepScroll=(skipTut)=>{
   const sc=container.scrollTop;
   g.refreshMenuStats();
   g.renderMetaShop();
   const b=el('meta-shop-body');if(b)b.scrollTop=sc;
   if(!skipTut&&typeof g.updateTutorialHand==='function')g.updateTutorialHand(0);
  };
  container.querySelectorAll('[data-art-buy]').forEach(btn=>{
   btn.addEventListener('click',()=>{
    B.Audio.unlock();
    const id=btn.getAttribute('data-art-buy'), idx=D.artifacts.findIndex(x=>x.id===id);
    if(idx<0)return;
    const d=B.SDK.data, rank=d.artifacts?.[id]||0;
    if(rank<=0||rank>=MAX_ART_LEVEL)return;
    const cost=artUpgradeCost(idx,rank);
    if((d.crystals||0)<cost){g.showShortfall('crystals',cost-d.crystals);return;}
    const prev=g.buffs||bonuses();
    d.crystals-=cost;d.artifacts[id]=rank+1;
    B.SDK.save();B.SDK._flushCloud();B.Audio.playTierUp(true);applyArtifactDelta(g,prev);g.checkAchievements(false);
    if(g.isInActiveRun())g.updateHUD();
    rerenderKeepScroll(true);
    g.markTutAction('metaArtBought',id);
   });
  });
  container.querySelectorAll('[data-art-ad]').forEach(btn=>{
   btn.addEventListener('click',()=>{
    if(g._adBusy)return;
    B.Audio.unlock();
    const id=btn.getAttribute('data-art-ad'), a=D.artifacts.find(x=>x.id===id), d=B.SDK.data, rank=d.artifacts?.[id]||0;
    if(!a||rank<=0||rank>=MAX_ART_LEVEL||isArtAdUsed(id))return;
    if(!B.SDK.canShowRewarded||!B.SDK.canShowRewarded()){B.Audio.playDenied();return;}
    g._adBusy=true;container.querySelectorAll('[data-art-ad]').forEach(b=>{b.disabled=true;});
    B.SDK.showRewardedVideo('art_'+id).then(ok=>{
     g._adBusy=false;
     if(!ok){const u=B.SDK._lastAdReason&&B.SDK._lastAdReason!=='NOT_COMPLETED';g.showToast(tr(u?'ad_unavail_title':'ad_not_done_title'),tr(u?'ad_unavail_sub':'ad_not_done_sub'),'info');rerenderKeepScroll(false);return;}
     const prev=g.buffs||bonuses(), cur=d.artifacts?.[id]||0;
     if(cur>0&&cur<MAX_ART_LEVEL){
      d.artifacts[id]=cur+1;d.artAdUsed=d.artAdUsed||{};d.artAdUsed[id]=true;
      B.SDK.save();B.SDK._flushCloud();B.Audio.playTierUp(true);applyArtifactDelta(g,prev);g.checkAchievements(false);
      if(g.isInActiveRun())g.updateHUD();
      rerenderKeepScroll(true);
      g.markTutAction('metaArtBought',id);
      g.showToast(tr('art_ad_done_title'),a.name[lang()]+' — '+tr('lvl_short')+' '+(cur+1),'ach');
      return;
     }
     rerenderKeepScroll(false);
    }).catch(()=>{g._adBusy=false;rerenderKeepScroll(false);});
   });
  });
 }
 function award(g){
  g.trophy=null;
  if(g.wave%10)return;
  const a=D.artifacts[g.worldIdx],d=B.SDK.data,old=d.artifacts[a.id]||0;
  if(old>=MAX_ART_LEVEL){
   const bonus=Math.max(10,Math.round((15+g.worldIdx*2)*(g.getMetaCrystalLuckMult?g.getMetaCrystalLuckMult():1)));
   d.crystals=(d.crystals||0)+bonus;
   d.stats=d.stats||{};
   d.stats.totalCrystals=(d.stats.totalCrystals||0)+bonus;
   g.trophy={a,prevRank:old,rank:old,maxed:true,bonusCrystals:bonus,x:g.lastBoss?.x||0,y:(g.lastBoss?.y||0)-70};
   B.SDK.save();
   if(typeof g.showToast==='function'){
    g.showToast(tr('art_max_bonus_title'),tr('art_max_bonus_sub').replace('{name}',a.name[lang()]).replace('{crys}',String(bonus)),'ach');
   }
   return;
  }
  const prev=g.buffs||bonuses(), rank=d.artifacts[a.id]=old+1;
  g.trophy={a,prevRank:old,rank,upgraded:old>0,x:g.lastBoss?.x||0,y:(g.lastBoss?.y||0)-70};
  applyArtifactDelta(g,prev);badge();g.checkAchievements(false);B.SDK.save();
  if(old>0&&typeof g.showToast==='function'){
   g.showToast(tr('art_upgraded_toast_title'),tr('art_upgraded_toast_sub').replace('{name}',a.name[lang()]).replace('{old}',String(old)).replace('{lvl}',String(rank)),'ach');
  }
 }
 function victory(g){
  const box=el('realm-art'),reward=g.trophy;
  box.hidden=!reward;box.previousElementSibling.hidden=!!reward;
  if(!reward)return;
  const {a,rank,prevRank,maxed,bonusCrystals}=reward;
  const ribbonTxt=maxed
   ?t('АРТЕФАКТ МАКС. УР. 30 • +'+bonusCrystals+' КРИСТАЛЛОВ','ARTIFACT MAX LV. 30 • +'+bonusCrystals+' CRYSTALS')
   :(rank===1
     ?t('ПОЛУЧЕН АРТЕФАКТ БОССА!','BOSS ARTIFACT OBTAINED!')
     :t('АРТЕФАКТ УСИЛЕН: ','ARTIFACT UPGRADED: ')+tr('lvl_short')+' '+prevRank+' → '+tr('lvl_short')+' '+rank);
  const permTxt=maxed
   ?t('Уровень максимальный (30/30) • Выдан бонус кристаллами','Max level reached (30/30) • Bonus crystals awarded')
   :(rank===1
     ?t('Бонус навсегда • Повторная победа усиливает до 30 ур.','Permanent bonus • Repeat kills upgrade up to Lv. 30')
     :t('Дубликат не создаётся — уровень повышен автоматически','No duplicates — upgraded automatically'));
  box.innerHTML='<div class="ra-ribbon">★ '+ribbonTxt+' ★</div>'
   +'<div class="ra-stage"><div class="ra-pedestal"><img src="'+icon(a.id)+'" alt="" draggable="false"><span class="ra-rank-badge">'+tr('lvl_short')+' '+rank+'</span></div>'
   +'<div class="ra-info"><strong class="ra-name">'+a.name[lang()]+'</strong><div class="ra-effect">'+effect(a,rank)+'</div>'
   +'<div class="ra-perm">✦ '+permTxt+'</div></div></div>';
 }
 function fly(g,c){
  if(g.state!=='realm_outro'||!g.trophy)return;
  const {a,x,y,rank,prevRank,maxed,bonusCrystals}=g.trophy,f=Math.min(1,Math.max(0,(2.00-g._realmOutroTimer)/1.55));
  for(let i=8;i>=0;i--){
   const u=Math.max(0,f-i*.022),px=x*(1-u),py=y*(1-u)-165*u-115*Math.sin(Math.PI*u);
   glow(c,'gold',px,py,i?38-i*2:128,i?.48:1);
   if(i)continue;
   c.save();c.translate(px,py);
   c.save();c.rotate(f*2.2);c.fillStyle='rgba(255,224,102,0.30)';
   for(let j=0;j<12;j++){c.rotate(Math.PI/6);c.beginPath();c.moveTo(0,0);c.lineTo(118,-10);c.lineTo(118,10);c.fill();}
   c.restore();
   c.strokeStyle='#ffe26a';c.lineWidth=3.5;c.globalAlpha=.85;c.beginPath();c.arc(0,0,66+6*Math.sin(f*10),0,Math.PI*2);c.stroke();c.globalAlpha=1;
   if(img[a.id]?.naturalWidth)c.drawImage(img[a.id],-66,-66,132,132);
   c.font='900 24px Rubik, Nunito, sans-serif';c.textAlign='center';c.lineWidth=5.5;c.strokeStyle='#141820';c.fillStyle='#ffe875';
   const label=maxed
    ?t('★ МАКС. +'+bonusCrystals+' 💎 ★','★ MAX +'+bonusCrystals+' 💎 ★')
    :(rank>1
      ?t('★ УР. '+prevRank+' → '+rank+'! ★','★ LV. '+prevRank+' → '+rank+'! ★')
      :t('★ + АРТЕФАКТ! ★','★ + ARTIFACT! ★'));
   c.strokeText(label,0,-74);c.fillText(label,0,-74);c.restore();
  }
 }
 function reset(g,saved={}){
  g.runCards={};let remaining=12;
  for(const c of D.cards){const n=Math.min(remaining,3,Math.max(0,saved.runCards?.[c.id]|0));if(n){g.runCards[c.id]=n;remaining-=n;}}
  const ids=saved.offer?.ids;
  g.offer=Array.isArray(ids)&&ids.length===3&&new Set(ids).size===3&&ids.every(id=>card(id)&&(g.runCards[id]||0)<3)?{ids:ids.slice(),rerolled:!!saved.offer.rerolled}:null;
  g.lastChoice=saved.lastChoice||0;g.pendingDraft=false;g._cardPicking=false;g._cardUnlockAt=0;
  g.buffs=bonuses();g.trophy=null;g.lastBoss=null;
  g.barrels=[];g.zones=[];g.effects=[];g.fx2d=[];g.specialQueue=[];g.barrelTime=20;g.nextThief=saved.nextThief||21;g.savedThieves=saved.pendingDraft?null:saved.thieves;
  g.waveEvent=Number.isInteger(saved.waveEvent)&&D.events[saved.waveEvent]?saved.waveEvent:-1;g.bloodKills=saved.bloodKills||0;g.goldDust=saved.goldDust||0;
  el('screen-cards').classList.add('hidden');deck(g);
 }
 function deck(g){
  const count=Object.values(g.runCards||{}).reduce((a,b)=>a+b,0), btn=el('deck-btn');
  el('deck-count').textContent=count;btn.hidden=!count;
  const lbl=tr('deck_btn_title')+' ('+count+')';btn.title=lbl;btn.setAttribute('aria-label',lbl);
  return count;
 }
 function choices(g,exclude=[]){
  const cm=deckMastery(), weights=[6,3*cm,1*cm];
  let pool=D.cards.filter(c=>(g.runCards[c.id]||0)<3&&!exclude.includes(c.id)),list=[];
  if(pool.length<3)pool=D.cards.filter(c=>(g.runCards[c.id]||0)<3);
  while(list.length<3&&pool.length){
   let r=Math.random()*pool.reduce((a,c)=>a+weights[c.rarity],0), i=pool.findIndex(c=>(r-=weights[c.rarity])<0);
   if(i<0)i=pool.length-1;
   list.push(pool.splice(i,1)[0].id);
  }
  return list;
 }
 // Compare the three rarities from strongest to weakest. Improve the best
 // possible slot, preserving each other slot's floor even at legendary cap.
 function betterOffer(g,ids,checkOnly=false){
  const fresh=D.cards.filter(c=>!ids.includes(c.id)&&(g.runCards[c.id]||0)<3);
  const old=ids.map(card).sort((a,b)=>b.rarity-a.rarity);
  const upgrade=old.find(c=>fresh.some(n=>n.rarity>c.rarity));
  if(checkOnly||!upgrade)return !!upgrade;
  return [upgrade,...old.filter(c=>c!==upgrade)].map(c=>{
   const floor=c.rarity+(c===upgrade?1:0);
   const options=fresh.filter(n=>n.rarity>=floor);
   if(!options.length)return c.id;
   const tier=Math.min(...options.map(n=>n.rarity));
   const pool=options.filter(n=>n.rarity===tier);
   const pick=pool[Math.floor(Math.random()*pool.length)];
   fresh.splice(fresh.indexOf(pick),1);
   return pick.id;
  });
 }
 function show(g,view=false){
  if(!view&&(!g.offer||!g.offer.ids?.length))return;
  const root=el('screen-cards'),l=lang();
  g.state='cards';g._cardPicking=false;
  g.hideTutorialHand();g.pointer.active=false;B.SDK.gameplayStop();
  root.classList.remove('hidden');root.classList.toggle('view-deck',view);
  el('card-title').textContent=view?t('Карты забега','Run cards'):t('Выберите одну карту','Choose one card');
  const sub=el('card-sub');if(sub){sub.textContent=tr(view?'card_deck_sub':'card_pick_sub');sub.hidden=false;}
  const ids=view?Object.keys(g.runCards):g.offer.ids, picksEl=el('card-picks');
  picksEl.dataset.count=String(ids.length);
  const rarGems=['◆','◆◆','★'], rarNames=[t('Обычная','Common'),t('Редкая','Rare'),t('Легендарная','Legendary')];
  picksEl.innerHTML=ids.map((id,i)=>{
   const c=card(id),cur=g.runCards[id]||0,n=cur+(view?0:1), isUp=!view&&cur>0;
   const lvlPill=view?(tr('lvl_short')+' '+cur+'/3'):(isUp?(tr('lvl_short')+' '+cur+'→'+n):(tr('lvl_short')+' 1'));
   const pips=[1,2,3].map(k=>'<span class="pick-pip'+(k<=cur?' is-on':(!view&&k===n?' is-next':''))+'"></span>').join('');
   const cta=view?(t('АКТИВНА','ACTIVE')+' • ×'+cur):(isUp?(t('УСИЛИТЬ','UPGRADE')+' ×'+n):t('ВЫБРАТЬ','CHOOSE'));
   const tilt=ids.length===3?(i-1)*4:0;
   return '<button type="button" class="pick rarity'+c.rarity+'" style="--delay:'+(i*85)+'ms;--tilt:'+tilt+'deg" '+(view?'disabled':'data-pick="'+id+'"')+'>'
    +'<span class="pick-trim" aria-hidden="true"></span><span class="pick-sheen" aria-hidden="true"></span><span class="pick-frame-in">'
    +'<span class="pick-head"><span class="pick-rar-tag">'+rarGems[c.rarity]+' '+rarNames[c.rarity]+'</span><span class="pick-lvl-pill'+(isUp?' is-up':'')+'">'+lvlPill+'</span></span>'
    +'<span class="pick-art-box"><span class="pick-art-aura" aria-hidden="true"></span><img src="'+icon(id)+'" alt="" draggable="false"><span class="pick-pips" aria-hidden="true">'+pips+'</span></span>'
    +'<span class="pick-divider" aria-hidden="true"><i></i></span><span class="pick-title">'+c.name[l]+'</span><span class="pick-desc">'+c.desc[l]+'</span><span class="pick-cta">'+cta+'</span></span></button>';
  }).join('');
  picksEl.scrollTop=0;
  const reroll=el('card-reroll');
  const current=g.offer;
  const canImprove=!view&&!current.rerolled&&betterOffer(g,current.ids,true);
  reroll.hidden=!canImprove||!B.SDK.canShowRewarded();
  reroll.disabled=!!g._adBusy;
  if(canImprove)B.SDK.refreshAdAvailability?.(()=>{
   if(current===g.offer&&g.state==='cards'&&!current.rerolled)reroll.hidden=!B.SDK.canShowRewarded();
  });
  reroll.innerHTML='<span class="ad-play-badge">'+tr('ad_badge_txt')+'</span><span>'+t('Сменить за рекламу','Reroll cards')+'</span>';
  el('deck-close').hidden=!view;el('deck-close').textContent=tr('meta_close');
  // Let the player read a fresh offer before a tap can pick or reroll it.
  clearTimeout(g._cardUnlockTimer);
  const delay=view?0:2000;
  g._cardUnlockAt=performance.now()+delay;
  root.classList.toggle('reading-cards',!view);
  if(!view){
   root.style.setProperty('--reading-time',delay+'ms');
   g._cardUnlockTimer=setTimeout(()=>root.classList.remove('reading-cards'),delay);
  }
  root.querySelector('button:not(:disabled):not([hidden])')?.focus({preventScroll:true});
  if(!view){g.saveActiveRun();B.SDK.save();}
 }
 function close(g){
  g._cardPicking=false;el('screen-cards').classList.add('hidden');deck(g);g.state='playing';g.lastTime=performance.now();
  g.saveActiveRun();B.SDK.save();g.updateHUD();
  if(document.hidden)g.togglePause(true);else B.SDK.gameplayStart();
 }
 function bind(g){
  bake();badge();
  const root=el('screen-cards');
  el('deck-btn').onclick=()=>{if(g.state==='playing'){B.Audio.playClick();show(g,true);}};
  el('deck-close').onclick=()=>{B.Audio.playClick();close(g);};
  root.addEventListener('pointerdown',ev=>{if(ev.target===root&&root.classList.contains('view-deck')&&g.state==='cards'){B.Audio.playClick();close(g);}});
  // Touch browsers can retarget a delayed click after the lock expires.
  // Only accept a pointer click that began on this same, unlocked button.
  let pressed=null;
  const action=ev=>ev.target.closest('[data-pick],#card-reroll');
  root.addEventListener('pointerdown',ev=>{
   pressed=ev.isPrimary&&!g._adBusy&&performance.now()>=g._cardUnlockAt?action(ev):null;
  },true);
  root.addEventListener('pointercancel',()=>{pressed=null;},true);
  root.addEventListener('click',ev=>{
   const btn=action(ev);
   if(btn&&ev.detail>0&&btn!==pressed){
    ev.preventDefault();
    ev.stopImmediatePropagation();
   }
   pressed=null;
  },true);
  root.addEventListener('keydown',ev=>{
   if((ev.key===' '||ev.key==='Enter')&&(ev.repeat||performance.now()<g._cardUnlockAt))ev.preventDefault();
  });
  el('card-picks').onclick=ev=>{
   const btn=ev.target.closest('[data-pick]'), id=btn?.dataset.pick;
   if(g._adBusy||g._cardPicking||!id||!g.offer?.ids.includes(id)||performance.now()<(g._cardUnlockAt||0))return;
   g._cardPicking=true;
   g.runCards[id]=(g.runCards[id]||0)+1;g.lastChoice=g.wave;g.offer=null;
   B.Audio.playCardPick();
   if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){close(g);g.updateSkillsUI();return;}
   el('card-reroll').disabled=true;
   for(const b of el('card-picks').querySelectorAll('.pick'))b.classList.add(b===btn?'is-picked':'is-dimmed');
   setTimeout(()=>{if(g.state==='cards'){close(g);g.updateSkillsUI();}},210);
  };
  el('card-reroll').onclick=async()=>{
   const offer=g.offer, btn=el('card-reroll');
   if(!offer||offer.rerolled||g._adBusy||g._cardPicking||performance.now()<g._cardUnlockAt||!B.SDK.canShowRewarded())return;
   const improved=betterOffer(g,offer.ids);
   if(!improved){btn.hidden=true;return;}
   g._adBusy=true;btn.disabled=true;
   try{
    const ok=await B.SDK.showRewardedVideo('cards');
    if(ok&&offer===g.offer){offer.ids=improved;offer.rerolled=true;B.Audio.playUpgrade();show(g);}
    else if(!ok){const u=B.SDK._lastAdReason&&B.SDK._lastAdReason!=='NOT_COMPLETED';g.showToast(tr(u?'ad_unavail_title':'ad_not_done_title'),tr(u?'ad_unavail_sub':'ad_not_done_sub'),'info');}
   }catch{g.showToast(tr('ad_not_done_title'),tr('ad_not_done_sub'),'info');}
   finally{g._adBusy=false;btn.disabled=false;if(!B.SDK.canShowRewarded())btn.hidden=true;}
  };
 }
 function hint(key){const d=B.SDK.data;d.v7Hints??={};if(!d.v7Hints[key]){B.Steward.speak(key,true);d.v7Hints[key]=true;B.SDK.save();}}
 function buildSpecialQueue(n){
  if(n<5)return [];
  if(n===5)return ['spec_catapult'];
  if(n<=9)return ['spec_catapult','spec_catapult'];
  if(n<=19){
   if(n%5===0)return n>=15?['spec_catapult','spec_catapult']:['spec_catapult'];
   return n%2?['spec_catapult','spec_catapult','spec_catapult']:['spec_catapult','spec_catapult'];
  }
  if(n<=30){
   if(n%5===0)return ['spec_catapult','spec_catapult'];
   return n%2?['spec_catapult','spec_catapult','spec_catapult']:['spec_catapult','spec_catapult','spec_catapult','spec_catapult'];
  }
  if(n%5===0)return ['spec_catapult','spec_catapult'];
  if(n<=40)return ['spec_catapult','spec_sapper','spec_catapult','spec_sapper'];
  if(n<=50)return n%2?['spec_catapult','spec_gargoyle','spec_catapult','spec_gargoyle']:['spec_catapult','spec_gargoyle','spec_sapper','spec_catapult'];
  if(n<=60)return n%2?['spec_catapult','spec_banner','spec_sapper','spec_catapult']:['spec_banner','spec_catapult','spec_gargoyle','spec_catapult'];
  if(n<=72)return n%2?['spec_catapult','spec_gargoyle','spec_catapult','spec_catapult']:['spec_catapult','spec_banner','spec_sapper','spec_catapult'];
  const all=['spec_sapper','spec_gargoyle','spec_banner','spec_catapult'];
  return ['spec_catapult',all[(n-73)%4],all[(n-72)%4],n%2?'spec_catapult':'spec_sapper'];
 }
 function start(g,resume){
  const n=g.wave;
  g.barrels.length=0;
  g.zones.length=g.effects.length=0;if(g.fx2d)g.fx2d.length=0;else g.fx2d=[];
  g.trophy=null;g.lastBoss=null;
  if(!resume)g.waveEvent=n>=73&&[3,8].includes(n%10)?Math.floor(Math.random()*4):-1;
  g.stormTime=2.6;g.spawnSpecialTime=1.4;g.specialQueue=buildSpecialQueue(n);
  g.thieves=n<21?0:(resume&&g.savedThieves!=null?g.savedThieves:g.waveEvent===0?2:n>=g.nextThief&&n%5?1:0);
  if(g.thieves&&!resume)g.nextThief=n+3+Math.floor(Math.random()*3);
  if(g.waveEvent>=0){const event=D.events[g.waveEvent];g.bannerText=event[lang()];g.bannerSub=event[2+lang()];g.bannerTimer=4;hint('event');}
  const eligible=n===1?B.SDK.data.stats.totalRuns>=1:(n-1)%5===0;
  if(deck(g)<12&&g.lastChoice!==n&&(g.offer||eligible&&(!resume||g.pendingDraft))){g.offer??={ids:choices(g),rerolled:false};show(g);}
  g.pendingDraft=false;
  if(n===11&&!B.SDK.data.v7Hints.barrel)g.barrelTime=2.2;
 }
 function spawnFx(g,kind,x,y,extra){
  if(!g.fx2d)g.fx2d=[];
  if(g.fx2d.length>=40)g.fx2d.shift();
  const maxLife=kind==='shield_nova'?.52:(kind==='heal_plus'?.68:(kind==='ice_burst'?.42:.34));
  g.fx2d.push({kind,x,y,life:maxLife,maxLife,seed:Math.random()*100,extra:extra||null});
 }
 function addNapalm(g,x,y,r,dmg){
  if(!g.zones)g.zones=[];
  for(let i=0;i<g.zones.length;i++){
   const z=g.zones[i];
   if(sq(z.x-x,z.y-y)<=54*54){z.x=z.x*.65+x*.35;z.y=z.y*.65+y*.35;z.r=Math.max(z.r,r);z.dmg=Math.max(z.dmg,dmg);z.life=3;z.maxLife=3;z.ignite=1;return;}
  }
  if(g.zones.length>=5)g.zones.shift();
  g.zones.push({x,y,r,life:3,maxLife:3,ignite:1,seed:Math.random()*100,rot:(Math.random()-.5)*.7,dmg});
 }
 function blast(g,x,y,r,dmg,color,ratio=0){
  g.waveFx(x,y,6,r,color,.38,.38);g.addParticles(x,y,color,12,155);
  for(let j=g.enemies.length-1;j>=0;j--){
   const e=g.enemies[j], rr=r+(e.radius||0);
   if(sq(e.x-x,e.y-y)<=rr*rr)g.damageEnemy(e,j,Math.round(dmg+e.maxHp*(e.type==='boss'?0:ratio)),false,color);
  }
  chain(g,x,y,r);
 }
 const BARREL_RADIUS = 255;
 const barrelRadius = g => BARREL_RADIUS * (1 + .35 * level(g,'barrels'));
 function chain(g,x,y,r){
  for(let i=g.barrels.length-1;i>=0;i--){const a=g.barrels[i];if(a&&sq(a.x-x,a.y-y)<r*r)explode(g,i);}
 }
 function explode(g,i){
  const [a]=g.barrels.splice(i,1),mult=1+.35*level(g,'barrels'),gm=guildMult();
  const br=barrelRadius(g), dmg=6*g.player.damage*mult*gm, ratio=.18*mult*Math.min(1.5,gm);
  if(B.Audio.playBarrelExplosion)B.Audio.playBarrelExplosion();else B.Audio.playExplosion(true);
  g.triggerShake(5.2,.26);
  g.waveFx(a.x,a.y-18,10,br*1.12,'#f97316',.44,.44);
  g.waveFx(a.x,a.y-18,6,br*.78,'#ffe47a',.30,.30);
  g.waveFx(a.x,a.y-18,4,br*.42,'#ffffff',.18,.18);
  g.addParticles(a.x,a.y-24,'#ffcf56',24,285,'shard');
  g.addParticles(a.x,a.y-20,'#9a5b28',16,235,'shard');
  g.addParticles(a.x,a.y-14,'#334155',8,135,'smoke');
  const prevBlast=g._meteorBlast;
  g._meteorBlast={x:a.x,y:a.y,r:br,power:1.08};
  try{
   const knockR=br*1.26;
   for(let j=g.enemies.length-1;j>=0;j--){
    const e=g.enemies[j];
    if(!e||e.hp<=0)continue;
    const d2=sq(e.x-a.x,e.y-a.y), rr=br+(e.radius||18);
    let dead=false;
    if(d2<=rr*rr){
     dead=g.damageEnemy(e,j,Math.round(dmg+e.maxHp*(e.type==='boss'?0:ratio)),true,'#ff7327');
    }
    if(!dead&&e.hp>0){
     const kr=knockR+(e.radius||18);
     if(d2<=kr*kr){
      if(e.type==='boss'){
       e.hitStop=Math.max(e.hitStop||0,.10);
       g.addParticles(e.x,g.getHitY(e),'#fde047',8,165,'shard');
      }else if(typeof g._launchEnemyFromMeteor==='function'){
       g._launchEnemyFromMeteor(e,a.x,a.y,br,1.04);
      }
     }
    }
   }
  }finally{
   g._meteorBlast=prevBlast;
  }
  chain(g,a.x,a.y,br);
 }
 const barrelScale = g => Math.min(1.52,Math.max(1.10, .40/g.camScale));
 function barrelAt(g,x,y){
  if(!g.barrels)return -1;
  const scale=barrelScale(g), hit=Math.max(58*scale,24/g.camScale);
  for(let i=0;i<g.barrels.length;i++){const a=g.barrels[i];if(sq(x-a.x,y-(a.y-42*scale))<=hit**2)return i;}
  return -1;
 }
 function tap(g,x,y){const i=barrelAt(g,x,y);if(i>=0){explode(g,i);return true;}return false;}
 function _barrelOnAnyWall(g,x,y){
  if(!g.ringWalls||!g.ringWalls.length)return false;
  for(let i=0;i<g.ringWalls.length;i++){
   const r=g.ringWalls[i];
   if(!r||r.hp<=0)continue;
   const dy=y-(r.cy||0);
   const outN=Math.hypot(x/(r.rx+42),dy/(r.ry+34));
   const inN=Math.hypot(x/Math.max(1,r.rx-42),dy/Math.max(1,r.ry-34));
   if(outN<1.0 && inN>1.0)return true;
  }
  return false;
 }
 function _outerActiveWall(g){
  let out=null;
  if(!g.ringWalls)return null;
  for(let i=0;i<g.ringWalls.length;i++){
   const r=g.ringWalls[i];
   if(r&&r.hp>0&&(!out||r.rx>out.rx))out=r;
  }
  return out;
 }
 function barrelFits(g,x,y,bounds){
  // Reserve the entire silhouette, fuse, landing animation, shadow and wall clearance.
  const scale=barrelScale(g);
  const left=x-46*scale,right=x+46*scale,top=y-96*scale-22,bottom=y+16*scale;
  if(left<bounds.rawMinX||right>bounds.rawMaxX||top<bounds.rawMinY||bottom>bounds.rawMaxY)return false;
  if(bounds.blockers.some(r=>right>r.x0&&left<r.x1&&bottom>r.y0&&top<r.y1))return false;
  if(sq(x,y)<175**2||sq(x,y)>445**2)return false;
  if(Math.abs(x)<148 && y<122 && y>-226)return false;
  if(_barrelOnAnyWall(g,x,y))return false;
  if(g.decorProps){
   for(let i=0;i<g.decorProps.length;i++){
    const d=g.decorProps[i], mr=46*Math.max(.75,d.scale||1);
    if(sq(x-d.x,y-d.y)<mr*mr)return false;
   }
  }
  return true;
 }
 function pickBarrelSpot(g){
  const foes=g.enemies.filter(e=>e.hp>0 && e.spawnAnim>=.45 && !e.airZ &&
   e.type!=='spec_goblin' && g._isEnemyVisibleOnScreen(e));
  if(!foes.length)return null;
  const bounds=g._getCatapultBounds(),radius2=barrelRadius(g)**2,outerWall=_outerActiveWall(g);
  let best=null,bestScore=-1e9;
  // Place barrels right beside real enemy groups — strictly OFF walls and 100% visible!
  const probeAngles=[0,0.62,-0.62,1.25,-1.25,2.0,-2.0,Math.PI];
  const probeDists=[58,84,112];
  for(const e of foes){
   const eOut=outerWall?(Math.hypot(e.x/outerWall.rx,(e.y-(outerWall.cy||0))/outerWall.ry)>=0.96):true;
   const baseAng=Math.atan2(e.y,e.x);
   for(let di=0;di<probeDists.length;di++){
    const pd=probeDists[di];
    for(let ai=0;ai<probeAngles.length;ai++){
     const a=baseAng+probeAngles[ai];
     const x=e.x+Math.cos(a)*pd, y=e.y+Math.sin(a)*pd;
     if(eOut && outerWall && Math.hypot(x/(outerWall.rx+42),(y-(outerWall.cy||0))/(outerWall.ry+34))<1.0)continue;
     if(!barrelFits(g,x,y,bounds))continue;
     if(g.barrels.some(b=>sq(b.x-x,b.y-y)<165**2))continue;
     let score=0,clear=true;
     for(const o of foes){
      const dist=sq(o.x-x,o.y-y);
      if(o.type==='boss' && dist<98**2){clear=false;break;}
      if(dist<170**2)score+=1.3+(1-dist/170**2);
      else if(dist<radius2)score+=.35;
      if(dist<42**2)score-=.9;
     }
     if(clear && score>bestScore){bestScore=score;best={x,y};}
    }
   }
  }
  return best;
 }
 function special(g,id,pos){const cap=g._getMaxActiveEnemies?g._getMaxActiveEnemies():g.MAX_ACTIVE_ENEMIES;if(g.enemies.length>=cap)return false;const n=g.enemies.length;g.spawnEnemy(id,false,pos);return g.enemies.length>n;}
 function spawned(g,e){
  if(!e.mob?.id)return;
  e.flying=!!e.mob.flying;if(e.flying)e.hitOffsetY+=28;
  if(e.type==='spec_goblin'){e.duration=9.5+Math.random()*2;e.elapsed=0;e.x=-320;e.y=175;e.gold=Math.round(g.getWaveGold(g.wave)*.8*thiefGuildMult());e.crystal=2+Math.floor(Math.random()*3);g.thieves=Math.max(0,g.thieves-1);}
  if(e.type==='spec_catapult'){
   e.speed=Math.max(24,Math.min(28,e.mob.speed||26));
   e.wheelAngle=0;e.isRolling=true;e.prevX=e.x;e.prevY=e.y;e._dustT=0;e._stopPuffDone=false;
  }
  hint(e.type);B.Audio.special(e.type,0);
 }
 function moveThief(g,e,i,dt){
  e.elapsed+=dt;const u=e.elapsed/e.duration;e.x=640*u-320;e.y=175+75*Math.sin(u*Math.PI);
  if(Math.random()<dt*12)g.addParticles(e.x,e.y-16,'#ffc946',1,32);
  if(u>=1){if(g.focusTarget===e)g.clearFocusTarget(false);e.hp=0;g.enemies.splice(i,1);}
 }
 function tick(g,dt){
  const n=g.wave;
  for(let i=g.barrels.length-1;i>=0;i--){
   const a=g.barrels[i];
   a.born=Math.min(10,a.born+dt);
   const wMask=(g.ringWalls||[]).reduce((m,r,idx)=>m|((r&&r.hp>0)?(1<<idx):0),0);
   if(a.width!==g.width||a.height!==g.height||a.dock!==g._dockH||a.wMask!==wMask){
    if(!barrelFits(g,a.x,a.y,g._getCatapultBounds())){
     g.barrels.splice(i,1);g.barrelTime=.6;continue;
    }
    a.width=g.width;a.height=g.height;a.dock=g._dockH;a.wMask=wMask;
   }
  }
  if(n>=11&&g.barrels.length<2&&(g.barrelTime-=dt*(1+.35*level(g,'barrels')))<=0){
   const pos=pickBarrelSpot(g);
   if(pos){
    hint('barrel');
    g.barrels.push({...pos,born:0,width:g.width,height:g.height,dock:g._dockH});
    g.waveFx(pos.x,pos.y,10,72,'#ff9c38',.38,.38);g.waveFx(pos.x,pos.y,4,44,'#ffe47a',.26,.26);
    g.addParticles(pos.x,pos.y-18,'#ffb84d',10,125,'shard');g.addParticles(pos.x,pos.y,'#e2e8f0',6,70,'smoke');
    B.Audio.playHitWall(false);g.barrelTime=20+6*Math.random();
   }else g.barrelTime=.6;
  }
  if(n>=5&&(g.spawnSpecialTime-=dt)<=0){
   if(n>=21&&g.thieves&&!g.enemies.some(e=>e.type==='spec_goblin'))special(g,'spec_goblin');
   if(g.specialQueue&&g.specialQueue.length&&(g.waveEnemiesLeft>0||g.enemies.length>0)){
    const nextSpec=g.specialQueue[0];
    if(special(g,nextSpec)){
     g.specialQueue.shift();
     g.spawnSpecialTime=(n<=9&&nextSpec==='spec_catapult')?(5.2+Math.random()*1.8):(4.6+Math.random()*1.8);
    }else g.spawnSpecialTime=1.5;
   }else g.spawnSpecialTime=.8;
  }
  if(g.waveEvent===1&&(g.stormTime-=dt)<=0&&g.enemies.length){
   const e=g.enemies[Math.floor(Math.random()*g.enemies.length)];
   if(g.lightnings.length<36)g.lightnings.push({x1:e.x-40,y1:e.y-580,x2:e.x,y2:e.y,color:'#abefff',life:.25});
   B.Audio.playTesla();blast(g,e.x,e.y,110,g.player.damage*4,'#70dfff');g.stormTime=2.6;
  }
  const fire=level(g,'flaming_moat');
  for(const e of g.enemies)e.aura=false;
  for(const b of g.enemies)if(b.type==='spec_banner')for(const e of g.enemies)if(e!==b&&sq(b.x-e.x,b.y-e.y)<=16900)e.aura=true;
  for(const e of g.enemies){
   if(fire&&!e.flying&&(g.moatLevel?B.Landscape.contains(e.x,e.y):sq(e.x,e.y)<=185**2)){e.burnTimer=.65;e.burnDps=Math.max(e.burnDps||0,g.player.damage*.36*fire);}
   for(const z of g.zones)if(sq(e.x-z.x,e.y-z.y)<=z.r*z.r){e.burnTimer=.55;e.burnDps=Math.max(e.burnDps||0,z.dmg);}
  }
  for(let i=g.zones.length-1;i>=0;i--){const z=g.zones[i];if(z.ignite>0)z.ignite=Math.max(0,z.ignite-dt*3.1);if((z.life-=dt)<=0)g.zones.splice(i,1);}
  for(let i=g.effects.length-1;i>=0;i--){
   const a=g.effects[i];
   if(a.maxDelay===undefined)a.maxDelay=Math.max(.05,a.delay||.45);
   if((a.delay-=dt)<=0){
    g.effects.splice(i,1);
    if(a.isMeteor){
     if(typeof g.applyMeteorBlast==='function'){g.applyMeteorBlast(a.x,a.y,a.r,a.dmg,true);}
     else{B.Audio.playExplosion(true);g.triggerShake(2.8,.20);blast(g,a.x,a.y,a.r,a.dmg,a.color);}
    }else{
     if(a.isSapper)g.triggerShake(1.2,.12);
     blast(g,a.x,a.y,a.r,a.dmg,a.color);
    }
   }
  }
  if(g.fx2d)for(let i=g.fx2d.length-1;i>=0;i--)if((g.fx2d[i].life-=dt)<=0)g.fx2d.splice(i,1);
 }
 function killed(g,e){
  if(e.type==='boss')g.lastBoss={x:e.x,y:e.y};
  if(e.mob?.id)B.Audio.special(e.type,1);
  if(e.type==='spec_sapper'&&!e.detonated)g.effects.push({x:e.x,y:e.y,r:105,dmg:g.player.damage*7,color:'#ff5e29',delay:0,isSapper:true});
  const frost=level(g,'frost_shatter');
  if(frost&&(e.freezeTimer>0||e.slowTimer>0)){g.effects.push({x:e.x,y:e.y,r:90,dmg:g.player.damage*1.6*frost,color:'#7addff',delay:0});spawnFx(g,'ice_burst',e.x,g.getHitY(e));}
  const vamp=level(g,'wall_vamp');
  if(vamp&&++g.bloodKills>=15){
   g.bloodKills=0;let weak;
   for(const r of g.ringWalls)if(r.hp>0&&(!weak||r.hp/r.maxHp<weak.hp/weak.maxHp))weak=r;
   const prevKeep=g.player.hp, prevWall=weak?weak.hp:0;
   for(const obj of [g.player,weak])if(obj)obj.hp=Math.min(obj.maxHp,obj.hp+obj.maxHp*.03*vamp);
   const healedKeep=Math.round(g.player.hp-prevKeep), healedWall=weak?Math.round(weak.hp-prevWall):0;
   if(healedKeep>0||healedWall>0){g.addParticles(0,-50,'#71ff9f',10,60);g.addFloatText(0,-220,'+'+g.formatNum(Math.max(healedKeep,healedWall))+' HP','#71ff9f',false);spawnFx(g,'heal_plus',0,-95);}
  }
  if(!e.mob?.id||e.type!=='spec_goblin'){
   const extra=e.gold*((1+g.buff('gold')+.3*level(g,'greed'))*(g.waveEvent===0?1.45:1)-1)+g.goldDust;
   e.gold+=Math.floor(extra);g.goldDust=extra%1;
  }
 }
 function impact(g,b,e){
  if(b.kind!=='core')return false;
  const n=level(g,'ricochet'),pierce=level(g,'pierce'),cLvl=level(g,'crit_chain'),zap=b.isCrit&&cLvl>0&&Math.random()<.35*cLvl;
  if(!n&&!zap&&!pierce)return false;
  const hits=b.hits||(b.hits=[]);hits.push(e);let from=e;
  const zapCnt=zap?(1+cLvl):0;
  for(let i=0;i<n+zapCnt;i++){
   const electric=i>=n;if(electric)from=e;
   let best=null,dist=210**2;
   for(const other of g.enemies){if(other.hp<=0||hits.includes(other)||other.spawnAnim<.35)continue;const d=sq(other.x-from.x,other.y-from.y);if(d<dist){dist=d;best=other;}}
   if(!best)break;
   hits.push(best);const ty=g.getHitY(best);
   if(g.lightnings.length<36)g.lightnings.push({x1:from.x,y1:g.getHitY(from),x2:best.x,y2:ty,color:electric?'#7ceaff':'#ffd765',life:.14});
   spawnFx(g,electric?'crit_spark':'ricochet_star',best.x,ty);
   g.damageEnemy(best,g.enemies.indexOf(best),Math.round(b.damage*(electric?.7:.65)),false);
   from=best;
  }
  b.pierced=(b.pierced||0)+1;
  return b.pierced<=pierce;
 }
 function shield(g){
  const n=level(g,'shield_blast');if(!n)return;
  g.waveFx(0,0,20,225,'#76e3ff',.5,.5);spawnFx(g,'shield_nova',0,-24);
  for(const e of g.enemies)if(sq(e.x,e.y)<225**2){e.x*=1.24;e.y*=1.24;e.freezeTimer=Math.max(e.freezeTimer,1.5*n);}
 }
 function isBarrelHot(g,a){
  const br=barrelRadius(g);
  for(let j=0;j<g.enemies.length;j++){const e=g.enemies[j], rr=br+(e.radius||0);if(e.hp>0&&e.type!=='spec_goblin'&&sq(e.x-a.x,e.y-a.y)<=rr*rr)return true;}
  return false;
 }

 function drawFlameTongue(c,x,y,w,h,sway,alpha,outlined){
  c.save();c.translate(x,y);c.beginPath();
  c.moveTo(-w,0);c.bezierCurveTo(-w*1.12,-h*.42,sway*.45-w*.42,-h*.78,sway,-h);
  c.bezierCurveTo(sway*.45+w*.42,-h*.78,w*1.12,-h*.42,w,0);c.quadraticCurveTo(0,w*.34,-w,0);c.closePath();
  if(outlined){c.globalAlpha=alpha*.68;c.lineWidth=2.4;c.strokeStyle='#1c120d';c.stroke();}
  c.globalAlpha=alpha*.88;c.fillStyle='#eb4d14';c.fill();
  c.globalAlpha=alpha*.94;c.fillStyle='#ff911e';
  const w2=w*.68,h2=h*.74,sw2=sway*.72;
  c.beginPath();c.moveTo(-w2,-.5);c.bezierCurveTo(-w2*.92,-h2*.45,sw2*.4-w2*.32,-h2*.78,sw2,-h2);
  c.bezierCurveTo(sw2*.4+w2*.32,-h2*.78,w2*.92,-h2*.45,w2,-.5);c.quadraticCurveTo(0,w2*.24,-w2,-.5);c.closePath();c.fill();
  c.globalAlpha=alpha*.96;c.fillStyle='#fff28a';
  const w3=w*.34,h3=h*.42,sw3=sway*.38;
  c.beginPath();c.moveTo(-w3,-1);c.quadraticCurveTo(-w3*.65,-h3*.58,sw3,-h3);c.quadraticCurveTo(w3*.65,-h3*.58,w3,-1);c.closePath();c.fill();
  c.restore();
 }

 function drawFlamingMoat(g,c,now){
  const t=now*.001, tau=Math.PI*2, hasMoat=!!g.moatLevel, rx=hasMoat?374:176, ry=hasMoat?290:124;
  c.save();
  if(hasMoat&&moatOilTex){
   c.globalAlpha=.84+.10*Math.sin(t*4.6);c.drawImage(moatOilTex,-450,-370);
   c.save();c.globalCompositeOperation='lighter';
   for(let i=0;i<18;i++){
    const a=i*(tau/18)+Math.sin(t*1.4+i)*.03, d=Math.sin(i*3.1+t*2.0)*18, px=(rx+d)*Math.cos(a), py=(ry+d)*Math.sin(a), rw=14+6*Math.sin(t*5.5+i*2.1);
    c.globalAlpha=.18+.12*Math.sin(t*7.2+i*1.9);c.fillStyle='#ff9a2e';
    c.beginPath();c.ellipse(px,py,rw,rw*.38,a+Math.PI*.5,0,tau);c.fill();
   }
   c.restore();
   for(let i=0;i<14;i++){
    const cyc=(t*.62+i*.19)%1, a=i*(tau/14)+.12, d=Math.sin(i*4.7)*22, bx=(rx+d)*Math.cos(a), by=(ry+d)*Math.sin(a);
    const br=cyc<.78?(2.4+cyc*5.2):(6.5-(cyc-.78)*14);if(br<=.5)continue;
    c.globalAlpha=cyc<.78?(.78*Math.min(1,cyc*4)):Math.max(0,(1-cyc)*4);
    c.fillStyle=i%2?'#ffad38':'#ff6d24';c.strokeStyle='#1a110c';c.lineWidth=1.6;
    c.beginPath();c.arc(bx,by,br,0,tau);c.fill();c.stroke();
    if(cyc<.78){c.fillStyle='#fff6b8';c.beginPath();c.arc(bx-br*.32,by-br*.32,br*.28,0,tau);c.fill();}
   }
  }else if(scorchTex&&heatTex){
   for(let i=0;i<12;i++){
    const a=i*(tau/12), ox=rx*Math.cos(a), oy=ry*Math.sin(a);
    c.globalAlpha=.46;c.drawImage(scorchTex,ox-36,oy-24,72,48);
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha=.30+.10*Math.sin(t*6.4+i);c.drawImage(heatTex,ox-34,oy-22,68,44);c.restore();
   }
  }
  const smokeCnt=hasMoat?12:8;
  for(let i=0;i<smokeCnt;i++){
   const cyc=(t*.34+i*(1/smokeCnt))%1, a=i*(tau/smokeCnt)+Math.sin(i*2.3)*.08, d=hasMoat?Math.sin(i*3.9)*18:0;
   c.globalAlpha=Math.sin(cyc*Math.PI)*.18;c.fillStyle='#24150e';
   c.beginPath();c.arc((rx+d)*Math.cos(a)+Math.sin(t*2.1+i)*9,(ry+d)*Math.sin(a)-cyc*34-5,6+cyc*11,0,tau);c.fill();
  }
  const flameCnt=hasMoat?28:16;
  for(let i=0;i<flameCnt;i++){
   const a=i*(tau/flameCnt)+Math.sin(i*2.7)*.05, d=hasMoat?(Math.sin(i*5.1)*24):((i%2?1:-1)*8);
   const sz=.76+.34*Math.abs(Math.sin(i*3.4)), w1=Math.sin(t*8.6+i*1.9), w2=Math.cos(t*13.2+i*2.7);
   drawFlameTongue(c,(rx+d)*Math.cos(a),(ry+d)*Math.sin(a),(6.2+1.4*w2)*sz,Math.max(5,(16.5+6.2*w1+2.2*w2)*sz),(4.2*Math.sin(t*6.8+i*1.3)+2.1*Math.sin(t*11.4+i))*sz,.94,true);
  }
  const sparkCnt=hasMoat?18:10;
  for(let i=0;i<sparkCnt;i++){
   const cyc=(t*.66+i*(1/sparkCnt))%1, a=i*(tau/sparkCnt)+.2, d=hasMoat?Math.cos(i*4.2)*22:0, er=2.4-cyc*1.2;
   if(er<=.35)continue;
   c.globalAlpha=(1-cyc)*.92;c.fillStyle=cyc<.45?'#fff5a8':'#ff8a24';
   c.beginPath();c.arc((rx+d)*Math.cos(a)+Math.sin(t*4.2+i*1.7)*10*cyc,(ry+d)*Math.sin(a)-cyc*40-4,er,0,tau);c.fill();
  }
  c.restore();
 }

 function drawNapalmZone(c,z,now){
  const maxLife=z.maxLife||3, age=maxLife-z.life, fadeIn=Math.min(1,Math.max(0,age/.22)), fadeOut=Math.min(1,Math.max(0,z.life/.85)), alpha=fadeIn*fadeOut;
  if(alpha<=.015)return;
  const t=now*.001, seed=z.seed!==undefined?z.seed:(z.x*.13+z.y*.07), rx=z.r*.94, ry=z.r*.64;
  const breathe=1+.028*Math.sin(t*5.4+seed), flare=Math.max(0,z.ignite||0), spread=.86+.14*Math.min(1,age/.28);
  c.save();c.translate(z.x,z.y);
  if(scorchTex){c.save();c.rotate(z.rot||0);c.globalAlpha=alpha*.74;const sw=rx*2.18*spread,sh=ry*2.18*spread;c.drawImage(scorchTex,-sw*.5,-sh*.5,sw,sh);c.restore();}
  if(heatTex){c.save();c.globalCompositeOperation='lighter';c.globalAlpha=alpha*(.34+.12*Math.sin(t*6.8+seed)+flare*.22);const hw=rx*1.92*breathe*spread,hh=ry*1.92*breathe*spread;c.drawImage(heatTex,-hw*.5,-hh*.5,hw,hh);c.restore();}
  if(flare>.02){const u=1-flare;c.save();c.globalCompositeOperation='lighter';c.globalAlpha=flare*.46;c.strokeStyle='#ffb44c';c.lineWidth=3.5*flare+1;c.beginPath();c.ellipse(0,0,rx*(.45+.55*u),ry*(.45+.55*u),0,0,Math.PI*2);c.stroke();c.restore();}
  for(let k=0;k<3;k++){
   const cyc=((t*.42+seed*.17+k*.33)%1);
   c.globalAlpha=alpha*Math.sin(cyc*Math.PI)*.20;c.fillStyle='#24140e';
   c.beginPath();c.arc(Math.cos(seed+k*2.1)*rx*.36+Math.sin(t*2.2+k*3)*7,Math.sin(seed+k*2.1)*ry*.30-cyc*34-6,(6+cyc*12)*spread,0,Math.PI*2);c.fill();
  }
  const flameScale=Math.min(1,fadeIn*(.42+.58*fadeOut))*(1+flare*.25);
  const spots=[[0.02,0.04,1.15,0],[-0.36,-0.18,0.88,1.3],[0.38,-0.14,0.92,2.5],[-0.24,0.28,0.96,3.8],[0.26,0.26,0.84,5.1],[0,-0.34,0.74,4.4],[-0.5,0.06,0.68,2]];
  for(let k=0;k<spots.length;k++){
   const [ox,oy,sz,ph]=spots[k], ang=seed*.45, ca=Math.cos(ang), sa=Math.sin(ang);
   const wave1=Math.sin(t*9.2+seed+ph*1.7), wave2=Math.cos(t*13.8+seed*1.3+ph);
   drawFlameTongue(c,(ox*ca-oy*sa)*rx*.76*spread,(ox*sa+oy*ca)*ry*.76*spread,(6.4+1.6*wave2)*sz*flameScale,Math.max(4,(15.5+5.5*wave1+2.2*wave2)*sz*flameScale),(3.6*Math.sin(t*7.5+seed+ph)+2.0*Math.sin(t*12.5+k))*sz,alpha,false);
  }
  for(let k=0;k<6;k++){
   const cyc=((t*.78+seed*.13+k*.17)%1), er=(2.3-cyc*1.2)*Math.min(1,fadeOut*1.4);if(er<=.3)continue;
   c.globalAlpha=alpha*(1-cyc)*.92;c.fillStyle=cyc<.45?'#fff39c':'#ff8a24';
   c.beginPath();c.arc(Math.cos(seed+k*1.37)*rx*.52+Math.sin(t*4.5+k*2.1)*8*cyc,Math.sin(seed+k*1.37)*ry*.46-cyc*36-2,er,0,Math.PI*2);c.fill();
  }
  c.restore();
 }

 function drawBarrel(g,c,a){
  const now=performance.now(), t=now*.001, pulse=.5+.5*Math.sin(now*.0075), fast=.5+.5*Math.sin(now*.020);
  const size=barrelScale(g),hot=isBarrelHot(g,a),age=a.born??1;
  const hov=g.pointer?.hoverActive && g.barrels[barrelAt(g,g.pointer.hwx,g.pointer.hwy)]===a;
  let dropY=0, sx=1, sy=1, rot=0;
  if(age<.44){
   const u=age/.44;
   if(u<.52){const k=u/.52;dropY=-58*(1-k*k);sx=.88+.12*k;sy=1.14-.14*k;rot=(1-k)*.16;}
   else{const k=(u-.52)/.48, sqz=Math.sin(k*Math.PI);dropY=-6*Math.sin(Math.max(0,(k-.5)*2)*Math.PI);sx=1+.20*sqz;sy=1-.17*sqz;}
  }else{
   const b=hov?1.12:(hot?(1.04+.075*fast):(1.01+.035*pulse));
   sx=b;sy=hot?(b-.03*fast):b;
   rot=hot?(Math.sin(now*.034)*.075):(Math.sin(now*.006)*.025);
   if(hot)dropY=-3.5*Math.abs(Math.sin(now*.017));
  }
  sx*=size;sy*=size;
  glow(c,hot?'red':'gold',a.x,a.y-18*size,(hot?56+10*fast:38+6*pulse)*size,hot?.52:.28);
  c.save();c.translate(a.x,a.y+2);
  c.strokeStyle='#141820';c.lineWidth=3.8;c.globalAlpha=hot?.72:.46;
  c.beginPath();c.ellipse(0,0,(30+4*(hot?fast:pulse))*size,(11+1.5*(hot?fast:pulse))*size,0,0,Math.PI*2);c.stroke();
  c.strokeStyle=hot?'#ff8c2e':'#ffe066';c.lineWidth=2.0;c.globalAlpha=hot?(.82+.18*fast):(.58+.24*pulse);
  c.beginPath();c.ellipse(0,0,(30+4*(hot?fast:pulse))*size,(11+1.5*(hot?fast:pulse))*size,0,0,Math.PI*2);c.stroke();
  c.restore();
  g.drawShadow(c,a.x,a.y+2,82*(1-Math.min(.40,-dropY/140)),26*(1-Math.min(.40,-dropY/140)));
  g.drawSprite(c,'powderBarrel',a.x,a.y+dropY,sx,sy,rot,hot&&fast>.88,0);
  const fx=a.x+2+Math.sin(rot)*52*size, fy=a.y+dropY-74*sy;
  glow(c,hot?'red':'gold',fx,fy,(hot?28+8*fast:18+5*pulse)*size,.82);
  c.save();c.translate(fx,fy);
  for(let k=0;k<3;k++){
   const cyc=(t*2.1+k*.33)%1, ang=-1.57+Math.sin(t*7+k*2.4)*1.1, dist=5+cyc*(hot?24:15);
   c.globalAlpha=(1-cyc)*.92;c.fillStyle=k%2?'#fff6b0':'#ff7b29';
   c.beginPath();c.arc(Math.cos(ang)*dist,Math.sin(ang)*dist-cyc*6,2.4*(1-cyc*.5),0,Math.PI*2);c.fill();
  }
  c.globalAlpha=1;c.fillStyle='#fffbe6';c.beginPath();c.arc(0,0,hot?5.6:4.2,0,Math.PI*2);c.fill();
  c.strokeStyle=hot?'#ff6b1a':'#ffd859';c.lineWidth=2.4;c.lineCap='round';
  for(let k=0;k<5;k++){const ang=now*.015+k*(Math.PI*2/5),len=(hot?13:9)+3.5*Math.sin(now*.028+k);c.beginPath();c.moveTo(Math.cos(ang)*3,Math.sin(ang)*3);c.lineTo(Math.cos(ang)*len,Math.sin(ang)*len);c.stroke();}
  c.restore();
  if(hot||hov){
   c.save();c.translate(a.x,a.y+dropY-40*size);c.rotate(now*.0038);const r=(35+4.5*fast)*size;
   c.strokeStyle='#141820';c.lineWidth=4.8;c.globalAlpha=.74;
   for(let k=0;k<4;k++){const a0=k*(Math.PI*.5)-.38;c.beginPath();c.arc(0,0,r,a0,a0+.76);c.stroke();}
   c.strokeStyle=hov?'#ffffff':'#ffe46b';c.lineWidth=2.3;c.globalAlpha=.96;
   for(let k=0;k<4;k++){const a0=k*(Math.PI*.5)-.38;c.beginPath();c.arc(0,0,r,a0,a0+.76);c.stroke();}
   c.restore();
  }
 }

 function draw(g,c){
  if(!g.barrels)return;
  const now=performance.now(), t=now*.001, pulse=.5+.5*Math.sin(now*.006), fast=.5+.5*Math.sin(now*.016);
  if(level(g,'flaming_moat'))drawFlamingMoat(g,c,now);
  const br=barrelRadius(g);
  for(const a of g.barrels){
   const hot=isBarrelHot(g,a), rx=br, ry=br;
   c.save();c.translate(a.x,a.y);
   if(heatTex){c.globalAlpha=hot?(.26+.14*fast):(.10+.05*pulse);c.drawImage(heatTex,-rx,-ry,rx*2,ry*2);}
   c.lineCap='round';c.strokeStyle=hot?'#ff9a2e':'#ffd466';c.lineWidth=hot?2.6:1.7;c.globalAlpha=hot?(.46+.24*fast):(.20+.10*pulse);
   for(let k=0;k<6;k++){const a0=t*(hot?1.2:.45)+k*(Math.PI/3);c.beginPath();c.ellipse(0,0,rx,ry,0,a0,a0+.38);c.stroke();}
   c.restore();
  }
  for(const z of g.zones)drawNapalmZone(c,z,now);
  for(const e of g.enemies)if(e.type==='spec_banner'){
   c.save();c.translate(e.x,e.y);
   const gAura=c.createRadialGradient(0,0,12,0,0,130);
   gAura.addColorStop(0,'rgba(232,68,69,0.14)');gAura.addColorStop(.72,'rgba(232,68,69,0.06)');gAura.addColorStop(1,'rgba(232,68,69,0)');
   c.fillStyle=gAura;c.beginPath();c.ellipse(0,0,130,98,0,0,Math.PI*2);c.fill();
   c.lineCap='round';c.strokeStyle='#ff8a5b';c.lineWidth=2.4;c.globalAlpha=.44+pulse*.28;
   for(let k=0;k<4;k++){const a0=t*1.1+k*(Math.PI*.5);c.beginPath();c.ellipse(0,0,130,98,0,a0,a0+.62);c.stroke();}
   c.restore();
  }
 }

 function drawForeground(g,c){
  const t=performance.now()*.001;
  if(g.effects&&g.effects.length){
   for(const a of g.effects){
    if(!a.isMeteor)continue;
    const p=1-Math.max(0,Math.min(1,a.delay/Math.max(.05,a.maxDelay||.45)));
    const sx=a.x-150, sy=a.y-340, mx=sx+(a.x-sx)*p, my=sy+(a.y-sy)*p;
    c.save();
    c.globalAlpha=.25+.40*p;c.fillStyle='rgba(255,120,32,0.30)';
    c.beginPath();c.ellipse(a.x,a.y,a.r*(.25+.55*p),a.r*(.16+.36*p),0,0,Math.PI*2);c.fill();
    const grd=c.createLinearGradient(mx,my,mx-68,my-148);
    grd.addColorStop(0,'rgba(255,240,140,0.92)');grd.addColorStop(.38,'rgba(255,118,28,0.72)');grd.addColorStop(1,'rgba(235,58,16,0)');
    c.strokeStyle=grd;c.lineWidth=22;c.lineCap='round';c.beginPath();c.moveTo(mx,my);c.lineTo(mx-68,my-148);c.stroke();
    glow(c,'red',mx,my,44,.82);
    c.translate(mx,my);c.rotate(t*8);c.fillStyle='#ff9a2e';c.strokeStyle='#141820';c.lineWidth=3.2;c.beginPath();
    for(let k=0;k<7;k++){const ang=k*(Math.PI*2/7),rad=14+(k%2?4:-2);if(k===0)c.moveTo(Math.cos(ang)*rad,Math.sin(ang)*rad);else c.lineTo(Math.cos(ang)*rad,Math.sin(ang)*rad);}
    c.closePath();c.fill();c.stroke();c.fillStyle='#fff4a8';c.beginPath();c.arc(-3,-3,5.5,0,Math.PI*2);c.fill();
    c.restore();
   }
  }
  if(!g.fx2d||!g.fx2d.length)return;
  for(const fx of g.fx2d){
   const u=Math.max(0,fx.life/Math.max(.01,fx.maxLife)), p=1-u;
   c.save();c.translate(fx.x,fx.y);
   if(fx.kind==='ice_burst'){
    for(let k=0;k<6;k++){
     const ang=fx.seed+k*(Math.PI/3), d=10+p*48, len=(10+4*(k%2))*(.5+.5*u);
     c.save();c.translate(Math.cos(ang)*d,Math.sin(ang)*d);c.rotate(ang);c.globalAlpha=Math.min(1,u*1.6);
     c.fillStyle=k%2?'#bae6fd':'#38bdf8';c.strokeStyle='#141820';c.lineWidth=2.0;
     c.beginPath();c.moveTo(len,0);c.lineTo(0,len*.40);c.lineTo(-len*.65,0);c.lineTo(0,-len*.40);c.closePath();c.fill();c.stroke();
     c.restore();
    }
   }else if(fx.kind==='shield_nova'){
    const rx=42+p*190, ry=rx*.72;
    c.globalAlpha=Math.min(1,u*1.4);c.strokeStyle='#bae6fd';c.lineWidth=5*u+1.5;
    c.beginPath();c.ellipse(0,0,rx,ry,0,0,Math.PI*2);c.stroke();
    for(let k=0;k<8;k++){
     const ang=p*1.4+k*(Math.PI/4), sx=Math.cos(ang)*rx, sy=Math.sin(ang)*ry;
     c.fillStyle='#e0f7ff';c.strokeStyle='#141820';c.lineWidth=1.8;
     c.beginPath();c.moveTo(sx,sy-7);c.lineTo(sx+5,sy);c.lineTo(sx,sy+7);c.lineTo(sx-5,sy);c.closePath();c.fill();c.stroke();
    }
   }else if(fx.kind==='heal_plus'){
    for(let k=0;k<3;k++){
     c.save();c.translate((k-1)*24+Math.sin(p*6+k)*4,-p*(42+k*10));c.globalAlpha=Math.min(1,u*1.6);
     const sz=6.5*(.7+.3*u);c.fillStyle='#4ade80';c.strokeStyle='#141820';c.lineWidth=2.0;
     c.beginPath();c.moveTo(-sz*.38,-sz);c.lineTo(sz*.38,-sz);c.lineTo(sz*.38,-sz*.38);c.lineTo(sz,-sz*.38);c.lineTo(sz,sz*.38);c.lineTo(sz*.38,sz*.38);
     c.lineTo(sz*.38,sz);c.lineTo(-sz*.38,sz);c.lineTo(-sz*.38,sz*.38);c.lineTo(-sz,sz*.38);c.lineTo(-sz,-sz*.38);c.lineTo(-sz*.38,-sz*.38);
     c.closePath();c.fill();c.stroke();c.restore();
    }
   }else{
    const col=fx.kind==='crit_spark'?'#7ceaff':(fx.kind==='gold_star'?'#ffe46b':'#ffd765'), arm=(11+p*9)*u;
    c.rotate(fx.seed+p*1.8);c.globalAlpha=Math.min(1,u*1.7);c.fillStyle=col;c.strokeStyle='#141820';c.lineWidth=1.8;
    c.beginPath();c.moveTo(0,-arm);c.lineTo(arm*.28,-arm*.28);c.lineTo(arm,0);c.lineTo(arm*.28,arm*.28);
    c.lineTo(0,arm);c.lineTo(-arm*.28,arm*.28);c.lineTo(-arm,0);c.lineTo(-arm*.28,-arm*.28);c.closePath();c.fill();c.stroke();
   }
   c.restore();
  }
 }

 B.V7={bind,close,deck,reset,start,special,spawned,moveThief,tick,draw,drawForeground,drawBarrel,barrelAt,addNapalm,spawnFx,impact,shield,blast,chain,tap,killed,award,victory,fly,collection,bindCollection,badge,glow,level,bonuses,ownedArtifactIds,getArtifactUpgradeSummary};
})(window.BastiCore);
