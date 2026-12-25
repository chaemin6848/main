extends SceneTree
var GS;var W;var G;var SM
var started=false
var seedv=1
var maxday=160
var mile={}
var stat={"inv_ok":0,"inv_ng":0,"deaths":0,"exp_ok":0,"exp_ng":0,"quit":0}
var out=[]
var Bal;var GearS;var BS;var SealS;var SiegeS;var TourS;var ED;var ReqS;var DD;var GW
func _process(_d):
	if started: return true
	started=true
	GS=root.get_node("GameState");W=root.get_node("World");G=root.get_node("Guild");SM=root.get_node("SaveManager")
	Bal=load("res://scripts/autoload/balance_config.gd");GearS=load("res://scripts/systems/gear.gd");BS=load("res://scripts/systems/battle_simulator.gd")
	SealS=load("res://scripts/systems/seals.gd");SiegeS=load("res://scripts/systems/siege.gd");TourS=load("res://scripts/systems/tourney.gd")
	ED=load("res://scripts/data/equipment_data.gd");DD=load("res://scripts/dungeon/dungeon_data.gd");GW=load("res://scripts/systems/guild_work.gd")
	for a in OS.get_cmdline_user_args():
		if a.begins_with("seed="): seedv=int(a.substr(5))
		if a.begins_with("days="): maxday=int(a.substr(5))
	seed(seedv)
	SM._autosave_timer.stop();GS.clock_changed.disconnect(SM.save_game)
	GS.notified.connect(func(t):
		if "[방어 성공]" in t: stat.inv_ok+=1
		elif "[방어 실패]" in t: stat.inv_ng+=1
		if "전사했습니다" in t: stat.deaths+=1
		if "원정 승리" in t: stat.exp_ok+=1
		if "원정 실패" in t: stat.exp_ng+=1
		if "길드를 떠났" in t: stat.quit+=1)
	GS.night_report.connect(func(r):
		for t in r["events"]:
			if "[방어 성공]" in t: stat.inv_ok+=1
			elif "[방어 실패]" in t: stat.inv_ng+=1
			if "전사했습니다" in t: stat.deaths+=1
			if "원정 승리" in t: stat.exp_ok+=1
			if "원정 실패" in t: stat.exp_ng+=1)
	GS.start_new_game("adventure",true)
	G.finish_creation("t","t","warrior",0)
	for st in load("res://scripts/data/story_content.gd").TUTORIAL: G.apply_reward(st["reward"])
	G.tutorial_skip()
	GS.manual_command=false;GS.auto_dispatch=false
	var t0=Time.get_ticks_msec()
	while clock().day()<=maxday and not GS.demon_lord_defeated:
		turn()
		if clock().slot()>=2: GS.advance_to_morning()
		else: GS.advance_slots(1)
		G.dialogue_queue.clear()
		if Time.get_ticks_msec()-t0>55000: break
	line("END"); print("LEDGER ",seedv," ",GS.gold_ledger)
	quit();return true
func clock(): return load("res://scripts/systems/clock.gd")
func mark(k):
	if not mile.has(k):
		mile[k]=clock().day(); line(k)
func line(k):
	var lv=GS.heroes.map(func(h):return h.level);lv.sort();lv.reverse()
	print("@%d %s day=%d rank=%d score=%d trust=%d gold=%d wood=%d iron=%d mana=%d net/day=%d heroes=%s bosses=%d quests=%d bld=%d exp=%s hqx=%s"%[seedv,k,clock().day(),G.rank,W.get_guild_score(),G.trust,GS.resources.gold,GS.resources.wood,GS.resources.iron,GS.resources.mana,GS.get_production_per_sec().gold*2400,str(lv),G.bosses_defeated.size(),W.quests_done,W.total_building_levels(),str(stat),str(G.hq_expanded)+"/"+str(G.trust_tier())])
