diff --git a/src/game/economy.js b/src/game/economy.js
index 1083bd8..f01ccf8 100644
--- a/src/game/economy.js
+++ b/src/game/economy.js
@@ -8,7 +8,7 @@ export function createEconomy(G) {
     money: 5000, displayMoney: 5000, xp: 0, level: 1, xpInLevel: 0, xpForNext: 1000,
     owned: ['hatch'], current: 'hatch', stats: { jumps: 0, bestAir: 0, bestSpeed: 0, races: 0, wins: 0, bestDrift: 0, distance: 0, nearMisses: 0, smashes: 0 },
     records: {},   // eventId -> best
-    settings: { units: 'mph', volume: 0.9, music: 0.6, sfx: 1, quality: 'high', fog: 'karl', invertY: false },
+    settings: { units: 'mph', volume: 0.9, music: 0.6, sfx: 1, quality: 'high', fog: 'karl', invertY: false, brightness: 1 },
   };
   // XP curve: early levels come fast (a race or two), later ones slow down
   const xpFor = lvl => Math.round(900 + (lvl - 1) * 380 + Math.max(0, lvl - 20) * 220);
diff --git a/src/main.js b/src/main.js
index 86e6399..63687c0 100644
--- a/src/main.js
+++ b/src/main.js
@@ -83,6 +83,7 @@ G.skills = createSkills(G);
 G.systems.push(G.economy, G.skills);
 G.hud.units = G.economy.settings.units;
 env.state.fogMode = G.economy.settings.fog;
