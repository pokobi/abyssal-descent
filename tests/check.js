'use strict';
// One command before a commit: looks at what changed and runs only the tests that cover it, one at a time.
//   node tests/check.js            what is changed and not committed yet (or, with nothing pending, the last commit)
//   node tests/check.js <ref>      what changed since <ref> (e.g. origin/main)
//   node tests/check.js --all      everything
//   node tests/check.js --dry      only print which tests it would run
//   node tests/check.js --skip=a,b leave out tests already run (the related ones run first, push-then-test)
// Always: the syntax of every script and the data tables (tests/data_check.js, no browser, under a second).
// Any game code touched: the solo gate (a bot plays 45 s). Then the tests mapped from the files below.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2), ALL = args.includes('--all'), DRY = args.includes('--dry');
const SKIP = (args.find((a) => a.startsWith('--skip=')) || '').slice(7).split(',').filter(Boolean);
const ref = args.find((a) => !a.startsWith('--'));
{ // (an option it does not know - --help, a slip - says how it is used and runs nothing: the tests would start a browser)
  const odd = args.find((a) => a.startsWith('-') && !['--all', '--dry'].includes(a) && !a.startsWith('--skip='));
  if (odd) { console.log(`unknown option ${odd}. usage: node tests/check.js [ref] [--all] [--dry] [--skip=a,b]`); process.exit(odd === '--help' || odd === '-h' ? 0 : 2); }
}
const X = { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }; // (git's line-ending warnings stay quiet)
const git = (...a) => execFileSync('git', a, X).split('\n').map((s) => s.trim()).filter(Boolean);
const gitText = (...a) => execFileSync('git', a, X);