func gold(): return float(GS.resources.gold)
func turn():
	if clock().slot()==0 and clock().day()%20==1: line("--")
	for ev in GS.guild_events.duplicate(): GS.resolve_event(str(ev.id),0)
	for r in G.requests.duplicate():
		if G.request_block(str(r.id),0)=="": G.resolve_request(str(r.id),0)
	for h in GS.heroes:
		if h.state=="idle" and G.talk_block(h)=="": G.talk(h)
	for q in W.quests.duplicate():
		if q.type=="deliver" and W.get_quest_block(q.id)=="": W.deliver_quest(q.id)
	if G.promote_block()=="":
		G.promote(); mark("rank%d"%G.rank)
	hire();staff();build();equip()
	bosses()
	if SiegeS.active() and SiegeS.block_reason()=="" and avg4()>=18: 
		if SiegeS.fight().victory: mark("siege")
	if TourS.active() and TourS.block_reason()=="":
		var tr=TourS.fight()
		stat["tourney_try"]=int(stat.get("tourney_try",0))+1
		if G.story_flags.has("tourney_won"): mark("tourney")
	if G.rank>=4: branch(W.frontier_city)
	elif G.rank>=2:
		for id in W.city_order:
			if id!=W.hq_city and W.cities[id].kingdom==W.home_kingdom(): branch(id);break
	demon()
	probe()
	if GS.invasion_next_at-clock().now()>650 or GS.demon_lord_defeated: GS.dispatch_now(true)
func avg4():
	var p=GS.strongest_idle(4)
	if p.size()<4: return 0
	var s=0.0
	for h in p:s+=h.level
	return s/4
func hire():
	for i in GS.recruit_candidates.size():
		var c=GS.recruit_candidates[i]
		if c==null: continue
		if gold()>=GS.get_hire_cost(c)*1.5 or GS.heroes.is_empty(): GS.hire_candidate(i)
	if GS.heroes.size()>=GS.get_max_heroes() and GS.heroes.size()>=5:
		for i in GS.recruit_candidates.size():
			var c=GS.recruit_candidates[i]
			if c!=null and c.rarity=="epic" and gold()>1500:
				for h in GS.heroes:
					if h.rarity=="common" and h.is_available() and h.level<10:
						GS.dismiss_hero(h);GS.hire_candidate(i);break
				break
func staff():
	var ex=G.next_exam()
	var need=int(ex.get("staff",0))
	for id in Bal.STAFF_ORDER:
		if (G.staff.size()<need or gold()>6000) and G.staff_block(id)=="": G.hire_staff(id)
func build():
	if not W.construction.is_empty(): return
	var hq=W.hq_city;var lots=W.cities[hq].lots
	var ord=["dormitory","training","forge","hq","trade_post","infirmary","dormitory","tavern","stable","warehouse","chapel","lab"]
	if W.building_level("dormitory")>0 or true:
		for b in ord:
			var li=-1
			for i in lots.size():
				if str(lots[i].building)==b: li=i
			if li>=0:
				if W.building_level(b)<W.get_max_level(b) or b=="hq":
					if ok(W.get_construct_cost(b,int(lots[li].level))) and W.start_construct(hq,li,b,clock().now()): return
			elif W.build_lock_text(b)=="":
				var e=-1
				for i in lots.size():
					if lots[i].owned and lots[i].building=="" : e=i
				if e<0:
					for i in lots.size():
						if W.get_lot_buy_block(hq,i)=="" and gold()>W.get_lot_price(hq)+200:
							W.buy_lot(hq,i);e=i;break
				if e>=0 and W.start_construct(hq,e,b,clock().now()): return
	for id in W.cities:
		if G.gm_here(id) and W.has_merchant(id):
			if gold()>2500:
				for r in ["wood","iron"]:
					if GS.resources[r]<800: W.buy_material(id,r)
				var g=0
				while GS.resources.mana<400 and gold()>9000+(float(G.next_exam().get('fee',0)) if G.rank>=5 else 0.0) and g<60:
					g+=1
					if not W.buy_material(id,"mana"): break
					stat["mana_bought"]=int(stat.get("mana_bought",0))+5
func ok(c): return gold()-float(c.get("gold",0))>250
func branch(id):
	if W.has_presence(id):
		if G.gm_city!=W.hq_city and not G.is_traveling(): G.start_travel(W.hq_city,true)
		return
	if not W.construction.is_empty() or gold()<2500: return
	if W.rank_ok if false else false: return
	if not G.gm_here(id):
		var k=W.cities[id].kingdom
		if k!=W.home_kingdom() and W.get_tier(W.royal_key(k))<1: return
		G.start_travel(id,true)
	var lots=W.cities[id].lots
	for i in lots.size():
		if lots[i].owned or W.buy_lot(id,i):
			W.start_construct(id,i,"branch",clock().now()); mark("branch_"+str(W.cities[id].kind)); break
