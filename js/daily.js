// The royal chest has its own claim ledger. Existing saves start on day one.
window.BastiCore.DailyChest = ((B) => {
  const panel = document.getElementById('daily-chest');
  const button = panel.querySelector('button');
  const [coins, gems] = panel.querySelectorAll('output');
  const note = panel.querySelector('p');
  const dayNumber = () => {
    const d = new Date(B.SDK.pkb?.serverTime || B.SDK.gp?.serverTime || Date.now());
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86400000;
  };
  const pick = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  function open(game) {
    const sdk = B.SDK, data = sdk.data;
    const prev = data.royalChest;
    const today = dayNumber();
    if (!panel || typeof panel.showModal !== 'function' || prev?.date >= today || panel.open || game.state !== 'menu') return;
    const day = prev?.date === today - 1 ? Math.min(7, prev.day + 1) : 1;
    const en = B.I18N.lang === 'en';
    const tr = (ru,eng) => en ? eng : ru;
    panel.querySelector('h2').textContent = tr('Ежедневный сундук','Daily treasure');
    panel.querySelector('header b').textContent = tr('ДЕНЬ ','DAY ') + day;
    const labels = panel.querySelectorAll('small');
    labels[0].textContent = tr('Золото в бой','Battle gold');
    labels[1].textContent = tr('Кристаллы','Crystals');
    note.textContent = day < 7 ? tr('Заходи каждый день — награда растёт!','Come back daily for bigger rewards!') : tr('Максимальный бонус за серию!','Maximum streak bonus!');
    coins.value = gems.value = '?';
    button.textContent = tr('ПОЛУЧИТЬ','CLAIM');
    button.disabled = false;
    let claimed = false;
    panel.classList.remove('revealed');
    panel.showModal();
    button.onclick = () => {
      if (claimed) { panel.close(); return; }
      // Check the persisted date again in case a second tab claimed first.
      try {
        const saved = JSON.parse(localStorage.getItem(sdk.storageKey));
        if (saved?.royalChest?.date >= today) { panel.close(); location.reload(); return; }
      } catch {}
      claimed = true;
      button.disabled = true;
      const bonus = day - 1;
      const gold = pick(24 + bonus*10, 43 + bonus*10);
      const crystals = pick(3 + bonus*2, 6 + bonus*2);
      const paidGold = day > 1 && prev.day < 7 ? Math.max(gold,prev.gold+1) : gold;
      const paidGems = day > 1 && prev.day < 7 ? Math.max(crystals,prev.gems+1) : crystals;
      // Commit once before the animation so closing the page cannot lose a roll.
      data.royalChest = { date:today, day, gold:paidGold, gems:paidGems,
        pending:(prev?.pending || 0) + paidGold };
      data.crystals += paidGems;
      data.stats.totalCrystals += paidGems;
      sdk.save();
      sdk._flushCloud?.();
      game.refreshMenuStats();
      panel.classList.add('rolling');
      button.textContent = tr('ОТКРЫВАЕМ…','OPENING…');
      const start = performance.now(), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let tick = -1;
      function reveal(now) {
        const elapsed = reduced ? 1300 : now-start;
        const next = Math.floor(elapsed/75);
        if(next !== tick){
          tick = next;
          coins.value = elapsed < 860 ? pick(10,99) : '+'+paidGold;
          gems.value = elapsed < 1200 ? pick(1,19) : '+'+paidGems;
        }
        if(elapsed < 1200){ requestAnimationFrame(reveal); return; }
        panel.classList.replace('rolling','revealed');
        note.textContent = day < 7 ? tr('Завтра в сундуке ещё больше!','Even more treasure tomorrow!') : tr('Возвращайся завтра за новым сундуком!','Return tomorrow for another chest!');
        button.textContent = tr('ОТЛИЧНО!','GREAT!');
        button.disabled = false;
        button.focus({preventScroll:true});
        B.Audio.playChestReward();
      }
      requestAnimationFrame(reveal);
    };
  }
  function creditGold(game){
    const chest = B.SDK.data.royalChest;
    if(!chest?.pending)return;
    // Persist the cleared credit together with the run, including wave one.
    game.creditLoot('gold', chest.pending);
    game._earlyProgress = true;
    chest.pending = 0;
  }
  return {open,creditGold};
})(window.BastiCore);
