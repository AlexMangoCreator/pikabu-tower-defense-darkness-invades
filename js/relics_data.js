window.BastiCore.RelicData = {
 artifacts: [
  {id:'art_w1', name:["Секира Склепа","Crypt Battleaxe"], effects:{"gun":3}},
  {id:'art_w2', name:["Хопеш Фараона","Pharaoh's Khopesh"], effects:{"gold":4}},
  {id:'art_w3', name:["Молот Ледяного Короля","Frost King Hammer"], effects:{"ice":4}},
  {id:'art_w4', name:["Посох Чумного Лича","Plague Lich Staff"], effects:{"skill":4}},
  {id:'art_w5', name:["Двуручник Пепла","Ashen Greatsword"], effects:{"crit":2}},
  {id:'art_w6', name:["Кристалл Титана","Titan Crystal Core"], effects:{"wall":4}},
  {id:'art_w7', name:["Трезубец Глубин","Abyssal Trident"], effects:{"tower":3}},
  {id:'art_w8', name:["Коса Багрового Жнеца","Crimson Scythe"], effects:{"critical":4}},
  {id:'art_w9', name:["Скипетр Серафима","Seraph's Scepter"], effects:{"shield":5}},
  {id:'art_w10', name:["Клинок Бездны","Void Emperor Blade"], effects:{"gem":5}},
  {id:'art_w11', name:["Янтарная Палица","Amber Warden Mace"], effects:{"hp":4}},
  {id:'art_w12', name:["Паровой Молот","Colossus Piston"], effects:{"rate":3}},
  {id:'art_w13', name:["Посох Спор","Spore Lord Staff"], effects:{"regen":5}},
  {id:'art_w14', name:["Клык Дракона","Bone Dragon Fang"], effects:{"elite":4}},
  {id:'art_w15', name:["Клинок Затмения","Eclipse Crescent"], effects:{"cd":3}},
  {id:'art_w16', name:["Нефритовая Гуаньдао","Jade Guandao"], effects:{"gun":4,"bolt":4}},
  {id:'art_w17', name:["Молот Каньона","Canyon Quake Hammer"], effects:{"area":5}},
  {id:'art_w18', name:["Призматический Клинок","Prism Salt Blade"], effects:{"crit":3,"critical":3}},
  {id:'art_w19', name:["Якорь-Посох Бури","Tempest Anchor"], effects:{"tesla":5}},
  {id:'art_w20', name:["Алебарда Сияния","Aurora Halberd"], effects:{"tower":5,"gun":5}},
  {id:'art_w21', name:["Катана Сакуры","Sakura Katana"], effects:{"speed":4}},
  {id:'art_w22', name:["Посох Кобры","Emerald Cobra Staff"], effects:{"thorn":5}},
  {id:'art_w23', name:["Молот Времени","Clockwork Hammer"], effects:{"cd":4}},
  {id:'art_w24', name:["Терновая Алебарда","Crimson Thorn Halberd"], effects:{"wall":5,"boss":4}},
  {id:'art_w25', name:["Меч Солнечного Затмения","Sunfall Blade"], effects:{"gold":8,"gem":8,"all":6}}
 ],
 labels:{
 gun:['Урон пушки','Cannon damage'],gold:['Золото врагов','Enemy gold'],ice:['Длительность льда','Frost duration'],skill:['Сила навыков','Skill power'],crit:['Шанс крита','Crit chance'],wall:['Прочность стен','Wall HP'],tower:['Урон башен','Tower damage'],critical:['Крит. урон','Crit damage'],shield:['Щит','Shield'],gem:['Кристаллы','Crystals'],hp:['Базовое здоровье','Base HP'],rate:['Темп пушки','Fire rate'],regen:['Ремонт','Repair'],elite:['Урон боссам и элите','Boss & elite damage'],cd:['Перезарядка навыков','Skill cooldown'],bolt:['Урон баллисты','Ballista damage'],area:['Радиус мортиры и метеорита','Mortar & meteor radius'],tesla:['Урон Теслы','Tesla damage'],speed:['Темп башен','Tower speed'],thorn:['Шипы','Thorns'],boss:['Урон боссам','Boss damage'],all:['Весь урон','All damage']},
 cards:[
 ['ricochet',1,'Рикошет ядер','Ricochet','Ядро отскакивает ещё в одну цель с 65% урона.','Shots bounce to one more foe for 65% damage.'],
 ['flaming_moat',1,'Огненный ров','Flaming moat','Враги во рву горят. Без рва огонь действует вокруг Цитадели.','Burn enemies in the moat or around the keep if there is no moat.'],
 ['frost_shatter',1,'Ледяные осколки','Ice shards','Замедленные и замороженные враги взрываются при гибели.','Slowed and frozen enemies explode on death.'],
 ['double_meteor',2,'Двойной метеорит','Double meteor','Через 0,45 с падает второй метеорит с 75% урона.','A second meteor strikes after 0.45s for 75% damage.'],
 ['wall_vamp',0,'Кровь камня','Stone blood','Каждые 15 убийств чинят Цитадель и самую слабую стену на 3%.','Every 15 kills restore 3% HP to the keep and weakest wall.'],
 ['crit_chain',2,'Искры крита','Critical sparks','Крит пушки с шансом 35% бьёт молнией двух врагов.','Cannon crits have a 35% chance to zap two foes.'],
 ['greed',0,'Королевская жадность','Royal greed','+30% золота с врагов. Орда ускоряется на 8%.','+30% enemy gold. The horde moves 8% faster.'],
 ['pierce',1,'Бронебойный залп','Piercing salvo','Ядра пробивают ещё одного врага.','Cannonballs pierce one more foe.'],
 ['tesla_arc',0,'Высокое напряжение','High voltage','Тесла бьёт ещё две цели и наносит на 15% больше урона.','Tesla gains two targets and 15% damage.'],
 ['mortar_napalm',1,'Напалм мортиры','Mortar napalm','После взрыва земля горит 3 секунды.','Mortars ignite the ground for 3 seconds.'],
 ['shield_blast',0,'Вспышка щита','Shield burst','Разбитый щит отбрасывает врагов и оглушает на 1,5 с.','A broken shield repels and stuns foes for 1.5s.'],
 ['fast_skills',0,'Тайный прилив','Arcane tide','Навыки Q / W / E перезаряжаются на 16% быстрее.','Q / W / E cooldowns drop by 16%.'],
 ['boss_slayer',1,'Охотник на владык','Lord hunter','+22% урона боссам, элите, знаменосцам и катапультам.','+22% damage to bosses, elites, banners and catapults.'],
 ['gold_crit',0,'Золотой выстрел','Golden shot','Крит с шансом 12% выбивает монету.','Critical hits have a 12% chance to drop a coin.'],
 ['barrels',0,'Мастер-подрывник','Demolitionist','Бочки появляются чаще. Урон и радиус взрыва +35%.','More barrels. Blast damage and radius +35%.']
 ].map(([key,rarity,ru,en,a,b])=>({id:'card_'+key,rarity,name:[ru,en],desc:[a,b]})),
 events:[
 ['Золотой караван','Golden caravan','Два воришки по очереди • Золото ×1,45','Two thieves in succession • Gold ×1.45'],
 ['Грозовая буря','Thunderstorm','Молния каждые 2,6 с','Lightning every 2.6s'],
 ['Магический прилив','Magic tide','Скорость перезарядки ×2','Cooldown speed ×2'],
 ['Кровавая луна','Blood moon','Скорость орды +12% • Шанс кристаллов ×2','Horde speed +12% • Crystal chance ×2']
 ],
 specials:[
 ['goblin',21,36,0,85,16,0,'#ffb321','Побег • Золото и кристаллы','Escape • Gold and gems'],
 ['sapper',31,48,14,78,18,.04,'#fb5836','Взрыв в толпе • Угроза стенам','Explosive • Wall breaker'],
 ['gargoyle',41,60,13,51,19,.1,'#a09ad7','Полёт • Минует ров и частокол','Flies over moat and palisade'],
 ['banner',51,126,15,28,21,.18,'#e84445','Аура скорости +22% • Урон −15%','Aura +22% speed • −15% damage taken'],
 ['catapult',5,88,30,26,27,.22,'#ed933e','Дальняя осада • Тяжёлая броня','Siege • Heavy armor']
 ].map(([key,wave,hp,damage,speed,radius,armor,color,ru,en])=>({id:'spec_'+key,wave,hp,damage,speed,radius,armor,color,tags:[ru,en],gold:12,sprite:'spec_'+key,accent:'#ffd979',debris:'shard',hop:key==='catapult'?0:5,range:key==='catapult'?520:0,flying:key==='gargoyle'}))
};