+env.state.brightness = G.economy.settings.brightness ?? 1;
 
 // optional systems (loaded if present: every src/game/sys_*.js, e.g. sys_carwarm street-car warm-up)
 for (const [name, m] of Object.entries(import.meta.glob('./game/sys_*.js', { eager: true }))) {
diff --git a/src/render/environment.js b/src/render/environment.js
index 544b480..0b9f7d9 100644
--- a/src/render/environment.js
+++ b/src/render/environment.js
@@ -187,6 +187,7 @@ export function createEnvironment({ renderer, scene, quality }) {
     fogBoost: 0,          // extra fog for weather events
     cloud: 0.45,
     exposureMul: 1,       // photo mode exposure (EV offset = log2)
+    brightness: 1,        // user brightness (Settings > Graphics), separate from the photo-mode exposure
     reflections: true,    // planar water reflections
     moonAge: 10,          // days since new moon (phase + where the moon sits at night)
   };
@@ -216,6 +217,10 @@ export function createEnvironment({ renderer, scene, quality }) {
     { el: 45, exposure: 0.86, adapt: 0.0, sat: 1.06, con: 1.1, fog: 0.45, warm: 0.12 },
   ];
   const look = {};
+  // Daylight exposure trim: the day look (sun 3.7 + sky gain + IBL/hemi ambient) read blindingly bright everywhere;
+  // a flat 0.65 multiplier was validated in game. It fades back to 1 at sunset so the tuned golden-hour / night
+  // looks are untouched.
+  const dayExposure = (sunEl) => 1 - 0.35 * THREE.MathUtils.smoothstep(sunEl, 0, 10);
   const WARM = new THREE.Color(1.0, 0.56, 0.26), GROUND = new THREE.Color(1.0, 0.82, 0.64), SODIUM = new THREE.Color(1.0, 0.55, 0.22);
   const FLASH = new THREE.Color(0.8, 0.86, 1.1), GREY = new THREE.Color(0.62, 0.66, 0.72);
   function lookAt(el, T = LOOKS) {
@@ -358,7 +363,7 @@ export function createEnvironment({ renderer, scene, quality }) {
     // (ACES crushed it): -0.3 EV + a little contrast so the pools / windows pop off dark walls
     // (regression fix 9/30) ACES again (post.js): no AgX compensation; ?tm=agx keeps the look-dev numbers for A/B
     if (AGX) { L.sat *= 1.12; L.exposure *= 1.05 - 0.25 * nightF; L.con *= 1 + 0.06 * nightF; }
-    L.exposure *= (1 + 0.18 * cloud * (1 - nightF)) * state.exposureMul;
+    L.exposure *= (1 + 0.18 * cloud * (1 - nightF)) * state.exposureMul * state.brightness * dayExposure(sunEl);
     L.sky = 1; L.env = 1; L.city = nightF; L.bounce = 0; L.fill = 0; L.sun = E;
     // sun + moon through the atmosphere
     // (display sun colour: a camera white-balances part of the low sun's red away -> orange-gold, not blood red)
@@ -506,7 +511,7 @@ export function createEnvironment({ renderer, scene, quality }) {
     const L = lookAt(sunEl);
     L.sat *= 1 - 0.28 * cloud; L.con *= 1 - 0.04 * cloud;
     if (AGX) L.sat *= 1.12;   // (look-dev) AgX compensation (?tm=agx only)
-    L.exposure *= (1 + 0.3 * cloud * (1 - nightF)) * state.exposureMul;
+    L.exposure *= (1 + 0.3 * cloud * (1 - nightF)) * state.exposureMul * state.brightness * dayExposure(sunEl);
     L.fill *= 1 + 1.3 * cloud; L.bounce *= 1 - 0.8 * cloud; L.env *= 1 - 0.25 * dark;
     const golden = THREE.MathUtils.smoothstep(sunEl, -3, 2) * (1 - THREE.MathUtils.smoothstep(sunEl, 9, 18)) * (1 - cloud) * (state.fogMode === 'thick' ? 0 : 1);
     const gClear = 1 - 0.6 * golden;
diff --git a/src/ui/tabs.js b/src/ui/tabs.js
index b031717..6a8d9e2 100644
--- a/src/ui/tabs.js
+++ b/src/ui/tabs.js
@@ -18,6 +18,7 @@ export function settingsDefaults(s) {
   if (s.engine == null) s.engine = 1;
   if (s.hudScale == null) s.hudScale = 1;
   if (s.minimapNorth == null) s.minimapNorth = false;
+  if (s.brightness == null) s.brightness = 1;
   return s;
 }
 export function applyAudio(G) {
@@ -204,6 +205,8 @@ export function registerBuiltinTabs(G) {
         { label: 'Quality preset', help: 'Shadows, anti-aliasing, resolution, texture size, map streaming and traffic. Low fits ~2 GB of video memory, High ~3.5 GB. Applies after a restart.', opts: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], get: () => s.quality, set: v => { s.quality = v; s.qualityAuto = false; save('quality'); } },
         { label: 'Dynamic resolution', help: 'Lowers the render resolution for a moment when the frame rate drops below 60, so driving stays smooth.', opts: [[true, 'On'], [false, 'Off']], get: () => s.dynres !== false, set: v => { s.dynres = v; if (G.dynres) G.dynres.enabled = v; save('dynres'); } },
         { label: 'Restart to apply', help: 'Saves your progress and reloads the game with the chosen quality.', action: () => { G.economy.save(); location.reload(); } },
+        { sec: 'Display' },
+        { label: 'Brightness', help: 'Overall image brightness. Lower it if daylight looks washed out or blinding on your screen.', slider: [50, 130, 5], fmt: v => v + '%', get: () => Math.round((s.brightness ?? 1) * 100), set: v => { s.brightness = v / 100; if (G.env) G.env.state.brightness = s.brightness; save('brightness'); } },
         { sec: 'Weather' },
         { label: 'Fog', help: 'Karl the Fog rolls in off the Pacific.', opts: [['clear', 'Clear skies'], ['karl', 'Dynamic'], ['thick', 'Pea soup']], get: () => s.fog, set: v => { s.fog = v; if (G.env) G.env.state.fogMode = v; save('fog'); } },
       ] },