func power(it): return it.get_bonus("hp")/5.0+it.get_bonus("attack")*2+it.get_bonus("defense")+it.get_bonus("speed")
func equip():
	var hs=GS.heroes.filter(func(h):return h.state!="dispatched")
	hs.sort_custom(func(a,b):return a.level>b.level)
	for h in hs:
		for s in Bal.EQUIP_SLOTS:
			var best=null
			for it in GS.inventory:
				if it.slot==s and (best==null or power(it)>power(best)): best=it
			if best!=null and (h.equipment[s]==null or power(best)>power(h.equipment[s])): GearS.equip_item(h,best)
	for it in GS.inventory.duplicate(): GearS.sell_item(it)
	for h in hs.slice(0,4):
		for s in Bal.EQUIP_SLOTS:
			var it=h.equipment[s]
			if it!=null and it.enhance<5 and gold()>1500 and GearS.get_enhance_block_reason(it)=="": GearS.enhance_item(it)
	if gold()>400 and int(GS.consumables.get("potion",0))<8: GearS.craft_consumable("potion")
	for h in hs:
		if h.state=="injured" and gold()>800: GS.heal_hero(h)
func bosses():
	if clock().slot()!=0: return
	for y in Bal.WORLD_H:
		for x in Bal.WORLD_W:
			var p=Vector2i(x,y)
			if W.get_tile(p).terrain!="dungeon": continue
			var b=W.dungeon_boss_at(p)
			if G.bosses_defeated.has(b) or W.walk_dungeon_block(p)!="": continue
			if avg4()>=W.get_tile_level(p)-3 or (b=="boss_grak" and avg4()>=2):
				G.bosses_defeated[b]=1
				for l in GS._unlock_news(): pass
				SealS.on_first_defeat(b)
				if Bal.MONSTERS[b].has("drop"): GearS.add_item(ED.create_unique(Bal.MONSTERS[b].drop,W.get_tile_level(p)))
				GS.resources.gold+=300
				mark("%s(L%d)"%[b,W.get_tile_level(p)])
				return
func demon():
	if G.rank<6 or not W.has_presence(W.frontier_city): return
	mark("frontier_ready")
	if clock().slot()!=0: return
	var pa=GS.strongest_idle(4)
	if pa.size()<4: return
	if W.guards_left()>0:
		for n in load("res://scripts/systems/map_generator.gd").get_neighbors(W.castle_pos,Bal.WORLD_W,Bal.WORLD_H):
			if W.get_tile(n).terrain=="monster_lair" and avg4()>=W.get_tile_level(n)-1 and GS.get_dispatch_block_reason(n,pa)=="":
				GS.start_expedition(n,pa,false,"normal");return
		return
	mark("guards_cleared")
	if clock().day()%3==0:
		var wins=0
		for i in 20:
			GS._prepare_party(pa)
			if BS.simulate(pa,BS.make_boss_encounter(GS.get_difficulty()*Bal.DEMON_STRENGTH),60,{"potion":4}).victory: wins+=1
			GS._clear_party_bonus(pa)
		stat["demon_wr"]=str(wins*5)+"%@L"+str(avg4())
		if wins>=12:
			mark("demon_ready"); GS.start_expedition(W.castle_pos,pa,false,"normal")

var probed=-1
func probe():
	if GS.invasion_next_at-clock().now()>1300 or probed==GS.invasion_count or G.chapter1_calm(): return
	probed=GS.invasion_count
	var pa=GS.strongest_idle(4)
	if pa.is_empty(): print("P empty");return
	var weak=GS.get_idle_heroes();weak.reverse()
	weak=weak.slice(0,4)
	var row=[]
	for cfg in [[0,2,4],[2,3,4],[3,3,4],[2,4,5],[3,4,5],[3,5,6]]:
		var lv=2+GS.invasion_count+cfg[0]*G.rank
		var w=0;var w2=0;var fall=0
		for i in 40:
			var r=BS.simulate(pa,BS.make_encounter(lv,cfg[1],cfg[2]))
			if r.victory:w+=1
			for x in r.hero_results: fall+=1 if x.fallen else 0
			if BS.simulate(weak,BS.make_encounter(lv,cfg[1],cfg[2])).victory:w2+=1
		row.append("r%d n%d-%d Lv%d %d%%/f%.1f weak%d%%"%[cfg[0],cfg[1],cfg[2],lv,w*100/40,fall/40.0,w2*100/40])
	print("P@%d wave%d day%d rank%d idle%d avg%.1f(%d명) | %s"%[seedv,GS.invasion_count+1,clock().day(),G.rank,GS.get_idle_heroes().size(),avg4(),pa.size()," | ".join(row)])
