'use strict';
// ---------------------------------------------------------------------------------------------------------------------------
// Icons. Emoji were a stand-in; here every icon is a vector silhouette with a soft metallic gradient and a dark outline.
//  * EMO: emoji -> silhouette (game-icons.net, CC BY 3.0, see README). Any emoji in this table that reaches the page is swapped
//    for its drawing automatically (a MutationObserver over the document), so the many texts that use emoji need no change.
//  * Entity icons (attachments, guns, melee weapons, armour) are specific drawings, carried in text as private-use characters
//    (G.Icons.ch(key)) that the same observer swaps in. Attachments are drawn here by hand (side views of the actual parts).
//  * Canvas text (3D labels, shop sprites) draws the same shapes through Path2D: G.Icons.fillText / drawIcon.
// Emoji not in the table (plain text symbols: arrows, marks) are left as they are on purpose.
// ---------------------------------------------------------------------------------------------------------------------------
(function () {
  const IC = (G.Icons = {});
  const PATHS = G.ICON_PATHS || {};
  // (plain arrows, drawn here: a barbed head on a shaft)
  PATHS['arrow-s'] = 'M198 48h116v206h110L256 464 88 254h110z'; PATHS['arrow-n'] = 'M198 464h116V258h110L256 48 88 258h110z';
  // (the wave of a blow or a bell going out: three crescents)
  PATHS['wave-out'] = 'M110 176A90 90 0 0 1 110 336A130 130 0 0 0 110 176zM190 112A160 160 0 0 1 190 400A210 210 0 0 0 190 112zM290 48A230 230 0 0 1 290 464A290 290 0 0 0 290 48z';
  // (three rounds one after another, each with its streak: 連続射撃)
  PATHS['rounds-s'] = [[150, 60], [60, 204], [150, 348]].map(([x, y]) => `M${x + 90} ${y}h130q82 14 108 52q-26 38-108 52h-130zM${x + 14} ${y + 8}h50v32h-50zM${x - 22} ${y + 62}h86v32h-86z`).join('');
  PATHS['arrow-e'] = 'M48 198v116h206v110l210-168L254 88v110z'; PATHS['arrow-w'] = 'M464 198v116H258v110L48 256 258 88v110z';
  // (the skills with no drawing of their own there: レールガン's two rails and the slug between them, 投網's net thrown open)
  PATHS['railgun-s'] = 'M209.5 234.9L379.7 101.9L408.8 97L418.6 109.6L227.9 258.6zM252.6 290.1L443.3 141.1L453.1 153.7L441.2 180.7L271 313.7zM124.8 285.8L125 273L142.3 259.4L154.8 262.4L231.1 360.1L231 372.9L213.6 386.5L201.2 383.5zM165.8 253.8L166 241L183.3 227.4L195.8 230.4L272.1 328.1L272 340.9L254.6 354.4L242.2 351.5zM206.8 221.8L206.9 209L224.3 195.4L236.7 198.4L313.1 296.1L312.9 308.9L295.6 322.4L283.1 319.5zM48.4 363.3L122.4 305.4L181.5 381.1L159.5 398.3L190.7 480.5L150.2 496.9L123.2 426.7L107.5 439zM135.8 335.6L254 243.2L273.7 268.5L155.5 360.8zM305.6 211.8L368.7 162.6L401 148.7L379.7 176.7L316.7 226z';
  PATHS['castnet-s'] = 'M247.8 40.3L218 105.9L234.4 113.4L264.2 47.7zM218.8 104.6L182.5 158.1L197.4 168.2L233.7 114.7zM183.1 157.3L140.3 207L153.9 218.7L196.7 169zM140.9 206.4L91.6 253.8L104 266.7L153.4 219.3zM92.1 253.3L36.3 299L47.7 313L103.5 267.2zM247.1 42.4L232.2 126.9L250 130L264.9 45.6zM232.4 126.2L214.3 195L231.7 199.6L249.8 130.8zM214.4 194.4L193 258.4L210.1 264.1L231.5 200.2zM193.2 257.9L168.6 318.9L185.2 325.6L209.9 264.6zM168.8 318.4L140.9 377.3L157.1 385L185 326.1zM247 44L247 133.7L265 133.7L265 44zM247 133.7L247 206.8L265 206.8L265 133.7zM247 206.8L247 274.7L265 274.7L265 206.8zM247 274.7L247 339.5L265 339.5L265 274.7zM247 339.5L247 402L265 402L265 339.5zM247.1 45.6L262 130L279.8 126.9L264.9 42.4zM262.2 130.8L280.3 199.6L297.7 195L279.6 126.2zM280.5 200.2L301.9 264.1L319 258.4L297.6 194.4zM302.1 264.6L326.8 325.6L343.4 318.9L318.8 257.9zM327 326.1L354.9 385L371.1 377.3L343.2 318.4zM247.8 47.7L277.6 113.4L294 105.9L264.2 40.3zM278.3 114.7L314.6 168.2L329.5 158.1L293.2 104.6zM315.3 169L358.1 218.7L371.7 207L328.9 157.3zM358.6 219.3L408 266.7L420.4 253.8L371.1 206.4zM408.5 267.2L464.3 313L475.7 299L419.9 253.3zM172.4 180.9L191.4 208.8L206.3 198.7L187.3 170.8zM194.7 211.7L213.8 221.6L222.1 205.7L203 195.8zM212.5 220.8L231.6 235.1L242.4 220.7L223.3 206.4zM238.7 236.7L257.7 233L254.3 215.3L235.2 219.1zM254.3 233L273.3 236.7L276.8 219.1L257.7 215.3zM280.4 235.1L299.5 220.8L288.7 206.4L269.6 220.7zM298.2 221.6L317.3 211.7L309 195.8L289.9 205.7zM320.6 208.8L339.6 180.9L324.7 170.8L305.7 198.7zM111.3 247.2L145.7 289.9L159.7 278.6L125.3 235.9zM149.4 292.6L183.8 306.5L190.5 289.8L156.1 275.9zM182.3 305.7L216.7 328L226.5 312.9L192 290.6zM223.3 329.3L257.7 322.7L254.3 305L219.9 311.6zM254.3 322.7L288.7 329.3L292.1 311.6L257.7 305zM295.3 328L329.7 305.7L320 290.6L285.5 312.9zM328.2 306.5L362.6 292.6L355.9 275.9L321.5 289.8zM366.3 289.9L400.7 247.2L386.7 235.9L352.3 278.6zM35.4 312.1L88.9 369.7L102.1 357.4L48.6 299.9zM92.7 372.1L146.2 389.7L151.8 372.6L98.3 355zM144.5 388.9L198 419.4L207 403.7L153.5 373.3zM204.1 420.4L257.6 410.9L254.4 393.1L200.9 402.7zM254.4 410.9L307.9 420.4L311.1 402.7L257.6 393.1zM314 419.4L367.5 388.9L358.5 373.3L305 403.7zM365.8 389.7L419.3 372.1L413.7 355L360.2 372.6zM423.1 369.7L476.6 312.1L463.4 299.9L409.9 357.4zM16 330a26 26 0 1 0 52 0a26 26 0 1 0 -52 0zM123 405.1a26 26 0 1 0 52 0a26 26 0 1 0 -52 0zM230 426a26 26 0 1 0 52 0a26 26 0 1 0 -52 0zM337 405.1a26 26 0 1 0 52 0a26 26 0 1 0 -52 0zM444 330a26 26 0 1 0 52 0a26 26 0 1 0 -52 0zM237 40a19 19 0 1 0 38 0a19 19 0 1 0 -38 0z';
  PATHS['lion-s'] = 'M272.6 25.9L289.9 80.8L356.7 47.8L353 105.3L427.3 98.7L403.1 150.9L474.7 171.6L433.3 211.6L492.6 256.7L439.5 279L478.6 345L421 346.6L434.4 422.2L380.2 402.3L366.2 477.7L322.6 439L283.1 504.2L256 451.8L196.3 497.9L189.4 439L117.6 459.8L131.8 402.3L57.6 394.9L91 346.6L24.4 310.7L72.5 279L22.4 223.7L78.7 211.6L52 141.9L108.9 150.9L109.2 76.4L159 105.3L186.1 35.9L222.1 80.8zM222 108L198 90L148 98L122 148L138 184L122 222L138 280L166 316L170 360L200 410L256 428L312 410L342 360L346 316L374 280L390 222L374 184L390 148L364 98L314 90L290 108L256 112zM256 132L296 128L318 112L352 118L366 150L352 182L366 222L352 270L326 306L322 352L300 392L256 408L212 392L190 352L186 306L160 270L146 222L160 182L146 150L160 118L194 112L216 128zM300 240L326 228L330 204L282 226zM262 354L296 364L304 352L264 338zM230 226L182 204L186 228L212 240zM248 338L208 352L216 364L250 354zM236 314L250 324L250 352L262 352L262 324L276 314L290 286L222 286z';
  // (a gunsmith's can: its body, its shoulder, the long spout bent over, a drop; and a turnscrew)
  PATHS['oilcan-s'] = 'M112 246H308V432Q308 464 276 464H144Q112 464 112 432zM124 228L176 158H244L296 228zM186 142L196 84Q200 62 222 60L404 40L408 66L236 88Q224 90 222 100L230 142zM410 92Q440 140 410 152Q380 140 410 92z';
  PATHS['turnscrew-s'] = 'M184 252L260 328L146 442Q108 474 73 439Q38 404 70 366zM224 262L384 102L396 58L414 40L472 98L454 116L410 128L250 288z';
  // (a pine; a bowl of seats; a tower crane with its load; a creature of squares)
  PATHS['pine-s'] = 'M256 24L352 156H312L392 276H344L440 412H288V488H224V412H72L168 276H120L200 156H160z';
  PATHS['stadium-s'] = 'M256 104C384 104 472 156 472 224V328C472 396 384 440 256 440S40 396 40 328V224C40 156 128 104 256 104zM256 144C160 144 92 180 92 224S160 300 256 300S420 268 420 224S352 144 256 144zM100 338V384L136 400V356zM188 366V414L228 420V372zM284 372V420L324 414V366zM376 356V400L412 384V338zM256 184C300 184 340 200 340 224S300 260 256 260S172 248 172 224S212 184 256 184z';
  PATHS['crane-s'] = 'M136 40H184V104H472V148H400V236H440V316H328V236H368V148H184V432H240V476H80V432H136V148H40V216H24V104H136z';
  PATHS['invader-s'] = 'M116 96h40v40h-40zM356 96h40v40h-40zM156 136h40v40h-40zM316 136h40v40h-40zM116 176h280v40h-280zM76 216h80v40h-80zM196 216h120v40h-120zM356 216h80v40h-80zM36 256h440v40h-440zM36 296h40v40h-40zM116 296h280v40h-280zM436 296h40v40h-40zM36 336h40v40h-40zM116 336h40v40h-40zM356 336h40v40h-40zM436 336h40v40h-40zM156 376h80v40h-80zM276 376h80v40h-80z';
  // (a shopping bag, its two handles)
  PATHS['shopbag-s'] = 'M96 172H416L444 440Q446 472 414 472H98Q66 472 68 440zM170 236A18 18 0 1 0 170 200A18 18 0 1 0 170 236zM342 236A18 18 0 1 0 342 200A18 18 0 1 0 342 236zM158 156V138A98 98 0 0 1 354 138V156H322V138A66 66 0 0 0 190 138V156z';
  const EMO = {
    '🛍': ['shopbag-s', '#ff9ab4'], '🌃': ['night-sky', '#ff8ad0'], '🌲': ['pine-s', '#7ab08a'], '🏟': ['stadium-s', '#d8a878'], '🏗': ['crane-s', '#e8b04a'], '👾': ['invader-s', '#b88aff'],
    '🛡': ['round-shield', '#9fbad6'],
    '🎯': ['bullseye', '#ff5a4a'],
    '🔥': ['flame', '#ff8436'],
    '⚠': ['hazard-sign', '#ffb02e'],
    '⚡': ['power-lightning', '#ffe14a'],
    '🩸': ['drop', '#e8404a'],
    '👑': ['jewel-crown', '#f1c862'],
    '💥': ['bright-explosion', '#ff9a3a'],
    '⚔': ['crossed-swords', '#c9d2dc'],
    '💚': ['heart-plus', '#72d46a'],
    '☠': ['skull-crossed-bones', '#cfe6a0'],
    '💫': ['star-swirl', '#ffe36a'],
    '💀': ['death-skull', '#ebdfc4'],
    '❄': ['snowflake-2', '#8fd8ff'],
    '🔁': ['cycle', '#8fd0ff'],
    '🔨': ['flat-hammer', '#d0a878'],
    '🗡': ['plain-dagger', '#c9d2dc'],
    '✨': ['sparkles', '#ffe9a0'],
    '💰': ['cash', '#f1c862'],
    '🌀': ['vortex', '#8fb0ff'],
    '♻': ['reload-gun-barrel', '#b8e070'],
    '🔫': ['pistol-gun', '#c9d2dc'],
    '🎳': ['rounds-s', '#9cc8f0'],
    '💣': ['unlit-bomb', '#9aa4b0'],
    '⚒': ['anvil-impact', '#e89050'],
    '⏳': ['hourglass', '#e8c890'],
    '👻': ['ghost', '#d8e8ff'],
    '🎲': ['rolling-dices', '#eef2f6'],
    '🔮': ['crystal-ball', '#c08cff'],
    '🪔': ['magic-lamp', '#ffb050'],
    '📦': ['locked-chest', '#c08a50'],
    '⚖': ['scales', '#e8c890'],
    '🎒': ['backpack', '#c08a50'],
    '🏃': ['run', '#8fe0a0'],
    '❤': ['glass-heart', '#ff4a5a'],
    '🗺': ['treasure-map', '#e8d4a0'],
    '🧪': ['round-bottom-flask', '#8fe04a'],
    '🌟': ['flower-star', '#ffd84a'],
    '📘': ['book-cover', '#64aaff'],
    '👁': ['eyeball', '#c8a0ff'],
    '👟': ['running-shoe', '#8fd0ff'],
    '🗿': ['moai', '#b8b0a0'],
    '⚙': ['gears', '#b8c0c8'],
    '🎁': ['present', '#ff7aa0'],
    '🔩': ['screw', '#c9d2dc'],
    '🕳': ['black-hole-bolas', '#a896c8'],
    '⚓': ['anchor', '#b8c8d8'],
    '⛓': ['crossed-chains', '#a8b0b8'],
    '😡': ['enrage', '#ff5a3a'],
    '🕯': ['candle-light', '#ffd080'],
    '🌫': ['fog', '#c8d0e0'],
    '🔋': ['battery-75', '#8fe060'],
    '💨': ['whirlwind', '#d0e8ff'],
    '🦴': ['crossed-bones', '#ebdfc4'],
    '💢': ['spiky-explosion', '#ff6060'],
    '💎': ['cut-diamond', '#6ad0ff'],
    '🏦': ['bank', '#60c0a0'],
    '⚰': ['coffin', '#b08a6a'],
    '🌵': ['thorny-vine', '#7ac060'],
    '🚶': ['walk', '#c8c0b0'],
    '🌋': ['volcano', '#ff8436'],
    '😱': ['screaming', '#e0c0ff'],
    '👹': ['ogre', '#e0603a'],
    '🔭': ['telescope', '#c9d2dc'],
    '🏹': ['crossbow', '#c08a50'],
    '🏺': ['amphora', '#e0a070'],
    '🧲': ['magnet', '#ff5a5a'],
    '🐦': ['swallow', '#ff8436'],
    '⏱': ['stopwatch', '#c9d2dc'],
    '⭕': ['reach-s', '#ff8a5a'],
    '🎰': ['slot-machine', '#f0b040'],
    '🛒': ['shopping-cart', '#7acb6a'],
    '🫀': ['heart-organ', '#e05060'],
    '📏': ['arrow-flights', '#c9d2dc'],
    '🔪': ['bowie-knife', '#c9d2dc'],
    '🧊': ['ice-cube', '#8fd8ff'],
    '🪨': ['rock', '#b8b0a0'],
    '🔄': ['clockwise-rotation', '#8fd0ff'],
    '🌩': ['lightning-storm', '#ffe14a'],
    '📯': ['hunting-horn', '#e0b070'],
    '🧚': ['fairy', '#ff86b8'],
    '⛩': ['shinto-shrine', '#ff7050'],
    '🪽': ['feathered-wing', '#e8f0ff'],
    '🐺': ['wolf-head', '#b8c0d0'],
    '🔍': ['magnifying-glass', '#c9d2dc'],
    '🔎': ['magnifying-glass', '#9fd0ff'],
    '🛠': ['spanner', '#c9d2dc'],
    '🧴': ['oilcan-s', '#c8a860'],
    '🪛': ['turnscrew-s', '#c9d2dc'],
    '📊': ['histogram', '#8fd0ff'],
    '📐': ['expand', '#c8d8e8'],
    '🦘': ['jump-across', '#d0a070'],
    '🏰': ['castle', '#c8c0b0'],
    '🪶': ['feather', '#e8f0ff'],
    '🧱': ['brick-wall', '#c87a5a'],
    '😤': ['angry-eyes', '#ff8a4a'],
    '⌛': ['hourglass', '#e8c890'],
    '🦵': ['leg', '#e0b090'],
    '🗃': ['ammo-box', '#c08a50'],
    '🌑': ['evil-moon', '#a896c8'],
    '🌊': ['big-wave', '#64aaff'],
    '☄': ['comet-spark', '#ff8436'],
    '🔔': ['ringing-bell', '#f0c060'],
    '📣': ['hunting-horn', '#e0b070'],
    '〰': ['wave-out', '#e8dcc0'],
    '📥': ['backpack', '#c08a50'],
    '📤': ['locked-chest', '#c08a50'],
    '⛲': ['fountain', '#64aaff'],
    '🕸': ['spider-web', '#d8d8d8'],
    '🐉': ['dragon-head', '#e05a3a'],
    '📖': ['open-book', '#e8d4a0'],
    '🔑': ['key', '#f1c862'],
    '🦇': ['bat', '#a07ac0'],
    '🚪': ['door', '#c08a50'],
    '🧿': ['third-eye', '#64aaff'],
    '🏆': ['trophy', '#f1c862'],
    '💪': ['biceps', '#e0b090'],
    '💉': ['syringe', '#ff6a8a'],
    '🪓': ['battle-axe', '#c9d2dc'],
    '🤫': ['silenced', '#b0b8c8'],
    '🐌': ['snail', '#c8a070'],
    '🩹': ['bandage-roll', '#f0e0c8'],
    '♾': ['infinity', '#c08cff'],
    '🧳': ['suitcase', '#c08a50'],
    '💧': ['water-drop', '#64aaff'],
    '✴': ['spiky-explosion', '#ffb040'],
    '🎮': ['game-console', '#c9d2dc'],
    '💔': ['broken-heart', '#e05060'],
    '📿': ['prayer-beads', '#c8a070'],
    '🙏': ['prayer', '#ffe0a0'],
    '🪖': ['brodie-helmet', '#8a9a70'],
    '👥': ['two-shadows', '#b8c0d0'],
    '🥷': ['ninja-head', '#9090a8'],
    '🧙': ['wizard-face', '#c08cff'],
    '🕷': ['long-legged-spider', '#a896c8'],
    '✅': ['check-mark', '#72d46a'],
    '☝': ['pointing', '#e8d0b0'],
    '🚀': ['rocket', '#ff9a3a'],
    '🏛': ['greek-temple', '#e0d8c8'],
    '🧰': ['toolbox', '#e05040'],
    '🪂': ['parachute', '#1ea2b6'], // (drawn below: SPEC)
    '📈': ['progression', '#72d46a'],
    '🌈': ['rainbow-star', '#ffb0f0'],
    '📜': ['scroll-unfurled', '#e8d4a0'],
    '👊': ['fist', '#e8c0a0'],
    '🧨': ['dynamite', '#ff5040'],
    '🛢': ['barrel', '#8a7050'],
    '🌿': ['herbs-bundle', '#72d46a'],
    '🐆': ['cat', '#e0b040'],
    '🏅': ['medal', '#f1c862'],
    '🦾': ['robot-grab', '#c9d2dc'],
    '💖': ['glass-heart', '#ff86b8'],
    '🦅': ['eagle-emblem', '#d0a060'],
    '💗': ['heart-beats', '#ff86b8'],
    '🎆': ['firework-rocket', '#ff8ad0'],
    '🏋': ['weight-lifting-up', '#d0b090'],
    '🪢': ['linked-rings', '#c8a070'],
    '🔰': ['sprout', '#72d46a'],
    '😈': ['imp-laugh', '#c070ff'],
    '🔱': ['trident', '#f1c862'],
    '🎭': ['drama-masks', '#e0c0a0'],
    '🖐': ['open-palm', '#e8c0a0'],
    '✋': ['open-palm', '#e8c0a0'],
    '✊': ['fist', '#e8c0a0'],
    '💾': ['save-arrow', '#8fd0ff'],
    '🌠': ['falling-star', '#ffe080'],
    '🌾': ['wheat', '#e8c070'],
    '👿': ['imp', '#c060f0'],
    '⚗': ['fizzing-flask', '#8fe04a'],
    '🪕': ['banjo', '#c08a50'],
    '🔗': ['linked-rings', '#b8c0c8'],
    '📚': ['book-pile', '#e0b070'],
    '🔷': ['cut-diamond', '#64aaff'],
    '🛷': ['ice-skate', '#8fd8ff'],
    '🌧': ['raining', '#9ab8e0'],
    '🐘': ['elephant-head', '#b0b0c0'],
    '💊': ['pill', '#ff86b8'],
    '🦠': ['virus', '#8fe04a'],
    '🫥': ['halfman-s', '#b9c2c8'], '🔳': ['brokencube-s', '#c08a6a'],
    '🎇': ['sparkles', '#ffd0ff'],
    '🥇': ['podium-winner', '#f1c862'],
    '👯': ['two-shadows', '#ffb0d0'],
    '🪝': ['hook', '#b8c8d8'],
    '🍷': ['wine-glass', '#c0304a'],
    '🍀': ['clover', '#72d46a'],
    '🎗': ['ribbon-medal', '#e0b070'],
    '🚨': ['siren', '#ff4040'],
    '🌬': ['wind-slap', '#d0e8ff'],
    '🤺': ['fencer', '#c9d2dc'],
    '🧬': ['dna1', '#8fd0ff'],
    '🏜': ['desert', '#e8c080'],
    '🪞': ['mirror-mirror', '#c8e0f0'],
    '🧭': ['compass', '#e0c080'],
    '🗝': ['key', '#f1c862'],
    '💸': ['pay-money', '#f1c862'],
    '🏁': ['checkered-flag', '#eef2f6'],
    '🍄': ['mushroom', '#e06050'],
    '🧫': ['sporeman-s', '#a6d860'], '🐸': ['bigtoad-s', '#48b8a8'],
    '🐍': ['snake', '#7ac060'],
    '📡': ['radar-dish', '#c9d2dc'],
    '📌': ['pin', '#ff5050'],
    '🌪': ['tornado', '#c8d8e8'],
    '⛰': ['mountains', '#b0a898'],
    '☁': ['dust-cloud', '#d8e0e8'],
    '☀': ['sunbeams', '#ffd050'],
    '🌞': ['sunbeams', '#ffd050'],
    '🔇': ['silenced', '#b0b8c8'],
    '🪵': ['log', '#c08a50'],
    '🔊': ['speaker', '#c9d2dc'],
    '🚫': ['cancel', '#ff5a4a'],
    '🗨': ['talk', '#eef2f6'],
    '🌅': ['sunrise', '#ffb060'],
    '🔓': ['padlock-open', '#e0c080'],
    '🔒': ['padlock', '#e0c080'],
    '🧎': ['kneeling', '#c8c0b0'],
    '🛰': ['satellite', '#c9d2dc'],
    '🌱': ['sprout', '#72d46a'],
    '🏳': ['flying-flag', '#eef2f6'],
    '🏠': ['house', '#d0a878'],
    '🥤': ['soda-can', '#ff6a6a'],
    '🧓': ['hooded-figure', '#b8a890'],
    '🎵': ['musical-notes', '#e0d0ff'],
    '🐕': ['jumping-dog', '#c8a070'],
    '🦏': ['rhinoceros-horn', '#b0b0b8'],
    '🔂': ['cycle', '#8fd0ff'],
    '🧠': ['brain', '#ff86b8'],
    '🧵': ['sewing-string', '#e0a0c0'],
    '🪦': ['tombstone', '#b0b0b8'],
    '🦺': ['kevlar-vest', '#e09040'],
    '👖': ['trousers', '#6a8ab8'],
    '🧤': ['gloves', '#c09060'],
    '🥾': ['leather-boot', '#a07048'],
    '💍': ['ring', '#f1c862'],
    '🪄': ['fairy-wand', '#c08cff'],
    '🖼': ['mona-lisa', '#e0c080'],
    '🧘': ['meditation', '#c0e0ff'],
    '🤹': ['juggler', '#ffb060'],
    '🫙': ['mason-jar', '#c8d8c8'],
    '🔌': ['plug', '#c9d2dc'],
    '😵': ['knocked-out-stars', '#ffe36a'],
    '🤠': ['jester-hat', '#c08a50'],
    '🔚': ['stop-sign', '#ff5a4a'],
    '💯': ['target-arrows', '#ff5a4a'],
    '⭐': ['flat-star', '#ffd84a'],
    '🪃': ['boomerang', '#c08a50'],
    '🐇': ['rabbit', '#e8e0d8'],
    '👣': ['footprint', '#c8c0b0'],
    '🛌': ['bed', '#b0c0e0'],
    '🔵': ['plain-circle', '#64aaff'],
    '🟣': ['plain-circle', '#b48cf0'],
    '👼': ['angel-outfit', '#fff0b8'],
    '🏷': ['price-tag', '#e0c080'],
    '🃏': ['card-joker', '#eef2f6'],
    '💛': ['shining-heart', '#ffd040'],
    '🥶': ['frozen-body', '#8fd8ff'],
    '🦉': ['owl', '#c8a070'],
    '🎬': ['clapperboard', '#eef2f6'],
    '🧛': ['vampire-dracula', '#c04050'],
    '🤜': ['fist', '#e8c0a0'],
    '🥋': ['black-belt', '#e8e0d0'],
    '🦝': ['raccoon-head', '#a0a0a8'],
    '👃': ['nose-side', '#e0b090'],
    '⛈': ['lightning-storm', '#ffe14a'],
    '🍃': ['falling-leaf', '#72d46a'],
    '🎖': ['medal', '#f1c862'],
    '🏯': ['pagoda', '#ff7050'],
    '🧥': ['robe', '#8a6ab0'],
    '💓': ['heart-beats', '#ff86b8'],
    '🦷': ['tooth', '#ebdfc4'],
    '🥂': ['champagne-cork', '#ffe0a0'],
    '🏔': ['mountaintop', '#d0d8e0'],
    '🐈': ['cat', '#e0b040'],
    '🤲': ['open-palm', '#e8c0a0'],
    '🫳': ['open-palm', '#e8c0a0'],
    '🥚': ['egg-clutch', '#f0e8d8'],
    '👺': ['oni', '#e04040'],
    '🟢': ['plain-circle', '#72d46a'],
    '🪲': ['beetle-shell', '#6aa060'],
    '🦗': ['cricket', '#8ac060'],
    '🪱': ['earth-worm', '#e090a0'],
    '🍾': ['champagne-cork', '#6ac060'],
    '🔶': ['cut-diamond', '#ffa040'],
    '🍎': ['shiny-apple', '#e04040'],
    '🎎': ['drama-masks', '#ffb0b0'],
    '🏮': ['lantern-flame', '#ff6040'],
    '☔': ['umbrella', '#9ab8e0'],
    '🔴': ['plain-circle', '#ff5a4a'],
    '⚜': ['fleur-de-lys', '#f1c862'],
    '🥁': ['drum', '#e0a060'],
    '🤚': ['open-palm', '#e8c0a0'],
    '🔦': ['flashlight', '#c9d2dc'],
    '🥈': ['podium-second', '#d0d8e0'],
    '🟠': ['plain-circle', '#ffa040'],
    '🧣': ['cloak', '#e06060'],
    '🧍': ['person', '#eef2f6'],
    '🟫': ['stone-block', '#a08060'],
    '🛗': ['elevator', '#c9d2dc'],
    '💡': ['light-bulb', '#ffe080'],
    '🍶': ['sake-bottle', '#e8e0d0'],
    '✂': ['scissors', '#c9d2dc'],
    '🗑': ['trash-can', '#c9d2dc'],
    '📱': ['smartphone', '#c9d2dc'],
    '🌙': ['night-sky', '#ffe8a0'],
    '📉': ['chart', '#ff7a6a'],
    '🖥': ['computer-fan', '#c9d2dc'],
    '⛶': ['expand', '#eef2f6'],
    '📳': ['vibrating-smartphone', '#c9d2dc'],
    '⏪': ['anticlockwise-rotation', '#a8c8ff'],
    '🍒': ['cherry', '#e8404a'], '↪': ['ricochet', '#8fd0ff'],
    '🪡': ['railgun-s', '#c9d2dc'], '🥅': ['castnet-s', '#d8c498'],
    '🦁': ['lion-s', '#d9a24e'],
    '⬇': ['arrow-s', '#e8d6a4'], '⬆': ['arrow-n', '#e8d6a4'], '⬅': ['arrow-w', '#e8d6a4'], '➡': ['arrow-e', '#e8d6a4'],
    // the boons of a skill (skillaug.js), two more boons (data_buffs.js)
    '📻': ['radar-dish', '#9fb4c8'],
    '⤴': ['volcano', '#ff9a4a'],
    '⏩': ['stopwatch', '#8fd0ff'],
    '🌘': ['evil-moon', '#b9a2ff'],
    '📢': ['hunting-horn', '#ffcf7a'],
    '🤾': ['juggler', '#ffb27a'],
    '🐈‍⬛': ['cat', '#a9a297'],
    '❤‍🔥': ['flame', '#ff6a5a'],
  };

  // ---------------- colours ----------------
  const hexRgb = (c) => { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map((x) => x + x).join(''); return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)); };
  const mix = (c, t, k) => { const a = hexRgb(c), b = hexRgb(t); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const C = {
    metal: '#a3aeb9', dark: '#68727d', black: '#4e565f', glass: '#86d4ff', red: '#ff3b30', orange: '#ff9a2e', brass: '#e2b257', copper: '#d9884f',
    wood: '#b47b48', rubber: '#4a4f55', gold: '#ffd34a', bone: '#ebdfc4', purple: '#b884ff', green: '#86e04a', white: '#eef2f6', blood: '#d8303c',
  };

  // ---------------- shapes (512 x 512 space) ----------------
  const R = (x, y, w, h, r) => {
    r = Math.min(r || 0, w / 2, h / 2);
    if (!r) return `M${x} ${y}h${w}v${h}h${-w}Z`;
    return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
  };
  const O = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const PG = (...p) => { let s = `M${p[0]} ${p[1]}`; for (let i = 2; i < p.length; i += 2) s += `L${p[i]} ${p[i + 1]}`; return s + 'Z'; };
  const L = (d, c, more) => Object.assign({ d, c }, more || {});
  const EV = (d, c, more) => Object.assign({ d, c, ev: 1 }, more || {});
  // a small game-icon in the bottom-right corner on a dark disc (what kind of variant it is)
  const badge = (name, c) => ({ d: PATHS[name] || '', c, s: 0.44, x: 282, y: 282, back: 1 });
  // zoom / tilt a drawing about the centre (badges stay put in their corner)
  const Z = (layers, k, r) => layers.map((l) => (l.back ? l : Object.assign({}, l, { gk: k, gr: r || 0 })));
  // (the rock of the earth element: a boulder in facets with a smaller one before it - the silhouette of that name is the hand of the game of
  // stone, scissors and paper. A plain cross for what is one more, a ring with arrows out of it for what reaches further, and the sights' cross
  // drawn to the size of the rest)
  const FACETS = [['#f0c878', 110, 196, 214, 92, 262, 212, 176, 288], ['#d8a048', 226, 88, 338, 116, 424, 226, 334, 256, 274, 208], ['#c08a3c', 34, 316, 102, 206, 166, 294, 148, 424, 56, 408], ['#a87430', 178, 300, 266, 224, 328, 268, 306, 438, 160, 428], ['#8a5c26', 342, 268, 430, 238, 482, 356, 448, 410, 404, 352, 330, 390], ['#b88038', 322, 452, 344, 400, 402, 366, 462, 420, 472, 466, 396, 484]];
  const ring0 = (x, y, a, b) => `M${x - a} ${y}a${a} ${a} 0 1 1 ${2 * a} 0a${a} ${a} 0 1 1 ${-2 * a} 0zM${x - b} ${y}a${b} ${b} 0 1 0 ${2 * b} 0a${b} ${b} 0 1 0 ${-2 * b} 0z`;
  PATHS.rock = FACETS.map((f) => PG(...f.slice(1))).join('');
  PATHS['plus-s'] = 'M200 60H312V200H452V312H312V452H200V312H60V200H200z';
  PATHS['reach-s'] = ring0(256, 256, 128, 92) + [0, 1, 2, 3].map((i) => { const c = [1, 0, -1, 0][i], s = [0, 1, 0, -1][i], p = [150, -20, 190, -20, 190, -58, 250, 0, 190, 58, 190, 20, 150, 20]; let o = []; for (let k = 0; k < p.length; k += 2) o.push(256 + p[k] * c - p[k + 1] * s, 256 + p[k] * s + p[k + 1] * c); return PG(...o); }).join('');
  PATHS.crosshair = ring0(256, 256, 168, 128) + R(236, 30, 40, 150, 4) + R(236, 332, 40, 150, 4) + R(30, 236, 150, 40, 4) + R(332, 236, 150, 40, 4);
  const big = (name, c, s, x, y) => ({ d: PATHS[name] || '', c, s: s || 1, x: x || 0, y: y || 0 });

  // ---------------- registry ----------------
  const SPEC = {}, FALLBACK = {};
  // overshield (next to the HP): a see-through light-blue shield with a pale rim
  const OS = () => [{ d: PATHS.shield || '', c: '#8fdcff', o: 0.62, ring: '#d8f4ff' }, { d: PATHS.shield || '', c: '#ffffff', o: 0.2, s: 0.6, x: 102, y: 90 }];
  const FLAT = {}; // (IC.flat's, below)
  IC.def = function (key, layers, fallback) { SPEC[key] = layers; if (fallback) FALLBACK[key] = fallback; delete SVG[key]; delete FLAT[key]; dropImg(key); return key; };
  IC.has = (key) => !!SPEC[key];
  IC.keys = () => Object.keys(SPEC);
  // a drawing by its own name in icondata.js, where no emoji stands for it: its key ('n:' + name), or null (js/nuipick.js)
  IC.use = (name) => { const k = 'n:' + name; if (!SPEC[k] && PATHS[name]) SPEC[k] = [big(name, '#d8d0c0')]; return SPEC[k] ? k : null; };
  // (emoji that still reached the page as the system's own coloured pictures: the coin - a disc with a raised rim and a lozenge struck
  // in it, drawn here - and those that had no drawing yet, given the nearest of the silhouettes there are)
  PATHS['coin'] = 'M20 256a236 236 0 1 1 472 0a236 236 0 1 1 -472 0z M60 256a196 196 0 1 0 392 0a196 196 0 1 0 -392 0z M80 256a176 176 0 1 1 352 0a176 176 0 1 1 -352 0z M256 150L170 256L256 362L342 256z';
  Object.assign(EMO, {
    // (2026-12-18: the icons of the upgrade cards written as rows - skillaug.js - and of the friends' list had no drawing and stayed system emoji)
    '🦶': ['steeltoe-boots', '#ffb070'], '🧷': ['pin', '#c8d0d8'], '👤': ['person', '#b8c0d0'], '📍': ['pin', '#ff6a5a'], '📨': ['scroll-unfurled', '#e8d4a0'], '🥀': ['fizzing-flask', '#d8d040'],
    '✝': ['cross-s', '#f0dc9a'], '🪙': ['coin', '#e2b24a'], '💠': ['cut-diamond', '#8fd0ff'], '🔧': ['spanner', '#c8c0b0'], '🌌': ['night-sky', '#9a8ad8'], '🌃': ['night-sky', '#ff8ad0'], '🗂': ['card-joker', '#e8c870'], '🔀': ['cycle', '#e8c870'], '🗄': ['rifle', '#c8c0b0'], '⛪': ['greek-temple', '#b0b8c8'],
    '🕊': ['swallow', '#e8e4d8'], '🏚': ['house', '#b09a7a'], '☣': ['biohazard', '#a8d848'], '🔢': ['histogram', '#e8c870'], '⚫': ['plain-circle', '#4a4a50'], '⚪': ['plain-circle', '#e0dcd0'],
    '⬛': ['stone-block', '#5a5650'], '♨': ['fog', '#ffb070'], '🌡': ['flame', '#ff9a6a'], '🔸': ['cut-diamond', '#ffa040'], '📋': ['scroll-unfurled', '#d8c8a0'], '➕': ['plus-s', '#72d46a'],
    '🦊': ['wolf-head', '#ff9a50'], '🐗': ['rhinoceros-horn', '#c8a880'], '🐂': ['rhinoceros-horn', '#d8b890'], '🌳': ['sprout', '#7ac860'], '🌇': ['sunrise', '#ffb060'], '🌐': ['vortex', '#b8a0ff'],
    '🌸': ['flower-star', '#ffa8c8'], '🐝': ['cricket', '#f0c840'], '🤐': ['silenced', '#b0b8c0'], '🐚': ['snail', '#d8c8b0'], '🧟': ['hooded-figure', '#9ab890'], '🎃': ['drama-masks', '#e89a40'],
    '🫧': ['water-drop', '#a0d8f0'], '😇': ['angel-outfit', '#fff0b0'], '🗽': ['moai', '#b0b0a8'], '🫕': ['bubbling-flask', '#c8a060'], '🛞': ['gears', '#b0a898'], '⛏': ['warhammer', '#c0b8a8'],
  });
  // (skillnew_a.js: ワイヤートラップ, 迫撃砲, 列車砲 - drawn here: two stakes and the wires between them, a mortar with its bomb leaving it, a gun on a railway truck)
  PATHS['mortar-tube'] = 'M79 419L259 162L309 196L129 453zM234 181L254 153L319 199L300 227zM174 281L234 323L214 351L154 309zM216 287L406 461L390 479L200 305zM219 290L311 468L289 480L197 302zM36 440L206 440L206 480L36 480zM270 462L440 462L440 484L270 484zM410 8L413 20L409 44L400 69L384 87L358 98L354 103L365 113L354 130L314 102L326 86L339 93L343 88L344 60L356 38L376 21L398 9L410 8zM346 140L345 145L343 149L339 153L335 155L330 156L325 155L321 153L317 149L315 145L314 140L315 135L317 131L321 127L325 125L330 124L335 125L339 127L343 131L345 135zM361 168L360 171L359 174L356 177L353 178L350 179L347 178L344 177L341 174L340 171L339 168L340 165L341 162L344 159L347 158L350 157L353 158L356 159L359 162L360 165zM315 120L315 123L313 125L311 127L309 129L306 129L303 129L301 127L299 125L297 123L297 120L297 117L299 115L301 113L303 111L306 111L309 111L311 113L313 115L315 117z';
  PATHS['trip-wire'] = 'M79 487L53 71L87 69L113 485zM399 485L425 69L459 71L433 487zM46 52L98 52L98 82L46 82zM414 52L466 52L466 82L414 82zM84 170L428 170L428 186L84 186zM92 326L420 326L420 342L92 342zM149 140L201 208L191 216L139 148zM201 148L149 216L139 208L191 140zM235 140L287 208L277 216L225 148zM287 148L235 216L225 208L277 140zM321 140L373 208L363 216L311 148zM373 148L321 216L311 208L363 140zM149 296L201 364L191 372L139 304zM201 304L149 372L139 364L191 296zM235 296L287 364L277 372L225 304zM287 304L235 372L225 364L277 296zM321 296L373 364L363 372L311 304zM373 304L321 372L311 364L363 296z';
  PATHS['railway-gun'] = 'M16 452L496 452L496 476L16 476zM138 281L460 81L480 111L162 319zM430 88L474 60L506 108L462 136zM97 285L207 215L253 285L143 355zM40 300L250 300L300 352L452 352L452 392L40 392zM60 262L156 262L156 306L60 306zM104 418L103 427L99 434L92 441L85 445L76 446L67 445L60 441L53 434L49 427L48 418L49 409L53 402L60 395L67 391L76 390L85 391L92 395L99 402L103 409zM174 418L173 427L169 434L162 441L155 445L146 446L137 445L130 441L123 434L119 427L118 418L119 409L123 402L130 395L137 391L146 390L155 391L162 395L169 402L173 409zM244 418L243 427L239 434L232 441L225 445L216 446L207 445L200 441L193 434L189 427L188 418L189 409L193 402L200 395L207 391L216 390L225 391L232 395L239 402L243 409zM314 418L313 427L309 434L302 441L295 445L286 446L277 445L270 441L263 434L259 427L258 418L259 409L263 402L270 395L277 391L286 390L295 391L302 395L309 402L313 409zM384 418L383 427L379 434L372 441L365 445L356 446L347 445L340 441L333 434L329 427L328 418L329 409L333 402L340 395L347 391L356 390L365 391L372 395L379 402L383 409zM454 418L453 427L449 434L442 441L435 445L426 446L417 445L410 441L403 434L399 427L398 418L399 409L403 402L410 395L417 391L426 390L435 391L442 395L449 402L453 409zM86 415L84 412L82 410L79 408L76 408L73 408L70 410L68 412L66 415L66 418L66 421L68 424L70 426L73 428L76 428L79 428L82 426L84 424L86 421L86 418zM156 415L154 412L152 410L149 408L146 408L143 408L140 410L138 412L136 415L136 418L136 421L138 424L140 426L143 428L146 428L149 428L152 426L154 424L156 421L156 418zM226 415L224 412L222 410L219 408L216 408L213 408L210 410L208 412L206 415L206 418L206 421L208 424L210 426L213 428L216 428L219 428L222 426L224 424L226 421L226 418zM296 415L294 412L292 410L289 408L286 408L283 408L280 410L278 412L276 415L276 418L276 421L278 424L280 426L283 428L286 428L289 428L292 426L294 424L296 421L296 418zM366 415L364 412L362 410L359 408L356 408L353 408L350 410L348 412L346 415L346 418L346 421L348 424L350 426L353 428L356 428L359 428L362 426L364 424L366 421L366 418zM436 415L434 412L432 410L429 408L426 408L423 408L420 410L418 412L416 415L416 418L416 421L418 424L420 426L423 428L426 428L429 428L432 426L434 424L436 421L436 418z';
  Object.assign(EMO, { '🪤': ['trip-wire', '#c8d0d8'], '🧯': ['mortar-tube', '#b8bc90'], '🚂': ['railway-gun', '#e0a060'] });
  Object.assign(EMO, { '🎌': ['katana', '#c8d4e0'], '🎣': ['barbed-arrow', '#e0b070'] });
  // (the priest's cross: arms widening to their ends, a ring behind where they meet)
  PATHS['cross-s'] = 'M212 28H300Q286 96 283 173Q360 170 428 156V244Q360 230 283 227Q286 360 306 484H206Q226 360 229 227Q152 230 84 244V156Q152 170 229 173Q226 96 212 28z';
  PATHS['cross-ring'] = 'M256 88a112 112 0 1 1 0 224a112 112 0 1 1 0 -224zM256 120a80 80 0 1 0 0 160a80 80 0 1 0 0 -160z';
  PATHS['sporeman-s'] = 'M256 22C168 22 108 104 96 214C150 236 200 222 256 242C312 222 362 236 416 214C404 104 344 22 256 22zM112 238L134 240L150 306L128 306zM168 240L190 242L198 330L176 330zM322 242L344 240L336 330L314 330zM378 240L400 238L384 306L362 306zM212 250L300 250L306 352L286 362L286 492L262 492L256 380L250 492L226 492L226 362L206 352zM230 272L230 344L248 344L248 272zM264 272L264 344L282 344L282 272z';
  PATHS['bigtoad-s'] = 'M150 92C112 92 88 120 92 156C52 184 34 226 44 270C52 300 76 318 106 326L76 410L30 426L30 450L150 450L160 404C190 424 222 432 256 432C290 432 322 424 352 404L362 450L482 450L482 426L436 410L406 326C436 318 460 300 468 270C478 226 460 184 420 156C424 120 400 92 362 92C332 92 310 110 304 136C272 130 240 130 208 136C202 110 180 92 150 92zM150 116A30 30 0 1 1 149.900 116zM362 116A30 30 0 1 1 361.900 116zM92 250C190 284 322 284 420 250L424 268C324 304 188 304 88 268zM180 322C226 334 286 334 332 322C326 372 296 400 256 400C216 400 186 372 180 322z';
  PATHS['halfman-s'] = 'M176 36L260 36L274 84L164 84zM196 94L300 94L300 128L196 128zM168 138L268 138L248 178L190 178zM130 196L304 196L286 326L150 326zM172 342L308 342L304 398L178 398zM178 410L230 410L224 492L172 492zM254 410L304 410L322 492L272 492zM78 206L118 200L112 300L74 300zM72 312L108 312L108 392L72 392zM318 200L350 204L350 248L318 244zM364 196L392 196L392 238L364 238zM406 206L430 206L430 246L406 246zM444 196L466 186L500 180L500 196L478 206L504 212L504 228L478 228L498 248L486 258L444 240z';
  PATHS['brokencube-s'] = 'M256 36L446 132L358 177L256 126L154 177L66 132zM58 150L146 195L146 316L247 367L247 476L58 380zM454 150L454 380L265 476L265 367L366 316L366 195zM256 190L308 217L308 278L256 305L204 278L204 217z';
  for (const e in EMO) { const [n, c] = EMO[e]; if (PATHS[n]) SPEC['e:' + e] = [big(n, c)]; }
  SPEC['e:🪨'] = FACETS.map((f) => L(PG(...f.slice(1)), f[0]));
  SPEC['e:✝'] = [big('cross-ring', '#c89a48'), big('cross-s', '#f0e4c0')];

  // private-use characters stand for entity icons inside ordinary strings
  const CH = {}, BYCH = {};
  let nextCh = 0xe000;
  IC.ch = function (key, fallback) {
    if (!CH[key]) { const ch = String.fromCharCode(nextCh++); CH[key] = ch; BYCH[ch] = key; }
    if (fallback && !FALLBACK[key]) FALLBACK[key] = fallback;
    return CH[key];
  };
  IC.keyOf = (ch) => BYCH[ch] || (EMO[ch] ? 'e:' + ch : null);
  // a string with every icon character replaced by its emoji fallback (for attributes / plain text sinks)
  IC.plain = (s) => String(s == null ? '' : s).replace(/[-]/g, (ch) => FALLBACK[BYCH[ch]] || '');

  // ---------------- SVG ----------------
  let defs = null;
  const grads = {};
  function grad(c) {
    const id = 'gxg' + c.replace('#', '');
    if (grads[id]) return id;
    grads[id] = 1;
    if (!defs) {
      const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      host.setAttribute('width', '0'); host.setAttribute('height', '0'); host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs'); host.appendChild(defs);
      (document.body || document.documentElement).appendChild(host);
    }
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
    g.id = id; g.setAttribute('x1', '0'); g.setAttribute('y1', '0'); g.setAttribute('x2', '0.25'); g.setAttribute('y2', '1');
    g.innerHTML = `<stop offset="0" stop-color="${mix(c, '#ffffff', 0.5)}"/><stop offset="0.45" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, '#000000', 0.42)}"/>`;
    defs.appendChild(g);
    return id;
  }
  const SVG = {};
  function svgOf(key) {
    if (SVG[key]) return SVG[key];
    const layers = SPEC[key]; if (!layers) return '';
    let ol = '', fl = '';
    for (const l of layers) {
      if (!l.d) continue;
      const s = (l.s || 1) * (l.gk || 1);
      let tf = '';
      if (l.gr) tf += `rotate(${l.gr} 256 256) `;
      if (l.gk) tf += `translate(256 256) scale(${l.gk}) translate(-256 -256) `;
      if (l.s || l.x || l.y) tf += `translate(${l.x || 0} ${l.y || 0}) scale(${l.s || 1})`;
      tf = tf ? ` transform="${tf.trim()}"` : '';
      const fr = l.ev ? ' fill-rule="evenodd"' : '';
      if (l.back) {
        const r = 256 * (l.s || 1), cx = (l.x || 0) + r, cy = (l.y || 0) + r;
        ol += `<circle cx="${cx}" cy="${cy}" r="${r * 1.04}" stroke-width="30"/>`;
        fl += `<circle cx="${cx}" cy="${cy}" r="${r * 1.04}" fill="#17110c" stroke="${mix(l.c, '#000000', 0.25)}" stroke-width="10"/>`;
      }
      if (!l.back && !l.ring && !l.i) ol += `<path${tf}${fr} d="${l.d}" stroke-width="${(36 / s).toFixed(1)}"/>`;
      fl += `<path${tf}${fr} d="${l.d}" fill="url(#${grad(l.c)})"${l.ring ? ` stroke="${l.ring}" stroke-width="${(22 / s).toFixed(1)}" stroke-linejoin="round"` : ''}${l.o != null ? ` opacity="${l.o}"` : ''}/>`;
    }
    SVG[key] = `<svg viewBox="-20 -20 552 552" aria-hidden="true"><g fill="#0b0806" stroke="#0b0806" stroke-linejoin="round" opacity="0.9">${ol}</g>${fl}</svg>`;
    return SVG[key];
  }
  IC.svg = svgOf;
  // The same drawing flat and pale, with no dark edge but a breath of shadow round it: the phone's signs, which lie on glass (js/mobile.js).
  // Every layer keeps its own colour, washed towards ivory, so that what is inside the shape can still be told. A data address, made once
  IC.flat = function (key) {
    if (FLAT[key]) return FLAT[key];
    const layers = SPEC[key]; if (!layers) return '';
    let sh = '', fl = '';
    for (const l of layers) {
      if (!l.d || l.back) continue;
      const s = (l.s || 1) * (l.gk || 1);
      let tf = '';
      if (l.gr) tf += `rotate(${l.gr} 256 256) `;
      if (l.gk) tf += `translate(256 256) scale(${l.gk}) translate(-256 -256) `;
      if (l.s || l.x || l.y) tf += `translate(${l.x || 0} ${l.y || 0}) scale(${l.s || 1})`;
      tf = tf ? ` transform="${tf.trim()}"` : '';
      const fr = l.ev ? ' fill-rule="evenodd"' : '';
      const g = hexRgb(l.c), lum = (g[0] * 0.3 + g[1] * 0.59 + g[2] * 0.11) / 255;
      // (a dark layer comes up more than a light one: on the picture behind it a dark sign would not be seen)
      const c = mix(l.c, '#f2ead6', 0.34 + 0.34 * (1 - lum));
      if (!l.i) sh += `<path${tf}${fr} d="${l.d}" stroke-width="${(26 / s).toFixed(1)}"/>`;
      fl += `<path${tf}${fr} d="${l.d}" fill="${c}"${l.o != null ? ` opacity="${l.o}"` : ''}/>`;
    }
    return (FLAT[key] = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 552 552" width="138" height="138"><g fill="none" stroke="#120e08" stroke-opacity=".22" stroke-linejoin="round">${sh}</g>${fl}</svg>`));
  };
  // ---------------- bitmap form (what the page shows) ----------------
  // An inline SVG is drawn path by path - its outline group through an offscreen layer of its own - into every tile it touches,
  // each time the tile is rasterised; and a screen that becomes visible (the inventory, opened) has all its tiles rasterised at
  // once. So the page shows each drawing as a bitmap: an <img> of a PNG made once in the browser from the very same SVG (drawn
  // into a canvas at BN x BN by the browser's own SVG renderer), which the GPU keeps as a texture and draws as one quad.
  // A drawing goes on the page first as the inline SVG (so it shows at once, exactly as before) and asks for its bitmap; the
  // bitmap is made when the page is idle, and then every copy of the drawing on the page is switched over to it (and any made
  // after). The two look the same: same drawing, same box.
  // Outlines may reach a little past the 552-unit box (the inline SVG lets them overflow): the bitmap covers a margin of IPAD
  // units all round, and css (.gx > img) sets the image that much larger and back, so the drawing lands where the inline one is.
  const IPAD = 48, BMP = {}, HOLD = {}, ASKED = {};
  // pixels across a bitmap: enough for the largest icon box (a big inventory cell on a 4K screen) without being enlarged;
  // smaller boxes are drawn from it scaled down (the GPU's image cache keeps a pre-shrunk copy per size)
  const BN = Math.min(256, 128 * Math.max(1, Math.ceil((window.devicePixelRatio || 1) - 0.01)));
  const gradDef = (id, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="${mix(c, '#ffffff', 0.5)}"/><stop offset="0.45" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, '#000000', 0.42)}"/></linearGradient>`;
  // the drawing as a standalone SVG document (its gradients inside it, the margin round it)
  function svgDoc(key) {
    const s = svgOf(key); if (!s) return '';
    const body = s.slice(s.indexOf('>') + 1, s.lastIndexOf('</svg>'));
    const used = {}; body.replace(/url\(#(gxg[0-9a-fA-F]+)\)/g, (m, id) => { used[id] = 1; return m; });
    const defsTxt = Object.keys(used).map((id) => gradDef(id, '#' + id.slice(3))).join('');
    const o = -20 - IPAD, w = 552 + 2 * IPAD;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o} ${o} ${w} ${w}" width="${w}" height="${w}"><defs>${defsTxt}</defs>${body}</svg>`;
  }
  const imgTag = (u) => `<img alt="" draggable="false" decoding="sync" src="${u}">`;
  const boxTag = (key, cls) => `<i class="gx${cls ? ' ' + cls : ''}" data-ic="${key}">${BMP[key] ? imgTag(BMP[key]) : svgOf(key)}</i>`;
  IC.html = (key, cls) => { if (!SPEC[key]) return ''; wantBmp(key); return boxTag(key, cls); };
  // emoji / icon character / key -> markup (anything unknown is returned as text)
  IC.of = (v, cls) => { const k = SPEC[v] ? v : IC.keyOf(String(v).replace(/️/g, '')); return k ? IC.html(k, cls) : String(v); };
  const tplCache = {};
  function iconNode(key, noBmp) {
    let t = tplCache[key];
    if (!t) { const h = document.createElement('div'); h.innerHTML = boxTag(key); t = h.firstChild; tplCache[key] = t; }
    if (!noBmp) wantBmp(key);
    return t.cloneNode(true);
  }
  // making the bitmaps: a queue worked through in idle time, a few at a time
  const bq = [];
  let bqOn = false, bInFlight = 0, bCan = null;
  const idleCb = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8, didTimeout: true }), 60));
  function wantBmp(key) {
    if (BMP[key] || ASKED[key] || !SPEC[key]) return;
    ASKED[key] = 1; bq.push(key); pump();
  }
  // (no deadline: only truly idle time is used, so the loading and a busy frame are never held up by it - until then the inline
  // drawing simply stays)
  function pump() { if (bqOn || !bq.length) return; bqOn = true; idleCb(work); }
  function work(dl) {
    bqOn = false;
    while (bq.length && bInFlight < 4 && (dl.didTimeout || dl.timeRemaining() > 4)) makeBmp(bq.shift());
    if (bq.length && bInFlight < 4) pump();
  }
  function makeBmp(key) {
    const doc = svgDoc(key); if (!doc) return;
    bInFlight++;
    const su = URL.createObjectURL(new Blob([doc], { type: 'image/svg+xml' }));
    const done = () => { URL.revokeObjectURL(su); bInFlight--; pump(); };
    const im = new Image();
    im.onerror = () => { ASKED[key] = 0; done(); };
    im.onload = () => {
      if (!bCan) bCan = document.createElement('canvas');
      bCan.width = bCan.height = BN;
      // (a canvas kept in main memory: one on the GPU would have to be read back to make the PNG, and a read back waits for
      // everything the GPU has queued - the game's frames - stalling the page for as long as that takes)
      const g = bCan.getContext('2d', { willReadFrequently: true });
      g.clearRect(0, 0, BN, BN); g.drawImage(im, 0, 0, BN, BN);
      im.onload = im.onerror = null; im.removeAttribute('src'); // (the SVG document behind it is no longer needed)
      bCan.toBlob((b) => {
        if (!b || !SPEC[key] || BMP[key]) { done(); return; }
        const pu = URL.createObjectURL(b);
        // (held decoded for the page's life: a new <img> of it finds it in the memory cache and shows it in the same frame)
        const keep = new Image(); keep.decoding = 'sync';
        keep.onload = () => { HOLD[key] = keep; useBmp(key, pu); done(); };
        keep.onerror = () => { URL.revokeObjectURL(pu); ASKED[key] = 0; done(); };
        keep.src = pu;
      }, 'image/png');
    };
    im.src = su;
  }
  // a bitmap is ready: it is used from now on, and the copies on the page are switched to it
  function useBmp(key, u) {
    BMP[key] = u; delete tplCache[key];
    const h = document.createElement('div'); h.innerHTML = imgTag(u); const tpl = h.firstChild;
    for (const el of document.querySelectorAll('.gx[data-ic="' + CSS.escape(key) + '"]')) swapIn(el, tpl);
  }
  function swapIn(el, tpl) { const s = el.firstElementChild; if (s && s.nodeName.toLowerCase() === 'svg') el.replaceChild(tpl.cloneNode(true), s); }
  // switch the drawings in a part kept off the page (put back on it) to the bitmaps made meanwhile
  IC.refresh = function (root) {
    if (!root || !root.querySelectorAll) return;
    for (const el of root.querySelectorAll('.gx[data-ic]')) { const u = BMP[el.getAttribute('data-ic')]; if (u && el.firstElementChild && el.firstElementChild.nodeName.toLowerCase() === 'svg') { const h = document.createElement('div'); h.innerHTML = imgTag(u); swapIn(el, h.firstChild); } }
  };
  // (a drawing defined again: its bitmap and its cached node are made afresh)
  function dropImg(key) { if (BMP[key]) { URL.revokeObjectURL(BMP[key]); delete BMP[key]; delete HOLD[key]; } ASKED[key] = 0; delete tplCache[key]; }
  IC.bmpState = () => ({ made: Object.keys(BMP).length, queued: bq.length, inFlight: bInFlight, size: BN });

  // ---------------- canvas ----------------
  const p2d = {};
  const path2d = (d) => p2d[d] || (p2d[d] = new Path2D(d));
  IC.drawIcon = function (g, key, x, y, size) {
    const layers = SPEC[key]; if (!layers) return false;
    const k = size / 552;
    g.save(); g.translate(x + 20 * k, y + 20 * k); g.scale(k, k);
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(11,8,6,0.9)'; g.fillStyle = 'rgba(11,8,6,0.9)';
    const each = (fn) => { for (const l of layers) {
      if (!l.d) continue; g.save();
      if (l.gr) { g.translate(256, 256); g.rotate(l.gr * Math.PI / 180); g.translate(-256, -256); }
      if (l.gk) { g.translate(256, 256); g.scale(l.gk, l.gk); g.translate(-256, -256); }
      if (l.s || l.x || l.y) { g.translate(l.x || 0, l.y || 0); g.scale(l.s || 1, l.s || 1); }
      fn(l); g.restore();
    } };
    each((l) => { if (l.back || l.ring || l.i) return; g.lineWidth = 36 / ((l.s || 1) * (l.gk || 1)); g.stroke(path2d(l.d)); });
    each((l) => {
      if (l.back) { g.beginPath(); g.arc(256, 256, 266, 0, Math.PI * 2); g.fillStyle = '#17110c'; g.fill(); g.lineWidth = 10 / (l.s || 1); g.strokeStyle = mix(l.c, '#000000', 0.25); g.stroke(); }
      const gr = g.createLinearGradient(0, 0, 128, 512);
      gr.addColorStop(0, mix(l.c, '#ffffff', 0.5)); gr.addColorStop(0.45, l.c); gr.addColorStop(1, mix(l.c, '#000000', 0.42));
      g.fillStyle = gr; g.globalAlpha = l.o != null ? l.o : 1;
      g.fill(path2d(l.d), l.ev ? 'evenodd' : 'nonzero'); g.globalAlpha = 1;
    });
    g.restore();
    return true;
  };
  // split a string into text runs and icon keys
  let RX = null;
  function buildRx() {
    const keys = Object.keys(EMO).filter((e) => SPEC['e:' + e]).sort((a, b) => b.length - a.length).map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    RX = new RegExp('(' + keys.join('|') + '|[\\ue000-\\uf8ff])\\ufe0f?', 'g');
  }
  IC.split = function (s) {
    if (!RX) buildRx();
    const out = []; let last = 0; RX.lastIndex = 0; let m;
    while ((m = RX.exec(s))) {
      const key = IC.keyOf(m[1]); if (!key || !SPEC[key]) continue;
      if (m.index > last) out.push(s.slice(last, m.index));
      out.push({ key }); last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  };
  // fillText that draws icons in place of their characters. opts: { stroke: lineWidth (outline text first), iconScale }
  IC.fillText = function (g, text, x, y, opts) {
    opts = opts || {};
    const parts = IC.split(String(text));
    if (!parts.some((p) => typeof p !== 'string')) { if (opts.stroke) g.strokeText(text, x, y); g.fillText(text, x, y); return; }
    const fs = parseFloat((g.font.match(/(\d+(?:\.\d+)?)px/) || [0, 24])[1]), isz = fs * (opts.iconScale || 1.2);
    const widths = parts.map((p) => (typeof p === 'string' ? g.measureText(p).width : isz));
    const total = widths.reduce((a, b) => a + b, 0);
    const align = g.textAlign, base = g.textBaseline;
    let cx = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x;
    g.textAlign = 'left';
    const iy = base === 'middle' ? y - isz / 2 : base === 'top' ? y : y - isz * 0.82;
    parts.forEach((p, i) => {
      if (typeof p === 'string') { if (opts.stroke) g.strokeText(p, cx, y); g.fillText(p, cx, y); }
      else { const sh = g.shadowBlur; g.shadowBlur = 0; IC.drawIcon(g, p.key, cx, iy, isz); g.shadowBlur = sh; }
      cx += widths[i];
    });
    g.textAlign = align;
  };

  // ---------------- page: swap icon characters / table emoji for drawings ----------------
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'SELECT', 'CANVAS', 'NOSCRIPT', 'TITLE']);
  function skipped(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (SKIP.has(e.nodeName) || e.namespaceURI === 'http://www.w3.org/2000/svg') return 'skip';
      if (e.classList && (e.classList.contains('gx') || e.classList.contains('noicon'))) return 'skip';
    }
    return null;
  }
  const quick = /[-←-⯿☀-➿\ud83c-\ud83e]/;
  function processText(tn) {
    const s = tn.nodeValue;
    if (!s || !quick.test(s)) return;
    const p = tn.parentNode; if (!p) return;
    if (skipped(p)) { if (/[-]/.test(s) && p.nodeName !== 'svg') tn.nodeValue = IC.plain(s); return; }
    const parts = IC.split(s);
    if (parts.length === 1 && typeof parts[0] === 'string') return;
    const frag = document.createDocumentFragment();
    for (const q of parts) frag.appendChild(typeof q === 'string' ? document.createTextNode(q) : iconNode(q.key));
    p.replaceChild(frag, tn);
  }
  function processTree(root) {
    if (root.nodeType === 3) { processText(root); return; }
    if (root.nodeType !== 1 || skipped(root)) {
      if (root.nodeType === 1 && /^(OPTION|SELECT)$/.test(root.nodeName)) for (const o of root.querySelectorAll ? [root, ...root.querySelectorAll('option')] : [root]) if (o.firstChild && o.firstChild.nodeType === 3) processText(o.firstChild);
      return;
    }
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = []; let n;
    while ((n = tw.nextNode())) if (quick.test(n.nodeValue)) list.push(n);
    for (const t of list) processText(t);
    fixAttrs(root);
  }
  function fixAttrs(root) {
    if (!root.querySelectorAll) return;
    for (const el of [root, ...root.querySelectorAll('[title],[placeholder]')]) for (const a of ['title', 'placeholder']) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && /[-]/.test(v)) el.setAttribute(a, IC.plain(v));
    }
  }
  IC.scan = processTree;
  IC.start = function () {
    if (IC._obs) return;
    processTree(document.body);
    IC._obs = new MutationObserver((recs) => {
      for (const r of recs) {
        if (r.type === 'characterData') processText(r.target);
        else if (r.type === 'attributes') { const v = r.target.getAttribute(r.attributeName); if (v && /[-]/.test(v)) r.target.setAttribute(r.attributeName, IC.plain(v)); }
        else for (const nd of r.addedNodes) if (nd.isConnected) processTree(nd);
      }
    });
    IC._obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  };
  // document.title, alert() etc. never see icon characters
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', IC.start); else IC.start();

  // ======================================================================================================
  // Attachments: drawn parts (side views; muzzle to the right), plus a corner badge for the variant
  // ======================================================================================================
  const P = {};
  // optics
  P.scope = (len, bell, col) => {
    const x0 = 256 - len / 2, x1 = 256 + len / 2;
    return [
      L(R(x0 + 70, 304, len - 140, 30, 10), C.black),                                         // mount base
      L(R(x0 + 92, 262, 36, 58, 8), C.dark), L(R(x1 - 128, 262, 36, 58, 8), C.dark),           // rings
      L(R(x0 + 60, 214, len - 130, 52, 24), col || C.metal),                                  // tube
      L(PG(x0, 196, x0 + 72, 206, x0 + 72, 276, x0, 286), C.dark),                             // eyepiece
      L(PG(x1 - 92, 206, x1, 214 - bell, x1, 266 + bell, x1 - 92, 274), col || C.metal),         // objective bell
      L(R(x1 - 10, 216 - bell, 12, 48 + bell * 2, 5), C.glass),                                // lens
      L(R(236, 178, 40, 40, 8), C.dark), L(R(228, 168, 56, 16, 6), C.black),                   // turret
    ];
  };
  // a sight with a window, from the front: what stands beside it, its foot, the hood, the glass, the marks of its own reticle
  P.front = (outer, inner, col, foot, marks, side) => [
    ...(side || []), ...foot, EV(outer + inner, col), L(inner, C.glass, { o: 0.45 }), ...marks,
  ];
  P.foot = (w) => [L(R(256 - w / 2, 358, w, 44, 10), C.dark), L(R(256 - w / 2 - 26, 394, w + 52, 34, 10), C.black)];
  // a scope from the side. o: x0, x1 its ends, h the tube's height, eye [length, height], bell [length, height, straight part], col, lens
  P.tube = (o, more) => {
    const y = 240, [el, eh] = o.eye, [bl, bh, bs] = o.bell, xb = o.x1 - bl;
    return [
      L(R(o.x0 + el - 20, y - o.h / 2, xb - o.x0 - el + 40, o.h, 8), o.col),
      L(PG(o.x0 + 14, y - eh / 2, o.x0 + el - 22, y - eh / 2, o.x0 + el, y - o.h / 2, o.x0 + el, y + o.h / 2, o.x0 + el - 22, y + eh / 2, o.x0 + 14, y + eh / 2), o.col),
      L(R(o.x0, y - eh / 2 - 3, 26, eh + 6, 7), C.black),
      L(PG(xb, y - o.h / 2, o.x1 - bs, y - bh / 2, o.x1, y - bh / 2, o.x1, y + bh / 2, o.x1 - bs, y + bh / 2, xb, y + o.h / 2), o.col),
      ...(o.lens ? [L(R(o.x1 - 6, y - bh / 2 + 3, 13, bh - 6, 5), o.lens)] : []), ...more,
    ];
  };
  // muzzle devices (a stub of barrel on the left)
  const stub = L(R(24, 230, 140, 52, 12), C.black);
  // barrels
  P.barrel = (y, h, x0, x1, col) => [L(R(x0, y, x1 - x0, h, Math.min(20, h / 2)), col || C.metal), L(R(x0 + 10, y - 16, 44, h + 32, 10), C.dark)];
  // magazines
  P.mag = (col, x) => { x = x || 0; return [L(PG(196 + x, 70, 300 + x, 70, 336 + x, 400, 232 + x, 420), col || C.dark), L(R(214 + x, 412, 140, 34, 10), C.black), L(R(204 + x, 54, 88, 26, 6), C.brass)]; };
  // under-barrel: the rail clamp on top
  const clamp = [L(R(96, 108, 320, 46, 10), C.black)];
  // stocks (butt on the left)
  P.stock = [L(PG(40, 150, 140, 150, 476, 214, 476, 298, 140, 330, 40, 362), C.dark), L(R(16, 140, 46, 232, 14), C.rubber)];
  // cartridges (upright)
  P.round = (tip, casing) => [
    L(R(200, 214, 112, 236, 10), casing || C.brass), L(PG(200, 214, 312, 214, 296, 180, 216, 180), casing || C.brass),
    L(PG(216, 180, 296, 180, 290, 116, 256, 52, 222, 116), tip), L(R(188, 440, 136, 26, 6), mix(casing || C.brass, '#000000', 0.25)),
  ];
  // the trigger group
  P.trigger = (col) => [
    L(PG(318, 150, 420, 150, 470, 430, 372, 446), C.wood),                                     // grip
    EV(R(96, 150, 300, 214, 96) + R(136, 96, 220, 226, 70), C.dark),                           // guard (open at the top)
    L(R(40, 100, 432, 74, 18), C.black),                                                     // receiver
    L(PG(206, 170, 256, 170, 270, 248, 244, 318, 214, 304, 228, 244), col || '#d8dee6'),       // the trigger itself
  ];
  const ATT = {
    // optics: each in the outline and the colours of the sight itself (optics.js)
    o_reddot: P.front(R(134, 98, 244, 270, 38), R(164, 128, 184, 208, 20), C.metal, P.foot(180), [L(O(256, 226, 25), C.red)], [L(R(366, 262, 50, 72, 12), C.dark)]),
    o_reflex: P.front(R(76, 112, 360, 228, 46), R(102, 138, 308, 176, 28), C.metal, [L(PG(104, 330, 408, 330, 446, 376, 66, 376), C.dark), L(R(130, 372, 252, 46, 10), C.black)],
      [L(O(256, 226, 19), C.orange), L(R(249, 158, 14, 32, 5) + R(249, 262, 14, 32, 5) + R(188, 219, 32, 14, 5) + R(292, 219, 32, 14, 5), C.orange)]),
    o_holo: P.front(O(256, 222, 144), O(256, 222, 112), C.metal, P.foot(150), [EV(O(256, 222, 66) + O(256, 222, 52), C.red), L(O(256, 222, 18), C.red), L(R(249, 138, 14, 24, 4) + R(249, 282, 14, 24, 4) + R(172, 215, 24, 14, 4) + R(316, 215, 24, 14, 4), C.red)], [L(R(388, 182, 46, 80, 10), C.dark)]),
    o_hunter: P.front(R(72, 100, 368, 258, 70), R(102, 130, 308, 198, 46), C.copper, [L(R(136, 346, 240, 52, 10), C.copper), L(R(172, 356, 168, 30, 6), C.black), L(R(120, 394, 272, 32, 10), C.black)],
      [L(O(256, 229, 19), C.orange), L('M302.7 182.3A66 66 0 0 1 302.7 275.7L292.8 265.8A52 52 0 0 0 292.8 192.2ZM209.3 182.3A66 66 0 0 0 209.3 275.7L219.2 265.8A52 52 0 0 1 219.2 192.2Z', C.orange), L(O(256, 371, 9), C.orange)]),
    o_seer: P.front(PG(136, 96, 376, 96, 440, 160, 440, 292, 376, 356, 136, 356, 72, 292, 72, 160), PG(148, 126, 364, 126, 410, 172, 410, 280, 364, 326, 148, 326, 102, 280, 102, 172), '#6f8ba0', [L(R(136, 346, 240, 52, 10), '#546a7a'), L(R(120, 394, 272, 32, 10), C.black)],
      [L(O(256, 226, 18), '#5ae8ff'), L(PG(170, 154, 214, 154, 214, 168, 184, 168, 184, 194, 170, 194) + PG(342, 154, 342, 194, 328, 194, 328, 168, 298, 168, 298, 154) + PG(170, 298, 170, 258, 184, 258, 184, 284, 214, 284, 214, 298) + PG(342, 298, 298, 298, 298, 284, 328, 284, 328, 258, 342, 258), '#5ae8ff'), L(R(224, 364, 64, 14, 5), '#5ae8ff')],
      [L(R(66, 348, 84, 60, 16), C.dark), L(R(362, 348, 84, 60, 16), C.dark)]),
    o_god: P.front(R(70, 92, 372, 266, 108), R(104, 126, 304, 198, 78), '#d8c69a', [L(PG(128, 340, 384, 340, 354, 400, 158, 400), '#d8c69a'), L(R(196, 362, 120, 26, 6), C.black), L(R(120, 394, 272, 32, 10), C.black)],
      [L('M302.3 169.8A72 72 0 1 1 209.7 169.8L218.7 180.6A58 58 0 1 0 293.3 180.6Z', '#ffe9a8'), L(O(256, 225, 18), '#ffe9a8'), L(R(214, 370, 84, 10, 4), C.gold)]),
    o_x2: [L(R(150, 300, 214, 34, 8), C.black), L(PG(186, 270, 330, 270, 346, 306, 170, 306), C.dark), L(R(128, 180, 60, 112, 10), C.metal), L(R(108, 174, 36, 124, 10), C.black), L(PG(176, 180, 204, 158, 314, 158, 338, 180, 338, 290, 314, 306, 204, 306, 176, 290), C.metal), L(R(206, 146, 108, 16, 6), C.orange), L(O(258, 234, 20), C.dark), L(PG(330, 188, 356, 172, 392, 172, 392, 300, 356, 300, 330, 284), C.metal), L(R(384, 170, 16, 132, 5), C.white), L(R(398, 178, 12, 116, 5), '#a58cff')],
    o_2x: P.tube({ x0: 92, x1: 416, h: 58, eye: [100, 86], bell: [92, 98, 34], col: C.dark, lens: C.glass }, [L(R(186, 196, 32, 88, 7), C.metal), L(R(238, 162, 46, 46, 8), C.metal), L(O(261, 240, 19), C.metal), L(PG(212, 266, 240, 266, 250, 326, 202, 326), C.black), L(PG(296, 266, 324, 266, 334, 326, 286, 326), C.black)]),
    o_marksman: P.tube({ x0: 62, x1: 424, h: 54, eye: [104, 84], bell: [104, 100, 40], col: '#d0ae74', lens: '#a58cff' }, [L(R(158, 198, 30, 84, 7), C.black), L(R(232, 134, 44, 76, 8), '#d0ae74'), L(R(228, 128, 52, 18, 6), C.black), L(O(254, 240, 18), C.metal), L(PG(196, 206, 224, 206, 224, 274, 236, 326, 184, 326, 196, 274), C.black), L(PG(290, 206, 318, 206, 318, 274, 330, 326, 278, 326, 290, 274), C.black), L(R(420, 116, 18, 74, 8), C.black)]),
    o_4x: P.tube({ x0: 42, x1: 470, h: 46, eye: [104, 74], bell: [136, 88, 84], col: C.dark, lens: C.glass }, [L(R(136, 203, 26, 74, 6), C.metal), L(R(238, 172, 38, 44, 7), C.dark), L(O(257, 240, 16), C.metal), L(R(392, 194, 12, 92, 4), C.metal), L(PG(188, 212, 214, 212, 214, 268, 224, 318, 178, 318, 188, 268), C.metal), L(PG(296, 212, 322, 212, 322, 268, 332, 318, 286, 318, 296, 268), C.metal)]),
    o_vario: P.tube({ x0: 58, x1: 454, h: 62, eye: [128, 108], bell: [84, 72, 70], col: '#5f7b90', lens: '#a58cff' }, [L(R(162, 184, 46, 112, 8), C.metal), L(R(174, 162, 20, 32, 5), C.brass), L(R(256, 162, 46, 54, 8), '#5f7b90'), L(O(279, 240, 19), C.metal), L(R(418, 200, 16, 80, 4), C.brass), L(R(222, 204, 24, 78, 5), C.black), L(R(322, 204, 24, 78, 5), C.black), EV(PG(206, 280, 362, 280, 380, 330, 188, 330) + R(232, 294, 40, 18, 8) + R(296, 294, 40, 18, 8), C.black)]),
    o_8x: P.tube({ x0: 20, x1: 492, h: 50, eye: [112, 84], bell: [176, 104, 122], col: C.black }, [L(R(116, 194, 34, 92, 6), C.copper), L(R(226, 156, 44, 62, 7), C.dark), L(R(222, 148, 52, 16, 5), C.copper), L(O(248, 240, 24), C.dark), L(R(368, 184, 14, 112, 4), C.copper), L(R(484, 184, 14, 112, 5), C.dark), L(R(184, 210, 24, 72, 5), C.dark), L(R(290, 210, 24, 72, 5), C.dark), L(R(160, 278, 180, 40, 8), C.dark)]),
    // muzzles
    m_supp: [stub, L(R(150, 194, 330, 124, 44), C.dark), L(R(214, 194, 14, 124), C.black), L(R(410, 194, 14, 124), C.black)],
    m_supp2: [stub, L(R(150, 194, 330, 124, 44), '#5a4a7a'), L(R(200, 246, 240, 20, 10), C.purple, { o: 0.9 }), badge('sparkles', C.purple)],
    m_comp: [stub, EV(R(156, 204, 224, 104, 18) + R(204, 222, 22, 68, 10) + R(250, 222, 22, 68, 10) + R(296, 222, 22, 68, 10), C.metal), L(R(370, 214, 44, 84, 12), C.dark)],
    m_brake: [stub, EV(R(156, 186, 270, 140, 22) + R(196, 208, 200, 26, 12) + R(196, 278, 200, 26, 12), C.metal), L(R(420, 220, 40, 72, 10), C.dark)],
    m_flash: [stub, L(R(150, 208, 96, 96, 14), C.metal), L(R(240, 208, 200, 20, 8), C.dark), L(R(240, 244, 210, 22, 8), C.dark), L(R(240, 282, 200, 22, 8), C.dark)],
    m_choke: [stub, L(R(150, 220, 230, 72, 20), C.metal), L(PG(372, 220, 470, 186, 470, 326, 372, 292), C.dark)],
    m_duck: [L(R(24, 234, 120, 44, 10), C.black), L(R(128, 214, 62, 84, 12), C.dark), L(PG(186, 222, 300, 196, 452, 116, 452, 396, 300, 316, 186, 290), C.metal), L(PG(214, 250, 436, 250, 436, 262, 214, 262), C.dark), L(PG(214, 238, 432, 160, 436, 172, 216, 246), C.dark), L(PG(214, 274, 432, 352, 436, 340, 216, 266), C.dark), L(R(440, 104, 34, 304, 10), C.copper)],
    m_amp: [stub, L(PG(150, 222, 290, 222, 466, 150, 466, 362, 290, 290, 150, 290), C.copper), L(R(288, 206, 22, 100, 8), C.dark)],
    m_nozzle: [stub, L(R(150, 214, 150, 84, 18), C.dark), L(PG(296, 226, 420, 190, 420, 322, 296, 286), C.copper), badge('flame', C.orange)],
    // barrels
    b_long: [...P.barrel(234, 44, 20, 490), L(R(452, 200, 16, 36, 4), C.dark)],
    b_short: P.barrel(222, 68, 140, 380),
    b_heavy: P.barrel(200, 112, 40, 474, C.dark),
    b_fluted: [...P.barrel(214, 84, 40, 474), EV(R(110, 228, 350, 56, 20) + R(130, 238, 300, 10, 5) + R(130, 264, 300, 10, 5), C.metal)],
    b_match: [...P.barrel(238, 36, 20, 490), badge('crosshair', C.red)],
    b_rifled: [...P.barrel(214, 84, 40, 474), ...[0, 1, 2, 3, 4].map((i) => L(PG(130 + i * 66, 300, 160 + i * 66, 300, 190 + i * 66, 212, 160 + i * 66, 212), C.black, { o: 0.75 }))],
    b_master: [...P.barrel(214, 84, 40, 474, C.gold), L(R(150, 244, 260, 24, 12), '#b8862a'), badge('fleur-de-lys', C.gold)],
    b_ceramic: [...P.barrel(214, 84, 40, 474, '#e8e4dc'), L(R(160, 214, 16, 84), C.dark), L(R(300, 214, 16, 84), C.dark)],
    b_water: [...P.barrel(238, 36, 20, 494), L(R(96, 180, 324, 152, 30), C.metal), ...[0, 1, 2, 3].map((i) => L(R(126, 200 + i * 31, 264, 12, 6), C.dark)), L(R(78, 170, 40, 172, 10), C.brass), L(R(398, 170, 40, 172, 10), C.brass), L(R(330, 128, 50, 48, 8), C.brass)],
    b_blast: [L(R(70, 168, 360, 176, 40), C.dark), L(R(400, 150, 70, 212, 20), C.metal), badge('bright-explosion', C.orange)],
    // magazines
    g_ext: [...P.mag(), L(R(236, 120, 14, 250, 6), C.brass, { o: 0.65 })],
    g_drum: [EV(O(256, 300, 160) + O(256, 300, 58), C.dark), L(O(256, 300, 40), C.metal), L(R(212, 58, 92, 120, 12), C.black)],
    g_hot: [...P.mag('#33343a'), L(PG(219, 290, 320, 278, 334, 398, 231, 418), '#101012'), ...[0, 1, 2].map((i) => L(R(232 + i * 5, 298 + i * 35, 50, 24, 5), C.brass)), ...[0, 1, 2].map((i) => L(PG(282 + i * 5, 298 + i * 35, 302 + i * 5, 303 + i * 35, 310 + i * 5, 310 + i * 35, 302 + i * 5, 317 + i * 35, 282 + i * 5, 322 + i * 35), '#e0402c')), L(R(206, 270, 116, 14, 5), C.metal), L(R(206, 406, 160, 46, 12), '#b8302a')],
    g_loader: [L(O(256, 256, 186), C.dark), ...[0, 1, 2, 3, 4, 5].flatMap((i) => { const a = i * Math.PI / 3 + Math.PI / 6, x = 256 + Math.cos(a) * 118, y = 256 + Math.sin(a) * 118; return [L(O(x, y, 50), C.brass), L(O(x, y, 32), C.copper)]; }), L(O(256, 256, 52), C.metal), L(R(214, 246, 84, 20, 8), C.black)],
    g_quick: [...P.mag(), badge('power-lightning', '#ffe14a')],
    g_dual: [...P.mag(C.dark, -70), ...P.mag(C.dark, 70).slice(0, 1), L(R(110, 250, 300, 46, 10), '#c08a40')],
    g_bottom: [...P.mag('#5a4a7a'), badge('infinity', C.purple)],
    g_belt: [0, 1, 2, 3, 4].flatMap((i) => [L(R(70 + i * 76, 190 + i * 30, 52, 150, 8), C.brass), L(PG(70 + i * 76, 190 + i * 30, 122 + i * 76, 190 + i * 30, 96 + i * 76, 134 + i * 30), C.copper)]).concat([L(PG(60, 290, 470, 410, 470, 440, 60, 320), C.black)]),
    g_fuel: [L(R(150, 110, 212, 340, 70), '#b0503a'), L(R(222, 54, 68, 70, 12), C.dark), L(R(150, 200, 212, 26), C.black), badge('flame', C.orange)],
    // under-barrel
    u_vgrip: [...clamp, L(R(198, 150, 116, 290, 46), C.dark), L(R(198, 230, 116, 14), C.black), L(R(198, 300, 116, 14), C.black)],
    u_agrip: [...clamp, L(PG(110, 150, 410, 150, 300, 336, 196, 336), C.dark)],
    u_laser: [...clamp, L(R(110, 150, 230, 116, 22), C.dark), L(O(338, 208, 30), C.red), L(R(338, 196, 170, 24, 12), C.red, { o: 0.8 })],
    u_bipod: [...clamp, L(PG(214, 150, 254, 150, 136, 462, 96, 462), C.dark), L(PG(258, 150, 298, 150, 416, 462, 376, 462), C.dark), L(R(214, 150, 84, 60, 10), C.black)],
    u_stab: [...clamp, L(R(236, 150, 40, 80, 8), C.black), EV(O(256, 326, 122) + O(256, 326, 80), C.metal), L(R(160, 314, 192, 24, 12), C.glass)],
    u_handstop: [...clamp, L(PG(150, 150, 362, 150, 362, 238, 296, 290, 270, 290), C.dark)],
    // stocks
    k_light: [L(R(250, 226, 236, 56, 20), C.dark), EV(PG(36, 150, 270, 206, 270, 300, 36, 362) + PG(84, 196, 226, 232, 226, 276, 84, 318), C.metal)],
    k_heavy: P.stock,
    k_tac: [EV(R(220, 220, 266, 66, 24) + R(250, 240, 24, 26, 8) + R(296, 240, 24, 26, 8) + R(342, 240, 24, 26, 8), C.dark), L(PG(36, 150, 240, 182, 240, 322, 36, 362), C.metal), L(R(14, 142, 44, 228, 12), C.rubber)],
    k_skel: [EV(PG(36, 150, 140, 150, 476, 214, 476, 298, 140, 330, 36, 362) + PG(96, 196, 300, 222, 96, 252) + PG(96, 272, 300, 282, 96, 312), C.metal), L(R(14, 142, 44, 228, 12), C.rubber)],
    k_buffer: [L(R(14, 142, 50, 232, 14), C.rubber), L(PG(60, 150, 160, 168, 160, 300, 118, 350, 60, 360), C.dark), L(R(150, 220, 330, 26, 8), '#c9ced4'), ...[0, 1, 2, 3, 4, 5, 6].map((i) => L(PG(176 + i * 36, 194, 190 + i * 36, 194, 208 + i * 36, 272, 194 + i * 36, 272), C.brass)), L(R(436, 184, 54, 98, 10), C.dark), L(R(180, 304, 170, 40, 14), C.metal), L(R(346, 316, 116, 16, 6), '#c9ced4')],
    k_cheek: [...P.stock, L(R(110, 120, 220, 54, 22), '#9a4a3a')],
    // ammunition
    a_hollow: [...P.round('#c87a4a'), L(O(256, 76, 22), C.black)],
    a_ap: [...P.round('#7aa6d8', '#b8c0c8'), L(PG(236, 120, 276, 120, 256, 40), '#d8e4f0')],
    a_reduced: [...P.round('#c8b48a'), badge('feather', '#e8dcc0')],
    a_match: [...P.round('#d8a040'), badge('crosshair', C.red)],
    a_toxic: [...P.round('#86d040'), badge('biohazard', C.green)],
    a_sabot: [...P.round('#9aa4b0', '#c8d0d8'), badge('aerodynamic-harpoon', '#c9d2dc')],
    a_explo: [...P.round('#e04040'), badge('bright-explosion', C.orange)],
    a_rico: [...P.round('#c8a070'), badge('ricochet', '#8fd0ff')],
    a_silver: P.round('#eef2f6', '#c8d0d8'),
    a_slug: [L(R(176, 64, 160, 318, 18), '#c83a30'), L(R(170, 362, 172, 102, 12), C.brass), L(R(176, 64, 160, 26, 10), '#e05a48'), L(R(166, 450, 180, 22, 6), '#a07a30')],
    a_prox: [L(R(172, 258, 168, 190, 14), '#a6a9ad'), L(R(162, 430, 188, 30, 6), '#7b7e83'), L(PG(172, 236, 340, 236, 336, 190, 304, 134, 208, 134, 176, 190), '#4b5a68'), L(R(172, 234, 168, 26, 5), C.brass), L(PG(210, 136, 302, 136, 298, 104, 280, 74, 232, 74, 214, 104), '#ddd6c2'), EV(PG(116, 128, 132, 132, 152, 76, 196, 40, 188, 26, 138, 66) + PG(396, 128, 380, 132, 360, 76, 316, 40, 324, 26, 374, 66), '#8fd0ff')],
    a_pierce: [...P.round('#c8d0d8'), badge('arrowhead', '#c9d2dc')],
    a_bleed: [...P.round('#8a8f98'), L(PG(222, 116, 206, 134, 222, 150), '#8a8f98'), L(PG(290, 116, 306, 134, 290, 150), '#8a8f98'), badge('gears', '#c8ccd2')], // 破砕弾 (it was 鋸歯弾, the bleeding round)
    a_tracer: [L(PG(150, 470, 200, 470, 236, 300, 216, 300), '#ff7a30', { o: 0.75 }), ...P.round('#ff5030').map((l) => Object.assign({}, l, { s: 0.86, x: 60, y: 10 }))],
    a_hunter: [...P.round('#a07a50'), badge('bullseye', C.red)],
    // triggers
    t_match: [...P.trigger(C.gold), badge('checkered-flag', C.white)],
    t_hair: [...P.trigger(), badge('feather', '#e8f0ff')],
    t_auto: [...P.trigger(), badge('cycle', '#8fd0ff')],
    t_bolt: [...P.trigger(), badge('gears', '#b8c0c8')],
    t_crit: [...P.trigger('#e05050'), badge('spiky-explosion', '#ff6060')],
    t_charge: [...P.trigger(), badge('battery-75', '#8fe060')],
    t_spin: [...P.trigger(), badge('vortex', '#8fb0ff')],
  };
  // long parts lie diagonally across the tile (like most game icons), short ones are just zoomed a little
  const TILT = { o_: [1.14, -28], m_: [1.26, -30], b_: [1.16, -35], g_: [1.12, 10], u_: [1.14, 0], k_: [1.08, -28], a_: [1.06, 22], t_: [1.0, 0] };
  const ZOOM = { o_x2: 1.34, o_2x: 1.32, o_marksman: 1.14, o_8x: 1.1, b_short: 1.8, b_heavy: 1.08, b_blast: 1.08, m_amp: 1.22, m_nozzle: 1.28, m_duck: 1.08, k_buffer: 1, u_handstop: 1.4, u_agrip: 1.25 };
  for (const id in ATT) {
    const t = TILT[id.slice(0, 2)]; if (!t) continue;
    if (['o_reddot', 'o_reflex', 'o_holo', 'o_hunter', 'o_seer', 'o_god'].includes(id)) { ATT[id] = Z(ATT[id], 1.06, 0); continue; }
    if (id === 'g_belt' || id === 'g_drum' || id === 'g_fuel' || id === 'g_loader' || id === 'a_slug' || id === 'a_tracer') { ATT[id] = Z(ATT[id], 1.04, id === 'a_slug' ? 18 : 0); continue; }
    ATT[id] = Z(ATT[id], ZOOM[id] || t[0], t[1]);
  }
  const SLOT_ICON = { optic: 'o_4x', muzzle: 'm_supp', barrel: 'b_long', mag: 'g_ext', under: 'u_vgrip', stock: 'k_heavy', ammo: 'a_hollow', trigger: 'P_trigger' };
  ATT.P_trigger = P.trigger();
  ATT.a_round = Z(P.round('#c87a4a'), 1.02, 22);
  SLOT_ICON.ammo = 'a_round';

  // guns the icon set has no good silhouette for are drawn here (side views, then tilted like the others). f = finish colour
  const GUNX = {
    sniper: (f) => [
      L(PG(16, 252, 120, 236, 196, 250, 196, 300, 120, 322, 26, 334), C.wood), L(R(186, 236, 124, 50, 10), f), L(R(300, 252, 196, 18, 8), C.dark), L(R(476, 244, 30, 34, 6), C.black),
      L(PG(200, 284, 238, 284, 226, 344, 194, 344), C.wood), L(R(250, 286, 10, 22, 4), C.dark), L(O(255, 312, 9), C.dark),
      L(R(222, 220, 12, 20, 3), C.black), L(R(300, 220, 12, 20, 3), C.black), L(R(196, 196, 152, 28, 14), C.black), L(PG(176, 190, 204, 196, 204, 224, 176, 230), C.black), L(PG(340, 196, 380, 186, 380, 234, 340, 224), C.black), L(R(376, 190, 6, 40, 3), C.glass),
      L(PG(402, 268, 410, 268, 434, 334, 426, 334), C.dark), L(PG(394, 268, 402, 268, 380, 334, 372, 334), C.dark),
    ],
    dmr: (f) => [
      L(PG(20, 252, 120, 238, 186, 250, 186, 300, 120, 318, 28, 330), C.black), L(R(176, 236, 150, 52, 10), f), L(R(320, 248, 150, 22, 8), C.dark), L(R(300, 244, 60, 32, 8), C.black),
      L(PG(196, 286, 232, 286, 222, 344, 190, 344), C.black), L(PG(260, 286, 300, 286, 312, 352, 276, 360), C.dark),
      L(R(214, 218, 12, 20, 3), C.black), L(R(282, 218, 12, 20, 3), C.black), L(R(196, 198, 116, 24, 12), C.black), L(PG(306, 196, 336, 190, 336, 226, 306, 220), C.black), L(R(332, 194, 6, 30, 3), C.glass),
    ],
    shotgun: (f) => [
      L(PG(16, 248, 140, 232, 140, 296, 26, 324), C.wood), L(R(130, 230, 112, 56, 12), f), L(R(236, 234, 260, 22, 9), C.dark), L(R(236, 262, 206, 18, 8), C.black),
      L(R(300, 254, 96, 34, 12), C.wood), L(PG(150, 284, 190, 284, 178, 344, 144, 344), C.wood), L(R(486, 228, 10, 10, 3), C.metal),
    ],
    gl: (f) => [
      L(PG(16, 244, 132, 228, 132, 300, 26, 322), C.black), EV(R(140, 204, 128, 112, 30) + R(158, 222, 92, 10, 5) + R(158, 290, 92, 10, 5), f), L(R(258, 218, 214, 82, 22), C.dark), L(R(458, 208, 32, 102, 8), C.black),
      L(PG(184, 312, 226, 312, 216, 376, 178, 376), C.black), L(R(300, 196, 70, 20, 6), C.black),
    ],
    carbine: (f) => [
      EV(PG(20, 222, 132, 210, 132, 292, 30, 318) + PG(54, 240, 108, 234, 108, 272, 58, 284), C.black), L(PG(124, 198, 300, 198, 300, 292, 252, 292, 124, 282), C.dark), L(R(204, 216, 74, 26, 12), C.black), L(R(212, 221, 44, 16, 3) + PG(256, 221, 274, 229, 256, 237), C.brass),
      L(R(292, 268, 122, 22, 8), C.black), L(R(292, 196, 134, 74, 6), f), L(R(318, 190, 16, 86, 4) + R(352, 190, 16, 86, 4) + R(386, 190, 16, 86, 4), C.dark), L(R(418, 190, 13, 86, 4), C.brass), L(PG(431, 194, 462, 188, 492, 174, 492, 292, 462, 278, 431, 272), C.dark), L(R(484, 172, 14, 122, 5), C.brass),
      L(PG(156, 280, 196, 280, 184, 354, 146, 354), C.black), L(PG(212, 284, 296, 284, 306, 396, 226, 402), C.dark), L(R(228, 312, 56, 13, 6) + R(231, 335, 56, 13, 6) + R(234, 358, 56, 13, 6), C.brass),
      L(R(134, 184, 160, 16, 4), C.dark), L(R(146, 156, 11, 32, 3), C.black), L(R(420, 160, 10, 32, 3), C.black),
    ],
    rail: (f) => [
      L(PG(16, 240, 128, 226, 128, 292, 26, 322), C.black), L(R(116, 214, 236, 84, 24), f), L(R(330, 206, 176, 16, 6), C.dark), L(R(330, 290, 176, 16, 6), C.dark),
      L(R(340, 230, 156, 52, 22), '#7fe8ff', { o: 0.95 }), L(R(166, 204, 16, 104, 6), C.copper), L(R(206, 204, 16, 104, 6), C.copper), L(R(246, 204, 16, 104, 6), C.copper),
      L(PG(170, 296, 214, 296, 200, 360, 162, 360), C.black),
    ],
    tesla: (f) => [
      L(PG(16, 242, 120, 230, 120, 290, 26, 316), C.black), L(R(108, 222, 220, 70, 24), f), L(R(292, 206, 20, 102, 8), C.copper), L(R(322, 206, 20, 102, 8), C.copper), L(R(352, 206, 20, 102, 8), C.copper),
      L(PG(378, 230, 476, 204, 482, 218, 388, 248), C.dark), L(PG(378, 284, 476, 310, 482, 296, 388, 266), C.dark), L(O(468, 257, 24), '#9af0ff'),
      L(PG(150, 288, 192, 288, 180, 352, 142, 352), C.black),
    ],
    nail: (f) => [
      L(R(130, 198, 230, 94, 20), f), L(R(350, 224, 104, 42, 10), C.dark), L(R(444, 234, 36, 22, 6), C.black), L(PG(196, 288, 248, 288, 238, 384, 186, 384), C.black),
      L(PG(250, 292, 356, 292, 338, 334, 242, 334), C.brass), ...[0, 1, 2, 3, 4].map((i) => L(R(256 + i * 18, 296, 6, 32, 2), C.dark)),
    ],
    lmg: (f) => [
      L(PG(16, 246, 128, 232, 150, 252, 150, 296, 128, 314, 26, 326), C.black), L(R(140, 224, 170, 66, 12), f), L(R(304, 240, 196, 24, 9), C.dark), L(R(296, 230, 104, 44, 10), C.black),
      L(R(196, 288, 92, 74, 10), C.dark), L(PG(160, 288, 198, 288, 188, 346, 154, 346), C.black), L(R(160, 204, 110, 22, 8), C.black),
      L(PG(420, 262, 428, 262, 452, 336, 444, 336), C.dark), L(PG(412, 262, 420, 262, 398, 336, 390, 336), C.dark),
    ],
    rocket: (f) => [
      L(R(40, 226, 380, 60, 26), f), L(R(20, 220, 40, 72, 12), C.dark), L(R(380, 216, 44, 80, 12), C.dark),
      L(PG(424, 230, 470, 230, 506, 256, 470, 282, 424, 282), '#c84a3a'), L(PG(176, 284, 214, 284, 204, 346, 168, 346), C.black), L(PG(260, 284, 296, 284, 290, 330, 256, 330), C.black),
      L(R(200, 194, 70, 34, 8), C.black), L(R(262, 200, 10, 22, 3), C.glass),
    ],
    // (a drum-fed self-loader: the icon set's sawed-off read as a two-barrel break gun)
    autoshotgun: (f) => [
      L(PG(16, 248, 128, 234, 128, 296, 26, 322), C.black), L(R(120, 228, 180, 60, 12), f), L(R(292, 236, 200, 24, 9), C.dark), L(R(292, 262, 150, 16, 7), C.black),
      L(O(236, 318, 40), C.dark), L(O(236, 318, 16), C.black), L(PG(150, 284, 190, 284, 178, 346, 144, 346), C.black), L(R(470, 222, 10, 14, 3), C.metal), L(R(150, 212, 90, 18, 6), C.black),
    ],
    harpoon: (f) => [
      L(PG(16, 246, 128, 232, 128, 294, 26, 320), C.wood), L(R(118, 238, 160, 50, 14), f), L(R(270, 248, 140, 30, 12), C.dark), L(R(240, 256, 214, 14, 6), C.metal),
      L(PG(446, 236, 506, 263, 446, 290, 458, 263), C.metal), L(PG(150, 286, 190, 286, 178, 346, 144, 346), C.wood),
    ],
  };
  // The kinds of gun flat and level, in one colour (the text's), as wide as they are long: what a part that goes on a few guns only is
  // marked with (nui.js N.only). The last three are no kind but a way to shoot: one round, a run of them, a bolt worked by hand
  const RND = (y) => R(96, y, 210, 58, 8) + `M322 ${y}C392 ${y} 430 ${y + 16} 448 ${y + 29}C430 ${y + 42} 392 ${y + 58} 322 ${y + 58}Z`;
  const LEVEL = {
    revolver: (f) => [L(R(236, 206, 256, 34, 8), f), L(R(236, 236, 190, 16, 6), f), L(R(472, 192, 12, 18, 3), f), L(R(150, 200, 96, 80, 14), f), L(PG(150, 206, 96, 184, 84, 200, 116, 236, 60, 352, 78, 372, 134, 380, 166, 290), f), EV(PG(166, 274, 254, 274, 246, 334, 180, 334) + PG(180, 286, 240, 286, 236, 322, 188, 322), f)],
    smg: (f) => [L(PG(16, 212, 140, 222, 140, 250, 62, 262, 52, 316, 20, 316), f), L(R(132, 206, 206, 60, 10), f), L(R(330, 216, 112, 40, 12), f), L(R(436, 228, 60, 16, 5), f), L(PG(166, 260, 212, 260, 200, 344, 156, 344), f), L('M256 262L306 262C308 306 318 344 336 376L288 384C268 344 258 306 256 262Z', f), L(R(412, 192, 12, 28, 3), f), L(R(158, 190, 26, 20, 4), f)],
    minigun: (f) => [L(R(70, 200, 180, 112, 24), f), ...[0, 1, 2, 3].map((i) => L(R(240, 204 + i * 28, 262, 18, 5), f)), L(R(262, 194, 22, 122, 6), f), L(R(452, 194, 22, 122, 6), f), L(PG(28, 236, 76, 236, 76, 372, 20, 372), f), EV(R(112, 160, 112, 46, 10) + R(128, 176, 80, 30, 6), f)],
    flame: (f) => [L(R(24, 188, 212, 76, 36), f), L(R(24, 274, 212, 76, 36), f), L(R(228, 222, 150, 38, 10), f), L(R(366, 212, 44, 58, 8), f), L(PG(268, 254, 314, 254, 300, 344, 256, 344), f), L('M418 240C436 206 452 222 470 184C478 208 506 216 504 246C502 280 470 296 446 284C428 276 418 262 418 240Z', f)],
    single: (f) => [L(RND(252), f)],
    auto: (f) => [0, 1, 2].map((i) => L(RND(178 + i * 74), f)),
    slow: (f) => [L(R(24, 236, 330, 58, 20), f), L(R(338, 248, 140, 34, 8), f), L(PG(196, 272, 232, 272, 268, 352, 236, 366), f), L(O(262, 362, 26), f)],
  };
  const BOX = { sniper: [14, 184, 484, 164], shotgun: [14, 224, 484, 124], gl: [14, 192, 478, 188], carbine: [16, 156, 484, 250], rail: [14, 200, 494, 164], nail: [126, 194, 330, 194], lmg: [14, 200, 488, 150], revolver: [56, 180, 440, 196], smg: [14, 186, 486, 202], minigun: [18, 156, 488, 220], flame: [22, 180, 484, 168], single: [90, 210, 364, 142], auto: [90, 172, 364, 218], slow: [22, 228, 460, 164] };
  IC.level = function (arch) {
    const ly = LEVEL[arch] ? LEVEL[arch]('#ffffff') : GUNX[arch] && GUNX[arch]('#ffffff'); if (!ly) return '';
    const lum = (c) => { const g = hexRgb(c); return (g[0] * 0.3 + g[1] * 0.59 + g[2] * 0.11) / 255; };
    const b = BOX[arch]; return `<svg viewBox="${b.join(' ')}" style="aspect-ratio:${b[2]}/${b[3]}" aria-hidden="true">${ly.map((l) => `<path${l.ev ? ' fill-rule="evenodd"' : ''} d="${l.d}" fill="currentColor" fill-opacity="${Math.min(1, 0.72 + 0.5 * lum(l.c)).toFixed(2)}"/>`).join('')}</svg>`;
  };
  // guns: silhouette per type, in the colour of the gun's finish
  const GUN = { pistol: 'colt-m1911', revolver: 'revolver', smg: 'mp5', rifle: 'ak47', burst: 'famas', autoshotgun: 'sawed-off-shotgun', minigun: 'minigun', crossbow: 'crossbow', flame: 'flamethrower' };
  const FINISH = { black: '#8a949f', steel: '#c3ccd6', brass: '#e2b257', bone: '#ebdfc4', gold: '#ffd34a', tan: '#c9a978', rust: '#c47a4e', wood: '#b47b48' };
  const MELEE = { fist: 'brass-knuckles', knife: 'bowie-knife', blade: 'broadsword', axe: 'battle-axe', blunt: 'flanged-mace', spear: 'barbed-spear', scythe: 'scythe' };
  // the maces with their shields (mace.js), one drawing each: the shield behind, seen from its front, the mace laid across it
  const MACEI = (() => {
    const C = [206, 306], ringA = (r0, r1, c) => EV(O(C[0], C[1], r0) + O(C[0], C[1], r1), c), pol = (r, a) => [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r], dots = (n, r, s, c, a0) => L(Array.from({ length: n }, (_, i) => { const p = pol(r, (a0 || 0) + i / n * Math.PI * 2); return O(p[0], p[1], s); }).join(''), c);
    const bar = (a, r0, r1, w0, w1) => { const c = Math.cos(a), s = Math.sin(a), q = (r, w) => [C[0] + c * r - s * w, C[1] + s * r + c * w]; return PG(...q(r0, -w0), ...q(r1, -w1), ...q(r1, w1), ...q(r0, w0)); }, four = (r0, r1, w0, w1, a0) => [0, 1, 2, 3].map((i) => bar((a0 || 0) + i * Math.PI / 2, r0, r1, w0, w1)).join('');
    const disc = (rim, face) => [L(O(C[0], C[1], 178), rim), L(O(C[0], C[1], 152), face)], boss = (c, c2) => [L(O(C[0], C[1], 54), c), L(O(C[0] - 12, C[1] - 12, 24), c2)];
    const haft = (c, wrap, pom) => [L(R(240, 150, 32, 300, 6), c), L(R(235, 330, 42, 112, 10), wrap), L([350, 376, 402].map((y) => R(235, y, 42, 7, 3)).join(''), '#241812'), L(R(228, 440, 56, 34, 14), pom), L(R(232, 316, 48, 16, 6), pom)];
    const lay = (sh, mc) => sh.concat(Z(mc, 1.04, 40));
    return {
      m_mace: lay([...disc('#6e7276', '#8a6440'), L([-96, -48, 0, 48, 96].map((x) => { const h = Math.sqrt(150 * 150 - x * x); return R(C[0] + x - 3, C[1] - h, 6, h * 2); }).join(''), '#4c3420'), L(four(0, 150, 20, 20), '#cfc4a4'), dots(8, 165, 8, '#c4c8cc', Math.PI / 8), ...boss('#7c8084', '#a8acb0')],
        [...haft('#8a6440', '#5a3a26', '#7c8084'), L(R(230, 158, 52, 20, 6), '#7c8084'), L(PG(214, 146, 192, 104, 196, 64, 222, 34, 290, 34, 316, 64, 320, 104, 298, 146), '#8c9094'), L([224, 256, 288].map((x) => PG(x - 7, 142, x - 9, 90, x - 5, 40, x + 5, 40, x + 9, 90, x + 7, 142)).join(''), '#b4b8bc'), L(R(242, 16, 28, 22, 8), '#7c8084')]),
      m_flange: lay([...disc('#8e949a', '#666c74'), L([0, 1, 2, 3, 4, 5].map((i) => bar(Math.PI / 6 + i * Math.PI / 3, 40, 156, 9, 6)).join(''), '#a4aab0'), dots(12, 165, 8, '#c89a4a', 0), ...boss('#9aa0a6', '#c8ccd0')],
        [...haft('#8e949a', '#5a3a26', '#a4aab0'), L(R(234, 192, 44, 12, 5), '#c89a4a'), L(PG(240, 168, 210, 142, 160, 90, 166, 70, 212, 40, 240, 26), '#aab0b6'), L(PG(272, 168, 302, 142, 352, 90, 346, 70, 300, 40, 272, 26), '#aab0b6'), L(PG(238, 172, 228, 88, 240, 22, 272, 22, 284, 88, 274, 172), '#d0d4d8'), L(R(244, 4, 24, 26, 9), '#8e949a')]),
      m_mstar: lay([...disc('#44484e', '#4e3828'), ringA(128, 120, '#8a7050'), dots(8, 98, 17, '#5a5e64', 0), dots(8, 98, 8, '#c4c8cc', 0), dots(16, 165, 6, '#a4a8ac', 0), ...boss('#5a5e64', '#8a8e94')],
        [...haft('#4a3424', '#6a4830', '#5a5e64'), L(R(232, 158, 48, 60, 7), '#5a5e64'), L(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = 256, y = 92; return PG(x + c * 54 - s * 15, y + s * 54 + c * 15, x + c * 98, y + s * 98, x + c * 54 + s * 15, y + s * 54 - c * 15); }).join(''), '#c4c8cc'), L(O(256, 92, 64), '#6e7278'), L([[256, 92], [228, 66], [284, 66], [228, 118], [284, 118]].map(([x, y]) => PG(x - 11, y + 8, x, y - 13, x + 11, y + 8)).join(''), '#c4c8cc')]),
      m_silvermace: lay([...disc('#c8ccd0', '#a2a8ae'), ringA(136, 129, '#34363c'), L(four(44, 128, 9, 26), '#e4e8ea'), dots(4, 98, 9, '#34363c', Math.PI / 4), ...boss('#c8ccd0', '#f2f4f6')],
        [...haft('#c0c4c8', '#3a2a22', '#c8ccd0'), L(R(234, 206, 44, 10, 4), '#34363c'), L('M240 168C206 162 206 140 182 128C154 112 154 84 178 76C196 70 206 56 212 38L240 28Z', '#c8ccd0'), L('M272 168C306 162 306 140 330 128C358 112 358 84 334 76C316 70 306 56 300 38L272 28Z', '#c8ccd0'), L(PG(240, 172, 230, 96, 242, 26, 270, 26, 282, 96, 272, 172), '#eef0f2'), L(O(200, 102, 9) + O(312, 102, 9), '#34363c'), L('M256 -6C274 8 272 24 264 30H248C240 24 238 8 256 -6Z', '#dce0e2')]),
      m_crozier: lay([...disc('#c89a3c', '#d2d6d8'), L([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => bar(Math.PI / 12 + i * Math.PI / 6, 60, 142, 2.5, 2.5)).join(''), '#8e9296'), L(four(44, 134, 10, 32), '#dcb050'), dots(4, 104, 11, '#dcb050', Math.PI / 4), ...boss('#c89a3c', '#8a1c22')],
        [...haft('#d8ccb0', '#8a7a60', '#c89a3c'), L(R(230, 236, 52, 16, 6), '#c89a3c'), L(PG(226, 214, 196, 184, 196, 156, 226, 128, 286, 128, 316, 156, 316, 184, 286, 214), '#c89a3c'), L([216, 256, 296].map((x) => PG(x, 146, x + 14, 170, x, 194, x - 14, 170)).join(''), '#f0d080'),
          L('M244 132V84C244 22 338 14 342 76C344 122 284 124 284 86C284 72 306 70 306 86L322 84C324 52 270 54 268 88V132Z', '#dcb050')]),
    };
  })();
  // the big wrenches (wrench.js), one drawing each, upright, then laid over
  const WRENCHI = (() => {
    const lay = (ly) => Z(ly, 1.06, 40), eye = (c) => EV(O(256, 470, 30) + O(256, 470, 12), c), wrap = (c, y0, y1) => [L(R(230, y0, 52, y1 - y0, 10), c), L(Array.from({ length: Math.floor((y1 - y0) / 20) }, (_, i) => PG(230, y0 + 10 + i * 20, 282, y0 + 2 + i * 20, 282, y0 + 8 + i * 20, 230, y0 + 16 + i * 20)).join(''), '#1c1410')];
    const saw = (x0, x1, y, h, n) => { const p = [x0, y]; for (let i = 0; i < n; i++) p.push(x0 + (x1 - x0) * (i + 0.5) / n, y + h, x0 + (x1 - x0) * (i + 1) / n, y); return PG(...p, x1, y - 8 * Math.sign(h), x0, y - 8 * Math.sign(h)); };
    return {
      m_wrench: lay([L(PG(212, 60, 246, 20, 330, 8, 372, 34, 384, 76, 356, 92, 248, 92, 248, 250, 212, 250), '#b0b6bc'), L(PG(212, 60, 246, 20, 330, 8, 352, 21, 262, 38, 230, 74, 230, 250, 212, 250), '#d4d8dc'), L(saw(252, 356, 92, 12, 8), '#8e949a'),
        L(PG(196, 150, 270, 150, 270, 136, 372, 136, 372, 172, 330, 196, 292, 236, 284, 330, 280, 440, 256, 462, 232, 440, 228, 330, 206, 250, 196, 226), '#a83424'), L(PG(238, 262, 268, 250, 268, 330, 244, 330), '#7a2018'), L(saw(268, 370, 136, -12, 8), '#c4c8cc'), eye('#a83424'),
        L(R(188, 172, 74, 40, 8), '#c4c8cc'), L([198, 210, 222, 234, 246].map((x) => R(x, 174, 5, 36, 2)).join(''), '#6e747a'), ...wrap('#4a3222', 344, 440)]),
      m_monkey: lay([L(PG(178, 40, 206, 12, 232, 24, 234, 96, 250, 122, 330, 122, 336, 160, 304, 208, 286, 300, 280, 450, 256, 474, 232, 450, 226, 300, 208, 208, 180, 160, 166, 96), '#a8aeb4'), L(PG(178, 40, 206, 12, 214, 16, 196, 60, 194, 110, 216, 170, 240, 300, 240, 440, 232, 450, 226, 300, 208, 208, 180, 160, 166, 96), '#d0d4d8'), L(PG(246, 116, 256, 100, 266, 34, 286, 20, 318, 34, 336, 76, 336, 116), '#c0c6ca'), L(PG(244, 230, 270, 230, 266, 326, 248, 326), '#54606c'),
        L(R(246, 134, 70, 32, 6), '#3a3e44'), L([252, 264, 276, 288, 300].map((x) => PG(x, 132, x + 7, 132, x + 11, 168, x + 4, 168)).join(''), '#e2b257'), eye('#a8aeb4'), ...wrap('#5a3a26', 340, 440), L(R(226, 332, 60, 10, 4) + R(226, 438, 60, 10, 4), '#c89a4a')]),
      m_chainwrench: lay([EV(O(330, 104, 92) + O(330, 104, 66), '#4a4e54'), L(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2; return O(330 + Math.cos(a) * 79, 104 + Math.sin(a) * 79, 8); }).join(''), '#c4c8cc'), L(R(238, 180, 36, 280, 8), '#7c8288'), L(R(238, 180, 11, 280, 5), '#a8aeb4'),
        L(PG(206, 36, 252, 14, 276, 22, 288, 40, 304, 46, 306, 66, 322, 76, 318, 96, 332, 110, 320, 126, 324, 146, 306, 154, 302, 174, 284, 178, 274, 214, 216, 214, 200, 150), '#a0a6ac'), L(PG(206, 36, 252, 14, 262, 18, 222, 60, 218, 200, 216, 214, 200, 150), '#ccd0d4'), L(O(246, 56, 14) + O(238, 118, 14) + O(248, 180, 12), '#e0e4e8'), L(O(246, 56, 6) + O(238, 118, 6) + O(248, 180, 5), '#54585e'), L(R(230, 246, 52, 12, 5) + R(228, 320, 56, 12, 5) + R(228, 446, 56, 14, 5), '#c89a4a'), ...wrap('#4a3222', 334, 444)]),
      m_hydwrench: lay([L(R(240, 220, 32, 240, 6), '#8e949a'), L(PG(180, 160, 332, 160, 324, 268, 188, 268), '#b8862c'), EV(O(256, 96, 92) + PG(256, 50, 296, 73, 296, 119, 256, 142, 216, 119, 216, 73), '#c8962f'), EV(O(256, 96, 62) + PG(256, 50, 296, 73, 296, 119, 256, 142, 216, 119, 216, 73), '#b4babe'), L(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return O(256 + Math.cos(a) * 77, 96 + Math.sin(a) * 77, 7); }).join('') + O(204, 184, 8) + O(204, 246, 8) + O(308, 184, 8) + O(308, 246, 8), '#e0e4e8'),
        L(R(176, 250, 48, 120, 12), '#3c4046'), L(R(176, 262, 48, 9, 3) + R(176, 348, 48, 9, 3), '#d0a040'), 'M', L('M300 262C352 280 350 350 286 366L284 354C332 340 332 294 296 276Z', '#1e2024'), L(O(312, 222, 34), '#c89a4a'), L(O(312, 222, 25), '#e8e0cc'), L(PG(309, 224, 326, 204, 330, 208, 315, 227), '#a02818'), ...wrap('#24262a', 336, 450), L(R(226, 446, 60, 24, 8), '#54585e')].filter((q) => q !== 'M')),
      m_spanner: lay([L(PG(172, 24, 200, -4, 214, 4, 214, 84, 236, 104, 276, 104, 298, 84, 298, 4, 312, -4, 340, 24, 356, 74, 346, 128, 312, 168, 288, 260, 280, 452, 232, 452, 224, 260, 200, 168, 166, 128, 156, 74), '#8c9298'), L(PG(172, 24, 200, -4, 206, 0, 190, 50, 188, 112, 222, 164, 244, 262, 244, 452, 232, 452, 224, 260, 200, 168, 166, 128, 156, 74), '#bcc2c8'), L(PG(206, 0, 214, 4, 214, 84, 236, 104, 276, 104, 298, 84, 298, 4, 306, 0, 306, 90, 280, 114, 232, 114, 206, 90), '#e8ecf0'), L(PG(236, 176, 276, 176, 268, 316, 244, 316), '#565c62'), L([190, 214, 238, 262, 286].map((y) => R(247, y, 18, 5, 1) + R(247, y + 11, 18, 5, 1) + R(247, y, 5, 16, 1)).join(''), '#e2b257'), L(PG(212, 148, 300, 148, 295, 164, 217, 164), '#a83424'),
        EV(O(256, 476, 40) + PG(256, 454, 275, 465, 275, 487, 256, 498, 237, 487, 237, 465), '#a4aab0'), L(R(226, 320, 60, 13, 5) + R(226, 436, 60, 13, 5), '#e2b257'), ...wrap('#5a2a20', 334, 436)]),
    };
  })();
  // (a drawing for every part in every material: armoricons.js)
  const ARMOR = G.ArmorIcons({ R, O, PG, L });

  // give the game's data its icons (data files are loaded before this one)
  // the element cores (element.js): a cut gem in the element's colour with the element's mark
  for (const [k, col, b] of [['fire', '#ff6a3a', 'flame'], ['water', '#3f9dff', 'water-drop'], ['ice', '#a8ecff', 'snowflake-2'], ['volt', '#b88cff', 'power-lightning'], ['wind', '#4fd8c0', 'tornado'], ['earth', '#e0a640', 'rock']]) {
    if (PATHS['cut-diamond'] && PATHS[b]) ATT['c_' + k] = [big('cut-diamond', col), badge(b, col)];
  }
  // ======================================================================================================
  // Consumables: drawn as the things they are, side on, in their own dull colours (gauze is unbleached, a draught the colour of what is
  // in its glass, iron is grey) - not as the emoji of what they do. One silhouette each, its parts told apart by their fills
  // ======================================================================================================
  const EL = (cx, cy, rx, ry) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
  const ring = (cx, cy, r0, r1, c) => EV(O(cx, cy, r0) + O(cx, cy, r1), c);
  // a pin grenade's fuze on top of a body whose top is at y: the fuze, the spoon down its side, the ring of the pin
  const fuzeSet = (y, x1) => [
    L(PG(x1 - 14, y - 4, x1 + 12, y - 12, x1 + 44, y + 40, x1 + 46, y + 170, x1 + 30, y + 168, x1 + 26, y + 46), '#83878a'),
    L(R(214, y - 58, 84, 62, 10), '#9a8456'), L(R(226, y - 82, 60, 30, 8), '#8a7650'),
    ring(198, y - 50, 36, 22, '#a8905a'),
  ];
  const can = (c, top) => L(R(164, top, 184, 450 - top, 30), c);
  const II = {};
  // (shapes worked out as points: an ellipse turned by rot, from a0 to a1)
  const PP = (pts) => 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
  const ellP = (cx, cy, rx, ry, rot, n, a0, a1) => { const c = Math.cos(rot), s = Math.sin(rot), o = []; a0 = a0 || 0; a1 = a1 === undefined ? Math.PI * 2 : a1; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, x = Math.cos(a) * rx, y = Math.sin(a) * ry; o.push([cx + x * c - y * s, cy + x * s + y * c]); } return o; };
  // holy water: a pilgrim's flask of pewter, a cross struck on it, a cord through its loops
  II.h_water = [
    L('M146 214C120 120 168 34 256 26C344 34 392 120 366 214L346 208C368 130 330 52 256 48C182 52 144 130 166 208Z', '#86765a'),
    ring(176, 196, 34, 20, '#8e8c82'), ring(336, 196, 34, 20, '#8e8c82'),
    L(R(222, 112, 68, 64, 10), '#97958b'), L(R(210, 100, 92, 24, 9), '#a2a096'), L(R(230, 62, 52, 42, 8), '#9c7650'),
    L(O(256, 306, 148), '#a2a096'), ring(256, 306, 148, 124, '#87857b'),
    L(R(242, 212, 28, 188, 6), '#78766c'), L(R(186, 268, 140, 28, 6), '#78766c'),
  ];
  // the medicinal wine (薬酒): a flat bottle of brown glass ribbed at its edges, a label, a cork
  II.h_brew = [
    L('M226 96L286 96L286 150C320 160 362 170 362 210L362 430C362 452 346 464 324 464L188 464C166 464 150 452 150 430L150 210C150 170 192 160 226 150Z', '#4e2c14'),
    L(R(158, 220, 12, 230, 6), '#2e1a0c'), L(R(342, 220, 12, 230, 6), '#2e1a0c'),
    L(R(184, 250, 144, 160, 8), '#cfc09a'), ...[0, 1, 2, 3].map((i) => L(R(202, 282 + i * 26, i === 0 ? 108 : 86, 8, 3), '#5c4a36')),
    L(R(222, 84, 68, 22, 8), '#5a3418'), L(R(232, 44, 48, 44, 8), '#9c7650'),
  ];
  // the vanishing draught: a slim vial of clear glass, a ground stopper, a tag on a string
  II.u_invis = [
    L(R(212, 108, 88, 360, 44), '#9aa6a8'), L(R(224, 220, 64, 236, 32), '#bcc6c4'), L(R(222, 120, 14, 300, 7), '#dfe6e4', { o: 0.6 }),
    L(R(206, 92, 100, 28, 10), '#a6b2b4'), L(O(256, 70, 34), '#aab6b8'),
    L('M300 150L356 176L340 236L286 212Z', '#cfc09a'),
  ];
  // the fairy's bottle: round, long in the neck, sealed; what is in it pale and clouded
  II.h_fairy = [
    L(R(230, 112, 52, 120, 12), '#a6aaa4'), L(O(256, 334, 132), '#a6aaa4'), L(EL(256, 360, 108, 96), '#d4d0c2'),
    L(R(174, 300, 16, 80, 8), '#e4e6e2', { o: 0.6 }), L('M218 116C218 84 294 84 294 116L300 136L212 136Z', '#6a2620'), L(R(234, 62, 44, 36, 8), '#9c7650'),
  ];
  // the grenades, side on, the fuze up: each its own body
  const knobs = () => { const o = []; for (const [y, hw] of [[198, 96], [252, 122], [308, 128], [364, 116], [414, 86]]) { const w = hw * 1.7 / 4; for (let i = 0; i < 4; i++) o.push(L(R(256 - hw * 0.85 + i * w + 4, y - 22, w - 8, 44, 10), '#737a68')); } return o; };
  II.g_frag = [...fuzeSet(146, 290), L(EL(256, 300, 130, 156), '#555c4e'), ...knobs()];
  II.g_fire = [...fuzeSet(140, 300), can('#68321f', 140), L(R(156, 196, 200, 30, 8), '#8e7638'), L(R(206, 296, 100, 96, 16), '#a2662a'), L(R(222, 306, 16, 70, 8), '#d8a060', { o: 0.5 })];
  II.g_cryo = [...fuzeSet(140, 300), can('#848c8e', 140), L(R(156, 222, 200, 26, 8), '#4a6680'), L(R(156, 372, 200, 26, 8), '#4a6680'), ...[[184, 168], [214, 156], [260, 160], [300, 150], [326, 170], [236, 182]].map(([x, y]) => L(O(x, y, 11), '#cfd8dc'))];
  II.g_shock = [
    L(R(226, 62, 16, 120, 6), '#929290'), L(R(272, 62, 16, 120, 6), '#929290'), L(O(234, 58, 15), '#a48450'), L(O(280, 58, 15), '#a48450'),
    L(R(204, 160, 104, 280, 20), '#bfb396'), L(EL(256, 190, 98, 36), '#c6ba9c'), L(EL(256, 280, 112, 40), '#c6ba9c'), L(EL(256, 380, 124, 44), '#c6ba9c'), L(EL(256, 440, 104, 26), '#b4a88c'),
    ...[0, 1, 2].map((i) => L(R(198, 304 + i * 20, 116, 11, 5), '#9a5e36')),
  ];
  II.g_toxic = [...fuzeSet(140, 300), can('#56664a', 140), L(R(156, 196, 200, 28, 8), '#3a5430'), ...[188, 228, 268, 308].map((x) => L(O(x + 6, 300, 13), '#232a20')), ...[208, 248, 288].map((x) => L(O(x + 6, 340, 13), '#232a20')), L(R(156, 400, 200, 10, 5), '#6a8a48')];
  // the smoke can: a taller tin of worn dark grey, its broad band of dull ochre and a thin pale one, the ports under its shoulder
  II.g_smoke = [...fuzeSet(126, 300), L(R(164, 126, 184, 336, 30), '#45494b'), L(R(156, 262, 200, 52, 8), '#8e7c4c'), L(R(156, 404, 200, 12, 5), '#9e9c92'), ...[196, 236, 276, 316].map((x) => L(O(x, 176, 12), '#1e2224')),
    L(R(176, 140, 14, 300, 7), '#5e6264', { o: 0.7 }), L(R(196, 330, 30, 10, 4), '#7a7466', { o: 0.6 }), L(R(290, 220, 24, 9, 4), '#7a7466', { o: 0.6 })];
  II.g_sticky = [
    L('M70 360C80 300 180 290 256 290C332 290 432 300 442 360C452 410 360 430 256 430C152 430 60 410 70 360Z', '#44502a'),
    ...[-3, -2, -1, 0, 1, 2, 3].map((i) => L(PG(256 + i * 44 - 14, 300, 256 + i * 44 + 14, 300, 256 + i * 50, 262), '#5a5e5a')),
    L(R(136, 250, 240, 80, 26), '#545856'), L(EL(256, 252, 120, 28), '#6a6e6a'), L(O(256, 250, 16), '#5a2a22'),
  ];
  II.g_water = [
    L('M256 470C150 470 96 400 104 322C112 242 180 192 222 172L222 124L290 124L290 172C332 192 400 242 408 322C416 400 362 470 256 470Z', '#644630'),
    L(R(200, 118, 112, 42, 14), '#44526c'), L('M300 130L362 112L376 160L318 156Z', '#44526c'), L('M212 130L150 104L132 150L194 156Z', '#3e4a62'),
    L(R(214, 92, 84, 30, 10), '#84745a'), L(R(140, 300, 20, 100, 10), '#8a6a4c', { o: 0.6 }),
  ];
  II.g_flash = [...fuzeSet(140, 290), L(R(176, 140, 160, 314, 20), '#959b9f'), L(R(168, 176, 176, 22, 8), '#bdbdb2'), L(R(168, 410, 176, 22, 8), '#bdbdb2'), ...[204, 238, 272, 306].map((x) => L(O(x, 260, 13), '#2a2e32')), ...[221, 255, 289].map((x) => L(O(x, 330, 13), '#2a2e32'))];
  II.g_hole = [
    L(O(256, 292, 142), '#33333a'), L(O(256, 292, 40), '#141418'), L(O(244, 280, 12), '#4a4a54'),
    Object.assign(EV(EL(256, 292, 206, 62) + EL(256, 292, 188, 46), '#68686e'), { gr: 24 }),
    Object.assign(EV(EL(256, 292, 176, 54) + EL(256, 292, 160, 40), '#5e5e64'), { gr: -38 }),
  ];
  II.g_nail = [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => Object.assign(L(R(248, 90, 16, 120, 4), '#95958f'), { gr: i * 45 + 10 })),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => Object.assign(L(R(236, 80, 40, 18, 6), '#a6a69e'), { gr: i * 45 + 10 })),
    L(O(256, 256, 138), '#73543c'), EV(EL(256, 256, 140, 30) + EL(256, 256, 140, 16), '#84745a'),
  ];
  II.g_shatter = [
    L(PG(256, 92, 344, 196, 344, 336, 256, 440, 168, 336, 168, 196), '#93acb0'), L(PG(256, 92, 300, 196, 300, 336, 256, 440), '#b2c6c8'),
    ...[[180, 120, 'M200 100C120 160 120 360 200 420L216 412C142 356 142 166 216 108Z'], [332, 120, 'M312 100C392 160 392 360 312 420L296 412C370 356 370 166 296 108Z']].map((q) => L(q[2], '#7e858c')),
    L(R(204, 80, 104, 26, 10), '#868d94'), L(R(204, 414, 104, 26, 10), '#868d94'),
  ];
  II.g_dyna = [
    L('M262 118C262 84 300 60 336 46L346 62C312 76 282 94 282 120Z', '#3a3430'), L(O(342, 52, 13), '#9a5a2e'),
    L(R(136, 116, 76, 336, 34), '#6e2e22'), L(R(218, 104, 76, 348, 34), '#7a3426'), L(R(300, 116, 76, 336, 34), '#6e2e22'),
    L(R(126, 184, 260, 20, 9), '#98804a'), L(R(126, 370, 260, 20, 9), '#98804a'),
  ];
  // a plate of armour to slip into a vest: forged steel dished a little, its top edge rolled, a leather lining at its sides, riveted, the
  // armourer's stamp
  II.u_plate = [
    L('M110 120C200 96 312 96 402 120L384 424C306 452 206 452 128 424Z', '#5a3c26'),
    L('M126 112C204 86 308 86 386 112L366 418C296 444 216 444 146 418Z', '#8e9294'),
    L('M164 142C222 126 290 126 348 142L334 392C288 408 224 408 178 392Z', '#a2a6a6'),
    L('M120 104C202 74 310 74 392 104L388 128C306 100 206 100 124 128Z', '#7c8082'),
    ...[[150, 168], [362, 168], [154, 290], [358, 290], [162, 396], [350, 396]].map(([x, y]) => L(O(x, y, 12), '#94763c')),
    EV(O(256, 186, 26) + O(256, 186, 18), '#74787a'), L(R(252, 166, 8, 40, 3), '#74787a'),
  ];
  // the spirit (火酒): a small sake bottle of dark stoneware, its glaze near black and thinning to brown on the shoulder, bare
  // clay at its foot, a cord at its neck, a cork
  II.u_spirit = [
    L('M222 92L290 92L290 150C330 176 382 222 382 300C382 380 340 432 300 448L212 448C172 432 130 380 130 300C130 222 182 176 222 150Z', '#3c322a'),
    L('M136 262C150 210 190 176 222 158L290 158C322 176 362 210 376 262C330 240 300 232 256 232C212 232 182 240 136 262Z', '#6a4428', { o: 0.8 }),
    L(R(186, 436, 140, 32, 8), '#8a6e52'),
    L(R(214, 80, 84, 22, 9), '#3c322a'), L(R(230, 40, 52, 46, 9), '#9c7650'),
    L(R(212, 128, 88, 14, 7), '#7a6a4a'),
    L(R(160, 280, 16, 100, 8), '#80705e', { o: 0.5 }),
  ];
  // the snake wine (蛇酒): a flask of stoneware, its brown glaze running, a snake coiled up its side, a cord, a cork
  II.h_snake = [
    L('M222 92L290 92L290 150C330 176 382 222 382 300C382 380 340 432 300 448L212 448C172 432 130 380 130 300C130 222 182 176 222 150Z', '#6a4a2c'),
    L('M136 262C150 210 190 176 222 158L290 158C322 176 362 210 376 262C330 240 300 232 256 232C212 232 182 240 136 262Z', '#3a2616', { o: 0.85 }),
    L('M180 410C150 370 170 330 220 330C290 330 330 300 300 262C280 236 236 246 240 272L262 270C262 258 282 256 288 268C302 292 270 310 220 310C150 310 128 370 166 420Z', '#6a8a4a'),
    L(O(244, 266, 16), '#5a7a3c'),
    L(R(214, 80, 84, 22, 9), '#6a4a2c'), L(R(230, 40, 52, 46, 9), '#9c7650'), L(R(212, 128, 88, 14, 7), '#7a6a4a'),
  ];
  // the dragon's blood (竜血酒): the spirit's sake bottle, deep red under its black glaze, the cork sealed with dark red wax
  II.h_dragon = [
    L('M222 92L290 92L290 150C330 176 382 222 382 300C382 380 340 432 300 448L212 448C172 432 130 380 130 300C130 222 182 176 222 150Z', '#2a1414'),
    L('M136 262C150 210 190 176 222 158L290 158C322 176 362 210 376 262C330 240 300 232 256 232C212 232 182 240 136 262Z', '#7a1e1a', { o: 0.85 }),
    L(R(186, 436, 140, 32, 8), '#8a6e52'),
    L(R(214, 80, 84, 22, 9), '#2a1414'), L('M218 96C214 60 298 60 294 96L300 118L284 112L280 130L266 112L212 116Z', '#8a1c18'),
    L(R(160, 280, 16, 100, 8), '#a0705e', { o: 0.5 }),
  ];
  // the acid (強酸瓶): a chemist's bottle, broad in the shoulder, its glass stopper tied down, a heavy yellow in it, a label half eaten
  II.g_bane = [
    L('M214 150L298 150L298 206C340 218 372 240 372 284L372 440C372 464 358 478 334 478L178 478C154 478 140 464 140 440L140 284C140 240 172 218 214 206Z', '#8a9696'),
    L('M156 300L356 300L356 438C356 454 346 462 332 462L180 462C166 462 156 454 156 438Z', '#8e7a1c'), L(R(156, 292, 200, 14, 4), '#b49c34'),
    L(R(196, 336, 120, 84, 4), '#cdbfa0'), L('M316 378L316 420L270 420C278 400 296 384 316 378Z', '#5c4428'), L(R(210, 354, 72, 8, 3), '#5a5040'), L(R(210, 374, 50, 8, 3), '#5a5040'),
    L(R(158, 250, 14, 180, 7), '#d4dcdc', { o: 0.4 }),
    L(R(200, 138, 112, 22, 8), '#a4b0b0'), L('M226 138L230 110C196 100 188 52 256 46C324 52 316 100 282 110L286 138Z', '#9caaaa'), L(R(228, 62, 12, 34, 6), '#dce4e4', { o: 0.6 }),
    L(R(208, 178, 96, 10, 5), '#7a6a4a'), L('M210 180C176 130 190 60 256 42L258 52C204 68 190 130 222 180Z', '#7a6a4a'), L('M302 180C336 130 322 60 256 42L254 52C308 68 322 130 290 180Z', '#7a6a4a'),
  ];
  // the whetstone (金剛砥石): a long stone of two grits, pale over dark, its face worn hollow and wet, on a block of oak
  II.u_chisel = [
    L(PG(60, 312, 372, 178, 464, 232, 150, 376), '#5a4028'), L(PG(60, 312, 150, 376, 150, 424, 60, 356), '#3a2818'), L(PG(150, 376, 464, 232, 464, 276, 150, 424), '#4a3420'),
    L(PG(98, 276, 98, 304, 168, 352, 168, 322), '#2c3032'), L(PG(168, 322, 168, 352, 432, 230, 432, 200), '#3e4346'),
    L(PG(98, 250, 98, 276, 168, 322, 168, 296), '#7c766c'), L(PG(168, 296, 168, 322, 432, 200, 432, 174), '#948d80'),
    L('M98 250L360 138L432 174L168 296Z', '#b4ada0'), L('M134 252C210 232 300 188 362 154L398 174C330 208 240 256 168 278Z', '#8a857a'), L('M214 240C252 226 290 206 320 190L340 202C306 220 266 238 234 252Z', '#d0d0c8', { o: 0.5 }),
  ];
  // the master's repair kit: a roll of leather laid open, the rest of it still rolled, tools in its pockets - an awl, pliers, a small
  // hammer, a spool of waxed thread
  II.u_repair = [
    L('M64 236L370 204L430 384L124 420Z', '#5a3a24'), L(R(366, 168, 74, 236, 36), '#4a2e1c'), L(EL(403, 172, 37, 16), '#6a4630'),
    L(R(150, 150, 26, 110, 10), '#7a5636'), L(PG(158, 150, 168, 150, 164, 86, 162, 86), '#a2a29a'),
    L(PG(206, 154, 222, 152, 240, 250, 226, 252), '#9a9a94'), L(PG(232, 152, 248, 154, 236, 252, 222, 250), '#8a8a84'),
    L(R(274, 128, 50, 22, 6), '#6a6c6a'), L(R(292, 146, 12, 100, 5), '#7a5636'),
    L(O(344, 190, 30), '#8a7a58'), L(O(344, 190, 12), '#5a4a34'),
    L('M120 340L426 308L438 384L132 420Z', '#3e2818'), ...[200, 270, 340].map((x) => L(PG(x, 330, x + 6, 330, x + 14, 400, x + 8, 400), '#2e1e14')),
  ];
  // the gun oil (ガンオイル): a small flat can of tin, its paint worn at the edges, a long spout with a drop at its end, a folded rag before it
  II.u_gunoil = [
    L('M196 140L204 92Q208 66 234 62L404 38L408 58L240 84Q228 86 226 98L232 140Z', '#8e8c82'), L(PG(396, 32, 416, 30, 420, 62, 400, 64), '#b0a078'), L('M414 78Q440 122 414 134Q388 122 414 78Z', '#8a6a24'),
    L(R(186, 130, 56, 26, 6), '#a08a50'), L(PG(182, 156, 246, 156, 306, 222, 122, 222), '#9a988c'), L(PG(182, 156, 204, 156, 160, 222, 122, 222), '#b4b2a6'),
    L(R(108, 218, 212, 246, 16), '#4a5a4c'), L(R(108, 218, 212, 16, 6), '#8e8c82'), L(R(108, 448, 212, 16, 6), '#77756c'), L(R(118, 240, 16, 200, 8), '#6c7c6e'),
    L(R(146, 272, 136, 112, 4), '#c4b48c'), L(R(162, 292, 104, 12, 3), '#5a3a20'), L(R(162, 316, 70, 8, 3), '#7a6a4a'), L(O(248, 352, 18), '#7a2a1e'), L(R(162, 344, 56, 8, 3), '#7a6a4a'),
    L(PG(108, 400, 140, 430, 128, 464, 108, 464), '#8e8c82'), L(PG(300, 226, 320, 226, 320, 268), '#8e8c82'),
    L('M222 420C262 392 330 404 372 388C420 380 452 408 460 444C464 468 440 480 404 478L246 480C212 478 204 440 222 420Z', '#a49a84'), L('M246 432C300 412 350 424 424 410C380 436 310 440 262 452Z', '#c0b69e'), L('M330 452C370 440 410 446 442 436C436 458 390 468 344 468Z', '#6a5f48'),
  ];
  // the armourer's box (甲冑師の工具箱): an open box of oak seen from its side, iron at its corners, a bar to carry it by; a hammer and a
  // pair of tongs standing out of it, a cap of steel between them
  II.u_toolbox = [
    L(PG(116, 306, 142, 300, 112, 118, 92, 122), '#7a5636'), L(PG(58, 108, 136, 90, 144, 126, 66, 144), '#8a8e8e'), L(PG(136, 92, 168, 98, 170, 108, 143, 124), '#6c706f'),
    L('M392 316C410 260 412 214 388 178C376 156 380 128 398 108L410 118C398 134 396 152 408 172C436 214 432 266 412 320Z', '#74787a'), L('M432 318C404 262 404 214 426 176C436 156 432 130 414 110L402 118C414 136 414 152 406 170C382 214 384 268 408 322Z', '#8e9292'), L(O(408, 178, 13), '#5a5e5e'),
    L('M180 310C180 226 214 188 262 188C310 188 344 226 344 310Z', '#9a9e9e'), L('M250 190L274 190L282 310L242 310Z', '#7c8080'), L(R(176, 288, 172, 22, 6), '#6c706f'),
    L(PG(40, 268, 74, 160, 92, 160, 92, 300, 40, 300), '#5a4028'), L(PG(472, 268, 438, 160, 420, 160, 420, 300, 472, 300), '#5a4028'), L(R(62, 164, 388, 24, 12), '#8a6540'),
    L(R(40, 296, 432, 152, 8), '#6e4e30'), L(R(40, 368, 432, 8, 2), '#4a3420'), L(R(92, 326, 130, 6, 3), '#5c4028'), L(R(250, 410, 150, 6, 3), '#5c4028'),
    L(R(34, 290, 444, 22, 5), '#3e4244'), L(R(34, 290, 52, 162, 6), '#4a4e50'), L(R(426, 290, 52, 162, 6), '#4a4e50'),
    ...[[60, 332], [60, 420], [452, 332], [452, 420]].map(([x, y]) => L(O(x, y, 9), '#94763c')), L(R(226, 300, 60, 48, 6), '#94763c'), L(O(256, 322, 9), '#3a2e18'),
  ];
  // ---- valuables (no use, worth coins): old gold, silver, dark stone, bone and wood; no stone shines ----
  const gold = '#94783a', goldDk = '#7a6230', silver = '#a2a29a', bone = '#c4b89c', wood = '#4a3426';
  // a worn gold coin: its rim, a cross struck on it and a ring of letters, nearly rubbed away
  II.v_coinold = [L(O(256, 256, 190), goldDk), L(O(256, 256, 160), gold), EV(O(256, 256, 138) + O(256, 256, 120), '#83692f'), L(R(240, 160, 32, 192, 8), '#83692f'), L(R(160, 240, 192, 32, 8), '#83692f')];
  // a silver ring with a flat seal on it
  II.v_ring = [EV(EL(256, 300, 160, 130) + EL(256, 300, 122, 94), silver), L(R(196, 120, 120, 70, 22), '#8e8e86'), L(EL(256, 154, 40, 20), '#6e6e68')];
  // prayer beads of dark wood, with a small cross
  II.v_beads = [...Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2 - 0.2; return L(O(256 + Math.cos(a) * 150, 220 + Math.sin(a) * 120, 22), wood); }), L(R(240, 330, 32, 140, 6), '#5a4030'), L(R(204, 370, 104, 30, 6), '#5a4030')];
  // two dice of bone, their pips sunk
  II.v_bone = [L(PG(70, 210, 210, 170, 300, 260, 300, 410, 160, 450, 70, 360), bone), L(PG(240, 150, 380, 110, 450, 190, 430, 320, 300, 350, 250, 260), '#b4a88c'),
    ...[[130, 300], [190, 360], [250, 330], [340, 200], [380, 260]].map(([x, y]) => L(O(x, y, 15), '#5a4c3a'))];
  // a shard of obsidian: black glass broken to sharp facets (dark; one face catching the light)
  II.v_shard = [L(PG(170, 70, 330, 140, 420, 330, 300, 450, 140, 400, 96, 220), '#24242a'), L(PG(170, 70, 330, 140, 300, 300, 200, 260), '#3e3e46'), L(PG(330, 140, 420, 330, 300, 300), '#30303a')];
  // an amber charm: a drop of amber with something caught in it, in a bronze bezel, on a cord
  II.v_amulet = [L('M180 80C200 40 312 40 332 80L320 96C300 70 212 70 192 96Z', '#6a5a40'), L(EL(256, 290, 130, 170), '#6e5a32'), L(EL(256, 290, 104, 142), '#8a5a1e'), L(EL(232, 250, 30, 46), '#a87028', { o: 0.7 }), L(PG(250, 300, 270, 280, 290, 320, 262, 340), '#3e2a14')];
  // a silver candlestick: a broad foot, a turned stem with its knops, a wide drip pan, a thick stub of candle run with wax, no flame
  II.v_candle = [L(R(204, 70, 104, 130, 16), '#bdb39a'), L('M204 120C190 140 196 170 212 176L218 128Z', '#cfc5aa'), L(R(252, 44, 8, 30, 3), '#3a3028'), L(EL(256, 204, 120, 30), silver), L(PG(238, 226, 274, 226, 286, 420, 226, 420), silver), L(EL(256, 280, 40, 20), '#8e8e86'), L(EL(256, 350, 34, 18), '#8e8e86'), L('M120 470L392 470C380 430 320 416 256 416C192 416 132 430 120 470Z', silver), L(R(110, 462, 292, 26, 10), '#8e8e86')];
  // a ceremonial dagger, its edge dulled, a gilt hilt
  II.v_dagger = Z([L(PG(244, 40, 268, 40, 282, 330, 256, 360, 230, 330), '#9a9a94'), L(PG(254, 50, 258, 50, 262, 330, 256, 340, 250, 330), '#7e7e78'), L(R(176, 330, 160, 30, 12), gold), L(R(240, 360, 32, 90, 10), '#5a3a28'), L(O(256, 470, 26), gold)], 1, 35);
  // a blood ruby: a dark red stone cut smooth, in claws of old gold (dark, not lit from within)
  II.v_ruby = [L(EL(256, 270, 170, 140), goldDk), ...[[110, 180], [400, 180], [110, 360], [400, 360]].map(([x, y]) => L(O(x, y, 26), gold)), L(EL(256, 270, 136, 108), '#4e0e12'), L(EL(222, 236, 46, 30), '#7a1c1e', { o: 0.8 })];
  // the abyss sapphire: a deep blue stone, nearly black, in silver
  II.v_sapph = [L(EL(256, 270, 170, 140), '#7e7e78'), ...[[110, 180], [400, 180], [110, 360], [400, 360]].map(([x, y]) => L(O(x, y, 26), silver)), L(EL(256, 270, 136, 108), '#141c34'), L(EL(222, 236, 46, 30), '#2e3e66', { o: 0.8 })];
  // a gold necklace: a hanging chain of links, a pendant set with a dark stone
  II.v_neck = [...Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = Math.PI * (0.08 + 0.84 * t); return EV(EL(256 + Math.cos(a) * 190, 120 + Math.sin(a) * 210, 20, 15) + EL(256 + Math.cos(a) * 190, 120 + Math.sin(a) * 210, 9, 6), gold); }), L(PG(256, 330, 320, 400, 256, 480, 192, 400), gold), L(PG(256, 360, 296, 400, 256, 448, 216, 400), '#4a1416')];
  // a rusted sceptre: an iron rod gone to rust, rings of old gold, a crown of points at its head
  II.v_scepter = Z([L(R(240, 160, 32, 330, 14), '#6a4630'), ...[200, 300, 420].map((y) => L(R(228, y, 56, 22, 8), gold)), L(PG(196, 160, 316, 160, 330, 90, 300, 120, 286, 66, 256, 104, 226, 66, 212, 120, 182, 90), gold), L(O(256, 132, 18), '#4e1c18'), L(O(256, 492, 20), gold)], 1, 30);
  // a small idol of ebony: a figure seated on a block carved in the round - a long head with its eyes and mouth cut in, the arms down
  // to the hands joined on the belly, the knees drawn up
  II.v_idol = [L(R(146, 436, 220, 44, 8), '#241a12'), L(EL(214, 396, 46, 40), '#3a2a1e'), L(EL(298, 396, 46, 40), '#3a2a1e'),
    L('M206 372C192 314 196 262 222 240L290 240C316 262 320 314 306 372Z', '#33251a'), L(R(240, 222, 32, 26, 8), '#2e2218'),
    L('M206 256C178 290 186 340 238 344L244 324C210 320 206 292 224 268Z', '#46342a'), L('M306 256C334 290 326 340 274 344L268 324C302 320 306 292 288 268Z', '#46342a'), L(EL(256, 334, 26, 16), '#4a382a'),
    L(EL(256, 152, 58, 80), '#3a2a1e'), L(EL(234, 150, 15, 6), '#140e0a'), L(EL(278, 150, 15, 6), '#140e0a'), L(R(240, 196, 32, 8, 3), '#140e0a'), L(R(252, 150, 8, 34, 3), '#2a1e14'),
    L(R(208, 82, 96, 16, 6), '#2a1e14')];
  // the golden chalice: a deep bowl, a knop on its stem, a broad foot
  II.v_chalice = [L('M136 70L376 70C376 190 330 250 256 260C182 250 136 190 136 70Z', gold), L(R(148, 70, 216, 26, 10), '#a68a48'), L(R(240, 256, 32, 150, 10), goldDk), L(EL(256, 320, 44, 26), gold), L('M150 470L362 470C352 430 300 404 256 404C212 404 160 430 150 470Z', gold), L(R(144, 462, 224, 22, 10), goldDk)];
  // the saint's skull, gilded and worn (bone through the gilding)
  II.v_skull = [{ d: PATHS['death-skull'] || '', c: '#8a7448' }];
  // the jewel casket: a small chest bound with iron, its lock
  II.v_casket = [{ d: PATHS['locked-chest'] || '', c: '#7a5a34' }];
  // the fallen crown: dented gold, its stones dark
  II.v_crown = [{ d: PATHS['jewel-crown'] || '', c: '#8e7238' }];
  // the ancient icon: a panel of wood in its frame, a saint painted on a ground of old gold, a halo about the head
  II.v_icon = [L(R(110, 60, 292, 392, 12), '#4a3220'), L(R(140, 90, 232, 332, 6), '#94783a'), L(O(256, 180, 64), '#b8964a'), L(O(256, 186, 40), '#6a4e34'), L('M196 420L316 420L300 260C290 236 222 236 212 260Z', '#3e2626'), L(PG(236, 270, 276, 270, 268, 420, 244, 420), '#5a3a30')];
  // the abyss heart: a lump of dark red crystal, raw, broken faces
  II.v_heart = [L(PG(256, 60, 380, 130, 430, 280, 360, 430, 220, 460, 110, 360, 90, 200, 160, 110), '#3a0e10'), L(PG(256, 60, 380, 130, 300, 240, 200, 200, 160, 110), '#5e1618'), L(PG(380, 130, 430, 280, 300, 240), '#4a1214'), L(PG(200, 200, 300, 240, 360, 430, 220, 460), '#2c0a0c')];
  // the holy shroud: a length of old linen hung in its folds, the faint print of a body on it, its hands crossed
  II.v_relic = [L('M112 74C158 50 206 86 256 66C306 46 352 84 402 62L412 428C382 458 350 422 316 446C284 468 250 430 216 452C182 474 148 434 104 456Z', '#b3a688'), L('M160 72C152 200 160 330 134 450C146 440 166 442 184 456C188 330 176 200 168 74Z', '#8a7d62'), L('M344 72C350 200 340 320 356 436C342 432 328 436 316 446C322 320 328 200 336 70Z', '#8a7d62'), L('M386 66C390 200 382 320 402 436C394 440 386 440 376 436C374 320 376 200 378 68Z', '#968a6e'), L(EL(252, 164, 25, 35), '#6e4c2e', { o: 0.6 }), L('M252 210C280 212 298 224 302 250L296 330C292 372 282 400 276 428L230 428C224 400 212 372 208 330L202 250C206 224 224 212 252 210Z', '#6e4c2e', { o: 0.42 }), L('M210 262L268 334L258 348L204 288Z', '#5a3c22', { o: 0.5 }), L('M294 262L236 334L246 348L300 288Z', '#5a3c22', { o: 0.5 }), L('M112 74C158 50 206 86 256 66C306 46 352 84 402 62L403 90C352 110 306 74 256 92C206 112 158 78 111 100Z', '#cabd9e')];
  // the flask (js/flask.js): a squat bottle of black glass caged in pewter, a dark draught in it to its shoulder, a thong round its neck,
  // the cork under a pewter cap, three bars on its right strap
  II.flask = [
    L('M150 236C150 214 176 204 206 196C222 186 226 172 226 150L286 150C286 172 290 186 306 196C336 204 362 214 362 236L362 448C362 466 348 476 330 476L182 476C164 476 150 466 150 448Z', '#1e2016'),
    L('M166 262L346 262L346 442C346 454 338 460 326 460L186 460C174 460 166 454 166 442Z', '#4e1012'),
    L(R(176, 270, 20, 172, 9), '#a24a3a', { o: 0.35 }), L(R(176, 214, 16, 40, 7), '#8a8c78', { o: 0.4 }),
    L(R(140, 444, 232, 34, 10), '#7a786e'), L(R(140, 226, 232, 26, 9), '#7a786e'),
    L(R(136, 240, 20, 214, 6), '#6c6a62'), L(R(356, 240, 20, 214, 6), '#6c6a62'),
    ...[300, 350, 400].map((y) => L(R(350, y, 34, 10, 3), '#a6a49a')),
    L(R(214, 158, 84, 26, 10), '#3a2418'), L(R(206, 120, 100, 20, 8), '#2a2c20'),
    L(R(222, 74, 68, 52, 10), '#8e6c48'), L(R(210, 52, 92, 34, 12), '#8a8880'),
  ];
  // the kit (js/flask.js G.Medkit): a canvas pouch, its strap's loop over it, its flap down to a brass stud, a red cross sewn on it
  II.h_medkit = [
    L('M190 168C190 76 322 76 322 168L294 168C294 108 218 108 218 168Z', '#6a4a30'),
    L(R(86, 158, 340, 272, 46), '#998764'),
    L('M98 172L414 172L402 262C340 286 172 286 110 262Z', '#857350'),
    L(R(230, 236, 52, 42, 8), '#a88c50'), L(R(243, 247, 26, 20, 4), '#46382a'),
    L('M236 310h40v28h28v40h-28v28h-40v-28h-28v-40h28z', '#7c3a2e'),
  ];
  // the four chests (chestlook.js) and the one with teeth, as each looks from its front: a small box of old boards, broken at its corners; a
  // travelling chest of oak and iron; a tall one of red wood and brass, a green stone in its lock; a great coffer of dark steel and gold on
  // steps, chained shut
  const CHEST = (() => {
    const both = (f) => f((x) => x) + f((x) => 512 - x);
    const oak = '#a5814f', oakD = '#8a6a40', irn = '#5a5f66', irnL = '#aeb4ba', S4 = [104, 206, 306, 408], strap = (y0, y1) => L(S4.map((x) => PG(x - 14, y0, x + 14, y0, x + 14, y1, x, y1 + 20, x - 14, y1)).join(''), irn), nails = (ys) => L(S4.map((x) => ys.map((y) => O(x, y, 6)).join('')).join(''), irnL);
    const trunk = [
      L(R(62, 250, 388, 164), oakD), L('M54 238V196Q58 128 130 116H382Q454 128 458 196V238Z', oak), L(R(62, 302, 388, 5) + R(62, 356, 388, 5) + R(74, 156, 364, 5) + R(58, 198, 396, 5), '#5c4428'), L(R(44, 404, 424, 32), oak),
      L(R(50, 236, 412, 14), irn), strap(250, 372), L(S4.map((x) => R(x - 14, 122, 28, 114)).join(''), irn), nails([146, 184, 220, 274, 330]),
    ], lock = [L(PG(222, 254, 290, 254, 296, 286, 282, 318, 256, 342, 230, 318, 216, 286), '#7d838a'), L(R(244, 226, 24, 62), irnL), L(O(256, 304, 9) + PG(252, 306, 260, 306, 262, 326, 250, 326), '#1c1814')];
    return {
      0: [
        L(PG(98, 390, 142, 390, 142, 436, 98, 436) + PG(374, 350, 414, 350, 414, 436, 374, 436), '#5c564b'), L(PG(88, 276, 424, 276, 424, 334, 88, 334), '#9c9586'), L(PG(88, 341, 424, 341, 424, 362, 404, 368, 392, 392, 366, 396, 352, 418, 88, 418), '#8d8677'),
        L(PG(88, 296, 214, 306, 88, 314) + R(88, 333, 336, 8), '#211c17'), L(PG(66, 238, 104, 246, 388, 246, 396, 258, 428, 262, 446, 276, 446, 282, 66, 276), '#b3ab9b'),
        L(PG(110, 286, 132, 283, 137, 340, 115, 343), '#7d5a38'), L(R(336, 246, 24, 172) + PG(152, 246, 176, 246, 176, 312, 164, 324, 152, 314), '#96522f'), L(R(238, 262, 36, 50, 5), '#a86440'), L(O(256, 296, 8), '#1c1814'),
      ],
      1: trunk.concat(lock),
      2: [
        L(both((m) => PG(m(96), 430, m(142), 430, m(142), 458, m(96), 458)), '#8a6a34'), L(R(90, 404, 332, 28), '#8a4030'), L(R(112, 200, 288, 204), '#a34c3a'), L('M106 180V148Q110 68 188 62H324Q402 68 406 148V180Z', '#b85a46'),
        L(R(112, 248, 288, 5) + R(112, 356, 288, 5) + R(124, 96, 264, 5) + R(110, 136, 292, 5), '#5a2218'),
        L(both((m) => R(m(182) - 12, 200, 24, 204) + PG(m(168), 64, m(194), 62, m(194), 180, m(168), 180) + PG(m(106), 180, m(106), 148, m(112), 116, m(130), 98, m(130), 180) + R(m(121) - 10, 200, 20, 204)), '#c79a48'), L(R(100, 176, 312, 26) + R(112, 306, 288, 16), '#dcb25c'),
        L(both((m) => O(m(182), 314, 19) + O(m(182), 126, 19)), '#ecc878'), L(both((m) => O(m(182), 314, 12) + O(m(182), 126, 12)), '#22a56e'),
        L('M222 196H290Q302 214 296 246Q292 276 274 292L256 304L238 292Q220 276 216 246Q210 214 222 196Z', '#ecc878'), L('M229 240a27 32 0 1 0 54 0a27 32 0 1 0 -54 0Z', '#189060'), L(O(247, 226, 8), '#c4f4dc'), L(R(243, 166, 26, 36, 4), '#c79a48'), L(O(256, 286, 6), '#241813'),
      ],
      3: [
        L(R(14, 422, 484, 26), '#8c867b'), L(R(38, 394, 436, 28), '#a8a297'), L(R(62, 230, 388, 164), '#454c58'), L(both((m) => PG(m(52), 228, m(100), 228, m(100), 394, m(52), 394)), '#5e6774'),
        L(R(112, 248, 88, 136) + R(212, 248, 88, 136) + R(312, 248, 88, 136) + both((m) => R(m(76) - 4, 246, 8, 132)), '#d9ab50'), L(R(120, 256, 72, 120) + R(220, 256, 72, 120) + R(320, 256, 72, 120), '#333a45'),
        L(PG(30, 230, 30, 204, 118, 126, 394, 126, 482, 204, 482, 230), '#525b68'), L(PG(128, 122, 176, 92, 336, 92, 384, 122), '#636d7b'), L(both((m) => PG(m(118), 126, m(148), 126, m(112), 204, m(76), 204)), '#7d8794'),
        L(R(26, 202, 460, 12) + PG(112, 130, 118, 118, 394, 118, 400, 130) + R(196, 66, 120, 12, 6) + R(206, 72, 12, 22) + R(294, 72, 12, 22), '#e2b65c'),
        L([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => both((m) => O(m(84 + i * 19), 262 + i * 7.6, 8.5) + O(m(84 + i * 19), 378 - i * 5, 8.5))).join(''), '#bcc4cc'),
        L(both((m) => R(m(208) - 11, 206, 22, 62)), '#ecdcb4'), L(both((m) => O(m(208), 218, 11) + O(m(208), 258, 11)), '#b8382c'), L(both((m) => O(m(156), 318, 21)), '#e2b65c'), L(both((m) => O(m(156), 318, 14)), '#2f62dc'),
        L('M230 320V304Q232 280 256 280Q280 280 282 304V320H268V304Q266 294 256 294Q246 294 244 304V320Z', '#ccd4dc'), L(R(220, 314, 72, 66, 8), '#e2b65c'), L(O(256, 346, 19), '#2f62dc'), L(O(250, 339, 6) + both((m) => O(m(152), 312, 4)), '#cfe0ff'),
      ],
      m: [
        L('M52 228L38 150Q44 84 122 66H390Q468 84 474 150L460 228Z', oak), L(S4.map((x) => PG(x - 15, 68, x + 13, 68, x + 14, 226, x - 14, 226)).join('') + R(50, 214, 412, 14), irn), L(R(66, 212, 380, 78), '#3a0c10'), L(both((m) => O(m(190), 236, 15)), '#ffb040'), L(R(60, 290, 392, 126), oakD), L(R(44, 404, 424, 30), oak), strap(290, 372),
        L([0, 1, 2, 3, 4, 5].map((i) => PG(66 + i * 66, 210, 116 + i * 66, 210, 91 + i * 66, i % 2 ? 262 : 250)).join('') + [0, 1, 2, 3, 4].map((i) => PG(98 + i * 66, 300, 148 + i * 66, 300, 123 + i * 66, i % 2 ? 250 : 262)).join(''), '#f4ead2'),
        L('M222 288H290V356Q288 392 256 392Q224 392 222 356Z', '#c23a48'),
      ],
    };
  })();
  // ---------------- 神官's rites, its ultimate and its boons ('pr:heal' ...: IC.html(key), IC.ch(key)) ----------------
  {
  // 神聖魔法: a silver cross within its string of olive-wood beads
  const ring = (cx, cy, r, n, b, a0) => { let s = ''; for (let i = 0; i < n; i++) { const a = (a0 || 0) + i / n * Math.PI * 2; s += O(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), b); } return s; };
  const cross = (x, y, k) => { const p = (a, b) => `${Math.round(x + a * k)} ${Math.round(y + b * k)}`; return `M${p(-16, -96)}L${p(16, -96)}L${p(18, -44)}L${p(66, -46)}L${p(66, -12)}L${p(18, -14)}L${p(20, 104)}L${p(-20, 104)}L${p(-18, -14)}L${p(-66, -12)}L${p(-66, -46)}L${p(-18, -44)}Z`; };
  const crossLit = (x, y, k) => { const p = (a, b) => `${Math.round(x + a * k)} ${Math.round(y + b * k)}`; return `M${p(-9, -88)}L${p(1, -88)}L${p(1, -34)}L${p(-9, -34)}ZM${p(-58, -39)}L${p(1, -38)}L${p(1, -29)}L${p(-58, -29)}ZM${p(-11, -20)}L${p(0, -20)}L${p(0, 96)}L${p(-12, 96)}Z`; };
  II.sk_sacrament = [
    L(O(256, 236, 196) + O(256, 236, 184), '#3a2818', { ev: 1 }), L(ring(256, 236, 190, 18, 29, Math.PI / 18), '#8a5a34'), L(ring(247, 226, 190, 18, 8, Math.PI / 18), '#c89868'),
    L(O(256, 426, 38), '#c99a48'), L(O(246, 415, 11), '#f0d08a'),
    L(cross(256, 236, 1.42), '#aeb4ba'), L(crossLit(256, 236, 1.42), '#e4e8ec'), L(O(256, 195, 15), '#8a1f28'),
  ];
  // 技師: its skill (a spanner laid over a cog) and the six machines
  { const D = '#3a3230', IR = '#6e6a66', LI = '#a8a49c', PA = '#b8702c', PL = '#e8a45a', BR = '#d8ac58', CU = '#c87a4a', BL = '#a8ccff', q = (cx, cy, r, w, n, a0) => Array.from({ length: n }, (_, i) => { const a = (a0 || 0) + i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), p = (u, v) => [Math.round(cx + c * u - s * v), Math.round(cy + s * u + c * v)]; return PG(...p(r - 34, -w), ...p(r, -w * 0.72), ...p(r, w * 0.72), ...p(r - 34, w)); }).join('');
    // (a line of that width along the points of a path: each piece a slab, all wound the same way)
    const SK = (d, w) => d.split('M').filter(Boolean).map((m) => { const p = m.split('L').map((q) => q.split(' ').map(Number)); let o = ''; for (let i = 0; i + 1 < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[i + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1, u = (x1 - x0) / l * w / 2, v = (y1 - y0) / l * w / 2; o += PG(x0 - u + v, y0 - v - u, x1 + u + v, y1 + v - u, x1 + u - v, y1 + v + u, x0 - u - v, y0 - v + u); } return o; }).join('');
    II.sk_build = [L(q(256, 256, 226, 38, 8, 0.2) + O(256, 256, 178), D), L(q(256, 256, 214, 30, 8, 0.2) + O(256, 256, 168) + O(256, 256, 66), PA, { ev: 1 }), L(O(256, 256, 128) + O(256, 256, 108), PL, { ev: 1 }),
      L('M118 456L70 408L276 202C258 146 290 88 352 74L374 72L328 126L340 172L386 184L440 138C442 206 392 262 324 250Z', D), L('M118 432L92 406L302 200C286 156 306 112 344 98L304 138L322 190L374 208L416 170C402 216 362 240 312 226Z', LI), L('M108 408L300 214L312 226L120 420Z', '#e8ecee', { i: 1 })];
    II['en:gun'] = [L('M236 300L276 300L300 372L392 456L352 468L256 392L160 468L120 456L212 372Z', D), L('M242 316L270 316L286 376L368 448L352 452L256 372L160 452L144 448L226 376Z', LI), L(R(150, 178, 176, 120, 18), D), L(R(162, 190, 152, 96, 12), PA), L(R(162, 190, 152, 26, 10), PL, { i: 1 }),
      L(R(300, 196, 168, 34, 8) + R(300, 240, 120, 26, 8), D), L(R(306, 204, 154, 18, 5), LI), L(R(444, 188, 28, 50, 6), IR), L(R(60, 206, 96, 92, 14), D), L(R(70, 216, 76, 72, 8), IR), L(R(82, 228, 12, 48, 4) + R(102, 228, 12, 48, 4) + R(122, 228, 12, 48, 4), BR), L(O(226, 142, 34), D), L(O(226, 142, 22), '#ffb040'), L(O(218, 134, 7), '#fff0c8')];
    II['en:fence'] = [L(R(84, 96, 44, 344, 10) + R(384, 96, 44, 344, 10) + R(52, 424, 108, 36, 10) + R(352, 424, 108, 36, 10), D), L(R(94, 106, 24, 322, 6) + R(394, 106, 24, 322, 6), IR), L(O(106, 84, 34) + O(406, 84, 34), D), L(O(106, 84, 24) + O(406, 84, 24), CU), L([170, 262, 354].map((y) => R(72, y - 16, 68, 32, 12) + R(372, y - 16, 68, 32, 12)).join(''), '#e4dac4'),
      L(SK('M138 170L200 154L228 194L276 144L310 186L374 170M138 262L196 282L236 236L290 288L320 250L374 262M138 354L206 334L244 374L292 332L330 370L374 354', 15), BL), L(SK('M138 262L196 282L236 236L290 288L320 250L374 262', 6), '#f4f9ff')];
    II['en:supply'] = [L(R(116, 104, 280, 324, 34) + R(92, 408, 328, 54, 14) + R(206, 48, 100, 66, 12), D), L(R(130, 118, 252, 292, 24), PA), L(R(130, 118, 252, 52, 22), PL, { i: 1 }), L(R(104, 418, 304, 34, 8) + R(218, 58, 76, 50, 6), BR), L(R(168, 188, 176, 190, 14), D), L(R(180, 200, 152, 166, 8), '#1c3a4a'), L(R(180, 288, 152, 78, 8), '#5ab0e8'), L(R(180, 288, 152, 14, 4), '#c8ecff'), L('M274 208L206 296L250 296L236 358L308 266L262 266Z', '#fff0a8')];
    II['en:jump'] = [L('M56 420A200 46 0 0 1 456 420L456 444A200 40 0 0 1 56 444Z', D), L('M74 424A182 34 0 0 1 438 424A182 34 0 0 1 74 424Z', IR), L(SK('M150 412L362 384L150 356L362 328L150 300L362 276', 40), D), L(SK('M150 412L362 384L150 356L362 328L150 300L362 276', 20), '#c8ccd0'), L('M72 248A184 44 0 0 1 440 248L440 274A184 44 0 0 1 72 274Z', D), L('M88 250A168 32 0 0 1 424 250A168 32 0 0 1 88 250Z', PL), L('M256 30L352 138L292 138L292 200L220 200L220 138L160 138Z', D), L('M256 54L324 126L280 126L280 188L232 188L232 126L188 126Z', '#ffe0a0')];
    II['en:wall'] = [L(R(48, 84, 56, 372, 12) + R(408, 84, 56, 372, 12) + R(88, 236, 336, 208, 10), D), L(R(60, 96, 32, 348, 6) + R(420, 96, 32, 348, 6), IR), L(R(104, 252, 304, 82, 8) + R(104, 348, 304, 82, 8), PA), L(R(104, 252, 304, 22, 8) + R(104, 348, 304, 22, 8), PL, { i: 1 }), L([124, 214, 298, 388].map((x) => O(x, 306, 9) + O(x, 402, 9)).join(''), LI), L(R(104, 104, 304, 128, 4), '#ffb850', { o: 0.55 }),
      L(SK('M104 104L408 104M104 232L408 232M170 104L206 168L170 232M280 104L316 168L280 232M206 168L280 168M316 168L408 168', 7), '#fff0c8'), L(O(76, 72, 22) + O(436, 72, 22), '#ffb040')];
    II['en:magnet'] = [L('M96 60L200 60L200 232A56 56 0 0 0 312 232L312 60L416 60L416 232A160 160 0 0 1 96 232Z', D), L('M110 150L186 150L186 232A70 70 0 0 0 326 232L326 150L402 150L402 232A146 146 0 0 1 110 232Z', '#c04030'), L('M126 150L146 150L146 236A110 110 0 0 0 230 338C168 326 126 284 126 232Z', '#f08a70', { i: 1 }), L(R(110, 74, 76, 66, 4) + R(326, 74, 76, 66, 4), '#dfe3e6'), L(R(214, 384, 84, 36, 6) + R(148, 418, 216, 44, 12), D), L(R(160, 428, 192, 24, 6) + R(224, 380, 64, 40, 4), IR), L([176, 204, 232].map((y) => R(104, y, 88, 13, 6) + R(320, y, 88, 13, 6)).join(''), CU), L(SK('M256 92L256 196M224 130L256 92L288 130', 15), BL)];
  }
  // the classes 空挺兵 and 技師: a canopy with a jumper under it; a pipe wrench laid over a hammer, a nut of brass where they cross
  SPEC['e:🪂'] = [
    L(PG(36, 226, 50, 220, 246, 372, 236, 386) + PG(116, 224, 130, 220, 252, 368, 240, 376) + PG(396, 224, 382, 220, 260, 368, 272, 376) + PG(476, 226, 462, 220, 266, 372, 276, 386), '#b8b098'),
    L('M32 230C32 112 132 36 256 36S480 112 480 230C456 208 416 208 394 230C370 204 328 204 304 230C284 208 228 208 208 230C184 204 142 204 118 230C96 208 56 208 32 230Z', '#1ea2b6'),
    L('M256 36C158 50 116 132 118 230C142 204 184 204 208 230C206 150 222 82 256 36ZM256 36C354 50 396 132 394 230C370 204 328 204 304 230C306 150 290 82 256 36Z', '#e8e0c8'),
    L('M96 116C132 74 188 52 238 46C184 66 144 98 124 140C114 134 102 126 96 116Z', '#ffffff', { i: 1 }),
    L(O(256, 384, 27), '#e0b48c'), L('M212 416Q256 398 300 416L292 470L276 470L272 500L240 500L236 470L220 470Z', '#1c7886'), L(R(218, 446, 76, 13, 4) + R(228, 412, 12, 36, 3) + R(272, 412, 12, 36, 3), '#8a5a34'),
  ];
  // (the class's own: the spanner of '🔧' is the repair bench's and wear's)
  IC.def('cls:engineer', [
    L(PG(180, 214, 214, 180, 446, 412, 412, 446), '#8a5c34'), L(PG(188, 206, 200, 194, 432, 426, 420, 438), '#b8844e', { i: 1 }), L(PG(376, 410, 410, 376, 450, 416, 416, 450), '#4a3222'),
    L(PG(212, 74, 266, 128, 128, 266, 74, 212), '#7c8288'), L(PG(212, 74, 226, 88, 88, 226, 74, 212), '#c4cace', { i: 1 }), L(PG(196, 90, 250, 144, 236, 158, 182, 104), '#565c62'),
    L('M118 456L70 408L276 202C258 146 290 88 352 74L374 72L328 126L340 172L386 184L440 138C442 206 392 262 324 250Z', '#c2502e'), L('M108 412L92 406L302 196C286 156 306 112 344 96C302 128 300 166 322 200Z', '#f08a5c', { i: 1 }),
    L(PG(256, 214, 294, 236, 294, 278, 256, 300, 218, 278, 218, 236) + O(256, 257, 19), '#d8ac58', { ev: 1 }),
  ], '🔧');
  // 治癒: a gold cup with light standing in it, a drop of it above
  II['pr:heal'] = [
    L('M256 38C290 92 312 122 312 154A56 56 0 0 1 200 154C200 122 222 92 256 38Z', '#ffd884'), L('M236 118C222 140 220 162 232 178', '#fff4d0', { i: 1 }), L('M250 84C232 116 220 136 222 160C230 172 242 160 244 146C246 122 250 104 250 84Z', '#fff2cc'),
    L('M112 236L400 236C398 324 350 372 286 382L286 424L226 424L226 382C162 372 114 324 112 236Z', '#c08a36'), L('M136 256L172 256C176 312 196 342 226 358C174 346 140 312 136 256Z', '#eec878', { o: 0.85 }), L('M330 256L376 256C372 316 340 350 292 362C322 336 332 304 330 256Z', '#7c5420', { o: 0.7 }),
    L('M104 222A152 34 0 0 1 408 222A152 34 0 0 1 104 222Z', '#d8a850'), L('M130 220A126 22 0 0 1 382 220A126 22 0 0 1 130 220Z', '#fff0b8'),
    L(R(216, 392, 80, 22, 8), '#e0b460'), L('M160 474C162 440 200 424 256 422C312 424 350 440 352 474Z', '#c08a36'), L('M184 464C190 444 214 436 246 434L240 464Z', '#eec878', { o: 0.8 }), L(O(256, 312, 24), '#8a1f28'), L(O(248, 304, 7), '#e07a6a'),
  ];
  // 祝福: a sword stood up in a ring of gold light
  II['pr:bless'] = [
    L([0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = -Math.PI / 2 + (i + 0.5) / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = (r, w) => [Math.round(256 + c * r - s * w), Math.round(220 + s * r + c * w)]; return PG(...q(180, -15), ...q(238, 0), ...q(180, 15), ...q(168, 0)); }).join(''), '#f0c050'),
    L(O(256, 220, 156) + O(256, 220, 124), '#d8a23c', { ev: 1 }), L(O(256, 220, 148) + O(256, 220, 138), '#ffe49a', { ev: 1, i: 1 }),
    L(PG(256, 18, 292, 78, 286, 346, 226, 346, 220, 78), '#b4bcc6'), L(PG(256, 18, 256, 346, 226, 346, 220, 78), '#e2e8ee'), L(PG(252, 84, 260, 84, 262, 320, 250, 320), '#7a828c'),
    L('M150 344C186 334 326 334 362 344L370 376C330 368 182 368 142 376Z', '#c08a36'), L(R(236, 372, 40, 78, 6), '#5a3420'), L(R(236, 386, 40, 8) + R(236, 406, 40, 8) + R(236, 426, 40, 8), '#8a5a38'), L(O(256, 466, 28), '#c99a48'), L(O(248, 457, 9), '#f4d890'),
  ];
  // サンバースト: a small sun, its fire standing off it in long and short tongues
  II['pr:sun'] = (() => {
    const q = (a, r) => [Math.round(256 + Math.cos(a) * r), Math.round(256 + Math.sin(a) * r)].join(' '), tongue = (i, n, r0, r1, w, b) => { const a = i / n * Math.PI * 2 - Math.PI / 2; return `M${q(a - w, r0)}Q${q(a - w * 0.3, (r0 + r1) / 2)} ${q(a + b, r1)}Q${q(a + w * 1.1, (r0 + r1) / 2)} ${q(a + w, r0)}Z`; };
    const ringOf = (n, r0, r1, r2, w, b) => Array.from({ length: n }, (_, i) => tongue(i, n, r0, i % 2 ? r2 : r1, w, b)).join('');
    return [
      L(ringOf(12, 140, 244, 206, 0.24, 0.16), '#d8601c'), L(ringOf(12, 136, 206, 178, 0.17, 0.12), '#ffb03a', { i: 1 }),
      L(O(256, 256, 152), '#e88a24'), L(O(250, 250, 134), '#ffc04a'), L(O(238, 236, 98), '#ffe08a', { i: 1 }), L(O(226, 222, 56), '#fff8dc', { i: 1 }),
      L('M154 322C188 366 250 384 306 368C286 392 214 392 178 362C164 350 156 336 154 322Z', '#c8641c', { o: 0.7 }),
    ];
  })();
  // ホーリークロス: a cross of light stood in broken ground, gold at its edges and white at its heart, the shaft of light it came down by over it
  II['pr:cross'] = [
    L('M196 20L316 20L348 430L164 430Z', '#7a5a20', { o: 0.75 }), L('M226 20L286 20L306 430L206 430Z', '#b88a34', { o: 0.7, i: 1 }),
    L('M60 440a196 50 0 1 0 392 0a196 50 0 1 0 -392 0Z', '#8a6424'), L('M108 436a148 34 0 1 0 296 0a148 34 0 1 0 -296 0Z', '#e0a63c', { i: 1 }), L('M168 434a88 20 0 1 0 176 0a88 20 0 1 0 -176 0Z', '#fff0b8', { i: 1 }),
    L('M222 62L290 62L290 148L398 148L398 216L290 216L290 356L256 446L222 356L222 216L114 216L114 148L222 148Z', '#c8862a'),
    L('M236 78L276 78L276 162L384 162L384 200L276 200L276 352L256 408L236 352L236 200L128 200L128 162L236 162Z', '#ffd468', { i: 1 }),
    L('M247 92L265 92L265 172L366 172L366 190L265 190L265 344L256 372L247 344L247 190L146 190L146 172L247 172Z', '#fffbe6', { i: 1 }),
    L('M96 404L134 372L168 400L150 428L104 430ZM416 404L378 372L344 400L362 428L408 430Z', '#6a5a48'), L('M112 404L134 386L150 400L140 414ZM400 404L378 386L362 400L372 414Z', '#9a8a70', { o: 0.8 }),
  ];
  // アーマーブレイク: a shield split down through its cross, the chain across it broken
  II['pr:ban'] = [
    L('M236 62L84 92C78 240 104 372 226 458L208 372L240 308L204 232L246 166Z', '#5e5460'), L('M212 88L106 110C102 224 118 316 176 384C146 296 138 206 144 134L216 118Z', '#867a86', { o: 0.7 }),
    L('M286 52L430 88C436 238 410 372 268 466L250 384L284 312L246 236L292 160Z', '#4a404c'), L('M404 108C408 228 388 328 312 408C352 318 366 214 360 122Z', '#6e626e', { o: 0.7 }),
    L('M190 134L228 126L236 166L212 212L226 252L102 262L100 222L190 216Z', '#a01c34'), L('M306 122L340 128L338 210L416 208L414 246L336 250L324 366L290 392L306 312L268 238Z', '#a01c34'),
    L('M196 282L234 296L206 366L212 400L190 380Z', '#a01c34'),
    ...[[50, 306, -24], [104, 340, -34], [462, 320, 24], [412, 356, 36]].map(([x, y]) => L('M212 256A44 28 0 0 1 300 256A44 28 0 0 1 212 256ZM232 256A24 11 0 0 0 280 256A24 11 0 0 0 232 256Z', '#a8a4ac', { x: x - 256, y: y - 256, ev: 1 })),
    L(PG(262, 20, 272, 50, 256, 66, 250, 36) + PG(246, 474, 262, 484, 252, 506, 238, 494), '#ff6a5a'),
  ];
  // 奇跡: the light come down between two wings
  const wing = (m) => { const f = (a) => `M${m(214)} 262` + a.map((q) => 'C' + q.map((n, i) => (i % 2 ? n : m(n))).join(' ')).join('') + 'Z'; return [f([[150, 250, 84, 176, 40, 84], [28, 150, 32, 196, 56, 232], [44, 238, 34, 238, 24, 236], [40, 276, 64, 298, 92, 308], [84, 316, 74, 320, 64, 322], [96, 354, 150, 366, 214, 336]]), f([[166, 250, 104, 196, 62, 130], [84, 206, 140, 268, 214, 290]])]; };
  II.ult_miracle = (() => { const a = wing((x) => x), b = wing((x) => 512 - x); return [
    L(PG(196, 6, 316, 6, 372, 448, 140, 448), '#f4c860'), L(PG(224, 6, 288, 6, 318, 448, 194, 448), '#ffe9a8', { i: 1 }),
    L(a[0] + b[0], '#d8d2c2'), L(a[1] + b[1], '#f8f4e8'),
    L('M104 448A152 34 0 0 1 408 448A152 34 0 0 1 104 448Z', '#c08a36'), L('M136 446A120 22 0 0 1 376 446A120 22 0 0 1 136 446Z', '#fff0b8'),
    L(cross(256, 256, 1.3), '#a87428'), L(crossLit(256, 256, 1.3), '#ffe08a'),
  ]; })();
  // 大聖堂: the bell in its arch
  II['pr:belfry'] = [
    L('M76 482L76 196C80 96 156 34 256 30C356 34 432 96 436 196L436 482L366 482L366 206C362 146 316 104 256 102C196 104 150 146 146 206L146 482Z', '#8c8478'), L('M92 474L92 198C96 116 150 64 226 50C160 86 128 134 126 206L126 474Z', '#b8b0a2', { o: 0.8 }),
    L(R(76, 262, 70, 7) + R(76, 340, 70, 7) + R(76, 418, 70, 7) + R(366, 262, 70, 7) + R(366, 340, 70, 7) + R(366, 418, 70, 7), '#4a443c'), L(R(140, 176, 232, 26, 4), '#5a3c24'),
    L('M256 196C312 200 320 262 326 322C330 350 346 364 354 384L158 384C166 364 182 350 186 322C192 262 200 200 256 196Z', '#c08a36'), L('M234 212C204 230 206 280 202 324C200 350 188 362 182 374L212 374C222 330 218 262 234 212Z', '#f0cc7c', { o: 0.85 }), L(R(178, 338, 156, 12, 4), '#80561e'), L(O(256, 402, 24), '#6a4a1c'),
  ];
  // 献身: a candle burning down
  II['pr:devote'] = [
    L('M256 22C296 82 322 116 316 162C312 196 288 214 256 214C224 214 200 196 196 162C192 116 236 92 256 22Z', '#ff9a34'), L('M258 88C280 124 290 142 286 168C282 188 270 198 256 198C240 198 228 188 228 168C228 144 252 126 258 88Z', '#fff0b0'),
    L(R(250, 192, 12, 40, 4), '#2a1c14'), L('M176 236C202 218 310 218 336 236L336 330C340 352 326 366 316 352L316 420L196 420L196 372C190 392 172 384 176 356Z', '#e8dcc0'), L('M192 244L218 238L218 410L204 410L204 340C198 356 188 350 190 330Z', '#fffaea', { o: 0.9 }), L('M300 240L326 244L326 336C318 340 312 334 308 326L304 412L292 412Z', '#b0a284', { o: 0.75 }),
    L('M106 420C150 404 362 404 406 420L390 462C350 480 162 480 122 462Z', '#a87a34'), L('M134 426C180 416 250 414 300 416L296 430C240 428 180 432 140 444Z', '#ecc878', { o: 0.8 }),
  ];
  // キャンドル: three candles on a branched stand of brass
  II['pr:candle'] = [
    L(PG(256, 26, 280, 84, 256, 112, 232, 84) + PG(112, 86, 134, 140, 112, 166, 90, 140) + PG(400, 86, 422, 140, 400, 166, 378, 140), '#ff9a34'), L(PG(256, 58, 268, 88, 256, 104, 244, 88) + PG(112, 114, 123, 142, 112, 157, 101, 142) + PG(400, 114, 411, 142, 400, 157, 389, 142), '#fff0b0'),
    L(R(230, 118, 52, 120, 6) + R(88, 172, 48, 96, 6) + R(376, 172, 48, 96, 6), '#e8dcc0'), L(R(236, 122, 14, 112, 4) + R(93, 176, 13, 88, 4) + R(381, 176, 13, 88, 4), '#fffaea', { o: 0.9 }),
    L('M208 236L304 236L292 262L276 264L276 372C330 366 382 340 386 290L366 288L360 266L440 266L434 288L418 290C414 356 346 396 276 402L276 430L330 446L352 480L160 480L182 446L236 430L236 402C166 396 98 356 94 290L78 288L72 266L152 266L146 288L126 290C130 340 182 366 236 372L236 264L220 262Z', '#b8862f'),
    L('M220 242L262 242L258 256L228 256ZM244 270L254 270L254 432L244 434ZM84 272L122 272L118 282L88 282ZM372 272L410 272L406 282L376 282ZM196 452L262 438L262 448L186 466Z', '#ecc878', { o: 0.85 }),
  ];
  // ロザリオ: a string of dark beads hung in a loop, a silver cross at its end
  II['pr:beads'] = [
    L(O(256, 172, 146) + O(256, 172, 136), '#3a2818', { ev: 1 }), L(ring(256, 172, 141, 16, 25, 0), '#7a2430'), L(ring(248, 163, 141, 16, 7, 0), '#e08a90'),
    L(O(256, 334, 19), '#c99a48'), L(cross(256, 412, 0.86), '#aeb4ba'), L(crossLit(256, 412, 0.86), '#e4e8ec'),
  ];
  // 聖油: a small jar of glass, gold oil in it, a cross on its side
  II['pr:oil'] = [
    L(R(206, 34, 100, 54, 12), '#8a5a34'), L(R(214, 40, 26, 40, 6), '#c89868'), L(R(190, 86, 132, 30, 8), '#b8862f'), L(R(198, 91, 70, 9, 4), '#ecc878'),
    L('M212 116L300 116L304 170C378 190 408 246 408 316C408 408 352 472 256 472C160 472 104 408 104 316C104 246 134 190 208 170Z', '#9fb4b4'),
    L('M128 288C170 272 214 300 256 288C300 276 342 300 384 288C392 388 344 450 256 450C168 450 120 388 128 288Z', '#d99a2c'), L('M128 288C170 272 214 300 256 288C300 276 342 300 384 288L384 306C342 318 300 294 256 306C214 318 170 290 128 306Z', '#ffd878'),
    L(cross(256, 366, 0.72), '#fff4d8'), L('M222 126L238 126L236 182C180 198 146 232 138 278C126 236 156 192 220 172Z', '#eef8f4', { o: 0.8 }),
  ];
  // 洗礼: the font, water let fall in it
  II['pr:baptism'] = [
    L('M256 26C280 66 296 88 296 112A40 40 0 0 1 216 112C216 88 232 66 256 26Z', '#7ec4e4'), L('M250 60C236 84 230 96 232 114C240 122 248 112 248 100C248 84 252 74 250 60Z', '#d8f2ff'), L('M150 82C164 106 174 118 174 134A24 24 0 0 1 126 134C126 118 136 106 150 82ZM362 82C376 106 386 118 386 134A24 24 0 0 1 338 134C338 118 348 106 362 82Z', '#7ec4e4'),
    L('M72 232L440 232C436 306 372 346 300 356L300 414L212 414L212 356C140 346 76 306 72 232Z', '#a09888'), L('M96 252L140 252C146 300 176 328 214 340C146 332 104 304 96 252Z', '#cfc8b8', { o: 0.85 }), L('M64 218A192 40 0 0 1 448 218A192 40 0 0 1 64 218Z', '#bab2a2'), L('M96 216A160 26 0 0 1 416 216A160 26 0 0 1 96 216Z', '#4a9cc4'), L('M150 212A106 13 0 0 1 362 212A106 13 0 0 1 150 212ZM186 212A70 8 0 0 0 326 212A70 8 0 0 0 186 212Z', '#c4ecfa', { ev: 1 }),
    L(R(200, 366, 112, 20, 5), '#c8c0b0'), L('M144 474L160 414L352 414L368 474Z', '#8c8478'), L('M166 464L178 426L230 426L226 464Z', '#c0b8a8', { o: 0.8 }), L('M246 262h20v22h22v18h-22v34h-20v-34h-22v-18h22z', '#5a5248'),
  ];
  // 長い祝福: a book open on its boards, a ribbon in it
  II['pr:sermon'] = [
    L('M30 142L256 184L482 142L482 412L256 458L30 412Z', '#5e2a22'), L('M54 116C130 104 208 116 256 158C304 116 382 104 458 116L458 386C382 376 306 388 256 428C206 388 130 376 54 386Z', '#e6d8b4'), L('M256 158C304 116 382 104 458 116L458 386C382 376 306 388 256 428Z', '#c8b68c', { o: 0.75, i: 1 }), L('M250 156L262 156L262 428L250 428Z', '#7a6444'),
    L([0, 1, 2, 3].map((i) => PG(150, 210 + i * 36, 226, 228 + i * 36, 226, 237 + i * 36, 150, 219 + i * 36)).join('') + [0, 1, 2, 3, 4].map((i) => PG(286, 210 + i * 36, 426, 176 + i * 36, 426, 185 + i * 36, 286, 219 + i * 36)).join(''), '#6a5638'),
    L('M96 162h26v34h32v24h-32v66h-26v-66h-32v-24h32z', '#a01c34'), L('M330 122L360 116L360 262L344 244L330 268Z', '#a01c34'),
    L(PG(256, 20, 266, 82, 246, 82) + PG(166, 34, 200, 88, 182, 96) + PG(346, 34, 330, 96, 312, 88), '#f0c050'),
  ];
  // 引力: a small sun, four arrows in to it
  II['pr:pull'] = [
    L([0, 1, 2, 3].map((n) => { const a = Math.PI / 4 + n * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), q = (r, w) => [Math.round(256 + c * r - s * w), Math.round(256 + s * r + c * w)]; return PG(...q(116, 0), ...q(204, 74), ...q(204, 30), ...q(318, 22), ...q(318, -22), ...q(204, -30), ...q(204, -74)); }).join(''), '#b8661f'),
    L([0, 1, 2, 3].map((n) => { const a = Math.PI / 4 + n * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), k = n === 1 || n === 2 ? -1 : 1, q = (r, w) => [Math.round(256 + c * r - s * w * k), Math.round(256 + s * r + c * w * k)]; return PG(...q(134, -2), ...q(194, -52), ...q(194, -20), ...q(308, -13), ...q(308, -2)); }).join(''), '#ffc36a'),
    L(O(256, 256, 92), '#e8842a'), L(O(256, 256, 74), '#ffc04a'), L(O(244, 242, 44), '#fff0b8'),
  ];
  // 巨大な太陽: a sun with a full ring of broad flames
  II['pr:wide'] = [
    L(Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, q = (r, d) => [Math.round(256 + Math.cos(a + d) * r), Math.round(256 + Math.sin(a + d) * r)]; return PG(...q(120, -0.27), ...q(190, -0.2), ...q(238, 0), ...q(190, 0.2), ...q(120, 0.27)); }).join(''), '#d8742a'),
    L(Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, q = (r, d) => [Math.round(256 + Math.cos(a + d) * r), Math.round(256 + Math.sin(a + d) * r)]; return PG(...q(120, -0.18), ...q(178, -0.12), ...q(208, -0.02), ...q(120, 0.02)); }).join(''), '#ffb24a'),
    L(O(256, 256, 128), '#e8942c'), L(O(256, 256, 108), '#ffc648'), L(O(238, 236, 62), '#fff0b4'),
  ];
  // 沈まない太陽: the sun at the top of its way over the land
  II['pr:long'] = [
    L('M36 392C40 220 138 112 256 112C374 112 472 220 476 392L444 392C440 242 356 144 256 144C156 144 72 242 68 392Z', '#c88a3a'), L('M56 372C66 226 150 126 250 122L250 130C160 136 84 230 76 372Z', '#f6cf86'),
    L(O(256, 128, 92), '#e8842a'), L(O(256, 128, 72), '#ffc04a'), L(O(244, 114, 42), '#fff0b8'),
    L('M20 392C110 356 180 372 256 380C332 388 410 356 492 392L492 468L20 468Z', '#5e6a3c'), L('M28 396C110 366 180 382 250 390L240 404C170 398 100 388 28 412Z', '#94a45e'),
  ];
  // 残り火: coals, flames still on them
  II['pr:ember'] = [
    L('M256 60C300 130 346 170 338 248C332 310 300 336 256 336C212 336 178 310 174 248C170 200 206 176 214 128C234 146 244 160 244 184C262 150 266 108 256 60ZM126 192C152 232 170 256 164 296C160 324 142 336 120 336C98 336 80 322 78 294C76 256 114 240 126 192ZM392 180C420 224 442 250 436 294C432 324 412 336 390 336C368 336 350 322 348 292C346 252 384 230 392 180Z', '#e8702a'),
    L('M256 178C280 216 304 240 298 278C294 308 278 322 256 322C234 322 216 308 214 280C212 244 246 224 256 178ZM122 256C134 276 142 288 138 306C136 318 128 324 118 324C108 324 100 316 100 304C100 284 118 278 122 256ZM392 248C406 270 414 284 410 304C408 318 400 324 390 324C378 324 370 316 370 302C370 280 388 270 392 248Z', '#ffd060'),
    L(PG(40, 372, 96, 322, 176, 332, 200, 392, 160, 452, 64, 446) + PG(312, 392, 338, 330, 424, 322, 474, 374, 448, 446, 350, 452) + PG(168, 380, 214, 326, 300, 326, 346, 384, 316, 470, 198, 470), '#3a2a26'),
    L(PG(60, 372, 100, 336, 164, 344, 178, 366, 110, 360) + PG(192, 380, 222, 342, 290, 342, 316, 366, 240, 364) + PG(346, 378, 360, 344, 418, 338, 450, 366, 394, 362), '#ff8a3a'),
  ];
  // ラストバースト: half a sun, down on the edge of the land
  II['pr:dusk'] = [
    L(PG(242, 24, 270, 24, 264, 112, 248, 112) + PG(82, 96, 102, 76, 164, 142, 150, 156) + PG(410, 76, 430, 96, 362, 156, 348, 142) + PG(14, 250, 14, 222, 100, 238, 100, 252) + PG(498, 222, 498, 250, 412, 252, 412, 238), '#e8842a'),
    L('M112 336A144 144 0 0 1 400 336Z', '#c8482a'), L('M136 336A120 120 0 0 1 376 336Z', '#ff9a3c'), L('M172 336A84 84 0 0 1 320 280C280 262 222 276 204 336Z', '#ffe09a'),
    L('M20 336L492 336L492 376L20 376Z', '#4a2a3c'), L('M20 336L492 336L492 348L20 348Z', '#a05a4a'), L(R(76, 396, 360, 24, 8) + R(144, 440, 224, 22, 8), '#b8503a'), L(R(100, 400, 180, 8, 4) + R(168, 444, 100, 7, 3), '#ffb070'),
  ];
  // 撃ち切り: five rounds let go at once, fanned out from one muzzle's flash
  II['rapid:all'] = [
    L('M256 500L196 430L120 440L164 376L112 318L188 322L206 250L256 306L306 250L324 322L400 318L348 376L392 440L316 430Z', '#c8862a'), L('M256 462L220 416L176 420L202 380L172 346L218 348L230 306L256 338L282 306L294 348L340 346L310 380L336 420L292 416Z', '#ffe08a'),
    ...[-52, -26, 0, 26, 52].flatMap((a) => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), p = (x, y) => `${(256 + x * c - y * s).toFixed(1)} ${(400 + x * s + y * c).toFixed(1)}`; return [L(`M${p(-23, -190)}L${p(23, -190)}L${p(23, -270)}L${p(-23, -270)}Z`, '#d8a040'), L(`M${p(-23, -276)}L${p(23, -276)}Q${p(20, -336)} ${p(0, -366)}Q${p(-20, -336)} ${p(-23, -276)}Z`, '#b8623a'), L(`M${p(-15, -198)}L${p(-5, -198)}L${p(-5, -262)}L${p(-15, -262)}Z`, '#ffe6a0')]; }),
  ];
  // 救済: the cross of light over two open hands
  II['pr:mercy'] = [
    L(O(256, 168, 150), '#8a6424', { o: 0.55 }), L(O(256, 168, 116), '#e0a63c', { o: 0.5, i: 1 }), L(cross(256, 176, 1.28), '#ffd468'), L(crossLit(256, 176, 1.28), '#fffbe6'),
    L('M40 300C60 290 78 298 90 318L132 372C160 366 196 372 226 396C242 408 248 424 248 444L248 486L150 486C110 470 78 436 62 396L34 326C30 314 32 304 40 300ZM472 300C452 290 434 298 422 318L380 372C352 366 316 372 286 396C270 408 264 424 264 444L264 486L362 486C402 470 434 436 450 396L478 326C482 314 480 304 472 300Z', '#c98a62'),
    L('M50 312C62 312 70 320 78 332L124 390C156 380 190 386 216 408C194 400 160 398 128 408C104 388 72 352 50 312ZM462 312C450 312 442 320 434 332L388 390C356 380 322 386 296 408C318 400 352 398 384 408C408 388 440 352 462 312Z', '#f2c49c'),
  ];
  // 懺悔: a sword let down, its point broken off on the floor, the light falling on it
  II['pr:repent'] = [
    L('M150 20L362 20L438 470L74 470Z', '#8a6424', { o: 0.5 }), L('M206 20L306 20L356 470L156 470Z', '#e0a63c', { o: 0.45, i: 1 }),
    L(O(256, 62, 30), '#b8862f'), L(R(238, 84, 36, 88, 8), '#6a3a24'), L(R(150, 164, 212, 34, 10), '#b8862f'), L(R(160, 169, 120, 9, 4), '#ecc878'),
    L('M220 198L292 198L292 340L268 322L250 352L234 330L220 346Z', '#aeb8c0'), L('M228 198L250 198L250 340L234 322L228 330Z', '#eef4f8'),
    L('M150 420L230 388L300 398L318 424L236 440Z', '#8e98a0'), L('M168 418L232 394L290 402L236 416Z', '#dfe6ea'),
    L('M60 462L452 462L470 490L42 490Z', '#4a3c30'), L('M70 464L440 464L444 471L66 471Z', '#8a745c'),
  ];
  // トリプルクロス: a tall cross of light between two small ones
  II['pr:triple'] = [
    L('M30 452a226 42 0 1 0 452 0a226 42 0 1 0 -452 0Z', '#8a6424'), L('M100 450a156 24 0 1 0 312 0a156 24 0 1 0 -312 0Z', '#e0a63c', { i: 1 }),
    L(cross(96, 334, 1.12) + cross(416, 334, 1.12), '#c8862a'), L(crossLit(96, 334, 1.12) + crossLit(416, 334, 1.12), '#fff0b8'),
    L(cross(256, 236, 2.05), '#ffc64e'), L(crossLit(256, 236, 2.05), '#fffbe6'),
  ];
  // クリティカルブレイク: a writ, its seal under it
  II['pr:charge'] = [
    L('M122 72L402 72L394 402C350 388 318 416 268 404C214 392 176 418 130 404Z', '#dcc89c'), L('M340 82L390 82L384 390C364 386 346 392 330 398Z', '#a88e5c', { o: 0.65 }), L('M96 54C96 34 116 26 134 32L402 32C426 32 428 82 402 86L128 86C108 88 94 76 96 54Z', '#c4ac78'), L('M112 46C120 38 150 42 390 42L390 54L118 56Z', '#f0e2c0', { o: 0.8 }),
    L(R(164, 128, 176, 12) + R(164, 162, 152, 9) + R(164, 188, 180, 9) + R(164, 214, 128, 9) + R(164, 240, 164, 9) + R(164, 266, 84, 9), '#5a4628'),
    L(PG(274, 356, 316, 346, 336, 486, 304, 462, 282, 494), '#7c1424'), L('M290 262C312 250 330 262 344 274C364 276 368 296 372 312C382 330 368 346 358 358C350 378 330 376 314 382C294 390 280 374 266 366C246 360 246 340 242 324C234 306 250 292 260 282C266 268 278 266 290 262Z', '#b01c34'), L(O(308, 322, 42) + O(308, 322, 34), '#6c1020', { ev: 1 }),
    L('M302 294h13v18h18v12h-18v28h-13v-28h-18v-12h18z', '#ff8a78'),
  ];
  }
  IC.itemIcons = II;
  // (an empty part's sign: the plate drawing in one dull brass, dark where it is dark)
  const lumOf = (c) => { const g = hexRgb(c); return (g[0] * 0.3 + g[1] * 0.59 + g[2] * 0.11) / 255; };
  // ---------------- what an emoji stood for badly: its own drawing, by the id of the boon / the skill (IC.ownIcons) ----------------
  const spin = (p, a, cx, cy) => { const c = Math.cos(a), s = Math.sin(a), o = []; for (let i = 0; i < p.length; i += 2) o.push(Math.round(cx + p[i] * c - p[i + 1] * s), Math.round(cy + p[i] * s + p[i + 1] * c)); return PG(...o); };
  const dye = (ly, c, k) => (ly || []).map((l) => Object.assign({}, l, { c: mix(l.c, c, k) }));
  const arrowAt = (x, y, k) => [L(spin([-9 * k, -150 * k, 9 * k, -150 * k, 9 * k, 96 * k, -9 * k, 96 * k], 0.5, x, y), '#b08a58'), L(spin([-34 * k, 84 * k, 34 * k, 84 * k, 0, 160 * k], 0.5, x, y), '#dfe5ea'),
    L(spin([-9 * k, -96 * k, -36 * k, -126 * k, -36 * k, -176 * k, -9 * k, -146 * k], 0.5, x, y), '#e8dcc0'), L(spin([9 * k, -96 * k, 36 * k, -126 * k, 36 * k, -176 * k, 9 * k, -146 * k], 0.5, x, y), '#e8dcc0')];
  const swordAt = (x, y, k, a, c) => [L(spin([-17 * k, -170 * k, 0, -205 * k, 17 * k, -170 * k, 17 * k, 70 * k, -17 * k, 70 * k], a, x, y), c), L(spin([-58 * k, 70 * k, 58 * k, 70 * k, 58 * k, 94 * k, -58 * k, 94 * k], a, x, y), '#c8a860'), L(spin([-11 * k, 94 * k, 11 * k, 94 * k, 11 * k, 158 * k, -11 * k, 158 * k], a, x, y), '#7a5a3a')];
  const cloudAt = (x, y, k, c) => L(O(x - 88 * k, y + 14 * k, 62 * k) + O(x - 14 * k, y - 34 * k, 86 * k) + O(x + 84 * k, y + 6 * k, 68 * k) + R(x - 92 * k, y + 8 * k, 186 * k, 68 * k, 30 * k), c);
  const cardAt = (x, y, a, c) => [L(spin([-72, -112, 72, -112, 72, 112, -72, 112], a, x, y), c), L(spin([0, -52, 34, 0, 0, 52, -34, 0], a, x, y), '#8a6a34')];
  const shieldD = PATHS.shield || '';
  const OWN = () => ({
    s_magSize_1: SPEC['att:g_ext'], s_magSize_2: SPEC['att:g_ext'], s_magSize_3: SPEC['att:g_ext'], t_bigmag: SPEC['att:g_drum'], c_rust: dye(SPEC['att:g_ext'], '#a0522a', 0.62),
    e_bandolier: SPEC['item:g_frag'], h_hip: [big('mp5', '#d8b078')], k_speed: [big('running-shoe', '#ff9a5a')], m_bunny: [big('leg-armor', '#a8c8e8')],
    k_heal: [L(PATHS.drop || '', '#e04a4a'), L(R(232, 262, 48, 150, 6) + R(181, 313, 150, 48, 6), '#ffe8e0')],
    t_glass: [L(ring0(196, 372, 92, 62), '#b08a58'), L(O(196, 372, 26), '#d8c090'), L(spin([-150, -62, 190, -44, 190, 44, -150, 62], -0.56, 246, 232), '#a8e0f8', { o: 0.9 }), L(spin([178, -62, 212, -62, 212, 62, 178, 62], -0.56, 246, 232), '#d8f4ff'), L(spin([-118, -34, 160, -26, 160, -10, -118, -14], -0.56, 246, 232), '#ffffff', { o: 0.6, i: 1 })],
    t_chaos: swordAt(256, 284, 1.2, 0.62, '#d8a0ff'), z_blades: [...swordAt(150, 262, 0.98, 0, '#a8d8ff'), ...swordAt(362, 262, 0.98, Math.PI, '#a8d8ff')], k_cleave: [L('M36 300C60 130 240 30 476 92C300 96 150 180 110 372C60 372 34 340 36 300z', '#9fc8e8'), ...swordAt(286, 300, 1.05, 0.9, '#dfe5ea')],
    d_shieldregen: [L(shieldD, '#5aa8ff'), L(PATHS.sparkles || '', '#e8f6ff', { s: 0.5, x: 128, y: 110, i: 1 })], d_bulwark: [big('round-shield', '#c89a5a')], d_ranged: [L(shieldD, '#9aa4b0'), L(spin([-16, -90, 0, -128, 16, -90, 16, 70, -16, 70], 2.2, 300, 200), '#e0b050')],
    d_aegis: [L(shieldD, '#f0c04a'), L(PATHS['flat-star'] || '', '#fff6d8', { s: 0.46, x: 138, y: 116, i: 1 })], sk_sk_shieldrush_oc_shield: [big('shield', '#a8b4c0')],
    e_choice: [...cardAt(150, 286, -0.3, '#c8b078'), ...cardAt(362, 286, 0.3, '#c8b078'), ...cardAt(256, 250, 0, '#f0dca0')], s_reloaddmg: [big('reload-gun-barrel', '#ffb060')],
    k_laceration: [big('plain-dagger', '#8ad850')], k_whet: SPEC['item:u_chisel'], rx_master: [big('bubbling-flask', '#c890ff')],
    toxic: [cloudAt(262, 300, 1.55, '#7ac040'), L(PATHS['death-skull'] || '', '#1c2c12', { s: 0.38, x: 164, y: 186, i: 1 })], whirlpool: [big('vortex', '#3f9dff')],
    arrowrain: [...arrowAt(130, 196, 0.92), ...arrowAt(276, 250, 0.92), ...arrowAt(408, 306, 0.92)], fireball: [big('comet-spark', '#ff8436')],
    sk_fireball_x_triple: [big('comet-spark', '#ff8436', 0.52, 4, 236), big('comet-spark', '#ff8436', 0.52, 124, 14), big('comet-spark', '#ff8436', 0.52, 244, 236)],
    ult_judgement: [big('power-lightning', '#ffe14a', 0.56, -16, 40), big('power-lightning', '#fff0a0', 0.74, 130, 100), big('power-lightning', '#ffe14a', 0.56, 242, 0)],
    ult_inferno: [big('flame', '#c8281c', 0.62, -22, 196), big('flame', '#c8281c', 0.62, 218, 196), big('flame', '#ff6a2a', 0.84, 42, 30)], ult_bloodstorm: [big('raining', '#d83a3a')],
    m_hush: [...dye(SPEC['att:m_supp2'], '#1c2026', 0.45).filter((l) => !l.back && !(l.s === 0.44)), badge('silenced', '#a8b0bc')],
  });
  IC.ownIcons = function () {
    const W = OWN();
    for (const list of [G.BUFFS, G.SKILLS, G.ULTS, G.ATTACHMENTS]) for (const o of list || []) {
      const d = Object.prototype.hasOwnProperty.call(W, o.id) && W[o.id]; if (!d || !d.length) continue;
      const k = 'own:' + o.id; if (!SPEC[k]) IC.def(k, d, o.icon); o.icon = IC.ch(k, o.icon);
    }
  };
  IC.applyData = function () {
    IC.def('ui:os', OS());
    for (const [k, layers] of Object.entries(ATT)) IC.def('att:' + k, layers);
    if (G.ATTACHMENTS) for (const a of G.ATTACHMENTS) if (SPEC['att:' + a.id]) a.icon = IC.ch('att:' + a.id, a.icon);
    if (G.ATT_SLOTS) for (const [id, s] of Object.entries(G.ATT_SLOTS)) if (SLOT_ICON[id]) { IC.def('slot:' + id, ATT[SLOT_ICON[id]]); s.icon = IC.ch('slot:' + id, s.icon); }
    const gunLayers = (arch, col) => (GUNX[arch] ? Z(GUNX[arch](col), 1.2, -32) : GUN[arch] && PATHS[GUN[arch]] ? [big(GUN[arch], col)] : null);
    if (G.WEAPON_ARCH) for (const [arch, A] of Object.entries(G.WEAPON_ARCH)) { const ly = gunLayers(arch, FINISH.steel); if (ly) { IC.def('arch:' + arch, ly); A.icon = IC.ch('arch:' + arch, A.icon); } }
    if (G.WEAPONS) for (const w of G.WEAPONS) {
      const key = 'gun:' + w.arch + ':' + (w.finish || 'steel');
      if (!SPEC[key]) { const ly = gunLayers(w.arch, FINISH[w.finish] || FINISH.steel); if (!ly) continue; IC.def(key, ly); }
      w.icon = IC.ch(key, w.icon);
    }
    if (G.MELEE) for (const m of G.MELEE) {
      const own = MACEI[m.id] || WRENCHI[m.id]; if (own) { const k = 'melee:' + m.id; if (!SPEC[k]) IC.def(k, own); m.icon = IC.ch(k, m.icon); continue; }
      const n = m.id === 'fists' ? 'fist' : MELEE[m.mcat]; if (!n || !PATHS[n]) continue; // (bare hands: a fist, not the knuckle-duster of the fist weapons)
      const col = m.id === 'fists' ? '#e8c0a0' : m.rarity === 'mythic' ? '#ff7a4a' : m.rarity === 'legendary' ? '#ffd34a' : m.rarity === 'epic' ? '#d8b0ff' : '#c9d2dc';
      const key = 'melee:' + (m.id === 'fists' ? 'bare' : m.mcat) + ':' + col;
      if (!SPEC[key]) IC.def(key, [big(n, col)]);
      m.icon = IC.ch(key, m.icon);
    }
    if (G.ARMOR) for (const d of G.ARMOR) {
      const horned = d.id === 'ar_head_leather_mythic', ly = horned ? ARMOR.horned : ARMOR[d.slot] && ARMOR[d.slot][d.mat]; if (!ly) continue; // (鬼の角兜: with its horns)
      const key = 'armor:' + d.slot + ':' + d.mat + (horned ? ':horned' : '');
      if (!SPEC[key]) IC.def(key, ly);
      d.icon = IC.ch(key, d.icon);
    }
    // a few items whose emoji is shared with something else get their own drawing
    const ITEMX = { h_troll: ['heart-organ', '#6e2c2a'] };
    for (const list of [G.ITEMS, G.VALUABLES]) if (list) for (const it of list) {
      // (an odd-shaped relic: its own drawing over its cells, data_armor.js, shrunk to the icon's box)
      if (it.art && !II[it.id]) { const W = it.size[0] * 100, H = it.size[1] * 100, k = 472 / Math.max(W, H); II[it.id] = it.art.map((l) => ({ d: l.d, c: l.c, ev: l.ev, o: l.o, s: k, x: (512 - W * k) / 2, y: (512 - H * k) / 2 })); }
      const d = II[it.id], x = ITEMX[it.id];
      if (d) { IC.def('item:' + it.id, d); it.icon = IC.ch('item:' + it.id, it.icon); }
      else if (x && PATHS[x[0]]) { IC.def('item:' + it.id, [big(x[0], x[1])]); it.icon = IC.ch('item:' + it.id, it.icon); }
    }
    for (const k in CHEST) IC.def('chest:' + k, CHEST[k], '📦');
    for (const [k, fb] of Object.entries({ mercy: '💛', repent: '🗡️', triple: '✝️', heal: '💚', bless: '🗡', ban: '⛓', sun: '☀️', cross: '✝️', belfry: '🔔', devote: '🕯', baptism: '💧', sermon: '📖', charge: '📜', candle: '🕯', beads: '📿', oil: '🧴', pull: '🌀', wide: '☀️', long: '☀️', ember: '🔥', dusk: '🌅' })) IC.def('pr:' + k, II['pr:' + k], fb);
    // (the ultimates are read later than this file: 奇跡 takes its icon in priestfx.js)
    IC.def('item:sk_sacrament', II.sk_sacrament, '📿'); IC.def('item:ult_miracle', II.ult_miracle, '👼');
    { const it = (G.SKILLS || []).find((x) => x.id === 'sk_sacrament'); if (it) it.icon = IC.ch('item:sk_sacrament', it.icon); }
    IC.def('item:sk_sunburst', II['pr:sun'], '☀️'); { const it = (G.SKILLS || []).find((x) => x.id === 'sk_sunburst'); if (it) it.icon = IC.ch('item:sk_sunburst', it.icon); }
    IC.def('item:sk_build', II.sk_build, '🔧'); for (const [k, fb] of Object.entries({ gun: '🔫', fence: '⚡', supply: '🔋', jump: '🦘', wall: '🛡️', magnet: '🧲' })) IC.def('en:' + k, II['en:' + k], fb);
    { const it = (G.SKILLS || []).find((x) => x.id === 'sk_build'); if (it) it.icon = IC.ch('item:sk_build', it.icon); }
    IC.def('rapid:all', II['rapid:all'], '🎇');
    IC.def('item:flask', II.flask, '🧪');
    IC.def('item:h_medkit', II.h_medkit, '🧰');
    IC.ownIcons();
    if (G.ARMOR_SLOTS) for (const s of G.ARMOR_SLOTS) { const ly = ARMOR[s.id] && ARMOR[s.id].plate; if (ly) { IC.def('aslot:' + s.id, ly.map((l) => Object.assign({}, l, { c: mix('#2c261e', '#b8a684', lumOf(l.c)) }))); s.icon = IC.ch('aslot:' + s.id, s.icon); } }
  };
  IC.warm = function () {
    if (IC._warmed) return;
    IC._warmed = true;
    if (!RX) buildRx();
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:240px;height:240px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
    for (const k in SPEC) {
      box.appendChild(iconNode(k, true)); // (the inline drawings, warmed; a bitmap is made only for what is actually shown)
      for (const l of SPEC[k]) if (l.d) path2d(l.d);
    }
    if (document.body) {
      document.body.appendChild(box);
      void box.offsetWidth;
      setTimeout(() => box.remove(), 120);
    }
  };
  IC.applyData();
})();