// ---- what changed (diffText: only the game code, js/, for the content rules below) ----
let files, diffText = '';
if (ref) { files = git('diff', '--name-only', ref); diffText = gitText('diff', ref, '--', 'js'); }
else {
  files = [...new Set([...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')])];
  diffText = gitText('diff', 'HEAD', '--', 'js');
  if (!files.length) { files = git('diff', '--name-only', 'HEAD~1', 'HEAD'); diffText = gitText('diff', 'HEAD~1', 'HEAD', '--', 'js'); console.log('nothing pending: checking the last commit'); }
}
files = files.map((f) => f.replace(/\\/g, '/')).filter((f) => !f.startsWith('docs/') && !/(^|\/)CLAUDE(\.local)?\.md$/.test(f));

// ---- which tests (name -> [file, args...]) ----
const T = {
  solo_gate: ['tests/coop/solo_gate.js'], solo_smoke: ['tests/solo_smoke.js'], class: ['tests/class_test.js'], element: ['tests/element_test.js'],
  chisel: ['tests/chisel_test.js'], shop_free: ['tests/shop_free_test.js'], duel: ['tests/duel_test.js'], multiboss: ['tests/multiboss_test.js'], runplan: ['tests/runplan_test.js'], xnames: ['tests/xnames_test.js'],
  mobile: ['tests/mobile_test.js'], guide: ['tests/guide_test.js'], quality: ['tests/quality_test.js'], trial: ['tests/trial_test.js'], boss_hp: ['tests/boss_hp_test.js'],
  skill: ['tests/coop/skill_test.js'], coop: ['tests/coop/coop_test.js'], world: ['tests/coop/world_test.js'], sky: ['tests/coop/sky_test.js'], coop_elec: ['tests/coop/elec_test.js'], coop_rest: ['tests/coop/rest_test.js'],
  run: ['tests/coop/run_test.js', 'easy,extra1@20'], field: ['tests/field_test.js'], foe: ['tests/foe_test.js'], coop_duel: ['tests/coop/duel_test.js'], coop_versus: ['tests/coop/versus_test.js'], coop_vsroom: ['tests/coop/vsroom_test.js'], coop_vsall: ['tests/coop/vsall_test.js'], coop_versus3: ['tests/coop/versus3_test.js'], coop_vsbot: ['tests/coop/vsbot_test.js'], coop_vscover: ['tests/coop/vscover_test.js'], coop_multiboss: ['tests/coop/multiboss_test.js'], bossobj: ['tests/coop/bossobj_test.js'],
  soundlive: ['tests/soundlive_test.js'], bgm: ['tests/bgm_test.js'], soundjam: ['tests/soundjam_check.js'], dojo: ['tests/dojo_test.js'], lobby: ['tests/coop/lobby_test.js'], coop_ritual: ['tests/coop/ritual_test.js'], coop_event: ['tests/coop/event_test.js'], hazard: ['tests/hazard_test.js'], device: ['tests/device_test.js'], chest: ['tests/chest_test.js'], water: ['tests/water_test.js'], coop_device: ['tests/coop/device_test.js'], coop_ground: ['tests/coop/ground_test.js'], rest: ['tests/rest_test.js'], geom: ['tests/geom_audit.js', 'all', 'combat', '1'], geom_rooms: ['tests/geom_audit.js', 'all', 'shop,event,shrine,forge,alchemy,arsenal,boss', '1'], signs: ['tests/geom_audit.js', 'all', 'combat,shop,event,shrine,forge,alchemy,boss', '1', 'signs'], shopview: ['tests/geom_audit.js', 'all', 'shop', '1', 'shopview'], swim: ['tests/swim_test.js'], grapple: ['tests/grapple_test.js'], rim: ['tests/rim_test.js'], skillaug: ['tests/skillaug_test.js'], perk: ['tests/perk_test.js'], tome: ['tests/tome_test.js'], trait: ['tests/trait_test.js'], scope: ['tests/scope_test.js'], flyer: ['tests/flyer_test.js'], reuse: ['tests/reuse_test.js'], shader: ['tests/shader_test.js'], clear: ['tests/clear_test.js'], coop_perk: ['tests/coop/perk_test.js'], warm: ['tests/warm_test.js'], free: ['tests/free_test.js'], bat: ['tests/bat_test.js'], bossfield: ['tests/bossfield_test.js'], fieldrot: ['tests/fieldrot_test.js'], extralv: ['tests/extralv_test.js'], minishop: ['tests/geom_audit.js', 'all', 'combat', '1', 'mini'], loot: ['tests/coop/loot_test.js'], give: ['tests/give_test.js'], gimmick: ['tests/gimmick_test.js'], shop: ['tests/shop_test.js'], fx: ['tests/coop/fx_test.js'], room: ['tests/coop/room_test.js'], playtest: ['tests/coop/playtest_test.js'], pillar: ['tests/pillar_test.js'], works: ['tests/works_test.js'], feel: ['tests/feel_test.js'], action: ['tests/action_test.js'], freeze: ['tests/freeze_test.js'], mythic_stage: ['tests/mythic_stage_test.js'], lowammo: ['tests/lowammo_test.js'], heat: ['tests/heat_test.js'], coop_folk: ['tests/coop/event_share_test.js'],
  library: ['tests/library_check.js', '-n', '15'], station: ['tests/station_check.js'], mall: ['tests/mall_check.js'],
  bike: ['tests/bike_check.js'], bike_ride: ['tests/bike_ride.js', 'grave', 'sanctum', 'hamlet', 'library'], bike_game: ['tests/bike_test.js'], bike_phone: ['tests/bike_test.js', 'phone'], bike_boss: ['tests/bike_boss_test.js'], coop_bike: ['tests/coop/bike_test.js'], coop_bike_vs: ['tests/coop/bike_vs_test.js'],
  seethru: ['tests/seethru_check.js'],
  bossair: ['tests/bossair_check.js'], fightpitair: ['tests/fightpitair_check.js'], fieldair: ['tests/fieldair_check.js'], bossthrow: ['tests/bossthrow_check.js'], fightpitair: ['tests/fightpitair_check.js'], throwair: ['tests/throwair_check.js'], airthrow: ['tests/airthrow_check.js'], coop_airfoe: ['tests/coop/air_foe_test.js'], lobbyhole: ['tests/lobbyhole_check.js'], signwall: ['tests/signwall_check.js'], bossair_coop: ['tests/coop/bossair_coop_check.js'], coop_bossair: ['tests/coop/air_boss_test.js'], standin: ['tests/standin_check.js'], rangekeep: ['tests/rangekeep_check.js'], engwall: ['tests/engwall_check.js'], labels: ['tests/labels_check.js'], tone: ['tests/tone_check.js'], lasting: ['tests/lasting_check.js'], neon: ['tests/neon_check.js'], coop_neon: ['tests/coop/neon_sync_test.js'], twister: ['tests/twister_check.js'], highrise: ['tests/highrise_check.js'], coop_highrise: ['tests/coop/highrise_sync_test.js'], glitch: ['tests/glitch_check.js'], coop_glitch: ['tests/coop/glitch_sync_test.js'], fightpit: ['tests/fightpit_check.js', '-n', '15'], coop_fightpit: ['tests/coop/fightpit_sync_test.js'], finalstage: ['tests/finalstage_check.js'], skyfall: ['tests/skyfall_check.js'], skyhunt: ['tests/skyhunt_check.js'], engineer: ['tests/engineer_check.js'], taunt: ['tests/coop/taunt_check.js'], hitheight: ['tests/hitheight_check.js'], engineer_ground: ['tests/engineer_ground_check.js'], engineer_vs: ['tests/coop/engineer_vs_test.js'], coop_engineer: ['tests/coop/engineer_sync_check.js'], coop_engineer2: ['tests/coop/engineer_test.js'], coop_para: ['tests/coop/para_test.js'], para: ['tests/para_check.js'], parafly: ['tests/para_fly.js'], ffvar: ['tests/ffvar_check.js'], autowear: ['tests/autowear_check.js'], turn: ['tests/turn_check.js'], boutitem: ['tests/boutitem_check.js'], armtext: ['tests/armtext_check.js'], mercup: ['tests/mercup_check.js'], sun: ['tests/sun_check.js'], onecolour: ['tests/onecolour_check.js'], statrow: ['tests/statrow_check.js'], aim: ['tests/aim_check.js'], overshield: ['tests/overshield_check.js'], wrench: ['tests/wrench_check.js'], engrobot: ['tests/engrobot_check.js'], engrobot_walk: ['tests/engrobot_walk_check.js'], prox: ['tests/prox_check.js'], grapwave: ['tests/grapwave_check.js'], rapid: ['tests/rapid_check.js'], boonaside: ['tests/boonaside_check.js'], codexget: ['tests/codexget_check.js'], digits: ['tests/digits_check.js'], decoy: ['tests/decoy_check.js'], priest: ['tests/priest_check.js'], boondraw: ['tests/boondraw_check.js'], priesttext: ['tests/priesttext_check.js'], priestdrill: ['tests/priestdrill_check.js'], mace: ['tests/mace_check.js'], carbine: ['tests/carbine_check.js'], coop_carbine: ['tests/coop/carbine_test.js'], priestrun: ['tests/priestrun_check.js'], recoil: ['tests/recoil_check.js'], airmove: ['tests/airmove_check.js'], gunwork: ['tests/gunwork_check.js'], armorset: ['tests/armorset_check.js'], backroom: ['tests/backroom_check.js'], fieldgen: ['tests/fieldgen_check.js'], durability_check: ['tests/durability_check.js'], durability: ['tests/durability_test.js'], boot: ['tests/boot_test.js'], leak: ['tests/leak_test.js'], foemoves: ['tests/foemoves_test.js'], foeclean: ['tests/foeclean_test.js'], foewall: ['tests/foewall_test.js'],
  door: ['tests/door_test.js'], lastblow: ['tests/lastblow_test.js'], coop_lastblow: ['tests/coop/lastblow_sync_test.js'], fault: ['tests/fault_test.js'],
  snowpeak: ['tests/snowpeak_check.js'], coop_snowpeak: ['tests/coop/snowpeak_sync_test.js'],
  jukai: ['tests/jukai_check.js'],
  shroom: ['tests/shroom_check.js'],
  coop_foekind: ['tests/coop/foekind_test.js'],
  hpguide: ['tests/hpguide_test.js'],
  flask: ['tests/flask_test.js'], items3: ['tests/items3_test.js'], toolbox: ['tests/toolbox_test.js'], defnerf: ['tests/defnerf_test.js'], nolife: ['tests/nolife_test.js'], coop_death: ['tests/coop/death_test.js'],
  smoke: ['tests/smoke_test.js'], coop_smoke: ['tests/coop/smoke_test.js'], halldoor: ['tests/coop/halldoor_test.js'], depth_mirror: ['tests/coop/depth_mirror_test.js'],
  enchant_band: ['tests/enchant_band_test.js'], noredraw: ['tests/noredraw_test.js'], stylemark: ['tests/stylemark_check.js'], grid: ['tests/grid_test.js'], blink: ['tests/blink_test.js'], coop_shrine: ['tests/coop/shrine_coop_test.js'], coop_revive: ['tests/coop/revive_check_test.js'], coop_revive3: ['tests/coop/revive_trio_test.js'],
  codex: ['tests/codex_test.js'], seek: ['tests/seek_test.js'], alch: ['tests/alch_test.js'], roomfree: ['tests/roomfree_test.js'],
  ults3: ['tests/ults3_test.js'],
  augnew_A: ['tests/augnew_A_test.js'],
  fan: ['tests/fan_test.js'],
  augnew_C: ['tests/augnew_C_test.js'],
  skills2: ['tests/skills2_test.js'],
  skillnew_a: ['tests/skillnew_a_test.js'], coop_skillnew_a: ['tests/coop/skillnew_a_test.js'],
  skillnew_b: ['tests/skillnew_b_test.js'],
  skillfull_b: ['tests/skillfull_b_test.js'],
  skillfull_c: ['tests/skillfull_c_test.js'],
  coop_skillnew_b: ['tests/coop/skillnew_b_test.js'],
  skillfull_a: ['tests/skillfull_a_test.js'],
  bandolier: ['tests/bandolier_test.js'],
  augnew_B: ['tests/augnew_B_test.js'],
  augnew_D: ['tests/augnew_D_test.js'],
  rewind: ['tests/rewind_test.js'], coop_rewind: ['tests/coop/rewind_test.js'],
  armpic: ['tests/armpic_check.js'],
  wallaim: ['tests/wallaim_test.js'],
  skillcast: ['tests/skillcast_test.js', 'skills'], skillcast_ult: ['tests/skillcast_test.js', 'ults', 'leak'], skillcast_phone: ['tests/skillcast_test.js', 'phone'], coop_engrobot: ['tests/coop/engrobot_test.js'], coop_engrobot_vs: ['tests/coop/engrobot_vs_test.js'], engrobot_places: ['tests/engrobot_places_test.js'], coop_skillcast: ['tests/coop/skillcast_test.js'], castboon: ['tests/castboon_test.js'], castcut: ['tests/castcut_test.js'],
  basin: ['tests/basin_test.js'],
  lowhp: ['tests/lowhp_test.js'],
  roadshop: ['tests/roadshop_test.js'], coop_roadshop: ['tests/coop/roadshop_test.js'],
  survive: ['tests/survive_test.js'], coop_survive: ['tests/coop/survive_coop_test.js'], coop_ritual_sync: ['tests/coop/ritual_sync_test.js'], coop_ritual_down: ['tests/coop/ritual_down_test.js'],
  bossabyss: ['tests/bossabyss_test.js'],
  att: ['tests/att_test.js'],
  shrine: ['tests/shrine_test.js'],
  foeskill: ['tests/foeskill_test.js'],
  gl: ['tests/gl_test.js'],
  grenadier: ['tests/grenadier_test.js'], satchel: ['tests/satchel_check.js'],
  screens: ['tests/screens_test.js'],
  keys_ui: ['tests/keys_ui_test.js'],
  sway: ['tests/sway_test.js'],
  autoq: ['tests/autoq_test.js'],
  coop_minishop: ['tests/coop/minishop_test.js'], pawn_table: ['tests/pawn_table_test.js'], coop_pawn: ['tests/coop/pawn_coop_test.js'],
  coop_stall: ['tests/coop/stall_check.js'],
  coop_revive3c: ['tests/coop/revive_trio_check.js'],
  coop_cutwait: ['tests/coop/cutwait_check.js'], coop_cutwait2: ['tests/coop/cutwait_test.js'],
  eventcap: ['tests/eventcap_check.js'], reset_check: ['tests/reset_check.js'],
  coop_gate_choose: ['tests/coop/gate_choose_check.js'],
  slot5: ['tests/slot5_test.js'], nupick: ['tests/nupick_test.js'], endplace: ['tests/endplace_test.js'],
  inspect: ['tests/inspect_test.js'],
  meta: ['tests/meta_test.js'],
  runtime: ['tests/runtime_test.js'], coop_runtime: ['tests/coop/runtime_test.js'], save_plain: ['tests/save_plain_test.js'], contsave: ['tests/contsave_test.js'],
  armor: ['tests/armor_test.js'], armor_rework: ['tests/armor_rework_test.js'], inv_ui: ['tests/inventory_ui_test.js'],
  nums: ['tests/nums_test.js'],
  hall: ['tests/lobby_solo_test.js'], hall_inv: ['tests/lobby_inv_audit_test.js'],
  hall_kit: ['tests/hall_kit_test.js'], coop_hall_kit: ['tests/coop/hall_kit_test.js'],
  armory: ['tests/armory_test.js'],
  hallfix: ['tests/hallfix_test.js'],
  armor_main: ['tests/armor_main_test.js'],
  descent: ['tests/coop/descent_lobby_test.js'],
  net_split: ['tests/coop/net_split_test.js'],
  comein: ['tests/coop/comein_test.js'], hits: ['tests/coop/hits_test.js'], fbsync: ['tests/coop/fbsync_test.js'], fboss_hits: ['tests/coop/fboss_hits_test.js'], hunt_hits: ['tests/coop/hunt_hits_test.js'], boss_through: ['tests/coop/boss_through_test.js'], boss_mark: ['tests/coop/boss_mark_test.js'], foe_area: ['tests/coop/foe_area_test.js'], foe_show: ['tests/coop/foe_show_test.js'], hunt_logic: ['tests/hunt_logic_test.js'], boss_height: ['tests/boss_height_test.js'], reach: ['tests/reach_test.js'], bossgate: ['tests/bossgate_test.js'],
  friends: ['tests/coop/friends_test.js'], invite_door: ['tests/coop/invite_door_test.js'], entry: ['tests/coop/entry_test.js'], coop_resume: ['tests/coop/resume_test.js'],
  alone: ['tests/coop/alone_test.js'], ping: ['tests/coop/ping_test.js'],
  clean: ['tests/clean_test.js'],
  lobby_look: ['tests/lobby_look_test.js'],
  lobby_bar: ['tests/lobby_bar_test.js'], callwheel: ['tests/coop/callwheel_test.js'],
  lobby_stele: ['tests/lobby_stele_test.js'],
  arsenal: ['tests/arsenal_test.js'],
  haul: ['tests/haul_test.js'],
  itemphys: ['tests/itemphys_test.js'], coop_itemphys: ['tests/coop/itemphys_coop_test.js'],
  arrival: ['tests/arrival_test.js'], coop_arrival: ['tests/coop/arrival_test.js'],
  startlock: ['tests/startlock_test.js'],
  metatome: ['tests/metatome_test.js'],
  bounty: ['tests/bounty_test.js'], mpick: ['tests/mpick_test.js'], mthrow: ['tests/mthrow_test.js'], foewalk: ['tests/foewalk_test.js'], footing: ['tests/footing_test.js'],
  keepers: ['tests/keepers_test.js'],
  merc: ['tests/merc_test.js'], coop_mercst: ['tests/coop/mercst_test.js'],
  armorlook: ['tests/armorlook_test.js'],
  groundlook: ['tests/groundlook_test.js'],
  leftover: ['tests/leftover_test.js'], leftfix: ['tests/leftfix_test.js'],
  saysdoes: ['tests/saysdoes_test.js'],
  bufffix: ['tests/bufffix_test.js'], projboon: ['tests/projboon_test.js'],
  inspect: ['tests/coop/inspect_test.js'], coop_watch: ['tests/coop/watch_test.js'], coop_watch_m: ['tests/coop/watch_test.js', 'm'],
  cost: ['tests/coop/cost_test.js'],
  // (long: the audit runs a whole shared run, some 4-8 minutes - put with the long ones, last)
  sync_audit: ['tests/coop/sync_audit_test.js'], coop_hall_inv: ['tests/coop/hall_inv_audit_test.js'],
  // (these were run by hand only: 2026-12-24 put in the table)
  prologue: ['tests/prologue_test.js'],
  hud_layout: ['tests/hud_layout_test.js'], fboss: ['tests/fboss_test.js'], titleflow: ['tests/titleflow_test.js'], quit: ['tests/quit_test.js'], ui_hit: ['tests/ui_hit_test.js'],
  hunt_boss: ['tests/hunt_boss_test.js'], feast_end: ['tests/feast_end_test.js'], slope: ['tests/slope_test.js'], workshop: ['tests/workshop_test.js'],
  thunderfist: ['tests/thunderfist_test.js'], corebuff: ['tests/corebuff_test.js'], ctxloss: ['tests/ctxloss_test.js'], glctx: ['tests/glctx_test.js'],
  coop_wave: ['tests/coop/wave_test.js'], coop_arena: ['tests/coop/arena_sync_test.js'], coop_arena_more: ['tests/coop/arena_more_test.js'], coop_hunt: ['tests/coop/hunt_sync_test.js'],
  coop_dmgstat: ['tests/coop/dmgstat_test.js'], coop_downback: ['tests/coop/downback_test.js'], coop_drop: ['tests/coop/drop_test.js'], coop_marks: ['tests/coop/marks_test.js'],
  coop_mobile_down: ['tests/coop/mobile_down_test.js'], coop_rejoin: ['tests/coop/rejoin_test.js'], coop_joinlast: ['tests/coop/joinlast_test.js'], coop_chestback: ['tests/coop/chestback_test.js'], coop_robust: ['tests/coop/robust_test.js'], coop_scale: ['tests/coop/scale_test.js'],
  coop_solojoin: ['tests/coop/solojoin_test.js'], coop_sync_def: ['tests/coop/sync_def_test.js'], coop_trio: ['tests/coop/trio_test.js'], coop_duel_trio: ['tests/coop/duel_trio_test.js'],
  coopread2: ['tests/coop/coopread2_test.js'], coopread3c: ['tests/coop/coopread3_check.js'], covershape: ['tests/coop/covershape_check.js'], coopread3: ['tests/coop/coopread3_test.js'], coop_matesnd: ['tests/coop/matesnd_test.js'], groundhold: ['tests/coop/groundhold_test.js'],
  run_solo: ['tests/run_solo_test.js', 'easy,extra1@20'], unstuck: ['tests/unstuck_check.js'], carry: ['tests/carry_check.js'], bossbars: ['tests/bossbars_check.js'], runbot: ['tests/coop/runbot_check.js'], coop_unstuck: ['tests/coop/unstuck_test.js'], noway: ['tests/coop/noway_test.js'], liftlink: ['tests/coop/liftlink_test.js'],
  // (long ones, of a whole run: only with --all or when they are changed themselves)
  runcut: ['tests/coop/runcut_test.js'],
  coop_extra: ['tests/coop/extra_test.js'], coop_long: ['tests/coop/long_test.js'],
};
// game file (regex on the path) -> tests. The guardians are handled apart: only the ones defined in the changed files are fought.
const MAP = [
  // (whole runs to the clear screen and on into the next: alone, and - with the shared ones below - by two; nothing may stand still)
  [/^js\/lobby(_look)?\.js$|^tests\/lobbyhole_check\.js$/, ['lobbyhole']],
  [/^js\/(areas|levelgen|field_\w+)\.js$|^tests\/signwall_check\.js$/, ['signwall']],
  [/^js\/(game|areas|bosses\w*|fboss\w*|rift|tome|runplan|hunt|midsave|unstuck)\.js$|^tests\/(run_solo_test|coop\/(fullrun|runbot))\.js$/, ['run_solo']],
  // (the net under a run that stands still: each of its clocks, what it must let be; at work in the game itself, once, told in the report)
  [/^js\/(unstuck|bosses6|fieldgen)\.js$|^tests\/unstuck_check\.js$/, ['unstuck']], // (and where a fall from the last field ends)
  // (the bot of the whole-run tests off a block its ways do not lead on from)
  [/^tests\/coop\/runbot(_check)?\.js$/, ['runbot']],
  // (one put along by a guardian's body or hand never comes out on the far side of a wall: the last field's wall of light)
  [/^js\/(player|world|fboss_(foundry|flooded|halls)|coop\/client)\.js$|^tests\/carry_check\.js$/, ['carry']],
  [/^js\/(nuihud|hunt|multiboss|ui)\.js$|^tests\/bossbars_check\.js$/, ['bossbars']],
  [/^js\/unstuck\.js$|^js\/coop\/sync\.js$|^tests\/coop\/unstuck_test\.js$/, ['coop_unstuck']],
  // (areas that could be left without an end: an elite hunt with no ground or a foe not made, a hunt's target gone uncounted, a shrine's stones nobody can take)
  [/^js\/(lobby|coop\/(hall|core|sync))\.js$|^tests\/coop\/liftlink_test\.js$/, ['liftlink']], // (the lift for a room come into by a link, or into a run under way)
  [/^js\/(game|hunt|shrine|unstuck)\.js$|^tests\/coop\/noway_test\.js$/, ['noway']],
  // (one cut off, down, late or elsewhere at every step of the last areas)
  [/^js\/coop\/back\.js$|^tests\/coop\/runcut_test\.js$/, ['runcut']],
  // (attachments changing place - bought over one on, a weapon traded in or given up, moved by hand with the bag full - none lost; a part picked up only onto a free socket)
  [/^js\/(game|inventory|invui|areas|pawn|haul)\.js$|^tests\/att_test\.js$/, ['att']],
  // (the run's clock: counted in played time, stopped by a menu / a hidden tab / loading; the areas' times; kept through a mid-area save; written down once at the end; the 功績's row, the 功績 unchanged; co-op: the host's time on every page, a late one's own time apart)
  [/^js\/(runclock|game|midsave|meta|util|codex)\.js$|^tests\/runtime_test\.js$/, ['runtime']],
  [/^js\/runclock\.js$|^js\/coop\/(core|host|client)\.js$|^tests\/coop\/runtime_test\.js$/, ['coop_runtime']],
  // (in a shared run a boon's hold on the foes and the areas is everyone's: a guest's hardship on the host's foes, told in both logs, gone with
  // the guest; one more chest by a guest's 宝探し, the same on both pages)
  [/^js\/coop\/(toll|host|client|back)\.js$|^js\/(data_buffs|depth)\.js$|^tests\/coop\/cost_test\.js$/, ['cost']],
  // (what a save holds is plain data: every boon held and its hooks run, both saves small, quick and read back - a foe kept in a boon's state lost every save, 2026-12-18)
  [/^js\/(data_buffs|midsave|util|player|combat|classes|skillaug|inventory|haul)\.js$|^js\/game\.js$|^tests\/save_plain_test\.js$/, ['save_plain']],
  [/^js\/(data_armor|inventory|forge|element)\.js$|^tests\/armor_main_test\.js$/, ['armor_main']], // (armour mains and enchantments: the shares, older pieces loaded, the main's re-roll; node only)
  // (grenade launchers: the throwable chosen with T, one a shot, none: a click; each kind's own effect; 投擲 once; the first-time gift, kept in saves; the HUD's round)
  [/^js\/(weapons|abilities|combat|grenhold|data_weapons|data_items|data_buffs|inventory|ui)\.js$|^js\/game\.js$|^tests\/gl_test\.js$/, ['gl']],
  // (擲弾兵: endless fragmentation grenades, wider blasts, unhurt by its own; 誘導弾, 爆風跳躍, クラスター弾, 爆風 by the numbers)
  [/^js\/(classes|combat|abilities|weapons|player|grenhold|enemies)\.js$|^tests\/grenadier_test\.js$/, ['grenadier']],
  [/^js\/(satchel|classes|meta|combat|abilities|ultimates|skillaug|skillcast|standrack|data_items)\.js$|^tests\/satchel_check\.js$/, ['satchel']], // (擲弾兵's サッチェルチャージ, 磁力弾 and 感圧信管; node only)
  // (試練の祠: placed and walked to in every field, its fence, the same on every screen, the trial won, lost, resumed)
  [/^js\/(shrine|skillstone|foeskill|areas|levelgen|fieldgen\w*|field_\w+|terrain|strata|props|world|fields|midsave)\.js$|^js\/game\.js$|^tests\/shrine_test\.js$/, ['shrine']],
  // (敵の技: the table, which areas, the waves' draw untouched, the warning, the blow, the stone it drops, taken)
  [/^js\/(foeskill|skillstone|enemies|fieldfoes|fieldfoes_a|fieldfoes_b|fieldfoes_c|data_enemies|combat|abilities|fx)\.js$|^js\/game\.js$|^tests\/foeskill_test\.js$/, ['foeskill']],
  [/^js\/(ultimates|castanim_ults|skillaug|grenfx|abilities|combat|data_items|audio)\.js$|^js\/coop\/(core|body)\.js$|^tests\/bandolier_test\.js$/, ['bandolier']], // (擲弾兵's 絨毯爆撃: the fan, the kinds carried in turn, nothing spent, the fuses in turn, its branches)
  [/^js\/(abilities|castanim_skills|skillaug|classes|data_items|pstatus|vfx)\.js$|^tests\/skills2_test\.js$/, ['skills2']], // (剣士's 居合斬り and 重装兵's 盾突進: the way, the wall, the cut, the kill's cooldown, the knock and the stun, the guard ahead)
  [/^js\/(skillnew_a|skillcast|abilities|ultimates|skillaug|data_items)\.js$|^tests\/skillnew_a_test\.js$/, ['skillnew_a']], // (ワイヤートラップ, 迫撃砲, 列車砲, and a skill set at several spots: numbers, times, counts, put away, nothing left)
  [/^js\/skillnew_a\.js$|^js\/coop\/fxsync\.js$|^tests\/coop\/skillnew_a_test\.js$/, ['coop_skillnew_a']], // (the same three in co-op: the blows and the hold on the host, seen on the other's page, gone with one who leaves)
  [/^js\/coop\/(client|host|core|fxsync)\.js$|^tests\/coop\/rest_test\.js$/, ['coop_rest']], // (co-op: a friend's burn and poison by the friend's own numbers, nails counted once and on the host's clock, a friend's gun heard as it is)
  [/^js\/elec\.js$|^js\/coop\/sync\.js$|^js\/field_plant\.js$|^tests\/coop\/elec_test\.js$/, ['coop_elec']], // (the power plant's live devices in co-op: the host decides, a guest follows, a box either of them breaks stops it for both)
  [/^js\/game\.js$|^tests\/quality_test\.js$/, ['quality']], // (the quality setting changed in a run: normal maps set aside on low come back whole on high, clones too, no error)
  [/^js\/element\.js$/, ['element', 'skill']],
  [/^js\/classes\.js$/, ['class']],
  [/^js\/guide(card)?\.js$|^tests\/guide_test\.js$/, ['guide', 'mobile', 'hall', 'alone', 'hud_layout', 'noredraw']], // (the guide: the hall's goals one by one, done by doing them, skipped and quit, the run's first-time notes, its board, a phone)
  [/^js\/(lobby|lobby_look|lobby_bar|game|ui|input|mobile(hud)?|hudlay)\.js$|^js\/coop\/friends\.js$|^tests\/coop\/cdp\.js$/, ['guide']],
  [/^js\/pawn\.js$/, ['shop_free']],
  [/^js\/(pawn|invui|inventory|bagcard)\.js$|^tests\/pawn_table_test\.js$/, ['pawn_table']], [/^js\/(pawn|inventory)\.js$|^tests\/coop\/pawn_coop_test\.js$/, ['coop_pawn']], // (the buyer's counter on a PC: laid down, taken back, saved meanwhile, sold together, by the mouse)
  [/^js\/(inventory|invui)\.js$/, ['chisel', 'shop_free', 'loot']],
  [/^js\/(player|weapons|data_weapons)\.js$|^tests\/recoil_check\.js$/, ['recoil']], // (the jolt, the climb and the way back of every gun; node only)
  [/^js\/(enemies|arena2|engineer|coop\/(host|fxsync))\.js$|^tests\/coop\/taunt_check\.js$/, ['taunt']], [/^js\/(engineer|engblow|classes|skillaug|skillcast|combat)\.js$|^tests\/engineer_check\.js$/, ['engineer']], [/^js\/(engineer|field_foundry|field_pillars)\.js$|^tests\/engineer_ground_check\.js$/, ['engineer_ground']], [/^js\/(engineer|coop\/(vsbot|versus|engsync))\.js$|^tests\/coop\/engineer_vs_test\.js$/, ['engineer_vs']], [/^js\/(engineer|coop\/engsync)\.js$|^tests\/coop\/engineer_sync_check\.js$/, ['coop_engineer', 'coop_engineer2']],
  [/^js\/(levelgen|world|field\w*|fieldvars|nf_\w+)\.js$|^tests\/seethru_check\.js$/, ['seethru']],   // (what one sees through, a shot goes through)
  [/^js\/(bosses\d?|enemies|arena2|depth|hunt\w*|huntup|multiboss|foemoves\w*|fboss_\w+|fieldfoes\w*|nffoes_\w+)\.js$|^tests\/hitheight_check\.js$/, ['hitheight']], [/^js\/(para|classes|skillaug|skillcast|combat|player)\.js$|^tests\/para_check\.js$/, ['para']], [/^js\/(para|player|world|field[a-z_0-9]*)\.js$|^tests\/para_fly\.js$/, ['parafly']], [/^js\/(para|parafx|coop\/parasync)\.js$|^tests\/coop\/para_test\.js$/, ['coop_para']], // (空挺兵: its numbers and its boons; flown over every field - node only)
  [/^js\/(priest|priestfx|classes|flask|skillaug)\.js$|^tests\/priest_check\.js$/, ['priest']], [/^js\/(game|skillaug|data_buffs|classes)\.js$|^tests\/boondraw_check\.js$/, ['boondraw']], [/^js\/(priest|statusui|bounty|skillaug)\.js$|^tests\/priesttext_check\.js$/, ['priesttext']], [/^js\/(priest|priestdrill|guide)\.js$|^tests\/priestdrill_check\.js$/, ['priestdrill']], [/^js\/(mace|melee|data_weapons)\.js$|^tests\/mace_check\.js$/, ['mace']], [/^js\/(carbine|combat|weapons|data_weapons)\.js$|^tests\/carbine_check\.js$/, ['carbine']], [/^js\/carbine\.js$|^tests\/coop\/carbine_test\.js$/, ['coop_carbine']], [/^js\/(priest|tome)\.js$|^tests\/priestrun_check\.js$/, ['priestrun']], // (神官 and the maces; runs of areas gone through by a 神官; node only)
  [/^js\/(combat|enemies|skillcast\w*|skillaug|world)\.js$|^tests\/decoy_check\.js$/, ['decoy']], // (whom a decoy draws, and by which ways they come; node only)
  [/^js\/(airguard|hunt_air|hunt_throw|foemoves_air|foe_throw)\.js$|^tests\/airthrow_check\.js$/, ['airthrow']], [/^js\/(airguard|foemoves_air|foe_throw)\.js$|^tests\/coop\/air_foe_test\.js$/, ['coop_airfoe']],
  [/^js\/(airguard|fboss_air|fboss_fightpit)\.js$|^tests\/fightpitair_check\.js$/, ['fightpitair']], [/^js\/(airguard|fboss_air|fboss_throw|combat)\.js$|^tests\/bossthrow_check\.js$/, ['bossthrow']], [/^js\/(airguard|fboss_air|fboss_twister|fboss_neon|nffoes_twister|nffoes_neon|foemoves_air|skyhunt)\.js$|^tests\/fieldair_check\.js$/, ['fieldair']], [/^js\/(airguard|fboss_air|fboss_fightpit)\.js$|^tests\/fightpitair_check\.js$/, ['fightpitair']], [/^js\/(airguard|fboss_air|fboss_glitch|fboss_highrise)\.js$|^tests\/throwair_check\.js$/, ['throwair']], [/^js\/(airguard|fboss_air|fboss_throw|multiboss)\.js$|^tests\/bossair_check\.js$/, ['bossair']], [/^js\/(airguard|fboss_air|fboss_throw|coop\/host)\.js$|^tests\/coop\/(bossair_coop_check|air_boss_test)\.js$/, ['bossair_coop', 'coop_bossair']], // (the guardians' blows at one who stays up in the air; node only)
  [/^js\/(player|world|input|terrain)\.js$|^tests\/airmove_check\.js$/, ['airmove']], // (off a wall, and the turns in the air; node only)
  [/^js\/(util|data_weapons|data_buffs|skillaug|classes)\.js$|^tests\/tone_check\.js$/, ['tone']],
  [/^js\/(skyhunt|enemies|fieldfoes_a|element|foemoves_\w+|nffoes_\w+|data_enemies)\.js$|^tests\/skyhunt_check\.js$/, ['skyhunt']], [/^js\/(bosses\d?|enemies|combat|depth|weather|foeskill|fieldgen_t4|gimmick_b|engblow|foemoves\w*|fboss_\w+|fieldfoes\w*|nffoes_\w+)\.js$|^tests\/skyfall_check\.js$/, ['skyfall']], [/^js\/(finalfloor|fieldgen|bosses6|bossabyss|runplan|world)\.js$|^tests\/finalstage_check\.js$/, ['finalstage']], [/^js\/(field_fightpit|fieldgen|world)\.js$|^tests\/fightpit_check\.js$/, ['fightpit']], [/^js\/field_fightpit\.js$|^tests\/coop\/fightpit_sync_test\.js$/, ['coop_fightpit']], [/^js\/fboss_fightpit\.js$/, ['boss_height']], [/^js\/(field_glitch|world|fieldgen|player)\.js$|^tests\/glitch_check\.js$/, ['glitch']], [/^js\/(field_glitch|coop\/sync)\.js$|^tests\/coop\/glitch_sync_test\.js$/, ['coop_glitch']], [/^js\/(field_twister|player|enemies|world)\.js$|^tests\/twister_check\.js$/, ['twister']], [/^js\/(field_neon|world|fieldgen)\.js$|^tests\/neon_check\.js$/, ['neon', 'coop_neon']], [/^js\/(bosses|fboss_(backroom|battlefield|castle|catacombs|dusk|foundry|frozen|gate|grave|hamlet|mine|plant|shaft|neon|station))\.js$|^tests\/boss_height_test\.js$/, ['boss_height']], [/^js\/(field_highrise|world|fieldgen|player)\.js$|^tests\/highrise_check\.js$/, ['highrise']], [/^js\/(field_highrise|coop\/sync)\.js$|^tests\/coop\/highrise_sync_test\.js$/, ['coop_highrise']], [/^js\/(labels|combat|ultimates|abilities|skillnew_\w+|skillfull_\w+|data_weapons|data_items|data_buffs|data_enemies|fieldfoes\w*|nffoes_\w+)\.js$|^tests\/labels_check\.js$/, ['labels']], [/^js\/(abilities|combat|priest|ultimates|para|engrobot)\.js$|^js\/coop\/(fxsync|team|priestsync)\.js$|^tests\/lasting_check\.js$/, ['lasting']], // (爆発, 会心なし, 召喚, アンデッド ... said of a thing against the damage itself; node only)
  [/^js\/(weapons|ultimates|abilities|engrobot|para|nuihud|mobilehud|ui|skillcast)\.js$|^tests\/standin_check\.js$/, ['standin']], // (an ability's own arm in the weapon's place in every HUD; node only)
  [/^js\/(weapons|abilities|skillaug|midsave|classes|meta)\.js$|^tests\/rapid_check\.js$/, ['rapid']], // (連続射撃, and what a save keeps of it; node only)
  [/^js\/game\.js$|^js\/coop\/core\.js$|^tests\/boonaside_check\.js$/, ['boonaside']], // (a boon's cards put aside, through a save and a lost line; node only)
  [/^js\/(statusui|player|combat|flask|priest)\.js$|^css\/bag\.css$|^tests\/statrow_check\.js$/, ['statrow']], // (the list of what one's numbers are: 回復力 told and at work, what is less in red; node only)
  [/^js\/(nuiclass|nuitable|data_weapons|bodyview)\.js$|^css\/nui_class\.css$|^tests\/armpic_check\.js$/, ['armpic']], // (a weapon's picture on the class pages; node only)
  [/^js\/(forge|nuishop|data_armor|data_items|inventory)\.js$|^tests\/aim_check\.js$/, ['aim']], // (the armourer's box: a re-roll to a kind chosen; node only)
  [/^js\/(statusui|classes|icons|icondata|nuipick|bagcard|data_buffs|skillaug)\.js$|^tests\/onecolour_check\.js$/, ['onecolour']], // (the pictures of the boons and secret arts: one drawing, one colour each; node only)
  [/^js\/(rooms2|priest|hudextra)\.js$|^tests\/mercup_check\.js$/, ['mercup']], [/^js\/(priest|combat|world)\.js$|^tests\/sun_check\.js$/, ['sun']], [/^js\/(priest|combat|world|enemies)\.js$|^tests\/cross_check\.js$/, ['cross']], // (サンバースト: its way, what it does, what stops it; ホーリークロス: what it strikes, how far, who strikes weaker in it; node only)
  [/^js\/(bike|classes|combat|player|skillaug)\.js$|^tests\/bike_(check|ride)\.js$/, ['bike', 'bike_ride']], [/^js\/(bike|bikefx|bikemodel)\.js$|^tests\/bike_test\.js$/, ['bike_game', 'bike_phone']], [/^js\/(bike|bosses|multiboss)\.js$|^tests\/bike_boss_test\.js$/, ['bike_boss']], [/^js\/(bike|bikefx)\.js$|^js\/coop\/(bikesync|core|body)\.js$|^tests\/coop\/bike_(vs_)?test\.js$/, ['coop_bike', 'coop_bike_vs']],
  [/^js\/(data_weapons|melee|wrench|engineer)\.js$|^tests\/wrench_check\.js$/, ['wrench']], [/^js\/(engrobot|ultimates|combat|player|skillaug|coop\/(core|body))\.js$|^tests\/engrobot_check\.js$/, ['engrobot']], [/^js\/(engrobot|combat)\.js$|^js\/coop\/(core|body)\.js$|^tests\/coop\/engrobot_test\.js$/, ['coop_engrobot']], [/^js\/(engrobot|player)\.js$|^tests\/engrobot_walk_check\.js$/, ['engrobot_walk']], [/^js\/(engrobot|coop\/(versus|vsbot))\.js$|^tests\/coop\/engrobot_vs_test\.js$/, ['coop_engrobot_vs']], [/^js\/(engrobot|lobby|rooms2)\.js$|^tests\/engrobot_places_test\.js$/, ['engrobot_places']], // (the engineer's: the big wrenches, the ridden machine)
  [/^js\/(data_weapons|melee|mace)\.js$|^tests\/armtext_check\.js$/, ['armtext']], [/^js\/(combat|coop\/versus)\.js$|^tests\/overshield_check\.js$/, ['overshield']],
  [/^js\/(player|data_buffs)\.js$|^tests\/grapwave_check\.js$/, ['grapwave']], // (グラップル衝撃 at both ends of a hook, a foe's too; node only)
  [/^js\/combat\.js$|^js\/coop\/fxsync\.js$|^tests\/prox_check\.js$/, ['prox']], // (a team-mate's 近接信管 ends where it goes off; node only)
  [/^js\/(gunwork|weapons|data_weapons)\.js$|^tests\/gunwork_check\.js$/, ['gunwork']], // (the pump, the bolt and the side by side; node only)
  [/^js\/(nuicodex|codex|nuitag|data_\w+|weapons|melee|util)\.js$|^tests\/digits_check\.js$/, ['digits']], // (no number on a screen runs on past the point; node only)
  [/^js\/(inventory|haul|game|chest|armory|weapons|melee|data_weapons)\.js$|^tests\/codexget_check\.js$/, ['codexget']], // (what is yours is in the codex, whichever way it came; node only)
  [/^js\/(abilities|flask|grenhold|durability|invui)\.js$|^js\/coop\/(versus|vsbot)\.js$|^tests\/boutitem_check\.js$/, ['boutitem']], // (nothing carried is used in a match between players; node only)
  [/^js\/(durability|chest|hunt|levelgen|data_weapons|data_items|pawn)\.js$|^tests\/durability_check\.js$/, ['durability_check']], // (the wear of weapons and the chests: every number; node only)
  [/^js\/(durability|wearlook|chest|weapons|melee|groundlook|combat|data_weapons)\.js$|^css\/style\.css$|^tests\/durability_test\.js$/, ['durability']], // (the same in a run: the line, the warning, broken, mended, saved, on the ground, the workbench, a chest)
  [/^js\/(durability|chest)\.js$/, ['chisel', 'chest', 'haul', 'workshop', 'loot', 'coop_event', 'coop_chestback', 'coopread2', 'inspect', 'coop_watch']],
  [/^js\/chisel\.js$|^tests\/chisel_test\.js$/, ['chisel', 'items3', 'toolbox']], // (the whetstone: a weapon one rarity up, kept in saves; an old run's weapon parts sold once)
  [/^js\/(invui|bagcard|bodyview|inventory|statusui)\.js$|^css\/(bag|style|skin)\.css$|^tests\/bagview_test\.js$/, ['bag_view', 'inv_ui']], // (the bag of a PC: every class and window with nothing over anything, every operation by the mouse and the keys, without the body too)
  [/^js\/(invui|inventory|statusui|forge|lobby)\.js$|^css\/(style|skin|mobile)\.css$|^tests\/inventory_ui_test\.js$/, ['inv_ui']], // (the inventory screen by hand: tabs, card, lock, sweep, letting go where nothing takes it, the menu, closed, the hall)
  // (what the fallen carry and what is in a chest: flying in, in the bag on arrival, the box, the swap, the marks, the lines at the side; co-op: the chest to its opener)
  [/^js\/(haul|inventory|invui|combat|midsave)\.js$|^js\/game\.js$|^css\/style\.css$|^tests\/haul_test\.js$/, ['haul']],
  // (the things on the ground: at rest on what bears them, in reach, in time; the same on both screens; kept in a save)
  [/^js\/(itemphys|groundlook|terrain|world)\.js$|^tests\/itemphys_test\.js$/, ['itemphys']],
  [/^js\/itemphys\.js$|^js\/coop\/sync\.js$|^tests\/coop\/itemphys_coop_test\.js$/, ['coop_itemphys']],
  [/^js\/haul\.js$|^js\/coop\/sync\.js$|^tests\/coop\/loot_test\.js$/, ['loot']],
  // (the lift chamber of the first area: built in every field, the shelter, no fighting in it, the clock from the first step out, the grate, kept in saves; co-op: the host's word)
  [/^js\/(arrival|enemies|combat|element|depth|meta|rooms2|fieldgen\w*|field_\w+|levelgen|world)\.js$|^js\/game\.js$|^tests\/arrival_test\.js$/, ['arrival']],
  [/^js\/arrival\.js$|^js\/coop\/(arrival|host|core)\.js$|^tests\/coop\/arrival_test\.js$/, ['coop_arrival']],
  [/^js\/(arrival|meta|world)\.js$|^tests\/startlock_test\.js$/, ['startlock']], // (the first boon holds the player in the lift chamber until it is chosen: every way out tried, the screen brought back, kept in saves)
  // (手配書 and なじみの傭兵: bought, chosen in the lift chamber, counted, paid once, kept through a mid-area save, one mercenary)
  [/^js\/(ui|classes|bounty|forge|mobile)\.js$|^css\/mobile\.css$|^tests\/mpick_test\.js$/, ['mpick']], // (a phone's choice for good: what is tapped lights up, the button under it takes it; a PC's click takes at once)
  [/^js\/(nui|nuipick|data_\w+|classes|bounty|icons|bagcard)\.js$|^css\/nui\w*\.css$|^tests\/nupick_test\.js$/, ['nupick']], // (the PC's choosing screens: chosen, then taken; every boon, 秘伝, poster, skill and made thing fits its card)
  [/^js\/(nuiend|nuiplace)\.js$|^css\/nui_end\.css$|^tests\/endplace_test\.js$/, ['endplace', 'runtime', 'scope', 'coop_runtime', 'coop_robust']], // (the end of a run on a PC: the place it ended in stands still behind it, wherever that was)
  [/^css\/|^tests\/stylemark_check\.js$|^js\/coop\/(inspect|watch|team|hall|core)\.js$/, ['stylemark']], // (a rule on a mark of the page that would style all of it again)
  [/^js\/(nui|nuipick)\.js$|^css\/nui\w*\.css$/, ['noredraw', 'screens', 'bounty', 'perk', 'slot5', 'alch', 'warm']], // (the screens made of those parts)
  [/^js\/(bounty|meta|arrival|rooms2|midsave|runlog|flask|statusui)\.js$|^css\/meta\.css$|^tests\/bounty_test\.js$/, ['bounty']],
  // (the five mercenaries: figures, blows, down and up, healing, the next area, the great foes of an elite one on one storey and on several; the others' view of them)
  [/^js\/(mercfigs|rooms2|world|enemies|hunt|bosses|combat|warmup)\.js$|^tests\/merc_test\.js$/, ['merc']],
  // (the people of the rooms and of the encounters: made in a worker and without one, each in its place, gone with the room, the same shapes let go of)
  [/^js\/(keepfigs|keepfolk|keepwork|mercfigs|areas|rooms2|casino|pawn|forge|forgeroom)\.js$|^tests\/keepers_test\.js$/, ['keepers']],
  // (what the foes' blows leave on a mercenary: by your own rule; in co-op on the owner's page, seen on every one)
  [/^js\/(pstatus|fieldfoes(_a|_b|_c)?)\.js$/, ['merc']],
  [/^js\/(rooms2|pstatus)\.js$|^js\/coop\/(team|fxsync)\.js$|^tests\/coop\/mercst_test\.js$/, ['coop_mercst']],
  [/^js\/(mercfigs|rooms2)\.js$|^js\/coop\/team\.js$/, ['coop_event']],
  [/^js\/(arrival|meta|tome)\.js$|^tests\/metatome_test\.js$/, ['metatome']], // (一の巻を持って出発: the 秘伝の書 laid in the lift chamber, picked up and chosen on, held in until then, laid again on a run taken up again; a phone's tap)
  // (armour: the enchantment slots by rarity, the main of each part, the workshop's re-roll and repair, a broken piece kept on and mended, old saves; the auto-wear)
  [/^js\/(data_armor|inventory|autowear|invui|forge|forgeroom|statusui|codex)\.js$|^tests\/armor_(rework_)?test\.js$/, ['armor_rework', 'armor']],
  [/^js\/(autowear|data_armor|inventory|player|classes|element|runlog|combat|data_buffs|data_weapons)\.js$|^tests\/autowear_check\.js$/, ['autowear']], // (which armour goes on by itself, build by build; node only)
  [/^js\/(inventory|invui|pawn|data_armor)\.js$|^tests\/turn_check\.js$/, ['turn', 'grid']], // (a thing in the bag turned all the way round; node only, and on the screen)
  [/^js\/(armorset|data_armor|inventory|autowear|player|combat|weapons|element)\.js$|^tests\/armorset_check\.js$/, ['armorset']], // (two and four pieces of one material; node only)
  [/^js\/(world|levelgen|fieldgen\w*|field_\w+|fields|terrain|strata|props|graves|gimmick\w*|shrine|arena2|hunt\w*|bosses\d?|abilities)\.js$|^tests\/(fieldgen_check|headless\/\w+)\.js$/, ['fieldgen']], // (every field with all that is stood in it: gates, chests, where foes come in, the trial's, a crucible, a strong foe; node only, a minute)
  [/^js\/(field_station|fieldage|runplan)\.js$|^tests\/station_check\.js$/, ['station']], // (the station laid out seed by seed and walked: its walls, its weight, its ways, its gates; node only)
  [/^js\/(field_mall|world|levelgen)\.js$|^tests\/mall_check\.js$/, ['mall']], // (the mall: every storey reached, nobody held in anything, its escalators; node only)
  [/^js\/(field_backroom|runplan)\.js$|^tests\/backroom_check\.js$/, ['backroom']], // (the backrooms laid out seed by seed: every place reached, its lamps, its boxes; node only)
  [/^js\/(field_library|fieldage|fieldgen|world)\.js$|^tests\/library_check\.js$/, ['library']], // (the library seed by seed: every place reached wherever its moving cases are, nobody pressed into anything by one; node only)
  [/^js\/forge\.js$/, ['shop_free', 'coop_minishop']],
  [/^js\/duel\.js$/, ['duel', 'coop_duel']],
  [/^js\/(combat|player|element|classes|melee|runlog|blame|bosses6)\.js$|^js\/coop\/(versus|core|fxsync|team)\.js$|^tests\/coop\/versus_test\.js$/, ['coop_versus']], // (a fight between players after a clear: asked for, the blows and what holds the other, the bouts, the scores, one leaving)
  [/^js\/coop\/(team|watch)\.js$|^js\/(ui|pstatus|hudextra|hpguide|flask|mobilehud)\.js$|^css\/(hud|mobile)\.css$|^tests\/coop\/watch_test\.js$/, ['coop_watch', 'coop_watch_m']], // (down, watching a teammate: your own HUD with what they have in it)
  [/^js\/coop\/(versus|team|watch)\.js$|^tests\/coop\/versus3_test\.js$/, ['coop_versus3']], // (three in the room: the winner stays in, the loser gives way, the third watches with the watched one's state on the screen)
  [/^js\/coop\/(venue|versus|vsbot|cover)\.js$|^js\/(world|levelgen|fieldgen\w*|bossabyss|multiboss)\.js$|^tests\/coop\/(vsroom_test|vs_rig)\.js$/, ['coop_vsroom']], // (the rooms the bouts are fought in, drawn for each; their floor whole however long one lasts)
  [/^js\/(combat|abilities|ultimates|skill\w+|weapons|melee|data_\w+|element|buffs|mythic\w*|enemies)\.js$|^js\/coop\/(versus|vsbot|fxsync)\.js$|^tests\/coop\/(vsall_test|vs_rig)\.js$/, ['coop_vsall']], // (every skill, ultimate, throwable, weapon and boon: what works on a guardian works on the other player)
  [/^js\/coop\/(vsbot|versus|core)\.js$|^js\/devmode\.js$|^tests\/coop\/vsbot_test\.js$/, ['coop_vsbot']], // (the fight against the machine, from the developer's panel: begun, fought, ended, nothing of it left)
  [/^js\/coop\/(cover|versus|vsbot)\.js$|^js\/world\.js$|^tests\/coop\/vscover_test\.js$/, ['coop_vscover']], // (what there is to hide behind in a bout: up, the same on every page, stops what it should, the CPU among it, gone after)
  [/^js\/(multiboss|runplan|bosses|bosses4|bosses7|duel)\.js$|^js\/coop\/(host|client|bossobj|duel)\.js$|^tests\/(coop\/)?multiboss_test\.js$/, ['multiboss', 'coop_multiboss']], // (guardians in groups)
  [/^js\/runplan\.js$/, ['runplan', 'solo_smoke']],
  [/^js\/(coop\/)?\w+\.js$|^tests\/xnames_test\.js$/, ['xnames']], // (the extra's names: extra / nightmare / abyss only through R.look / R.label - plain node, quick)
  [/^js\/(mobile(hud)?|grenhold|ultimates)\.js$|^tests\/mthrow_test\.js$/, ['mthrow']], // (a throw with two fingers down; the flare rolled by one press; drawn back and the game stopped)
  [/^js\/(mobile(hud)?|input)\.js$/, ['mobile']],
  [/^js\/(gunlook\w*|bodyidle|castanim|itemanim|weapons|melee|mythic_stage|avatar|classes|input|mobile)\.js$|^tests\/inspect_test\.js$/, ['inspect']], // (the weapon looked over by Y: every kind, to its end, cut short by whatever is pressed, its rounds untouched; idle hands; a body standing about; not on a phone)
  [/^js\/(player|abilities|ui|input|mobile(hud)?|invui|skillstone|devmode|midsave|ultimates|codex|guide)\.js$|^js\/game\.js$|^tests\/slot5_test\.js$/, ['slot5']], // (the fourth skill slot, open from the start: on the HUD, taken, cast by its keys, swapped, saved and resumed (an older save too); the key settings; the phone's tiles)
  [/^js\/(skillfull_c|skillaug|abilities|ultimates|combat|enemies)\.js$|^tests\/skillfull_c_test\.js$/, ['skillfull_c']], // (折り返し・避雷針・朝日・血の池・数珠つなぎ・雷雲・引き波・二本目の光線: on a tap, held in full, what is left)
  [/^js\/(skillnew_b|skillcast|abilities|combat|enemies|bosses|hunt|data_items)\.js$|^tests\/skillnew_b_test\.js$/, ['skillnew_b']], // (投網・レールガン: the steps, the reach, the wall, standing still, what is held and for how long, the flyer on the ground, nothing left behind)
  [/^js\/(skillfull_a|skillaug|abilities|combat|enemies)\.js$|^tests\/skillfull_a_test\.js$/, ['skillfull_a']], // (串刺し・火の尾・鉄くず・破城槌・氷柱・水たまり・くさび・風下: on a tap, held in full, what is left)
  [/^js\/(skillfull_b|skillaug|abilities|ultimates|combat|enemies|bosses|hunt|element)\.js$|^tests\/skillfull_b_test\.js$/, ['skillfull_b']], // (真空・焼き切り・霜柱・名指し・地盤沈下・せり上がり・氷河期・引きずり込み・水柱: on a tap, held in full, a guardian, a guest's, what is left)
  [/^js\/skillnew_b\.js$|^js\/coop\/(fxsync|client|host)\.js$|^tests\/coop\/skillnew_b_test\.js$/, ['coop_skillnew_b']], // (the guest's 投網 and レールガン: the blow, the hold, the flyer, the guardian's part on the host; what the host sees of them)
  [/^js\/(abilities|ultimates|skillaug|grenfx|grenhold|itemanim)\.js$/, ['skill']],
  [/^js\/(ultimates|castanim_ults|castanim|combat|vfx|audio|classes|weapons|grenhold)\.js$|^js\/coop\/fxsync\.js$|^tests\/ults3_test\.js$/, ['ults3']], // (支援砲撃 held then thrown, its cooldown on the throw; 突破 stopped by a wall or a big foe; 標的指定's crit raised once)
  [/^js\/(ultimates|castanim_ults|skillaug|combat|vfx)\.js$|^js\/coop\/fxsync\.js$|^tests\/augnew_A_test\.js$/, ['augnew_A']], // (the new upgrades of 支援砲撃・突破・標的指定: each does what it says, the bare one does not)
  [/^js\/(abilities|weapons|skillaug|data_items)\.js$|^tests\/fan_test\.js$/, ['fan']], // (弾幕: rounds to the sides of each shot, their share, the magazine, 厚い弾幕・強装弾)
  [/^js\/(ultimates|castanim_ults|skillaug|combat|abilities|weapons|melee|enemies)\.js$|^tests\/augnew_C_test\.js$/, ['augnew_C']], // (the new upgrades of フルバースト・時止め・亡者の軍勢・巨人化・断罪: each does what it says, the bare one does not)
  [/^js\/(abilities|ultimates|skillaug|combat)\.js$|^tests\/skillaug_test\.js$/, ['skillaug']], // (a skill's upgrade never takes its own damage away)
  [/^js\/(ultimates|skillaug|castanim_ults|combat|abilities|enemies)\.js$|^tests\/augnew_B_test\.js$/, ['augnew_B']], // (組B's upgrades: 絨毯爆撃, 闇討ち, 弔いの鐘, 鬼神化, 神降ろし, オーバーチャージ - each there with it, not without)
  [/^js\/(wallaim|abilities|castanim_skills|melee|grenhold)\.js$|^js\/coop\/(fxsync|body|core)\.js$|^tests\/wallaim_test\.js$/, ['wallaim']], // (石壁 readied then set down: the preview, the turn, one of your own, the warning, no shot, no blow through a wall, co-op)
  // (how each skill is set off, held, set down or ended, every entry of the table: as before by a short press, its steps, where it was shown, put away, nothing left behind; on a phone; a guest's on the host)
  [/^js\/(skillcast\w*|castanim\w*|abilities|ultimates|skillaug|classes|combat|data_items|player|input)\.js$|^tests\/skillcast_test\.js$/, ['skillcast', 'skillcast_ult']],
  [/^js\/(skillcast|castanim_hold|mobile(hud)?|input)\.js$|^tests\/skillcast_test\.js$/, ['skillcast_phone']],
  // (every skill and ultimate cut short by the area left, by death, by what else the hands may do, and at 20 frames a second: nothing left over, nothing spent for nothing)
  [/^js\/(skillcast\w*|skillnew_\w|skillfull_\w|castanim\w*|abilities|ultimates|skillaug|wallaim|combat|player|game)\.js$|^tests\/castcut_test\.js$/, ['castcut']],
  // (the eight boons for the skills held to gather: when they are offered, what each does, the fourth step, the card)
  [/^js\/(skillcast\w*|skillnew_b|castanim_hold|abilities|ultimates|data_buffs|player|statusui)\.js$|^tests\/castboon_test\.js$/, ['castboon']],
  [/^js\/(skillcast\w*|castanim_hold|abilities|ultimates)\.js$|^js\/coop\/(core|body|client|host|fxsync)\.js$|^tests\/coop\/skillcast_test\.js$/, ['coop_skillcast']],
  [/^js\/(healmark|rooms2|areas|ui|enemies|gimmick|mobile(hud)?)\.js$|^js\/game\.js$|^css\/style\.css$|^tests\/lowhp_test\.js$/, ['lowhp']], // (low on health: the fountain, the basin, the shrine shown while they would heal you; nothing of one area left in the next; the edge mark, off a phone's buttons)
  [/^js\/(rooms2|midsave|fieldgen|levelgen|guide)\.js$|^js\/game\.js$|^tests\/basin_test\.js$/, ['basin']], // (the healing basin by a guardian's road: where it stands, its draught and price, once a road, kept by a save; no healing on the stone machine's menu)
  [/^js\/(bosses6|bossabyss|graves)\.js$|^js\/coop\/(host|client)\.js$|^tests\/coop\/joinlast_test\.js$/, ['coop_joinlast']], // (one who comes into the last guardian's fight: the floor, the sky stage and what is out as the host has them, and the rift)
  [/^js\/(bossabyss|bosses\d?c?|fieldgen|devmode|rift|runplan|multiboss|midsave)\.js$|^tests\/bossabyss_test\.js$/, ['bossabyss']], // (the deep form of the last guardian of extra: size, reach, falling floor, kill; the draw, a group of them; the other difficulties as they were)
  [/^js\/(survclock|game|ui|audio|midsave)\.js$|^css\/hud\.css$|^tests\/survive_test\.js$/, ['survive']], // (the big clock of a survival fight: shown, counting, the beat and the ticks, held with time, back from a save, the end)
  [/^js\/(survclock|game)\.js$|^js\/coop\/(host|client)\.js$|^tests\/coop\/survive_coop_test\.js$/, ['coop_survive']], // (the same on a guest's screen, by the host's clock)
  [/^js\/coop\/(core|host|client)\.js$|^tests\/coop\/ritual_down_test\.js$/, ['coop_ritual_down']], // (the ritual with the host down, its page put away, paused or frozen, and with a word of an altar or of the clear lost)
  [/^js\/game\.js$|^js\/coop\/(host|client)\.js$|^tests\/coop\/ritual_sync_test\.js$/, ['coop_ritual_sync']], // (the ritual on a guest's page against the host's: gauges, circles in use, each end told once, reinforcements, one come in or loaded again mid-rite, down in a circle, the clear; and the rite alone)
  [/^js\/(abilities|skillaug|combat|enemies)\.js$|^tests\/augnew_D_test\.js$/, ['augnew_D']], // (組D's upgrades: 矢の雨, 鉄杭, 巻き戻し - each there with it, not without)
  [/^js\/(abilities|player|combat|flask|rewind|skillaug|game)\.js$|^tests\/rewind_test\.js$/, ['rewind']], // (巻き戻し: the HP it gives back - the HP of 3 s ago, not past the max HP, not from before a fall, the flask, the level's heal)
  [/^js\/(abilities|player|rewind)\.js$|^js\/coop\/(core|fxsync)\.js$|^tests\/coop\/rewind_test\.js$/, ['coop_rewind']], // (巻き戻し in co-op: each one's own HP, seen by the other as it rewound to; not from before a fall and a rise)
  [/^js\/(classes|combat|weapons|melee|element|abilities|player|vfx|ui|statusui|midsave|tome|ultimates|audio)\.js$|^js\/game\.js$|^css\/style\.css$|^tests\/perk_test\.js$/, ['perk']], // (兵士's 追加砲撃 reads 支援砲撃's shell, 早替え the change of weapon)
  [/^js\/(tome|classes|castanim|hand|midsave|areas)\.js$|^js\/game\.js$|^tests\/tome_test\.js$/, ['tome']], // (秘伝の書: falls on floor you can stand on, holds the gates until read, put back after a resume; the hands open it) // (秘伝: offered after the guardians, every perk does what it says)
  [/^js\/(weapons|combat|classes|player|rooms2|areas|data_weapons|data_buffs|midsave|inventory)\.js$|^js\/game\.js$|^tests\/trait_test\.js$/, ['trait']], // (an arm's own effect and a part's promise where the shot lands, bolts too; what a save keeps of them; a bank's and a bet's coins as shown)
  [/^js\/(game|util|enemies|combat|multiboss)\.js$|^tests\/fault_test\.js$/, ['fault']], // (a fault in one part of a frame stops that part only)
  [/^js\/(lastblow|game|post|audio|bgm|bosses|enemies|hunt)\.js$|^tests\/lastblow_test\.js$/, ['lastblow']], // (the fall of an area's last foe: the pace, the words after it, a guardian's)
  [/^js\/(lastblow|game|enemies)\.js$|^js\/coop\/(host|client|fxsync)\.js$|^tests\/coop\/lastblow_sync_test\.js$/, ['coop_lastblow']], // (the same on every screen, whoever felled it)
  [/^js\/(mythic_stage|weapons|melee|game|codex|inventory|invui|warmup)\.js$|^tests\/mythic_stage_test\.js$/, ['mythic_stage']], // (the mythic arms' presentation: their light where they lie, the pickup, the hand, the shot, the death, the draw)
  [/^js\/(weapons|audio|ui|data_weapons)\.js$|^tests\/lowammo_test\.js$/, ['lowammo']], // (the magazine running out, heard in the shot: W.lowK, A.thin, from the counter's red on)
  [/^js\/(weapons|mythic_stage|combat|ui|data_weapons)\.js$|^tests\/heat_test\.js$/, ['heat']], // (無尽, the gun kept in check by its heat: W.HEAT, its HUD, its motion and glow)
  [/^js\/(classes|vfx|tome|combat)\.js$|^js\/coop\/(fxsync|client|host|sync|body)\.js$|^tests\/coop\/perk_test\.js$/, ['coop_perk']], // (秘伝 in co-op: each chooses their own, a late joiner is offered theirs, the pictures go across)
  [/^js\/(warmup|perfmon|inventory|areas|enemies|props|vfx|fx)\.js$|^js\/game\.js$|^tests\/warm_test\.js$/, ['warm']], // (after an area's fade nothing makes a shader on the spot; the perf monitor puts a slow frame where it belongs)
  [/^js\/(preload|warmup|skyvary|game|levelgen|fieldgen\w*|field_\w+|fboss_\w+|lobby|audio)\.js$|^index\.html$|^tests\/boot_test\.js$/, ['boot']],
  [/^js\/(world|levelgen|warmup|game|props|water|gimmick\w*|graves|strata|skyvary|fieldgen\w*|field_\w+|fboss_\w+|hand|itemanim|grenhold|hunt)\.js$|^tests\/leak_test\.js$/, ['leak']], // (the whole start, which every other test leaves out: every field, hall and room made behind the loading screen, the title as it was after it)
  [/^js\/data_(items|weapons)\.js$/, ['skill']],
  [/^js\/(data_weapons|weapons|classes|optics)\.js$|^tests\/scope_test\.js$/, ['scope']], // (the magnification while aiming is the scope's own; iron sights on the sniper rifles; the sniper class's 2x scope)
  [/^js\/(codex|runplan)\.js$|^tests\/codex_test\.js$/, ['codex']], // (the codex's field list: every field a new run can draw, no retired one)
  [/^js\/enemies\.js$|^tests\/seek_test\.js$/, ['seek']], // (foes that cannot see you do not face where you are)
  [/^js\/(meta|forge|rooms3|areas)\.js$|^tests\/roomfree_test\.js$/, ['roomfree']], // (a room's first one free: the armour workshop's re-roll, the training hall's level; a ミシック pair at the cauldron)
  [/^js\/(areas|forge|midsave|classes|rooms2|inventory|game)\.js$|^tests\/contsave_test\.js$/, ['contsave']], // (a run taken up again: nothing gained, nothing paid for lost)
  [/^js\/areas\.js$|^tests\/alch_test\.js$/, ['alch']], // (the transmutation hall: two of a rarity make one of the next)
  [/^js\/(enemies|world|fieldfoes|fieldfoes_a|fieldfoes_b|fieldfoes_c|data_enemies|fieldgen\w*|field_\w+|levelgen|terrain)\.js$|^tests\/flyer_test\.js$/, ['flyer']], // (flyers never leave the field: never into the rock, over the outer wall or a roof)
  [/^js\/(fx|vfx|pstatus|warmup|ultimates)\.js$|^tests\/reuse_test\.js$/, ['reuse']], // (what comes and goes makes no shader on the spot: shock rings, see-through hands, the great wave)
  [/^js\/(warmup|post|weapons|melee|itemanim|optics|hand|pstatus|statusui|invui|castanim\w*|abilities|ultimates|grenfx|grenhold|depth|bosses\d*|shrine|tome|skillstone)\.js$|^tests\/shader_test\.js$/, ['shader']], // (nothing the play brings up makes a shader on the spot: each gun, sight, melee weapon, item, grenade, skill, the inventory, the darkness and its lifting, the shrine, the 秘伝の書, a guardian)
  [/^js\/(enemies|world|levelgen|fieldgen\w*|field_\w+|terrain|strata|fieldfoes|fieldfoes_a|fieldfoes_b|fieldfoes_c|data_enemies)\.js$|^tests\/clear_test\.js$/, ['clear']], // (no foe moved to you, none where you cannot reach it: every field's fight clears)
  [/^js\/(melee|weapons|optics)\.js$/, ['solo_smoke', 'skill']],
  [/^js\/(combat|enemies|player|game|data_enemies|data_buffs|depth)\.js$/, ['solo_smoke', 'run']],
  [/^js\/(game|pawn)\.js$/, ['give', 'shop']], // (weapons handed over: never pushing out the ones held)
  [/^js\/(world|levelgen|fieldgen|fieldgen_t\d|field_\w+|terrain|strata|props|graves|fields)\.js$/, ['solo_smoke', 'world', 'run']], // (the new fields come up in co-op runs too)
  [/^js\/(levelgen|fieldgen|fieldgen_t\d|field_\w+|terrain|strata|props|fields|textures|skyvary|runplan)\.js$/, ['field']], // (every field builds; the per-segment draw; the sky moods)
  [/^js\/(areas|rooms2|midsave)\.js$/, ['solo_smoke', 'room', 'give']],
  [/^js\/(rooms3|areas|castanim)\.js$|^tests\/dojo_test\.js$/, ['dojo', 'room']], // (the training hall: its stele raises a skill for coins, the gates' weights and the kinds not seen for a while)
  [/^js\/(areas|inventory|invui|ui|data_items|rooms3|midsave|itemanim|icons)\.js$|^js\/game\.js$|^tests\/clean_test\.js$/, ['clean']], // (no forging of weapons left anywhere, an old save's hammer and forge levels; the stele's screen; skillUp's icon)
  [/^js\/arena2\.js$|^js\/coop\/arena2\.js$/, ['solo_smoke', 'playtest', 'arsenal']], // (防衛 and 狂宴: the beacons, the foes coming in, the clock; on a guest's screen; their gates)
  [/^js\/arsenal\.js$|^tests\/arsenal_test\.js$/, ['arsenal', 'room', 'geom_rooms']], // (the armoury: three plinths, one weapon taken, the rest go down; its gate)
  [/^js\/(game|ultimates|data_buffs|groundlook|haul|combat|midsave|areas|rift|pawn|depth|rooms2)\.js$|^tests\/leftover_test\.js$/, ['leftover']], // (what one area, one run or one sitting leaves behind for the next)
  [/^js\/(tabs|util|autoq|guide|lobby|lobby_look|lobby_stele|warmup|mobile|field_dusk|field_shaft|field_plant)\.js$|^css\/mobile\.css$|^tests\/leftfix_test\.js$/, ['leftfix']], // (one run in one tab; a settings reset; the hall let go of; out of the pits; the phone's menus)
  [/^js\/(data_buffs|data_weapons|data_items|combat|player|abilities|element|weapons|melee|midsave|game|classes|meta|pawn|inventory|fieldfoes)\.js$|^tests\/saysdoes_test\.js$/, ['saysdoes']], // (boons and gear do what their words say)
  [/^js\/(weapons|data_buffs|combat)\.js$|^tests\/projboon_test\.js$/, ['projboon']], // (the boons on a bullet, on a round that flies)
  [/^js\/(data_buffs|combat|element|player|fields|weapons|melee|classes|elec|gimmick_b)\.js$|^tests\/bufffix_test\.js$/, ['bufffix']], // (boons and statuses that meet do not undo one another)
  [/^js\/(groundlook|armorlook|itemanim|grenfx|optics|weapons|melee|data_\w+|parts|inventory|haul|combat|warmup)\.js$|^tests\/groundlook_test\.js$/, ['groundlook']], // (what lies on the ground and flies from the fallen: every item its own shape, its box true, nothing left behind)
  [/^js\/(armorlook|avatar|warmup|classes|data_armor|weapons)\.js$|^js\/coop\/(core|body|lobby)\.js$|^tests\/armorlook_test\.js$/, ['armorlook']], // (the armour worn shows: each piece on its bones, the rarity's coat, broken, the eyes clear, the others' copy, the arms in first person)
  [/^js\/(world|enemies|element|fields|skyvary|weather|fieldgen_t4)\.js$/, ['hazard']], // (the void's edge, bodies by it, the elements of the ground and the weather)
  [/^js\/(gimmick\w*|fieldgen_t\d|field_\w+|terrain|strata|midsave|world|fields)\.js$/, ['device']], // (the new fields' devices: built, reached, what they hit, saved)
  [/^js\/(field_pillars|field_frozen)\.js$|^js\/coop\/(sync|host|client)\.js$|^tests\/coop\/ground_test\.js$/, ['coop_ground']], // (the sinking pillars and the breaking ice: the host's on every screen)
  [/^js\/(gimmick\w*|strata)\.js$|^js\/coop\/(sync|host|client)\.js$/, ['coop_device']], // (the devices on two screens and for a late joiner; the chests for each player)
  [/^js\/(levelgen|fieldgen|fieldgen_t\d|field_\w+|terrain|strata|data_buffs|runplan)\.js$/, ['chest']], // (one to three chests an area in every field, by depth and difficulty)
  [/^js\/(levelgen|fieldgen|fieldgen_t\d|field_\w+|terrain|strata|props|world|fields|gimmick\w*|graves|rooms2|rooms3)\.js$|^tests\/door_test\.js$/, ['door']], // (nothing of an area's dressing stands in a gate, a door or a way you must go: every exit, the guardian's door, the chests and wares reached from the way in)
  [/^js\/gimmick\w*\.js$/, ['solo_smoke', 'field']],
  [/^js\/weather\.js$/, ['solo_smoke']],
  [/^js\/(inventory|itemphys)\.js$|^js\/coop\/sync\.js$|^tests\/coop\/groundhold_test\.js$/, ['groundhold']], // (a thing two reach for, the host's word late: one has it)
  [/^js\/(audio|melee|weapons)\.js$|^js\/coop\/(core|fxsync|vsbot)\.js$|^tests\/coop\/matesnd_test\.js$/, ['coop_matesnd']], // (a friend's gun, blade and flamethrower heard from where they stand, as many as were made; one's own as ever)
  [/^js\/(audio|sndbank)\.js$|^tests\/(soundjam_check|headless\/sound)\.js$/, ['soundjam']], // (held up, overburdened: no silence of its own making; no page)
  [/^js\/bgm\.js$|^snd\/bgm\/|^tests\/bgm_test\.js$/, ['bgm']],
  [/^js\/(audio|bgm)\.js$|^tests\/soundlive_test\.js$/, ['soundlive']], // (the sound that must not stay gone: what mends itself, and a short hold-up of the PC that turns nothing away)
  [/^js\/(water|textures|audio|fieldgen_t1|fieldgen_t3|gimmick_b)\.js$/, ['water']], // (the water: ripples, splashes, falls, the stream, their sounds)
  [/^js\/water\.js$/, ['solo_smoke']],
  [/^js\/(field_pillars|terrain|player|world)\.js$|^tests\/pillar_test\.js$/, ['pillar']],
  [/^js\/(field_foundry|field_flooded|fields|player|world)\.js$|^tests\/works_test\.js$/, ['works']], // (the foundry's machines carry you; chest-deep water slows you) // (the sea of pillars: a pillar sinks with you on it and comes back up)
  [/^js\/(fieldfoes|fieldfoes_a|fieldfoes_b|fieldfoes_c|enemies|data_enemies)\.js$/, ['foe']],
  // (the variants of the fields' own foes: which there are, their numbers, how often they come, what is looked up by a foe's id. No browser)
  [/^js\/(fieldfoes\w*|fieldbody_\w|fieldvars|data_enemies|enemies|foemoves\w*|foeskill|blame|game)\.js$/, ['ffvar']],
  [/^js\/fieldvars\.js$/, ['foe', 'foemoves', 'codex']],
  [/^js\/(foemoves\w*|fieldfoes\w*|enemies|data_enemies|blame)\.js$|^tests\/foemoves_test\.js$/, ['foemoves']],
  // (a blow stops at a wall, not at a step or a ledge: each kind's, and the pictures' table)
  [/^js\/(foemoves\w*|fieldfoes\w*|enemies|foeskill|fx|vfx|world)\.js$|^tests\/foewall_test\.js$/, ['foewall']],
  // (a blow stopped short - frozen, felled, its lantern or an arm shot off, sight of you lost - leaves no warning, no unseen blow, nothing in the air)
  [/^js\/(foemoves\w*|fieldfoes\w*|enemies|fx|multiboss|fboss_\w+|hunt|huntup|bosses[57]|duel)\.js$|^tests\/foeclean_test\.js$/, ['foeclean']],
  [/^js\/(player|weapons|data_weapons|data_buffs|data_armor|mobile(hud)?|input|fields)\.js$|^tests\/feel_test\.js$/, ['feel']], // (a slide only out of a sprint; the recoil's size, its way back, what the parts take off, the phone's share)
  [/^js\/(player|weapons|melee|abilities|ultimates|grenhold|itemanim|game|input|mobile(hud)?|element)\.js$|^js\/coop\/team\.js$|^tests\/action_test\.js$/, ['action']], // (one action of the hands at a time: the one started last goes on)
  [/^js\/(enemies|weather|world)\.js$|^tests\/rest_test\.js$/, ['rest']],
  [/^js\/(field_\w+|fieldgen\w*|terrain|props|world|strata|graves|gimmick\w*|levelgen)\.js$|^tests\/geom_audit\.js$/, ['geom']], // (what you see and what you hit agree: no floor to fall through, no wall to walk through)
  [/^js\/(field_rooms|fieldgen\w*|levelgen|props|areas|rooms2|rooms3|terrain|world)\.js$|^tests\/geom_audit\.js$/, ['geom_rooms']], // (the last foes pointed at and brought in; no weather under a roof) // (the new fields' own foes: drawn in their field, bodies, attacks)
  [/^js\/(field_rooms|forgeroom|fieldgen\w*|levelgen|props|areas|rooms2|terrain|world)\.js$|^tests\/geom_audit\.js$/, ['geom_rooms']], // (the last foes pointed at and brought in; no weather under a roof) // (the new fields' own foes: drawn in their field, bodies, attacks)
  [/^js\/(areas|field_\w+|fieldgen\w*|levelgen|strata|world|props)\.js$|^tests\/geom_audit\.js$/, ['signs']], // (the sign over every gate is in sight from the floor in front of it)
  [/^js\/(field_rooms|levelgen|props|areas)\.js$|^tests\/geom_audit\.js$/, ['shopview']],
  [/^js\/(areas|field_\w+|fieldgen\w*|levelgen|props|terrain|world)\.js$|^tests\/geom_audit\.js$/, ['minishop']], // (the mini shop after a fight is never buried in rock or a pillar) // (nothing of the merchant's hall stands between you and its wares)
  [/^js\/(field_frozen|fields|player|element|world|enemies|water|input|pstatus|post|combat)\.js$|^tests\/freeze_test\.js$/, ['freeze']], // (the frozen lake: its water under the ice, swimming and climbing out, the void deep down; the ice element on whoever stands on ice; frozen solid: only the look, mashing out, the ice on the screen)
  [/^js\/(player|water|audio|fields|field_flooded|enemies|world)\.js$/, ['swim']], // (deep water: the look under it, swimming up to its surface; a foe rising up it and out: enemies.js, and the route out of it: world.js)
  [/^js\/(player|world|terrain|field_\w+|fieldgen\w*)\.js$/, ['grapple']], // (the grapple holds on ceilings and rock, never past the place's own heights)
  [/^js\/(world|terrain|player|levelgen|field_shaft|field_rooms|field_battlefield)\.js$|^tests\/rim_test\.js$/, ['rim']], // (the rock that bounds an area: nobody gets up onto it, the hook holds on its face)
  [/^js\/(enemies|data_enemies)\.js$/, ['bat']], // (the bats' swoop: never at the air, never into a wall)
  [/^js\/runplan\.js$|^tests\/bossfield_test\.js$/, ['bossfield']],
  [/^js\/(runplan|ui)\.js$/, ['extralv']], // (the extra level picked last time is picked again; the highest cleared opens the next)
  [/^js\/(input|freeptr|ui|invui|hudextra)\.js$|^tests\/keys_ui_test\.js$/, ['keys_ui']], // (the pointer's hold come late, a tap of Alt, the key settings and the status sheet taken away, Q / E on the bag's tabs, crouch as a toggle, what a run left to show)
  [/^js\/(ui|classes|warmup|tome|invui|statusui|duel)\.js$|^css\/|^tests\/screens_test\.js$/, ['screens']], // (the screens first shown in play - Tab, boon, 秘伝, a guardian's duel - drawn unseen by the warm-ups, not opened by it, and their first showing holds no frame)
  [/^js\/(itemanim|hand|melee|castanim)\.js$|^tests\/sway_test\.js$/, ['sway']], // (the first-person hand on a melee weapon: no jitter in a sprint)
  [/^js\/(autoq|util)\.js$|^tests\/autoq_test\.js$/, ['autoq']], // (the graphics step picked for the machine on a first visit)
  [/^js\/(areas|midsave)\.js$|^js\/game\.js$|^js\/coop\/(shop|sync|core|host|client)\.js$|^tests\/coop\/minishop_test\.js$/, ['coop_minishop']], // (the mini shop in co-op: the host's wares on every screen, one of each for everyone, each one's prices and basin)
  [/^js\/coop\/shop\.js$|^tests\/coop\/stall_check\.js$/, ['coop_stall']], // (a stand of that stall asked for: held only while somebody chooses; no browser)
  [/^js\/coop\/sync\.js$|^tests\/coop\/gate_choose_check\.js$/, ['coop_gate_choose']], // (a choice still open while everyone stands in the gate; no browser)
  [/^js\/(runplan|game)\.js$/, ['fieldrot']], // (a new game passes over the fields the last one went into; a run keeps the fields it drew) // (the guardians come up from the deep work in the fields of their new tiers)
  [/^js\/bosses7\.js$/, ['boss_hp']],
  [/^js\/bosses\d?\.js$/, ['gimmick']], // (a guardian's gimmicks cleared: a share of its health)
  [/^js\/(game|midsave)\.js$|^tests\/free_test\.js$/, ['free']], // (常連客: one free offer an area, not again after a reroll or "continue", and never named when it is gone)
  [/^js\/(fx|statusui|pstatus|hudextra|ui|codex|devmode|perfmon|audio|textures|icons|icondata|armoricons|avatar|warmup|util|smoothscroll)\.js$/, ['solo_smoke']],
  [/^js\/(hpguide|data_buffs|classes|combat|player)\.js$|^css\/style\.css$|^tests\/hpguide_test\.js$/, ['hpguide']], // (the HP bar's guides: the clockwork heart's band and time, thresholds, timed heals)
  [/^js\/coop\//, ['coop', 'world', 'run']],
  [/^js\/(flask|itemanim|ui)\.js$|^js\/game\.js$|^tests\/flask_test\.js$/, ['flask']], // (the flask: its sips, the guardian's refill, no healing picked up or bought)
  [/^js\/(data_items|inventory|enemies)\.js$|^tests\/items3_test\.js$/, ['items3']],
  [/^js\/(data_items|inventory|invui|forge|parts|itemanim)\.js$|^js\/game\.js$|^tests\/toolbox_test\.js$/, ['toolbox']], // (甲冑師の工具箱: dropped on worn and bag armour, its one free re-roll, kept when left on a whole piece; 金剛砥石 as a ミシック, how often a shelf has it)
  [/^js\/(data_items|abilities|combat|vfx|grenfx)\.js$|^tests\/smoke_test\.js$/, ['smoke']], // (発煙弾: its cloud, how far it works, its can)
  [/^js\/fieldgen\.js$|^js\/coop\/sync\.js$|^tests\/coop\/halldoor_test\.js$/, ['halldoor']], // (the guardian's hall in co-op: shut on every screen until all stand before it)
  [/^js\/depth\.js$|^js\/coop\/(host|client)\.js$|^tests\/coop\/depth_mirror_test\.js$/, ['depth_mirror']], // (反射: the stance's clock, its shell and marks, on the guest too)
  [/^js\/(abilities|combat|vfx)\.js$|^js\/coop\/fxsync\.js$|^tests\/coop\/smoke_test\.js$/, ['coop_smoke']], // (発煙弾 in co-op: on both screens once, the foes lose sight on the host)
  [/^js\/(data_armor|data_buffs|combat|classes|abilities)\.js$|^tests\/defnerf_test\.js$/, ['defnerf']], // (the toughness cut of 12/4)
  [/^js\/(combat|data_weapons|skillaug|data_buffs|data_armor)\.js$|^tests\/nolife_test\.js$/, ['nolife']], // (the drain: gone from the stats, kept on what is made for it)
  [/^js\/coop\/(core|host|team)\.js$|^tests\/coop\/death_test\.js$/, ['coop_death']],
  [/^js\/(data_armor|data_weapons|inventory|invui|forge)\.js$|^tests\/enchant_band_test\.js$/, ['enchant_band']],
  [/^js\/(ui|invui|pawn|forge|shop|statusui|codex|meta|armory|hallui)\.js$|^css\/style\.css$|^tests\/noredraw_test\.js$/, ['noredraw']], // (a screen is not drawn whole again at each press)
  [/^js\/(inventory|invui)\.js$|^tests\/grid_test\.js$/, ['grid']],
  [/^js\/(abilities|world|player)\.js$|^tests\/blink_test\.js$/, ['blink']], // (blink, lunge and rewind never put the body in a wall)
  [/^js\/(shrine|skillstone)\.js$|^js\/coop\/sync\.js$|^tests\/coop\/shrine_coop_test\.js$/, ['coop_shrine']],
  [/^js\/coop\/team\.js$|^tests\/coop\/revive_check_test\.js$/, ['coop_revive']],
  [/^js\/(util|ui|meta|runclock|game|preload|devmode|hallkit)\.js$|^js\/coop\/|^tests\/reset_check\.js$/, ['reset_check']], // (what each data reset takes and leaves, against its words; a new key in the browser's storage; no browser)
  [/^js\/(areas|data_buffs)\.js$|^tests\/eventcap_check\.js$/, ['eventcap']], // (a meeting's choice lays no curse, boon or familiar past what it stacks to; no browser)
  [/^js\/coop\/(back|core|host|client|team)\.js$|^tests\/coop\/cutwait_check\.js$/, ['coop_cutwait']], // (the last one up cut off: the run held for it, given up, taken up again; no browser)
  [/^js\/coop\/back\.js$|^tests\/coop\/cutwait_test\.js$/, ['coop_cutwait2']], // (the same in a real shared run of two pages)
  [/^js\/coop\/team\.js$|^tests\/coop\/revive_trio_check\.js$/, ['coop_revive3c']], // (two at the same fallen one, two fallen side by side: the bar; no browser)
  [/^js\/coop\/(team|body)\.js$|^tests\/coop\/revive_trio_test\.js$/, ['coop_revive3']], // (three in the run: the third hears a revive from where the one down lies; the one kneeling drawn with its hands on the chest)
  [/^(index|coop)\.html$|^css\//, ['mobile']],
  [/^js\/coop\/(host|client|sync)\.js$|^js\/(game|enemies|inventory)\.js$|^tests\/coop\/ritual_test\.js$/, ['coop_ritual']], // (the guest's ritual: its gauge, centre ring and clear; the foes' bars on the guest; no body on the guest the host has none of)
  [/^js\/coop\/(host|client|fxsync)\.js$|^js\/(combat|element|depth)\.js$|^tests\/coop\/foekind_test\.js$/, ['coop_foekind']], // (what a foe is born with counts for a guest's blows, a guest's kill, time slowed on every page)
  [/^js\/coop\/(event|sync|back)\.js$|^js\/(areas|levelgen)\.js$|^tests\/coop\/event_share_test\.js$/, ['coop_folk']], // (an encounter's people shared out: one talk at a time, two deals each, whose a chest is, a cut line)
  [/^js\/coop\/(host|client|sync)\.js$|^js\/(areas|rooms2|game)\.js$|^tests\/coop\/event_test\.js$/, ['coop_event']], // (an event chosen by the guest: the ambush's foes round the guest and its chest on both sides; the map's chest on both sides)
  [/^js\/(meta|player|classes|runplan)\.js$|^css\/meta\.css$|^tests\/meta_test\.js$/, ['meta']], // (功績: the award once a run and its table, the old save's gift, buying and refunding, the caps, the kit it makes, the third 秘伝 card, the free reroll, the screens)
  [/^js\/(nums|runplan|data_weapons|weapons|melee|enemies|bosses|abilities|inventory|pawn|midsave)\.js$|^js\/game\.js$|^tests\/nums_test\.js$/, ['nums']], // (the number curves: rarity steps, no forge levels and an old save's dropped, skill x1.15 a level, foes by level, the extra levels, damage ^0.5)
  [/^js\/(meta|player|classes|runplan|forge)\.js$|^css\/meta\.css$|^tests\/meta_test\.js$/, ['meta']], // (功績: the award once a run and its table, the old save's gift, buying and refunding, the caps, the kit it makes, the third 秘伝 card, the free reroll, the screens)
  [/^js\/coop\/net\.js$|^tests\/coop\/net_split_test\.js$/, ['net_split']], // (a word too long for the real line goes in pieces; plain node, no browser)
  [/^js\/coop\/(core|lobby|net)\.js$|^coop\.html$|^tests\/coop\/lobby_test\.js$/, ['lobby']], // (the lobby: two in a room, classes and ready seen by the other, the host's settings, the start, coming in late, leaving)
  [/^js\/coop\/(core|lobby|net|hall|friends)\.js$|^coop\.html$|^tests\/coop\/lobby_test\.js$/, ['lobby']], // (the room in the hall of descent: alone in it solo's, names changed at the bell, the host's difficulty, the lift's count, everyone down, coming in late by the lift, back after all down, the host leaving)
  // (friends: the code kept, a request and its answer, seen in the list, into a friend's hall or run in one press, the three rules of the door, a call, another build turned away; the ways in by address)
  [/^js\/coop\/(core|net|hall|friends|lobby)\.js$|^(index|coop)\.html$|^tests\/coop\/(friends|entry|comein|invite_door)_test\.js$/, ['friends', 'entry', 'comein', 'invite_door']],
  [/^js\/coop\/(host|client|sync|fxsync)\.js$|^tests\/coop\/hits_test\.js$/, ['hits']],
  [/^js\/fboss_\w+\.js$|^js\/coop\/(host|client|fxsync)\.js$|^tests\/coop\/(fbsync|fboss_hits)_test\.js$/, ['fbsync', 'fboss_hits']],
  [/^js\/(hunt|huntup|bosses4|bosses5\w?|bosses7)\.js$|^js\/coop\/(host|client)\.js$|^tests\/coop\/hunt_hits_test\.js$/, ['hunt_hits']],
  [/^js\/(fboss_\w+|huntup|bosses|bosses4|bosses5|bosses7)\.js$|^js\/coop\/host\.js$|^tests\/coop\/(boss_through_test|bossdrill)\.js$/, ['boss_through']], // (a guardian's swing or rush through everyone in its way: Boss.each)
  [/^js\/(fboss_\w+|huntup|bosses\d?)\.js$|^js\/coop\/(host|client)\.js$|^tests\/coop\/(boss_mark_test|bossdrill)\.js$/, ['boss_mark']], // (its slams, shocks and marks take everyone in them: Boss.area)
  [/^js\/(enemies|fieldfoes(_[ab])?)\.js$|^js\/coop\/(host|client)\.js$|^tests\/coop\/foe_area_test\.js$/, ['foe_area']], // (a foe's slam, sweep, rush or breath takes everyone in it: E.all)
  [/^js\/(enemies|fieldfoes(_[ab])?|foemoves(_a)?|foeskill)\.js$|^js\/coop\/(host|client|fxsync)\.js$|^tests\/coop\/foe_show_test\.js$/, ['foe_show']], // (and what it shows as it strikes is on a guest's page too: MV.seen, MV.C)
  [/^js\/(hunt|huntup|bosses4|bosses5\w?|bosses7)\.js$|^tests\/hunt_logic_test\.js$/, ['hunt_logic']],
  // (how high the blows go: the judge and its plinths, leaps under low roofs, the great foes and one on a floor over theirs)
  [/^js\/(huntup|hunt|fboss_sanctum|world|enemies|bosses)\.js$|^tests\/reach_test\.js$/, ['reach']],
  // (a body and what it stands in: low roofs, fences, a climb cut short by a blink; the routes and the steering; the foundry's stairs and carriages; no foe in a hole)
  [/^js\/(world|player|abilities|ultimates|field_foundry)\.js$|^tests\/footing_test\.js$/, ['footing']],
  [/^js\/(world|enemies|fields\w*)\.js$|^tests\/foewalk_test\.js$/, ['foewalk']], // (a foe on foot gets out of the narrow places the routes' grid says little of)
  // (the twelve guardians that strike along the floor you stand on: each move from the hall's floor, from cover, from the highest ledge, stood through and jumped)
  [/^js\/(field_snowpeak|world|fieldgen|player|skillcast_b)\.js$|^tests\/snowpeak_check\.js$/, ['snowpeak']], // (the blizzard peak seed by seed: on foot everywhere, runs over its edges, the bridges, the gates, its wind; node only)
  [/^js\/(field_jukai|world|fieldgen|station)\.js$|^tests\/jukai_check\.js$/, ['jukai']], // (the wood in the mist seed by seed: on foot everywhere, runs at every trunk, the boughs, the gates; node only)
  [/^js\/(field_shroom|world|fieldgen|player)\.js$|^tests\/shroom_check\.js$/, ['shroom']], // (the glowing wood seed by seed: on foot everywhere, every cap throws one up, runs, the gates; node only)
  [/^js\/field_snowpeak\.js$|^tests\/coop\/snowpeak_sync_test\.js$/, ['coop_snowpeak']], // (the same mountain and the same wind on two pages, and in a game taken up again)
  [/^js\/(bosses|fboss_(backroom|battlefield|castle|catacombs|dusk|foundry|frozen|gate|grave|hamlet|mine|plant|shaft|snowpeak|shroom|jukai))\.js$|^tests\/boss_height_test\.js$/, ['boss_height']],
  [/^js\/(fieldgen\w*|field_\w+|world)\.js$|^tests\/bossgate_test\.js$/, ['bossgate']],
  // (the host gone in a run: a guest goes on alone from the area's entrance, its kit kept)
  [/^js\/coop\/(back|core|hall|host|client|net)\.js$|^js\/(game|midsave|meta|lobby_stele)\.js$|^tests\/coop\/resume_test\.js$/, ['coop_resume']],
  // (a team-mate's equipment seen from the hall's list and the pause menu, the one asked answering; the runs gone down with each friend, counted once a run)
  [/^js\/coop\/(inspect|friendrec|friends|core|hall)\.js$|^js\/(statusui|forge|data_armor|data_weapons|classes)\.js$|^index\.html$|^tests\/coop\/inspect_test\.js$/, ['inspect']],
  // (the hall of descent shared: two in it see each other and each other's class, the host's difficulty reaches the guest, both aboard go down into the same run, back to the same hall after it)
  [/^js\/coop\/(core|lobby|net|hall|body|sync|fxsync|team|client|host)\.js$|^js\/lobby\.js$|^coop\.html$|^tests\/coop\/descent_lobby_test\.js$/, ['descent']],
  // (the ping and the chat alone: in the hall, a run, the training and on a phone; and the ping between two, as before)
  [/^js\/coop\/(team|core)\.js$|^js\/(input|guide|mobile(hud)?)\.js$|^tests\/coop\/(alone|ping)_test\.js$/, ['alone', 'ping']],
  [/^js\/lobby\.js$/, ['hall', 'class', 'scope']], // (the class test and the scope test start their runs at the hall's bench and lift)
  [/^js\/(game|ui|guide|classes|codex|combat|abilities|bgm|util)\.js$|^index\.html$|^tests\/lobby_solo_test\.js$/, ['hall']], // (the hall of descent alone: the title in it, its stations, the bench, its rules, the firing range, the lift, back after a death, the guide's board, the hooks a shared game takes over)
  // (what you carry in the hall of descent and the run it leads to: the merit kit dealt there, the once-a-run gifts in the run only, what was under way left behind, the skills' slots and the guns' keys kept for each class, nothing thrown away there - a phone too)
  [/^js\/(lobby|invui|meta|player|game|skillaug|mobile(hud)?)\.js$|^tests\/lobby_inv_audit_test\.js$/, ['hall_inv']],
  // (the hall's kit goes down as it was seen: its armour's enchantments, the layout; kept through a re-entry, a class change, a reload; dealt anew back from a run or for a row bought anew; counts filled; co-op: the guest's, back into the same run with the run's things)
  [/^js\/(hallkit|lobby|meta|game|inventory|player|classes)\.js$|^tests\/hall_kit_test\.js$/, ['hall_kit']],
  [/^js\/(util|codex|mobile|armory)\.js$|^tests\/hallfix_test\.js$/, ['hallfix']], // (the resets, a save that cannot be read or written, the records' names, the codex's box, a phone turned upright)
  [/^js\/(hallkit|lobby|meta|game)\.js$|^js\/coop\/(host|client|core|hall)\.js$|^tests\/coop\/hall_kit_test\.js$/, ['coop_hall_kit']],
  [/^js\/hallkit\.js$/, ['hall_inv', 'coop_hall_inv', 'hall', 'meta']],
  [/^js\/(armory|lobby|lobby_look|hallui|hallkit|codex|classes|player|game)\.js$|^index\.html$|^tests\/armory_test\.js$/, ['armory']], // (the rack in the range: what the codex holds worn in the hall only, kept, nothing of it down the lift)
  [/^js\/(lobby_look|props|gfx|textures|warmup|weapons)\.js$|^tests\/lobby_look_test\.js$/, ['lobby_look']], // (the walkable lobby's look: every station, the targets rock and come back, the lever's handle, the banners, the preview renders)
  // (the calls' wheel: the ping's key held, a call picked by the mouse, sent; a short press still the ping)
  [/^js\/coop\/(callwheel|team|core)\.js$|^js\/(input|ui|player|abilities|freeptr)\.js$|^index\.html$|^tests\/coop\/callwheel_test\.js$/, ['callwheel']],
  // (the hall's row of menus: shown only walking the hall, Alt+1..9 open each screen, Alt lets the pointer out and back, Alt no action's key, a phone's buttons clear of the rest)
  [/^js\/(lobby_bar|freeptr|game|lobby|input|mobile(hud)?|ui|invui|codex|meta)\.js$|^js\/coop\/(friends|team|hall|callwheel|inspect)\.js$|^index\.html$|^tests\/lobby_bar_test\.js$/, ['lobby_bar']], // (the walkable lobby's look: every station, the targets rock and come back, the lever's handle, the banners, the preview renders)
  [/^js\/(lobby_stele|lobby|runplan|ui|hallui|lobby_bar|freeptr)\.js$|^js\/coop\/hall\.js$|^index\.html$|^tests\/lobby_stele_test\.js$/, ['lobby_stele', 'extralv']], // (the difficulty stele: its card, its screen, the sign and the stone, the extra's levels, the records, a guest, a phone)
  // (co-op as a whole: the host's and a guest's numbers side by side through a run - world, foes, coins, rerolls, coming back in, the awards; what each carries from the hall into a shared run)
  [/^js\/coop\//, ['sync_audit', 'coop_hall_inv']],
  [/^js\/(meta|forge|lobby|invui|player|game)\.js$|^tests\/coop\/hall_inv_audit_test\.js$/, ['coop_hall_inv']],
  [/^js\/(hudlay|hudextra|mobile(hud)?)\.js$|^css\/hud\.css$|^tests\/hud_layout_test\.js$/, ['hud_layout']],
  [/^js\/(fboss_\w+|multiboss|bosses|runplan)\.js$|^tests\/fboss_test\.js$/, ['fboss']],
  [/^js\/(lobby|hallui|game|input|ui)\.js$|^tests\/(titleflow|quit)_test\.js$/, ['titleflow', 'quit']],
  [/^js\/(prologue|prologue_map|tutprompt)\.js$|^css\/nui_(prologue|prompt)\.css$|^tests\/prologue_(test|bot)\.js$/, ['prologue']], // (the first minutes of a new save, from the lift to the hall)
  [/^js\/(ui|invui|input|freeptr)\.js$|^tests\/ui_hit_test\.js$/, ['ui_hit']],
  [/^js\/(hunt|huntup)\.js$|^tests\/(hunt_boss|coop\/hunt_sync)_test\.js$/, ['hunt_boss', 'coop_hunt']],
  [/^js\/(coop\/)?arena2\.js$|^tests\/(feast_end|coop\/arena_(sync|more))_test\.js$/, ['feast_end', 'coop_arena', 'coop_arena_more']],
  [/^js\/(world|fieldgen\w*|field_(battlefield|mine|shaft))\.js$|^tests\/slope_test\.js$/, ['slope']],
  [/^js\/(levelgen|forgeroom)\.js$|^tests\/workshop_test\.js$/, ['workshop']],
  [/^js\/(thunderfist|melee)\.js$|^tests\/thunderfist_test\.js$/, ['thunderfist']],
  [/^js\/(element|data_weapons)\.js$|^tests\/corebuff_test\.js$/, ['corebuff']],
  [/^js\/(preload|gfx|warmup)\.js$|^index\.html$|^tests\/(ctxloss|glctx)_test\.js$/, ['ctxloss', 'glctx']],
  [/^js\/(game|enemies|coop\/(host|client))\.js$|^tests\/coop\/wave_test\.js$/, ['coop_wave']],
  [/^js\/coop\/(host|client|team)\.js$|^tests\/coop\/(dmgstat|scale|sync_def)_test\.js$/, ['coop_dmgstat', 'coop_scale', 'coop_sync_def']],
  [/^js\/(haul|coop\/(sync|core))\.js$|^tests\/coop\/drop_test\.js$/, ['coop_drop']],
  [/^js\/coop\/(back|core|net|body|hall)\.js$|^tests\/coop\/(downback|rejoin|robust|marks|solojoin|trio)_test\.js$/, ['coop_downback', 'coop_rejoin', 'coop_chestback', 'coop_robust', 'coop_marks', 'coop_solojoin', 'coop_trio']],
  [/^js\/(duel|coop\/duel)\.js$|^tests\/coop\/duel_trio_test\.js$/, ['coop_duel_trio']],
  [/^js\/(mobile(hud)?|coop\/(team|core))\.js$|^tests\/coop\/mobile_down_test\.js$/, ['coop_mobile_down']],
  [/^js\/coop\/(client|host|core|sync|friends|inspect)\.js$|^js\/(areas|forge|midsave)\.js$|^tests\/coop\/coopread2_test\.js$/, ['coopread2']], // (a guest's line cut on a choice paid for, at a drop, down, at a lantern)
  [/^js\/coop\/cover\.js$|^tests\/coop\/covershape_check\.js$/, ['covershape']], // (the cover of the fights between players: what is seen against the boxes that stop shots and bodies, every field and kind; a minute, no browser)
  [/^js\/coop\/(core|hall|back|friends|friendrec)\.js$|^tests\/coop\/coopread3_check\.js$/, ['coopread3c']], // (three in a room: the host's line gone at the door, everyone down with the host at the result; runs counted with a friend, two tabs; no browser)
  [/^js\/coop\/(core|hall|friendrec)\.js$|^tests\/coop\/coopread3_test\.js$/, ['coopread3']], // (the same in three real pages)
  [/^tests\/coop\/extra_test\.js$/, ['coop_extra']], [/^tests\/coop\/long_test\.js$/, ['coop_long']],
];
const want = new Set(), why = {};
const add = (t, f) => { want.add(t); (why[t] = why[t] || []).push(f); };
let gameCode = false, bossIds = new Set();
const ALL_BOSSES = (fs.readFileSync(path.join(ROOT, 'tests/coop/boss_sweep.js'), 'utf8').match(/const ALL = '([^']+)'/) || [, ''])[1].split(/\s+/).filter(Boolean);
for (const f of files) {
  if (/^js\//.test(f) || /\.(html|css)$/.test(f)) gameCode = true;
  for (const [re, ts] of MAP) if (re.test(f)) for (const t of ts) add(t, f);
  if (/^js\/bosses\w*\.js$/.test(f) && fs.existsSync(path.join(ROOT, f))) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const id of ALL_BOSSES) if (new RegExp(`['"]${id}['"]`).test(src)) bossIds.add(id);
    add('bossobj', f);
  }
  // a test that was changed runs itself (the helpers: the gate)
  const own = Object.entries(T).find(([, v]) => v[0] === f);
  if (own) add(own[0], f);
  else if (/^tests\//.test(f) && !/data_check|check\.js$/.test(f)) add('solo_gate', f);
}
// the guardian sweep itself changed: a few guardians of different kinds (all of them with --all)
if (files.includes('tests/coop/boss_sweep.js')) for (const id of ['colossus', 'twins', 'heart', 'sovereign']) bossIds.add(id);
// the aim trial is long (it times eight clears): only when the game code (js/) changed says so
if (/^[+-].*(試練|trial|TRIAL)/m.test(diffText)) add('trial', 'diff mentions the trial');
if (gameCode) add('solo_gate', 'game code');
let order = (ALL ? Object.keys(T) : Object.keys(T).filter((t) => want.has(t))).filter((t) => !SKIP.includes(t));
if (ALL) bossIds = new Set(ALL_BOSSES);
// the gate first (it also checks the syntax of every script), the long ones last
const LAST = ['trial', 'run_solo', 'run', 'coop_unstuck', 'noway', 'runcut', 'sync_audit', 'coop_extra', 'coop_long'];
order = order.filter((t) => t === 'solo_gate').concat(order.filter((t) => t !== 'solo_gate' && !LAST.includes(t)), order.filter((t) => LAST.includes(t)));

console.log(`changed: ${files.length ? files.join(' ') : '(nothing)'}`);
console.log(`tests:   data_check${order.length ? ' ' + order.join(' ') : ''}${bossIds.size ? ` boss_sweep(${bossIds.size === ALL_BOSSES.length ? 'all' : [...bossIds].join(' ')})` : ''}`);
if (!ALL) for (const t of order) console.log(`  ${t.padEnd(10)} <- ${[...new Set(why[t])].slice(0, 3).join(', ')}`);
if (DRY) process.exit(0);

// ---- run them, one at a time ----
const results = [];
const run = (name, file, a) => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [file, ...a], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  const out = (r.stdout || '') + (r.stderr || ''), secs = Math.round((Date.now() - t0) / 1000);
  const ok = r.status === 0 && !/^FAIL|FAILED/m.test(out);
  results.push({ name, ok, secs });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(12)} ${String(secs).padStart(4)}s`);
  if (!ok) console.log(out.split('\n').filter((l) => /FAIL|Error|error|STUCK|DIFFERS/.test(l)).slice(0, 8).map((l) => '       ' + l.slice(0, 200)).join('\n'));
  return ok;
};
const T0 = Date.now();
// syntax of every script (fast, and nothing else is worth running when one does not parse)
const bad = [];
for (const dir of ['js', 'js/coop', 'tests', 'tests/coop']) for (const f of fs.readdirSync(path.join(ROOT, dir))) if (f.endsWith('.js')) { try { execFileSync(process.execPath, ['--check', path.join(ROOT, dir, f)], { stdio: 'pipe' }); } catch (e) { bad.push(`${dir}/${f}`); } }
console.log(`${bad.length ? 'FAIL' : 'ok  '} syntax       ${bad.join(' ')}`);
if (bad.length) { console.log('\nCHECK FAILED (syntax)'); process.exit(1); }
if (!run('data_check', 'tests/data_check.js', [])) { console.log('\nCHECK FAILED (data)'); process.exit(1); }
for (const t of order) run(t, T[t][0], T[t].slice(1));
if (bossIds.size) run('boss_sweep', 'tests/coop/boss_sweep.js', ['14', ...(bossIds.size === ALL_BOSSES.length ? [] : [...bossIds])]);
const failed = results.filter((r) => !r.ok);
console.log(`\n${Math.round((Date.now() - T0) / 1000)}s in all`);
console.log(failed.length ? `CHECK FAILED (${failed.map((r) => r.name).join(' ')})` : 'CHECK PASSED');
process.exit(failed.length ? 1 : 0);
