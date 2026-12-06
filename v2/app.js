/* ============================================================
   生日惊喜 Pro v3 —— 粒子蛋糕 + 流星回忆 + 蓄力吹烛 + 烟花打字
   音乐盒 + 惯性旋转 + 星尘拖尾 + 翻转寄语卡 + 极光天幕
   ACES色彩分级 + 多型烟花 + 引线加载仪式
   ============================================================ */

// ---------- 全局状态 ----------
let scene, camera, renderer, composer, bloomPass;
const FLAME_N = 40;
const SPELL_ROWS = [22, 29];   // ★ 两行靠近
const BGM_VOLUME = 0.15;   // ★ 整体音量调轻
const PRELOAD_AHEAD = 5;
let qyStars = null;
let caughtCount = 0;   // 已接住的回忆数
let hintClock = 0;
let cakeUnlockAt = 0, wishUnlockAt = 0, blowUnlockAt = 0;   // ★ 阶段解锁时刻（进入后60秒）
let qyRise = 0;   // 星空字浮现进度   // 星空"秦娱"字（init 早期会访问，必须提前声明）
let decoGroup = null, decoT = -1;   // 蛋糕装饰状态（animate 早期会访问，必须提前声明）
let _flameTexCache = null;
let cakeGroup, flameGroup, starField, auroraMesh = null, lightCone = null;
let flames = [];
let candlePositions = [];
let particles = null, particleData = [];
let mouse3D = new THREE.Vector2();
let raycaster = new THREE.Raycaster();
let fwPool = [];

let analyser = null, freqData = null, beatLevel = 0;
let wishes3D = [];

// 功能开关（提前声明：init 首帧即访问，避免TDZ）
const AURORA_ENABLED = false;    // G2 极光天幕：停用
const LIGHTCONE_ENABLED = false; // G1 体积光锥：停用



// 交互控制（拖动平滑跟随）
let isDragging = false, prevX = 0, prevY = 0, downX = 0, downY = 0;
let rotY = 0, rotX = 0.18, targetRotY = 0, targetRotX = 0.18;
let camDist = 46, targetDist = 46;
let candlesLit = true;
let clock = new THREE.Clock();
let revealing = false, revealTime = 0, cakeSettlePulse = 0, lastFrameT = 0;
let candlesVisible = false, candleFade = 0;

// 阶段流程：成型 → 看寄语 → 许愿 → 蓄力吹灭 → 烟花打字 → 片尾
let cakeRevealed = false, messageShown = false, wishDone = false, blowPhase = 0;
let sparklePoints = null, sparkleData = [];
let messageSprites = [];

// T2 蓄力吹气
let blowing = false, blowPower = 0, blowTickTimer = null;

// 音乐状态 / T7 音乐盒
let audioCtx = null, musicPlaying = false, musicTimer = null;
let currentTrack = 0;
// T7 音乐盒：多轨轮切（Blanc为本地音频，其余为 WebAudio 合成经典旋律）
const TRACKS = [
  { name: '🎵 轻音乐', file: 'bgm.mp3' },
  { name: '🎹 钢琴曲', file: 'bgm2.m4a' },
  { name: '🎂 生日快乐歌', file: null, melody: 'birthday' },
  { name: '🎊 欢乐颂', file: null, melody: 'ode' },
  { name: '⭐ 小星星', file: null, melody: 'twinkle' },
];

// 旋律库：[频率Hz, 拍长]；0=休止
const MELODIES = {
  // 《生日快乐》连贯全曲（C调）
  birthday: [
    [262,0.75],[262,0.25],[294,1],[262,1],[349,1],[330,2],
    [262,0.75],[262,0.25],[294,1],[262,1],[392,1],[349,2],
    [262,0.75],[262,0.25],[523,1],[440,1],[349,1],[330,1],[294,2],
    [466,0.75],[466,0.25],[440,1],[349,1],[392,1],[349,2],
  ],
  // 《欢乐颂》副歌主题（贝多芬，生日气氛组）
  ode: [
    [330,1],[330,1],[349,1],[392,1],[392,1],[349,1],[330,1],[294,1],
    [262,1],[262,1],[294,1],[330,1],[330,1.5],[294,0.5],[294,2],
    [330,1],[330,1],[349,1],[392,1],[392,1],[349,1],[330,1],[294,1],
    [262,1],[262,1],[294,1],[330,1],[294,1.5],[262,0.5],[262,2],
  ],
  // 《小星星》一闪一闪亮晶晶（和"摘星星"主题呼应）
  twinkle: [
    [262,1],[262,1],[392,1],[392,1],[440,1],[440,1],[392,2],
    [349,1],[349,1],[330,1],[330,1],[294,1],[294,1],[262,2],
    [392,1],[392,1],[349,1],[349,1],[330,1],[330,1],[294,2],
    [392,1],[392,1],[349,1],[349,1],[330,1],[330,1],[294,2],
    [262,1],[262,1],[392,1],[392,1],[440,1],[440,1],[392,2],
    [349,1],[349,1],[330,1],[330,1],[294,1],[294,1],[262,2],
  ],
};

// 流星回忆系统
let memoryItems = [], memCursor = 0;
let meteors = [], meteorGroup = null, memoryOpen = false;
const MEM_SPAN_X = 90, MEM_SPAN_Y_TOP = 55;
const MAX_MEM_METEORS = 8;

// C1 翻转卡片 DOM
let cardFrontFn = null, cardBackText = '';

// I1 鼠标星尘
// I1 鼠标星尘拖尾已按要求整体移除（v3.4）

// G7 烟花阵型 & T3 打字烟花队列（提前声明：animate 首帧即访问，避免TDZ）
let fwQueue = [];
let spellWords = [];

let snowPts = null, snowData = null;   // 雪花（init 早期访问，提前声明）

init();
animate();

// ============================================================
// 初始化


// ★ 雪花晶形纹理：六角主枝+侧枝+中心光晕
function makeFlakeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -25); g.stroke();
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(0, -11); g.lineTo(5, -16); g.moveTo(0, -11); g.lineTo(-5, -16);
    g.moveTo(0, -18); g.lineTo(4, -22); g.moveTo(0, -18); g.lineTo(-4, -22);
    g.stroke();
  }
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 9);
  grad.addColorStop(0, 'rgba(255,255,255,.9)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.fill();
  return new THREE.CanvasTexture(c);
}

// ★ 雪花：整屏轻轻飘落的细雪，与流星同框
function buildSnow() {
  const N = 260;
  const pos = new Float32Array(N * 3);
  snowData = [];
  for (let i = 0; i < N; i++) {
    pos[i*3]   = (Math.random() - 0.5) * 150;
    pos[i*3+1] = Math.random() * 72 - 10;
    pos[i*3+2] = -8 - Math.random() * 58;
    snowData.push({ vy: 1.1 + Math.random() * 1.7, sway: Math.random() * 6.28, amp: 0.5 + Math.random() * 1.3 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.62, color: 0xd8e6ff, transparent: true, opacity: 0.55,
    depthWrite: false, map: makeFlakeTexture(), blending: THREE.AdditiveBlending,
  });
  snowPts = new THREE.Points(geo, mat);
  scene.add(snowPts);
}
function updateSnow(dt, t) {
  if (!snowPts) return;
  const arr = snowPts.geometry.attributes.position.array;
  for (let i = 0; i < snowData.length; i++) {
    const d = snowData[i];
    arr[i*3+1] -= d.vy * dt;
    arr[i*3]   += Math.sin(t * 0.7 + d.sway) * d.amp * dt;
    if (arr[i*3+1] < -16) { arr[i*3+1] = 62 + Math.random() * 8; arr[i*3] = (Math.random() - 0.5) * 150; }
  }
  snowPts.geometry.attributes.position.needsUpdate = true;
}

// ============================================================
function init() {
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050510, 0.006);

  camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1000);
  camera.position.set(0, 14, camDist);
  camera.lookAt(0, 6, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  // G6 电影级色调映射（ACES：暗部偏紫、亮部暖金不过曝）
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;   // ★ 整体亮度收一点，装饰更清晰
  renderer.shadowMap.enabled = true;            // ★ 装饰物投影需要
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('scene-container').appendChild(renderer.domElement);

  buildStarfield();
  buildQinYuConstellation();
  buildSnow();
  buildLights();
  buildParticleCake();
  buildCandlesAndFlames();
  buildLightCone();          // G1（开关停用中）
  buildFireworksPool();
  setupComposer();
  initMeteorField();                                 // 流星立即开始（不等清单promise）
  loadMemoryManifest();

  bindEvents();
  bindUI();
}

function setupComposer() {
  try {
    if (!THREE.EffectComposer || !THREE.UnrealBloomPass) return;
    composer = new THREE.EffectComposer(renderer);
    composer.addPass(new THREE.RenderPass(scene, camera));
    bloomPass = new THREE.UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.6, 0.45);   // ★ 强度降、阈值升：蜡烛不再糊成一片强光
    composer.addPass(bloomPass);
  } catch (e) { console.warn('Bloom 不可用，回退普通渲染', e); composer = null; }
}

// ---------- G2 极光天幕：按要求停用（开关在文件顶部全局区） ----------
function buildAuroraSky() {
  if (!AURORA_ENABLED) return;
  const geo = new THREE.PlaneGeometry(520, 320);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      float wave(float x, float f, float p){ return sin(x*f + uTime*p); }
      void main(){
        vec2 uv = vUv;
        float band = 0.0;
        band += smoothstep(0.0,1.0, sin(uv.x*6.0 + wave(uv.x,3.0,0.30) + 2.0)) * 0.5;
        band += smoothstep(0.0,1.0, sin(uv.x*3.5 - wave(uv.x,5.0,0.20))) * 0.4;
        float y0 = 0.30 + 0.12*sin(uv.x*4.0 + uTime*0.15);
        float glow = exp(-pow((uv.y - y0)*4.5, 2.0)) * band;
        vec3 c1 = vec3(0.35, 0.10, 0.55);   // 紫
        vec3 c2 = vec3(0.95, 0.35, 0.65);   // 粉
        vec3 col = mix(c1, c2, uv.x + 0.3*sin(uTime*0.1 + uv.x*3.0));
        gl_FragColor = vec4(col * glow * 0.55, glow * 0.5);
      }`,
  });
  auroraMesh = new THREE.Mesh(geo, mat);
  auroraMesh.position.set(0, 60, -220);
  scene.add(auroraMesh);
}

// ---------- G1 降级版体积光：按要求停用（开关 LIGHTCONE_ENABLED） ----------
function buildLightCone() {
  if (!LIGHTCONE_ENABLED) return;
  const geo = new THREE.ConeGeometry(9, 22, 32, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd9a0, transparent: true, opacity: 0.05,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  lightCone = new THREE.Mesh(geo, mat);
  lightCone.position.set(0, 24, 0);       // 顶点朝下悬在蜡烛上方空间
  lightCone.rotation.x = Math.PI;         // 开口朝上→光从烛火洒向蛋糕的观感
  lightCone.visible = false;
  scene.add(lightCone);
}

// ---------- 星空背景 ----------
function buildStarfield() {
  const geo = new THREE.BufferGeometry();
  const n = 1800, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 90 + Math.random() * 200;
    const t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1);
    pos[i*3]   = r * Math.sin(p) * Math.cos(t);
    pos[i*3+1] = r * Math.cos(p);
    pos[i*3+2] = r * Math.sin(p) * Math.sin(t);
    const c = new THREE.Color().setHSL(0.55 + Math.random()*0.15, 0.6, 0.6 + Math.random()*0.4);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 0.7, vertexColors: true, transparent: true, opacity: 0.85 });
  starField = new THREE.Points(geo, mat);
  scene.add(starField);
}


// ★ 星空字：用星星拼出"秦娱"，挂在蛋糕左侧夜空（字形采样，低调但看得见）
function buildQinYuConstellation() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.font = 'bold 200px "Microsoft YaHei", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText('秦娱', 256, 132);
  const img = g.getImageData(0, 0, 512, 256).data;
  const pos = [];
  const step = 5;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 512; x += step) {
      if (img[(y * 512 + x) * 4 + 3] > 128) {
        pos.push(
          -92 + (x / 512) * 50 + (Math.random() - 0.5) * 0.26,
          26 - (y / 256) * 24 + (Math.random() - 0.5) * 0.26,
          -55 + (Math.random() - 0.5) * 3
        );
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.75, color: 0xfff0b8, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, map: makeCircleTexture(),
  });
  qyStars = new THREE.Points(geo, mat);
  scene.add(qyStars);
}

// ============================================================
// 灯光：只服务实体装饰物（粒子蛋糕是 Basic 材质不受灯光影响）
// ============================================================
function buildLights() {
  const hemi = new THREE.HemisphereLight(0xfff2e6, 0x35305a, 0.9);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 0.95);
  dir.position.set(18, 30, 22);
  dir.castShadow = true;
  dir.shadow.mapSize.set(1024, 1024);
  dir.shadow.camera.left = -18; dir.shadow.camera.right = 18;
  dir.shadow.camera.top = 24;   dir.shadow.camera.bottom = -6;
  scene.add(dir);
}

// ============================================================
// 蛋糕装饰：车削草莓 / 樱桃对 / 彩色裱花 / 蓝莓串 / 爱心 / 小熊
// （渐变纹理 + 不规则摆放 + 低发光）
// ============================================================
// decoGroup/decoT 状态变量已提前到文件顶部（TDZ 防复发）
let _decoTex = null;
function _mkTex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  draw(g);
  return new THREE.CanvasTexture(c);
}
function decoTextures() {
  if (_decoTex) return _decoTex;
  _decoTex = {
    berry: _mkTex(g => {   // 草莓：上亮下暗 + 金籽
      const grad = g.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, '#ff8296'); grad.addColorStop(0.45, '#e0294c'); grad.addColorStop(1, '#7c0c24');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#ffe9a8';
      for (let i = 0; i < 34; i++) {
        g.beginPath(); g.ellipse(Math.random() * 124, Math.random() * 124, 1.6, 2.8, 0.5, 0, Math.PI * 2); g.fill();
      }
    }),
    cherry: _mkTex(g => {  // 樱桃亮红：偏移高光
      const grad = g.createRadialGradient(40, 34, 5, 64, 64, 96);
      grad.addColorStop(0, '#ffb0b0'); grad.addColorStop(0.25, '#e8324a'); grad.addColorStop(1, '#6e0a18');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    }),
    cherry2: _mkTex(g => { // 樱桃深红
      const grad = g.createRadialGradient(44, 36, 5, 64, 64, 96);
      grad.addColorStop(0, '#ff8f8f'); grad.addColorStop(0.3, '#b31f36'); grad.addColorStop(1, '#4a0610');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    }),
    blue: _mkTex(g => {    // 蓝莓：蓝紫+白霜
      const grad = g.createRadialGradient(46, 40, 6, 64, 64, 92);
      grad.addColorStop(0, '#aebcff'); grad.addColorStop(0.35, '#4a56b8'); grad.addColorStop(1, '#181d55');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(255,255,255,.16)';
      for (let i = 0; i < 26; i++) g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
    }),
    cream: _mkTex(g => {   // 裱花：白底渐变+旋纹（材质色再染色）
      const grad = g.createRadialGradient(64, 40, 8, 64, 96, 116);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.6, '#ffeef5'); grad.addColorStop(1, '#f0c9dc');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(200,150,180,.4)'; g.lineWidth = 3;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(64, 136, 34 + i * 24, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
    }),
    fur: _mkTex(g => {     // 熊：棕色毛绒颗粒
      g.fillStyle = '#a86a34'; g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 160; i++) {
        g.fillStyle = Math.random() < .5 ? 'rgba(226,168,96,.5)' : 'rgba(120,72,32,.5)';
        g.fillRect(Math.random() * 126, Math.random() * 126, 2, 4);
      }
    }),
    belly: _mkTex(g => {
      const grad = g.createRadialGradient(64, 60, 8, 64, 64, 84);
      grad.addColorStop(0, '#f8e8cc'); grad.addColorStop(1, '#d8bc94');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    }),
  };
  return _decoTex;
}
function decoMat(color, emissive) {
  return new THREE.MeshPhongMaterial({ color, emissive: emissive !== undefined ? emissive : color, emissiveIntensity: 0.10, shininess: 50, specular: 0x222222 });
}
function decoMapMat(map, emissive, tint) {
  const m = new THREE.MeshPhongMaterial({ map, emissive: emissive || 0x000000, emissiveIntensity: 0.10, shininess: 60, specular: 0x3a3a3a });
  if (tint !== undefined) m.color.setHex(tint);
  return m;
}
function decoShadow(obj) { obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return obj; }
function makeStrawberry() {
  const T = decoTextures();
  const g = new THREE.Group();
  // ★ 车削轮廓：宽肩收尖，真实草莓形
  const prof = [[0.05,0.72],[0.24,0.64],[0.44,0.48],[0.54,0.24],[0.5,-0.06],[0.4,-0.36],[0.26,-0.6],[0.1,-0.78],[0.02,-0.86]]
    .map(p => new THREE.Vector2(p[0], p[1]));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), decoMapMat(T.berry, 0x3a0612));
  g.add(body);
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 4), decoMat(0x2f9e4f, 0x123f1e));
    const a = (i / 6) * Math.PI * 2 + 0.3;
    leaf.position.set(Math.cos(a) * 0.22, 0.8, Math.sin(a) * 0.22);
    leaf.rotation.x = Math.cos(a) * 0.9; leaf.rotation.z = -Math.sin(a) * 0.9;
    g.add(leaf);
  }
  return decoShadow(g);
}
function makeCherry() {
  const T = decoTextures();
  const g = new THREE.Group();
  const pos = [[-0.45, 0.28], [0.5, 0.44]];
  pos.forEach((p, i) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), decoMapMat(i ? T.cherry2 : T.cherry, 0x2a0508));
    b.position.set(p[0], p[1], 0); b.scale.set(1, 0.94, 1); g.add(b);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.8, 6), decoMat(0x6b4a2b, 0x241608));
    st.position.set(p[0] * 0.55, p[1] + 0.72, 0);
    st.rotation.z = -p[0] * 0.6;
    g.add(st);
  });
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), decoMat(0x3fae5c, 0x1a5c2e));
  leaf.scale.set(1.6, 0.22, 0.8); leaf.position.set(0.5, 1.18, 0.05); leaf.rotation.z = -0.5;
  g.add(leaf);
  return decoShadow(g);
}
function makeCreamSwirl() {
  const T = decoTextures();
  const g = new THREE.Group();
  // ★ 随机马卡龙色：粉/奶黄/薄荷/薰衣草
  const cols = [0xffb3d1, 0xfff0b8, 0xbfe8ff, 0xdcc8ff];
  const c = cols[Math.floor(Math.random() * cols.length)];
  const radii = [0.4, 0.3, 0.21];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(radii[i], 12, 10), decoMapMat(T.cream, 0x181018, c));
    s.position.y = i * 0.28 + 0.1; g.add(s);
  }
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 8), decoMapMat(T.cream, 0x181018, c));
  tip.position.y = 1.06; tip.rotation.z = 0.4; g.add(tip);
  return decoShadow(g);
}
function makeBlueberry() {
  const T = decoTextures();
  const g = new THREE.Group();
  const pos = [[0, 0.26, 0], [-0.3, 0.12, 0.16], [0.28, 0.14, -0.18]];
  for (const p of pos) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), decoMapMat(T.blue, 0x0a0a2a));
    b.position.set(p[0], p[1], p[2]); g.add(b);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.07, 6), decoMat(0x2a2a5a, 0x0a0a1e));
    cap.position.set(p[0], p[1] + 0.25, p[2]); g.add(cap);
  }
  return decoShadow(g);
}
function makeHeart() {
  const g = new THREE.Group();
  const c = Math.random() < 0.5 ? 0xe0406a : 0x8a5a2b;   // 粉心 / 巧克力心
  const m = decoMat(c, c);
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), m); l.position.set(-0.2, 0.34, 0); g.add(l);
  const r = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), m); r.position.set(0.2, 0.34, 0); g.add(r);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.62, 10), m);
  tip.rotation.x = Math.PI; tip.position.set(0, -0.02, 0); g.add(tip);
  g.children.forEach(ch => { ch.scale.z = 0.55; });
  return decoShadow(g);
}
function makeBear() {
  const T = decoTextures();
  const g = new THREE.Group();
  const fur = () => decoMapMat(T.fur, 0x1c1006);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 14), fur());
  head.position.y = 1.55; g.add(head);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 14), fur());
  body.position.y = 0.55; body.scale.y = 0.9; g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), decoMapMat(T.belly, 0x221a0e));
  belly.position.set(0, 0.5, 0.42); g.add(belly);
  for (const dx of [-0.62, 0.62]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), fur());
    ear.position.set(dx, 2.25, 0); g.add(ear);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), decoMat(0xf0b7c8, 0x4d2c3a));
    inner.position.set(dx, 2.25, 0.18); g.add(inner);
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), fur());
    arm.position.set(dx * 1.1, 0.75, 0.3); g.add(arm);
  }
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), decoMapMat(T.belly, 0x221a0e));
  snout.position.set(0, 1.35, 0.72); snout.scale.set(1.15, 0.85, 0.8); g.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), decoMat(0x4a3320, 0x120a04));
  nose.position.set(0, 1.45, 0.95); g.add(nose);
  for (const dx of [-0.3, 0.3]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), decoMat(0x2b1d10, 0x000000));
    eye.position.set(dx, 1.75, 0.72); g.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(dx + 0.04, 1.79, 0.79); g.add(glint);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), decoMat(0xf5a7b8, 0x4d2c3a));
    cheek.position.set(dx * 1.35, 1.4, 0.62); g.add(cheek);
  }
  const bow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), decoMat(0xff7fa8, 0x5c1030));
  bow.position.set(0.35, 2.4, 0.1); bow.scale.set(1.6, 0.8, 0.6); g.add(bow);
  return decoShadow(g);
}
function buildDecorations() {
  if (decoGroup) return;
  decoGroup = new THREE.Group();
  const layers = [
    { r: 11, yTop: 5.0,   n: 9 },
    { r: 8,  yTop: 10.25, n: 7 },
    { r: 5.2, yTop: 14.6, n: 3 },
  ];
  const makers = [makeStrawberry, makeCherry, makeCreamSwirl, makeBlueberry, makeHeart];
  layers.forEach((L, li) => {
    for (let i = 0; i < L.n; i++) {
      // ★ 不规则摆放：角度抖动 + 半径起伏 + 类型随机
      const a = (i / L.n) * Math.PI * 2 + li * 0.9 + (Math.random() - 0.5) * (Math.PI * 2 / L.n) * 0.85;
      const rr = L.r * (0.64 + Math.random() * 0.26);
      const d = makers[Math.floor(Math.random() * makers.length)]();
      d.position.set(Math.cos(a) * rr, L.yTop + (Math.random() - 0.5) * 0.3, Math.sin(a) * rr);
      d.rotation.y = -a + (Math.random() - 0.5) * 0.9;
      d.rotation.z = (Math.random() - 0.5) * 0.4;
      d.rotation.x = (Math.random() - 0.5) * 0.25;
      d.userData.base = d.position.y;
      d.userData.sc = 0.75 + Math.random() * 0.55;
      d.userData.popDelay = (li * L.n + i) * 0.06 + Math.random() * 0.05;
      d.scale.setScalar(0.001);
      decoGroup.add(d);
    }
  });
  let fullHearts = true;
  try { fullHearts = localStorage.getItem('ofm_full_hearts') !== '0'; } catch (e) {}
  if (fullHearts) {
  const bear = makeBear();
  bear.position.set(1.5 + (Math.random() - 0.5), 14.6, 1.1 + (Math.random() - 0.5));
  bear.rotation.y = -0.9 + (Math.random() - 0.5) * 0.5;
  bear.userData.base = 14.6;
  bear.userData.sc = 1.05;
  bear.userData.popDelay = 1.7;
  bear.scale.setScalar(0.001);
  decoGroup.add(bear);
  }
  cakeGroup.add(decoGroup);
  decoT = 0;
}
function updateDecorations(dt) {
  if (!decoGroup || decoT < 0) return;
  decoT += dt;
  let allDone = true;
  decoGroup.children.forEach(d => {
    const t = decoT - d.userData.popDelay;
    if (t < 0) { allDone = false; return; }
    const k = Math.min(1, t / 0.45);
    const s = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
    d.scale.setScalar(Math.max(0.001, s * d.userData.sc));
    if (k < 1) allDone = false;
  });
  if (allDone) decoT = -1;
}

// ============================================================
// 粒子三层蛋糕
// ============================================================
function buildParticleCake() {
  cakeGroup = new THREE.Group();
  scene.add(cakeGroup);

  const layers = [
    { r: 11, y: 2.5, h: 5,   color: 0xff9ecb },
    { r: 8,  y: 8,   h: 4.5, color: 0xfff0c8 },
    { r: 5.2,y: 12.6,h: 4,   color: 0xc8a8ff },
  ];

  const positions = [], colors = [];
  const _q = (matchMedia('(pointer:coarse)').matches || innerWidth < 768) ? 0.6 : 1.15;  // ★ 粒子画质分级：手机减负/桌面加细
  const tmpColor = new THREE.Color();

  layers.forEach((L, li) => {
    const sideCount = Math.round((li === 0 ? 2600 : li === 1 ? 1900 : 1200) * _q);
    for (let i = 0; i < sideCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = L.r + (Math.random() - 0.5) * 0.5;
      const y = L.y - L.h/2 + Math.random() * L.h;
      positions.push(Math.cos(a)*rr, y, Math.sin(a)*rr);
      tmpColor.setHex(L.color).offsetHSL(0, 0, (Math.random()-0.5)*0.12);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
    const topCount = Math.round((li === 0 ? 1500 : li === 1 ? 1000 : 600) * _q);
    for (let i = 0; i < topCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * L.r;
      positions.push(Math.cos(a)*rr, L.y + L.h/2, Math.sin(a)*rr);
      tmpColor.setHex(L.color).offsetHSL(0, 0.1, 0.1);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
    for (let i = 0; i < Math.round(90 * _q); i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = L.r * (0.95 + Math.random()*0.1);
      const y = L.y - L.h/2 + Math.random() * L.h;
      positions.push(Math.cos(a)*rr, y, Math.sin(a)*rr);
      tmpColor.setHex([0xffffff, 0x7fe7ff, 0xffe17f, 0xff7fa8][i % 4]);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  });

  for (let i = 0; i < Math.round(800 * _q); i++) {
    const a = Math.random() * Math.PI * 2;
    const rr = 12.5 + Math.sqrt(Math.random()) * 3.5;
    positions.push(Math.cos(a)*rr, -0.2, Math.sin(a)*rr);
    tmpColor.setHex(0x8899cc).offsetHSL(0, 0, (Math.random()-0.5)*0.15);
    colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.42, vertexColors: true, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, map: makeCircleTexture(),
  });

  particles = new THREE.Points(geo, mat);
  cakeGroup.add(particles);

  const arr = geo.attributes.position.array;
  const N = arr.length / 3;
  for (let i = 0; i < N; i++) {
    const tx = arr[i*3], ty = arr[i*3+1], tz = arr[i*3+2];
    const distFromCenter = Math.hypot(tx, tz);
    const startAngle = Math.random() * Math.PI * 2 + (ty + 20) * 0.15;
    const startR = 70 + Math.random() * 60;
    const startY = -40 + Math.random() * 90;
    particleData.push({
      tx, ty, tz,
      cx: Math.cos(startAngle) * startR, cy: startY, cz: Math.sin(startAngle) * startR,
      delay: (distFromCenter / 16) * 2.2 + Math.random() * 1.4,
      arrived: false,
    });
    arr[i*3] = particleData[i].cx;
    arr[i*3+1] = particleData[i].cy;
    arr[i*3+2] = particleData[i].cz;
  }
}

function makeCircleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32,32,0,32,32,32);
  grad.addColorStop(0,'rgba(255,255,255,1)');
  grad.addColorStop(0.4,'rgba(255,255,255,0.8)');
  grad.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c);
}

// ============================================================
// 蜡烛 + 火焰
// ============================================================
function buildCandlesAndFlames() {
  flameGroup = new THREE.Group();
  cakeGroup.add(flameGroup);

  const candleCount = 5;
  for (let i = 0; i < candleCount; i++) {
    const a = (i / candleCount) * Math.PI * 2;
    const x = Math.cos(a) * 3.2, z = Math.sin(a) * 3.2;
    const yTop = 14.6;

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 2.4, 8),
      new THREE.MeshBasicMaterial({ color: [0xffffff,0xff8fb3,0x8fd0ff,0xffe17f,0xc8a8ff][i], transparent: true, opacity: 0 })
    );
    body.position.set(x, yTop + 1.2, z);
    cakeGroup.add(body);
    candlePositions.push(new THREE.Vector3(x, yTop + 1.2, z));

    const outer = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeFlameTexture('#ff9d3f'), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0,
    }));
    outer.scale.set(1.35, 1.9, 1);
    outer.position.set(x, yTop + 3.1, z);
    outer.visible = false;
    flameGroup.add(outer);

    const inner = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeFlameTexture('#fff6c8'), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0,
    }));
    inner.scale.set(0.68, 1.05, 1);
    inner.position.set(x, yTop + 2.9, z);
    inner.visible = false;
    flameGroup.add(inner);

    flames.push({ outer, inner, body, baseY: yTop + 3.1, phase: Math.random() * 10 });
  }
  flameGroup.visible = false;
  candlesVisible = false;
}

function revealCandles() {
  if (candlesVisible) return;
  candlesVisible = true;
  flameGroup.visible = true;
  candleFade = 0.0001;
}

function makeFlameTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32,40,2,32,32,30);
  grad.addColorStop(0, color);
  grad.addColorStop(0.5, color + 'aa');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(32, 4);
  g.bezierCurveTo(52, 28, 48, 56, 32, 60);
  g.bezierCurveTo(16, 56, 12, 28, 32, 4);
  g.fill();
  return new THREE.CanvasTexture(c);
}

// ============================================================
// 烟花（v2对象池原样还原：8组×3发，随机色球状）
// ============================================================
function buildFireworksPool() {
  for (let i = 0; i < 8; i++) {
    const group = new THREE.Group();
    group.visible = false;
    const bursts = [];
    for (let b = 0; b < 3; b++) {
      const n = 220;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(n*3), vel = [];
      const hue = Math.random();
      const colArr = new Float32Array(n*3);
      const tc = new THREE.Color();
      for (let k = 0; k < n; k++) {
        pos[k*3]=0; pos[k*3+1]=0; pos[k*3+2]=0;
        const dir = new THREE.Vector3(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5).normalize();
        vel.push(dir.multiplyScalar(0.35 + Math.random()*0.55));
        tc.setHSL(hue, 0.9, 0.6 + Math.random()*0.3);
        colArr[k*3]=tc.r; colArr[k*3+1]=tc.g; colArr[k*3+2]=tc.b;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
      geo.setAttribute('color', new THREE.BufferAttribute(colArr,3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        size:0.55, vertexColors:true, transparent:true, opacity:1,
        blending:THREE.AdditiveBlending, depthWrite:false, map:makeCircleTexture(),
      }));
      group.add(pts);
      bursts.push({ pts, vel, life:0, delay:b*30, ox:(Math.random()-0.5)*30, oy:20+Math.random()*18, oz:(Math.random()-0.5)*20 });
    }
    scene.add(group);
    fwPool.push({ group, bursts, active:false, age:0 });
  }
}

function launchFirework() {
  const fw = fwPool.find(f => !f.active);
  if (!fw) return;
  fw.active = true; fw.age = 0;
  fw.group.visible = true;
  fw.bursts.forEach(b => {
    b.life = 0;
    // T3 打字模式可指定爆点位置（at），否则随机空域
    if (b._pendingAt) { b.ox = b._pendingAt.x; b.oy = b._pendingAt.y; b.oz = b._pendingAt.z; b._pendingAt = null; }
    else { b.ox = (Math.random()-0.5)*30; b.oy = 20+Math.random()*18; b.oz = (Math.random()-0.5)*20; }
    b.pts.position.set(b.ox, b.oy, b.oz);
    const p = b.pts.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i++) p[i] = 0;
    b.pts.geometry.attributes.position.needsUpdate = true;
    b.pts.material.opacity = 1;
  });
}

// 打字烟花专用：三发都定在字母位置附近炸开
function launchLetterFirework(x, y, z) {
  const fw = fwPool.find(f => !f.active);
  if (!fw) return;
  fw.active = true; fw.age = 0;
  fw.group.visible = true;
  fw.bursts.forEach((b, idx) => {
    b.life = 0;
    b.ox = x + (idx - 1) * 1.2; b.oy = y; b.oz = z;
    b.pts.position.set(b.ox, b.oy, b.oz);
    const p = b.pts.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i++) p[i] = 0;
    b.pts.geometry.attributes.position.needsUpdate = true;
    b.pts.material.opacity = 1;
  });
}

function updateFireworks() {
  fwPool.forEach(fw => {
    if (!fw.active) return;
    fw.age++;
    let alive = false;
    fw.bursts.forEach(b => {
      if (fw.age < b.delay) { alive = true; return; }
      b.life++;
      if (b.life > 90) return;
      alive = true;
      const p = b.pts.geometry.attributes.position.array;
      for (let i = 0; i < b.vel.length; i++) {
        p[i*3]   += b.vel[i].x;
        p[i*3+1] += b.vel[i].y;
        p[i*3+2] += b.vel[i].z;
        b.vel[i].y -= 0.006;              // 重力
        b.vel[i].multiplyScalar(0.985);   // 阻力
      }
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, 1 - b.life/90);
    });
    if (!alive) { fw.active = false; fw.group.visible = false; }
  });
}

// T3 烟花打字：两个词同时开打、逐字母快炸；全部就位后停留十余秒，再一起缓缓淡出
function fireworksSpell(word) {
  const row = SPELL_ROWS[Math.min(spellWords.length, SPELL_ROWS.length - 1)];
  spellWords.push({ chars: word.split(''), idx: 0, row });
}

function updateTypingFireworks() {
  for (const w of spellWords) {
    if (w.idx >= w.chars.length) continue;
    const ch = w.chars[w.idx];
    const x = (w.idx - (w.chars.length - 1) / 2) * 7.5;   // ★ 字距收紧
    launchLetterFirework(x, w.row, -4);
    spawnWishSprite(ch === ' ' ? '·' : ch.toUpperCase(), { big: true, hover: true, x, y: w.row, z: -4 });
    w.idx++;
  }
  if (spellWords.length && spellWords.every(w => w.idx >= w.chars.length)) {
    spellWords = [];                       // 全部就位
    setTimeout(finishHoverLetters, 14000); // 停留14秒 → 同时淡出（慢速）
  }
}


// ★ 轻提示（防误触门槛用）
let _toastEl = null, _toastTimer = null;
function toastMsg(txt) {
  if (!_toastEl) {
    _toastEl = document.createElement('div');
    _toastEl.style.cssText = 'position:fixed;left:50%;top:16%;transform:translateX(-50%);z-index:60;' +
      'background:rgba(30,15,50,.88);border:1px solid rgba(255,180,220,.55);border-radius:14px;' +
      'padding:13px 24px;color:#ffd1e8;font-size:16px;letter-spacing:1px;white-space:pre-line;text-align:center;' +
      'box-shadow:0 8px 26px rgba(0,0,0,.5);opacity:0;transition:opacity .3s;pointer-events:none;' +
      'font-family:"Microsoft YaHei",sans-serif;';
    document.body.appendChild(_toastEl);
  }
  _toastEl.textContent = txt;
  _toastEl.style.opacity = '1';
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { _toastEl.style.opacity = '0'; }, 2400);
}

// ============================================================
// 交互事件（I5 惯性 / I6 吸附 / T2 蓄力吹 / 点击分流）
// ============================================================
function bindEvents() {
  const el = renderer.domElement;

  el.addEventListener('pointerdown', e => {
    isDragging = true; prevX = e.clientX; prevY = e.clientY;
    downX = e.clientX; downY = e.clientY;
  });
  window.addEventListener('pointermove', e => {
    if (!isDragging) return;
    targetRotY += (e.clientX - prevX) * 0.008;
    targetRotX += (e.clientY - prevY) * 0.005;
    targetRotX = Math.max(-0.4, Math.min(0.9, targetRotX));
    prevX = e.clientX; prevY = e.clientY;
  });
  window.addEventListener('pointerup', e => {
    isDragging = false;
    if (blowing) endBlow(e);                     // T2 松手结算
    if (Math.abs(e.clientX-downX)<5 && Math.abs(e.clientY-downY)<5) {
      if (!tryCatchMeteor(e)) tryTapCake(e);
    }
  });

  // T2 长按蛋糕开始蓄力"吹"
  el.addEventListener('pointerdown', e => {
    if (!wishDone || !candlesLit) return;
    if (Date.now() < blowUnlockAt) return;   // ★ 许愿后 60 秒才能吹
    if (hitCake(e)) { blowing = true; blowPower = 0; showBlowUI(true); }
  });

  el.addEventListener('wheel', ev => {
    ev.preventDefault();
    targetDist = Math.max(22, Math.min(90, targetDist + ev.deltaY * 0.03));
  }, { passive: false });

  el.addEventListener('dblclick', ev => {
    mouse3D.x = (ev.clientX / innerWidth) * 2 - 1;
    mouse3D.y = -(ev.clientY / innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse3D, camera);
    const onCake = raycaster.ray.intersectsSphere(new THREE.Sphere(new THREE.Vector3(0, 8, 0), 16));
    if (onCake && wishDone && candlesLit) { blowOutCandles(); return; }   // 保底：双击仍可吹
    targetRotY = 0; targetRotX = 0.18; targetDist = 46;
  });

  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    if (composer) composer.setSize(innerWidth, innerHeight);
  });
}

function hitCake(e) {
  mouse3D.x = (e.clientX / innerWidth) * 2 - 1;
  mouse3D.y = -(e.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse3D, camera);
  return raycaster.ray.intersectsSphere(new THREE.Sphere(new THREE.Vector3(0, 8, 0), 16));
}

// ---------- T2 蓄力吹气 ----------
function showBlowUI(on) {
  const b = document.getElementById('blow-bar');
  if (b) b.classList.toggle('show', on);
}
function setBlowUI(p) {
  const fill = document.getElementById('blow-fill');
  if (fill) fill.style.width = Math.round(Math.min(1, p) * 100) + '%';
}
function endBlow(e) {
  if (!blowing) return;
  blowing = false;
  showBlowUI(false);
  if (blowPower >= 1) {
    blowOutCandles();
  } else {
    // 没吹够：火苗晃一晃，鼓励再来
    flames.forEach(f => { f.outer.material.opacity = 0.85; });
    const tip = document.getElementById('blow-tip');
    tip.textContent = '💨 差一点点，按住再用力吹！';
    tip.classList.add('show');
    setTimeout(() => { tip.classList.remove('show'); tip.textContent = '✨ 按住蛋糕蓄力，松开一口气吹灭！'; }, 1600);
  }
  blowPower = 0; setBlowUI(0);
}

// ---------- 点蛋糕出寄语卡（C1） ----------
function tryTapCake(e) {
  if (!cakeRevealed || memoryOpen || blowing) return;
  if (!hitCake(e)) return;
  // ★ 防误触：进入蛋糕阶段 60 秒内点蛋糕静默无效（先把流星玩一会儿）
  if (Date.now() < cakeUnlockAt) return;
  emitCakeSparkle();
  showCompliments();
  messageShown = true;
  updateHintByStage();
}

function emitCakeSparkle() {
  if (!sparklePoints) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(120 * 3), 3));
    sparklePoints = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.55, color: 0xffe9a8, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, map: makeCircleTexture(),
    }));
    scene.add(sparklePoints);
  }
  sparklePoints.visible = true;
  sparklePoints.material.opacity = 1;
  sparkleData = [];
  for (let i = 0; i < 120; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    sparkleData.push({
      x: (Math.random() - 0.5) * 14, y: 3 + Math.random() * 11, z: (Math.random() - 0.5) * 10,
      vx: side * (0.10 + Math.random() * 0.16), vy: 0.02 + Math.random() * 0.05, vz: (Math.random() - 0.5) * 0.05,
      age: 0, life: 60 + Math.random() * 70,
    });
  }
}

function updateSparkles(dt) {
  if (!sparklePoints || !sparkleData.length) return;
  const arr = sparklePoints.geometry.attributes.position.array;
  let alive = 0;
  for (let i = 0; i < sparkleData.length; i++) {
    const d = sparkleData[i];
    d.age++;
    if (d.age > d.life) continue;
    alive++;
    d.x += d.vx * dt * 60; d.y += d.vy * dt * 60; d.z += d.vz * dt * 60;
    d.vy -= 0.0006;
    arr[(i % 120) * 3] = d.x; arr[(i % 120) * 3 + 1] = d.y; arr[(i % 120) * 3 + 2] = d.z;
  }
  sparklePoints.geometry.attributes.position.needsUpdate = true;
  if (!alive) sparklePoints.visible = false;
}

// ---------- 点蛋糕出寄语（v2飘字版还原 + 中英多形式文案池） ----------
const COMPLIMENTS = [
  // —— 直球夸赞 ——
  '你的眼睛里有星星 ✨',
  '笑起来的样子，全世界都亮了 🌍',
  '今天也是宇宙第一可爱 🎀',
  '漂亮这个词，对你来说是下限',
  '你是人间四月天 🌸',
  '怎么会有这么好看的女孩子 👑',
  // —— 小诗 ——
  '「今夜星光万里\n你是最亮的那一颗」🌌',
  '「风停在窗边\n嘱咐你要热爱这个世界」🍃',
  '「愿你每一岁\n都能奔走在自己的热爱里」🕊️',
  // —— 小故事 ——
  '听说每个生日的孩子\n都会被天使偷偷祝福一次\n今天轮到你啦 😇',
  '小星星问月亮：\n"为什么她今天这么好看？"\n月亮说：因为是她生日呀 🌙',
  '宇宙今天发了条通知：\n"某位可爱的人过生日\n全星系快乐加倍" 🪐',
  // —— 俏皮话 ——
  '警告：今日你的可爱浓度\n已超出地球安全标准 ⚠️💖',
  '你有一封来自银河系的\n生日贺电，收件人：最可爱的你 📮',
  // —— English ——
  'You are the cutest girl in the universe 🌙',
  'Your smile lights up the whole world ✨',
  'Happy birthday, beautiful! 🎂',
  'May all your wishes come true 🕯️',
  'The stars aligned the day you were born ⭐',
];

let complimentOrder = [], complimentIdx = 0;
function nextCompliment() {
  if (complimentIdx >= complimentOrder.length) {
    complimentOrder = [...COMPLIMENTS].sort(() => Math.random() - 0.5);
    complimentIdx = 0;
  }
  return complimentOrder[complimentIdx++];
}

// 每次点蛋糕只浮现一句（随机左上/右上，远离蛋糕）
function showCompliments() {
  clearCompliments();
  const text = nextCompliment();          // ★ 只出一句

  const lines = text.split('\n');
  const lineH = lines.length > 1 ? 84 : 100;
  const c = document.createElement('canvas');
  c.width = 1400; c.height = Math.max(200, lines.length * lineH + 90);
  const g = c.getContext('2d');
  g.font = 'bold 64px "Microsoft YaHei", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';

  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(10,4,18,.95)'; g.lineWidth = 12;
  g.fillStyle = '#ffffff';               // 纯白实心字，深色厚描边保清晰
  lines.forEach((ln, i) => {
    const y = c.height / 2 + (i - (lines.length - 1) / 2) * lineH;
    g.strokeText(ln, 700, y, 1300);
    g.fillText(ln, 700, y, 1300);
  });

  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: false, depthWrite: false, opacity: 0,
  }));
  // 随机出现在蛋糕左上或右上（远离中心，不挡蛋糕）
  const side = Math.random() < 0.5 ? -1 : 1;
  const px = side * (20 + Math.random() * 5);        // x ≈ ±20~25
  const py = 13 + Math.random() * 6;                 // y ≈ 13~19
  sp.position.set(px, py, 8);
  const hWorld = (c.height / 200) * 3.7;
  sp.scale.set(26, hWorld, 1);
  scene.add(sp);
  messageSprites.push({ sprite: sp, born: performance.now(), baseX: px });
}

function clearCompliments() {
  messageSprites.forEach(m => {
    scene.remove(m.sprite);
    m.sprite.material.map.dispose(); m.sprite.material.dispose();
  });
  messageSprites = [];
}

function updateCompliments() {
  const now = performance.now();
  messageSprites.forEach((m, i) => {
    const age = (now - m.born) / 1000;
    m.sprite.material.opacity = Math.min(1, age * 0.8);          // 淡入
    m.sprite.position.y += Math.sin(now * 0.001 + i) * 0.002;     // 轻微浮动
    m.sprite.position.x = m.baseX + Math.sin(now * 0.0006 + i * 2) * 0.4;
  });
}

// ============================================================
// UI 绑定
// ============================================================
function bindUI() {
  const resumed = autoResumeIfNeeded();
  if (!resumed) initGate();

  // 开场信封
  const intro = document.getElementById('intro');
  // 环绕星光：随机生成8颗，错开周期
  const ring = document.getElementById('sparkleRing');
  if (ring) {
    for (let i = 0; i < 8; i++) {
      const s = document.createElement('i');
      s.style.animationDuration = (5 + Math.random() * 4) + 's';
      s.style.animationDelay = (-Math.random() * 8) + 's';
      s.style.opacity = 0.4 + Math.random() * 0.6;
      ring.appendChild(s);
    }
  }
  document.getElementById('envelope').addEventListener('click', function() {
    this.classList.add('open');
    // ★ 把当前音乐进度交给预告片页，声画同步接力
    try {
      if (musicPlaying && bgm) sessionStorage.setItem('ofm_bgm', JSON.stringify({ src: bgm.src, t: bgm.currentTime, on: true }));
    } catch (e) {}
    setTimeout(() => {
      location.href = 'prologue.html?c=' + Date.now();   // ★ 先看60秒冒险预告片，播完自动进游戏
    }, 900);
  });

  // 音乐按钮
  const btnMusic = document.getElementById('btn-music');
  btnMusic.addEventListener('click', toggleMusic);

  // 音频元数据就绪后显示时长
  const audioEl = document.getElementById('bgm');
  if (audioEl) {
    audioEl.addEventListener('loadedmetadata', () => {
      const m = Math.floor(audioEl.duration / 60), s = Math.floor(audioEl.duration % 60);
      btnMusic.textContent = `🎵 Blanc (${m}:${String(s).padStart(2,'0')})`;
    });
  }

  // G8 引线加载仪式 → 淡出进密码页
  const fuse = document.getElementById('fuse-scene');
  if (fuse) {
    setTimeout(() => { fuse.classList.add('done'); }, 2600);
    setTimeout(() => { fuse.style.display = 'none'; }, 3400);
  }

  // T7 音乐盒按钮
  const btnTrack = document.getElementById('btn-track');
  if (btnTrack) {
    btnTrack.addEventListener('click', () => {
      currentTrack = (currentTrack + 1) % TRACKS.length;
      applyTrack();
    });
  }

  document.getElementById('btn-wish').addEventListener('click', () => {
    // ★ 防误触：寄语卡出现 60 秒后才能许愿（期间静默）
    if (Date.now() < wishUnlockAt) return;
    document.getElementById('wish-form').classList.add('show');
    const wi = document.getElementById('wish-input');
    if (wi) setTimeout(() => wi.focus(), 100);
  });

  document.getElementById('btn-wish-send').addEventListener('click', () => {
    const v = document.getElementById('wish-input').value.trim();
    document.getElementById('wish-form').classList.remove('show');
    wishDone = true;
    showWishText(v
      ? ('愿望已封存 🕯️\n「' + v + '」\n\n现在按住蛋糕蓄力，松开一口气吹灭蜡烛！')
      : '好，愿望已经收下了 🕯️\n\n现在按住蛋糕蓄力，松开一口气吹灭蜡烛！');
    document.getElementById('blow-tip').classList.add('show');
    updateHintByStage();
  });
  document.getElementById('btn-wish-cancel').addEventListener('click', () => {
    document.getElementById('wish-form').classList.remove('show');
  });

  document.getElementById('btn-firework').addEventListener('click', () => {
    launchFirework();
    setTimeout(launchFirework, 350);
    setTimeout(launchFirework, 700);
  });

  // 回忆浮层点击关闭（v2原样：pointerdown/up 配对，干净点击即关）
  const stage = document.getElementById('memory-stage');
  if (stage) {
    let stageDown = null;
    stage.addEventListener('pointerdown', e => { stageDown = { x: e.clientX, y: e.clientY }; });
    stage.addEventListener('pointerup', e => {
      if (!stageDown) return;
      const moved = Math.hypot(e.clientX - stageDown.x, e.clientY - stageDown.y);
      stageDown = null;
      if (moved < 8 && !e.target.closest('video')) dismissMemory();
    });
  }

  renderer.domElement.addEventListener('dblclick', (e) => {
    if (memoryOpen) return;
    if (hitCake(e)) return;                      // 蛋糕上的双击另有逻辑
    catchRandomMemory();
  });
}

// 粒子凝聚动画（重置计时器，让错峰螺旋汇聚从头开始）
function revealCake() { revealing = true; revealTime = 0; }

// ---------- v2 续场入口：prologue.html 播完后带 ?auto=1 回到本页 ----------
function autoResumeIfNeeded() {
  const params = new URLSearchParams(location.search);
  if (params.get('auto') !== '1') return false;
  const gate = document.getElementById('gate');
  const intro = document.getElementById('intro');
  const fuse = document.getElementById('fuse-scene');
  if (fuse) fuse.style.display = 'none';
  if (gate) gate.style.display = 'none';
  if (intro) intro.style.display = 'none';
  document.getElementById('title').classList.add('show');
  document.getElementById('subtitle').classList.add('show');
  // 导航后无用户手势；且 bindUI 早于 bgm 声明（TDZ），推迟到下一宏任务再试放
  // ★ 游戏页交接过来的音乐进度：接管 audio，从断点无缝续播
  let hb = null;
  try { hb = JSON.parse(sessionStorage.getItem('ofm_bgm') || 'null'); sessionStorage.removeItem('ofm_bgm'); } catch (e) {}
  if (hb && hb.src && hb.on !== false) {
    try {
      const el = document.getElementById('bgm');
      if (el) {
        el.src = hb.src; el.volume = BGM_VOLUME;
        const seek = () => { try { el.currentTime = hb.t || 0; } catch (e) {} };
        if (el.readyState >= 1) seek(); else el.addEventListener('loadedmetadata', seek, { once: true });
        el.play().then(() => {
          musicPlaying = true;
          const b = document.getElementById('btn-music'); if (b) b.textContent = '⏸️ 暂停';
        }).catch(() => { setTimeout(() => { startMusic(); armMusicUnlock(); }, 0); });
      } else { setTimeout(() => { startMusic(); armMusicUnlock(); }, 0); }
    } catch (e) { setTimeout(() => { startMusic(); armMusicUnlock(); }, 0); }
  } else {
    setTimeout(() => { startMusic(); armMusicUnlock(); }, 0);
  }
  revealCake();
  return true;
}

function updateHintByStage() {
  const hint = document.getElementById('hint');
  if (!hint) return;
  const now = Date.now();
  const METEOR = '🌠 点住流星接住回忆 · 双击空白随机抽一段';
  let txt = METEOR;
  if (cakeRevealed && !messageShown) txt = now < cakeUnlockAt ? METEOR : '👆 点一下蛋糕，有惊喜给你 ✨';
  else if (messageShown && !wishDone) txt = now < wishUnlockAt ? METEOR : '💌 点蛋糕翻寄语卡 · 「许愿」写下愿望';
  else if (wishDone && candlesLit) txt = now < blowUnlockAt ? METEOR : '💨 按住蛋糕蓄力，松开——一口气吹灭它！';
  else if (!candlesLit) txt = '🎆 烟花和回忆都在天上 · 接一颗下来看看？';
  hint.textContent = txt;
  const btnWish = document.getElementById('btn-wish');
  if (btnWish) btnWish.classList.toggle('glow', cakeRevealed && !wishDone && now >= wishUnlockAt);
}

// ---------- 吹灭蜡烛：烟花打字 HAPPY → BIRTHDAY ----------
function blowOutCandles() {
  candlesLit = false;
  wishDone = true;
  blowPhase = 1;
  document.getElementById('blow-tip').classList.remove('show');
  flames.forEach(f => { f.outer.visible = false; f.inner.visible = false; });
  if (lightCone) lightCone.visible = false;
  const wishInput = document.getElementById('wish-input');
  let w = wishInput && wishInput.value.trim();
  if (!w) { try { w = localStorage.getItem('bd_wish') || ''; } catch(e) { w=''; } }
  if (w) {
    spawnWishSprite(w);
    if (wishInput) wishInput.value = '';
    try { localStorage.removeItem('bd_wish'); } catch(e) {}
  }
  setTimeout(() => {
    showWishText('🎉 蜡烛熄灭！看夜空在写字 ✨');
    fireworksSpell('HAPPY');
    fireworksSpell('BIRTHDAY');       // 排队：HAPPY 悬停完成后接着拼
    autoFireworks(24);   // ★ 烟花持续约12秒
    updateHintByStage();
  }, 400);
}

function relightCandles() {
  candlesLit = true;
  flames.forEach(f => { f.outer.visible = true; f.inner.visible = true; });
}

// ============================================================
// 背景音乐（T7 音乐盒：可切多轨，全 WebAudio 合成无需音频文件）
// ============================================================
let bgm = null, bgmReady = false, bgmGain = null;

async function loadMemoryManifest() {
  try {
    let j;
    const r = await fetch('manifest.json');
    if (!r.ok) throw new Error('status ' + r.status);
    j = await r.json();
    memoryItems = (j.items || []).filter(x => x.url && x.type);
    console.log('回忆清单加载：' + memoryItems.length + ' 项');
    preloadAllThumbs();
    preloadFullMedia();     // ★ 全部大图+视频后台预热
  } catch (e) {
    // file:// 下 fetch 被 CORS 拦；回退到页面内联的 __MANIFEST__（离线包用）
    if (typeof window !== 'undefined' && window.__MANIFEST__) {
      memoryItems = (window.__MANIFEST__.items || []).filter(x => x.url && x.type);
      console.log('回忆清单（内联）加载：' + memoryItems.length + ' 项');
      preloadAllThumbs();
      preloadFullMedia();
    } else {
      console.warn('manifest.json 加载失败，流星不挂回忆', e); memoryItems = [];
    }
  }
}

let thumbsPreloaded = false;
function preloadAllThumbs() {
  if (thumbsPreloaded) return;
  thumbsPreloaded = true;
  let delay = 300;
  for (const it of memoryItems) {
    if (it.type !== 'image' || !it.thumb) continue;
    setTimeout(() => { const im = new Image(); im.src = it.thumb; }, delay);
    delay += 120;
  }
}

// ★ 全量预热：所有大图 + 所有视频在后台悄悄进缓存（体积无所谓，点开秒显）
let mediaWarmed = false;
function preloadFullMedia() {
  if (mediaWarmed) return;
  mediaWarmed = true;
  let delay = 800;
  for (const it of memoryItems) {
    if (it.type !== 'image' || !it.url) continue;
    setTimeout(() => { const im = new Image(); im.src = it.url; }, delay);
    delay += 150;
  }
  const vids = memoryItems.filter(it => it.type === 'video' && it.url);
  let i = 0;
  const warmNext = () => {
    if (i >= vids.length) return;
    fetch(vids[i++].url).then(r => r.blob())
      .then(() => setTimeout(warmNext, 400))
      .catch(() => setTimeout(warmNext, 400));
  };
  setTimeout(warmNext, 2500);   // 图片先行，视频随后，串行不抢带宽
}

function initBgm() {
  if (bgm) return true;
  bgm = document.getElementById('bgm');
  if (!bgm) return false;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = audioCtx.createMediaElementSource(bgm);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.82;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    bgmGain = audioCtx.createGain(); bgmGain.gain.value = BGM_VOLUME;
    src.connect(analyser); analyser.connect(bgmGain); bgmGain.connect(audioCtx.destination);
    bgmReady = true;
    return true;
  } catch (e) {
    bgm.volume = BGM_VOLUME; bgmReady = true; return true;
  }
}

function applyTrack() {
  const t = TRACKS[currentTrack];
  const btn = document.getElementById('btn-track');
  if (btn) btn.textContent = t.name;
  if (t.file) {
    stopSynthLoop();
    if (bgm) { bgm.src = t.file; if (musicPlaying) bgm.play().catch(()=>{}); }
  } else {
    if (bgm) bgm.pause();
    synthIdx = 0;
    if (musicPlaying) startSynthLoop();   // 暂停状态切轨时不强行开播
  }
}

let synthIdx = 0;
// 每轨独立节拍：合成曲用柔和的正弦+三角双层音色，慢拍更抒情
const TRACK_BEAT = { birthday: 0.48, ode: 0.42, twinkle: 0.45 };
function playNote(freq, dur) {
  if (!audioCtx || !freq) return;   // freq=0 休止
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.16, audioCtx.currentTime + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur * 0.95);
  o.connect(g); g.connect(audioCtx.destination);
  if (analyser) g.connect(analyser);
  o.start(); o.stop(audioCtx.currentTime + dur);
  // 低音垫一层正弦做和声厚度
  const o2 = audioCtx.createOscillator(), g2 = audioCtx.createGain();
  o2.type = 'sine'; o2.frequency.value = freq / 2;
  g2.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  g2.gain.exponentialRampToValueAtTime(0.07, audioCtx.currentTime + 0.04);
  g2.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur * 0.9);
  o2.connect(g2); g2.connect(audioCtx.destination);
  o2.start(); o2.stop(audioCtx.currentTime + dur);
}
function startSynthLoop() {
  stopSynthLoop();
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const t = TRACKS[currentTrack];
  const melody = MELODIES[t.melody] || MELODIES.birthday;
  const beat = TRACK_BEAT[t.melody] || 0.48;
  const step = () => {
    if (!musicPlaying || TRACKS[currentTrack].file) return;
    const [f, d] = melody[synthIdx];
    playNote(f, d * beat);
    synthIdx = (synthIdx + 1) % melody.length;
    musicTimer = setTimeout(step, d * beat * 1000);
  };
  step();
}
function stopSynthLoop() { clearTimeout(musicTimer); }

function startMusic() {
  if (!initBgm()) return;
  // ★ 用户全局静音（游戏页 M 键）则尊重其选择
  let pref = 'on'; try { pref = localStorage.getItem('ofm_music') || 'on'; } catch (e) {}
  if (pref === 'off') { const b = document.getElementById('btn-music'); if (b) b.textContent = '▶️ 播放'; return; }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  const setPlaying = () => {
    musicPlaying = true;
    const b = document.getElementById('btn-music'); if (b) b.textContent = '⏸️ 暂停';
  };
  if (TRACKS[currentTrack].file) {
    bgm.play().then(setPlaying).catch(() => { musicPlaying = false; });
  } else { startSynthLoop(); setPlaying(); }
}

function armMusicUnlock() {
  const h = () => { startMusic(); if (musicPlaying) window.removeEventListener('pointerdown', h); };
  window.addEventListener('pointerdown', h);
}

function toggleMusic() {
  try { localStorage.setItem('ofm_music', musicPlaying ? 'off' : 'on'); } catch (e) {}
  if (!bgm || !bgmReady) { startMusic(); return; }
  if (musicPlaying) {
    musicPlaying = false;
    if (bgm) bgm.pause();
    stopSynthLoop();
    document.getElementById('btn-music').textContent = '▶️ 播放';
  } else startMusic();
}

function updateBeatLevel() {
  if (!analyser || !musicPlaying) { beatLevel *= 0.9; return; }
  analyser.getByteFrequencyData(freqData);
  let low = 0;
  for (let i = 0; i < 8; i++) low += freqData[i];
  beatLevel = Math.min(1, (low / 8) / 140);
}

// ============================================================
// 流星雨回忆系统
// ============================================================
// ★ 回忆洗牌队列：每轮把全部素材 Fisher-Yates 打乱后依次发放，
//   一轮发完再洗下一次——保证单轮内绝不重复、顺序每次不同
let memoryDeck = [];
function reshuffleDeck() {
  memoryDeck = [...memoryItems];
  for (let i = memoryDeck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [memoryDeck[i], memoryDeck[j]] = [memoryDeck[j], memoryDeck[i]];
  }
}

function nextMemory() {
  if (!memoryItems.length) return null;
  if (!memoryDeck.length) reshuffleDeck();
  return memoryDeck.pop();
}

function initMeteorField() {
  meteorGroup = new THREE.Group();
  scene.add(meteorGroup);
  const interval = innerWidth > 1920 ? 700 : innerWidth > 1440 ? 850 : 950;   // ★ 流星翻倍
  setInterval(() => { if (meteors.length < 26) spawnMeteor(); }, interval);
  spawnMeteor(); setTimeout(spawnMeteor, 500); setTimeout(spawnMeteor, 1000);
  setTimeout(spawnMeteor, 1500); setTimeout(spawnMeteor, 2000);
}

const MEM_SPAN_Y_BOT_UNUSED = 28;
function getFlameTexture() {
  if (!_flameTexCache) _flameTexCache = makeStarTexture();
  return _flameTexCache;
}

function spawnFlameSystem(m) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(FLAME_N * 3);
  const col = new Float32Array(FLAME_N * 3);
  for (let i = 0; i < FLAME_N; i++) { pos[i*3]=m.pos.x; pos[i*3+1]=m.pos.y; pos[i*3+2]=m.pos.z; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 1.15, vertexColors: true, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false, map: getFlameTexture(),
  }));
  meteorGroup.add(pts);
  m.flamePts = pts;
  m.flameData = [];
  for (let i = 0; i < FLAME_N; i++) m.flameData.push({ life: -1 });
}

// 气泡贴图缓存：先画占位（视频🎬/图片星形），缩略图到达后原位刷新
function makeBubbleBase(item) {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(80, 80, 74, 0, Math.PI * 2); g.closePath();
  g.fillStyle = item && item.type === 'video' ? '#2a1a4a' : '#14142a';
  g.fill();
  if (item && item.type === 'video') {
    g.font = '54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('🎬', 80, 82);
  } else {
    // 图片占位：小星形，避免空黑圆
    g.strokeStyle = 'rgba(255,190,230,.7)'; g.lineWidth = 3;
    g.beginPath(); g.arc(80, 80, 40, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,220,240,.5)';
    g.font = '40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('✨', 80, 82);
  }
  drawBubbleRing(g);
  return c;
}

function drawBubbleRing(g) {
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,190,230,.9)';
  g.shadowColor = 'rgba(255,150,200,.9)'; g.shadowBlur = 14;
  g.beginPath(); g.arc(80, 80, 72, 0, Math.PI * 2); g.stroke();
  g.shadowBlur = 0;
}

function paintThumbInto(canvas, img) {
  const g = canvas.getContext('2d');
  g.save();
  g.beginPath(); g.arc(80, 80, 70, 0, Math.PI * 2); g.clip();
  const s = Math.max(140 / img.naturalWidth, 140 / img.naturalHeight);
  g.drawImage(img, 80 - img.naturalWidth * s / 2, 80 - img.naturalHeight * s / 2,
               img.naturalWidth * s, img.naturalHeight * s);
  g.restore();
  drawBubbleRing(g);
}

function makeBubbleTexture(item) {
  const c = makeBubbleBase(item);
  // ★ 有缩略图路径就先加载缩略图（几十KB秒到），而不是整张原图（几百KB~几MB）
  if (item && item.type === 'image' && item.thumb) {
    const img = new Image();
    img.onload = () => {
      paintThumbInto(c, img);
      if (item._bubbleTex) item._bubbleTex.needsUpdate = true;
    };
    img.src = item.thumb;
  }
  return c;
}

function spawnMeteor() {
  if (!meteorGroup) return;
  const withMemory = memoryItems.length > 0 &&
    meteors.filter(m => m.item).length < MAX_MEM_METEORS && Math.random() < 0.62;
  const item = withMemory ? nextMemory() : null;

  const dir = new THREE.Vector3(-1, -0.28 - Math.random() * 0.14, (Math.random() - 0.5) * 0.4).normalize();
  const startX = 55 + Math.random() * 75;
  const startY = MEM_SPAN_Y_TOP + Math.random() * 30;
  const startZ = -30 + Math.random() * 60;
  const speed = 0.16 + Math.random() * 0.10;

  // ★ 尾焰粒子池（四角星火头贴图共享缓存，见 spawnFlameSystem）
  const tailN = 14;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(tailN * 3), col = new Float32Array(tailN * 3);
  const tc = new THREE.Color().setHSL(0.68 + Math.random() * 0.1, 0.15, 0.9);
  for (let i = 0; i < tailN; i++) {
    pos[i*3]   = startX + dir.x * 3.2 * i;
    pos[i*3+1] = startY + dir.y * 3.2 * i;
    pos[i*3+2] = startZ + dir.z * 3.2 * i;
    const f = 1 - i / tailN;
    col[i * 3] = tc.r * f; col[i * 3 + 1] = tc.g * f; col[i * 3 + 2] = tc.b * f;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const trail = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.5, vertexColors: true, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, map: makeCircleTexture(),
  }));
  meteorGroup.add(trail);

  if (!meteorGroup._starTex) meteorGroup._starTex = makeCircleTexture();
  const head = new THREE.Sprite(new THREE.SpriteMaterial({
    map: meteorGroup._starTex, color: 0xf4f2ff, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95,
  }));
  head.scale.set(1.3, 1.3, 1);
  meteorGroup.add(head);

  let bubble = null;
  if (item) {
    const tex = new THREE.CanvasTexture(makeBubbleTexture(item));
    item._bubbleTex = tex;
    const bm = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    item._bubbleMat = bm;
    bubble = new THREE.Sprite(bm);
    bubble.scale.set(4.6, 4.6, 1);
    meteorGroup.add(bubble);
  }

  const m = { item, head, trail, bubble, dir, speed, tailN,
    pos: new THREE.Vector3(startX, startY, startZ),
    hist: [], caught: false, fade: 1 };
  spawnFlameSystem(m);
  meteors.push(m);
}

function makeStarTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  let grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  for (const rot of [0, Math.PI / 4]) {
    g.save();
    g.translate(64, 64); g.rotate(rot);
    const spike = g.createLinearGradient(-60, 0, 60, 0);
    spike.addColorStop(0, 'rgba(255,255,255,0)');
    spike.addColorStop(0.5, 'rgba(255,255,255,.9)');
    spike.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = spike;
    g.beginPath();
    g.moveTo(-60, 0); g.lineTo(0, -3.2); g.lineTo(60, 0); g.lineTo(0, 3.2);
    g.closePath(); g.fill();
    g.restore();
  }
  return new THREE.CanvasTexture(c);
}

function updateMeteorFlames(m, dt) {
  if (!m.flamePts) return;
  const arr = m.flamePts.geometry.attributes.position.array;
  const carr = m.flamePts.geometry.attributes.color.array;

  m._emitAcc = (m._emitAcc || 0) + dt;
  while (m._emitAcc > 0.02) {
    m._emitAcc -= 0.02;
    const slot = m.flameData.find(d => d.life < 0);
    if (!slot) break;
    slot.life = 0;
    slot.maxLife = 0.5 + Math.random() * 0.5;
    slot.x = m.pos.x - m.dir.x * 0.8;
    slot.y = m.pos.y - m.dir.y * 0.8;
    slot.z = m.pos.z - m.dir.z * 0.8;
    const back = m.dir.clone().multiplyScalar(-(0.4 + Math.random() * 0.5));
    slot.vx = back.x + (Math.random() - 0.5) * 0.22;
    slot.vy = back.y + (Math.random() - 0.5) * 0.22;
    slot.vz = back.z + (Math.random() - 0.5) * 0.22;
  }

  for (let i = 0; i < FLAME_N; i++) {
    const d = m.flameData[i];
    if (d.life < 0) { carr[i*3]=carr[i*3+1]=carr[i*3+2]=0; continue; }
    d.life += dt;
    if (d.life > d.maxLife) { d.life = -1; carr[i*3]=carr[i*3+1]=carr[i*3+2]=0; continue; }
    d.x += d.vx * dt * 60; d.y += d.vy * dt * 60; d.z += d.vz * dt * 60;
    d.vx *= 0.96; d.vy *= 0.96; d.vz *= 0.96;
    arr[i*3] = d.x; arr[i*3+1] = d.y; arr[i*3+2] = d.z;
    const f = 1 - d.life / d.maxLife;
    carr[i*3]     = 1.0 * f;
    carr[i*3 + 1] = (0.55 + 0.45 * f) * f;
    carr[i*3 + 2] = 0.25 * f * f;
  }
  m.flamePts.geometry.attributes.position.needsUpdate = true;
  m.flamePts.geometry.attributes.color.needsUpdate = true;
}

function updateMeteors(dt) {
  if (!meteorGroup) return;
  const mx = mouse3D.x * innerWidth / 2 + innerWidth / 2;   // I6 需要鼠标世界位近似
  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    if (m.caught) { meteors.splice(i, 1); continue; }
    m.pos.addScaledVector(m.dir, m.speed * dt * 60);
    m.head.position.copy(m.pos);
    if (m.bubble) {
      m.bubble.position.set(m.pos.x - m.dir.x * 3.2, m.pos.y - m.dir.y * 3.2 + 1.2, m.pos.z);
      const s = 4.6 + Math.sin(performance.now() * 0.004 + m.pos.x) * 0.35;
      m.bubble.scale.set(s, s, 1);
    }
    m.hist.unshift(m.pos.clone());
    if (m.hist.length > m.tailN) m.hist.pop();
    const arr = m.trail.geometry.attributes.position.array;
    for (let k = 0; k < m.tailN; k++) {
      // 未填满时用"起点向后延伸插值"补，尾巴从出生就是完整的
      const h = m.hist[k] || m.hist[m.hist.length - 1] || m.pos;
      arr[k * 3] = h.x; arr[k * 3 + 1] = h.y; arr[k * 3 + 2] = h.z;
    }
    m.trail.geometry.attributes.position.needsUpdate = true;
    updateMeteorFlames(m, dt);

    if (!memoryOpen && (m.pos.x < -MEM_SPAN_X || m.pos.y < -10 || Math.abs(m.pos.z) > 60)) {
      removeMeteor(m); meteors.splice(i, 1);
    }
  }
}

function removeMeteor(m) {
  meteorGroup.remove(m.head); meteorGroup.remove(m.trail);
  m.head.material.dispose(); m.trail.geometry.dispose(); m.trail.material.dispose();
  if (m.bubble) { meteorGroup.remove(m.bubble); m.bubble.material.dispose(); }
  if (m.flamePts) {
    meteorGroup.remove(m.flamePts);
    m.flamePts.geometry.dispose(); m.flamePts.material.dispose();
  }
}

function tryCatchMeteor(e) {
  if (memoryOpen || !meteors.some(m => m.bubble)) return false;
  mouse3D.x = (e.clientX / innerWidth) * 2 - 1;
  mouse3D.y = -(e.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse3D, camera);
  for (const m of meteors) {
    if (!m.bubble) continue;
    const sph = new THREE.Sphere(m.bubble.position, 3.2);
    if (raycaster.ray.intersectsSphere(sph)) {
      m.caught = true; removeMeteor(m);
      presentMemory(m.item);
      return true;
    }
  }
  return false;
}

function catchRandomMemory() {
  const cand = meteors.find(m => m.item);
  if (cand) { cand.caught = true; removeMeteor(cand); presentMemory(cand.item); return; }
  const item = nextMemory();
  if (item) presentMemory(item);
}

// ---------- 回忆浮现（图片/视频） ----------
let vidSeq = 0;
// ★ 展示当前回忆时，悄悄预热牌堆里下一条视频（封面+元数据+前段缓冲），点开不再黑屏干等
const _warmVid = document.createElement('video');
_warmVid.preload = 'auto'; _warmVid.muted = true; _warmVid.style.display = 'none';
document.body.appendChild(_warmVid);
function warmNextVideo() {
  const next = memoryDeck[memoryDeck.length - 1];
  if (next && next.type === 'video') { _warmVid.src = next.url; _warmVid.load(); }
}
function fitMediaToStage(el, w, h) {
  if (!w || !h) { const s = 'min(82vw, 55vh)'; el.style.width = s; el.style.height = s; return; }
  const maxW = Math.min(innerWidth * 0.82, 900);
  const maxH = innerHeight * 0.78;
  const s = Math.min(maxW / w, maxH / h);
  el.style.width = Math.round(w * s) + 'px';
  el.style.height = Math.round(h * s) + 'px';
}

// ---------- 回忆预加载：接住一张后，悄悄预热后面几张图（浏览器缓存秒出） ----------
let preloaded = new Set();

function preloadNextMemories() {
  if (!memoryDeck.length) return;
  const upcoming = memoryDeck.slice(-PRELOAD_AHEAD);   // 牌堆从尾部发，尾部即"接下来要给的"
  for (const it of upcoming) {
    if (it.type !== 'image' || preloaded.has(it.url)) continue;
    const link = document.createElement('link');
    link.rel = 'preload'; link.as = 'image';
    link.href = it.url;
    document.head.appendChild(link);
    preloaded.add(it.url);
  }
}

function presentMemory(item) {
  if (!item) return;
  caughtCount++;
  memoryOpen = true;
  const stage = document.getElementById('memory-stage');
  const card = document.getElementById('memory-card');
  const imgEl = document.getElementById('memory-media');
  const vidEl = document.getElementById('memory-video');
  const cap = document.getElementById('memory-caption');

  if (item.type === 'video') {
    imgEl.style.display = 'none';
    vidEl.style.display = 'block';
    fitMediaToStage(vidEl, 0, 0);
    const seq = ++vidSeq;
    vidEl.loop = true; vidEl.currentTime = 0;
    // ★ 先用首帧封面垫底（几十KB秒出），视频流式加载好再无缝接上播放
    if (item.thumb) vidEl.poster = item.thumb; else vidEl.removeAttribute('poster');
    cap.textContent = '🎬 ' + baseName(item.url);
    vidEl.onloadedmetadata = () => {
      if (seq !== vidSeq || !memoryOpen) return;
      fitMediaToStage(vidEl, vidEl.videoWidth, vidEl.videoHeight);
      vidEl.currentTime = 0;
    };
    vidEl.onerror = () => { if (seq === vidSeq) cap.textContent = '⚠️ 视频加载失败：' + baseName(item.url); };
    vidEl.preload = 'auto';
    vidEl.src = item.url;
    // ★ 关键：play() 必须在点击手势的同步调用栈里发起，且发起后绝不能再调 load()
    //   （load() 会重置媒体元素、取消刚挂起的播放请求 → 视频只能手点原生播放键）
    vidEl.play().catch(() => {});
  } else {
    vidSeq++;
    vidEl.onloadedmetadata = null; vidEl.onerror = null;
    vidEl.pause(); vidEl.removeAttribute('src'); vidEl.load();
    vidEl.style.display = 'none';
    imgEl.style.display = 'block';
    imgEl.style.opacity = '0';   // ★ 每次先隐藏大图，等加载好再淡入
    fitMediaToStage(imgEl, 0, 0);
    // ★ 渐进显示：缩略图背景先撑住框（已缓存，瞬间可见），WebP 大图到位后淡入替换
    const revealBig = () => { imgEl.style.opacity = '1'; };
    if (item.thumb) imgEl.style.background = `#0a0a18 url(${item.thumb}) center/cover no-repeat`;
    else imgEl.style.background = '#0a0a18';
    imgEl.onload = () => {
      fitMediaToStage(imgEl, imgEl.naturalWidth, imgEl.naturalHeight);
      revealBig();
    };
    imgEl.src = item.url;
    if (imgEl.complete && imgEl.naturalWidth) {
      fitMediaToStage(imgEl, imgEl.naturalWidth, imgEl.naturalHeight);
      revealBig();
    }
    cap.textContent = '';
  }

  stage.classList.add('show');
  requestAnimationFrame(() => {
    document.getElementById('memory-backdrop').classList.add('on');
    card.classList.add('pop');
  });
  preloadNextMemories();   // 看这张的同时，后面几张已在路上
  warmNextVideo();         // ★ 下一条视频也提前预热
}

function dismissMemory() {
  if (!memoryOpen) return;
  memoryOpen = false;
  vidSeq++;
  const stage = document.getElementById('memory-stage');
  const card = document.getElementById('memory-card');
  const vidEl = document.getElementById('memory-video');
  card.classList.remove('pop');
  document.getElementById('memory-backdrop').classList.remove('on');
  setTimeout(() => {
    stage.classList.remove('show');
    vidEl.pause(); vidEl.removeAttribute('src'); vidEl.load();
  }, 700);
}

function baseName(u) {
  try { return decodeURIComponent((u.split('/').pop() || '').replace(/\.[^.]+$/, '')).slice(0, 24); }
  catch (e) { return u; }
}

// ============================================================
// 愿望飘空 + 打字烟花字符
// ============================================================
// opts: { big, hover } —— 字母字用大号悬停模式：升到指定高度后静止不发呆消，
// 由 finishHoverLetters() 统一淡出；普通愿望仍是缓缓上升渐隐的老行为
function spawnWishSprite(text, opts) {
  opts = opts || {};
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const isLetter = !!opts.hover;   // 烟花字母：单字符，用紧凑竖版画布让字形本身变大
  if (isLetter) {
    c.width = 200; c.height = 200;
    g.font = 'bold 170px "Microsoft YaHei", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(20,8,40,.95)'; g.lineWidth = 16;
    g.strokeText(text, 100, 100);
    const grad = g.createLinearGradient(0, 20, 0, 180);
    grad.addColorStop(0, '#fff6c8'); grad.addColorStop(0.5, '#ffd166'); grad.addColorStop(1, '#ff9e3f');
    g.shadowColor = 'rgba(255,190,70,.9)'; g.shadowBlur = 20;
    g.fillStyle = grad; g.fillText(text, 100, 100);
  } else {
    c.width = 1024; c.height = 220;
    g.font = 'bold 84px "Microsoft YaHei", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(20,8,40,.95)'; g.lineWidth = 14;
    g.strokeText(text.slice(0, 20), 512, 110, 980);
    const grad = g.createLinearGradient(0, 40, 0, 180);
    grad.addColorStop(0, '#fff6c8'); grad.addColorStop(0.5, '#ffd166'); grad.addColorStop(1, '#ff9e3f');
    g.shadowColor = 'rgba(255,190,70,.9)'; g.shadowBlur = 18;
    g.fillStyle = grad; g.fillText(text.slice(0, 20), 512, 110, 980);
  }

  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: false,
  }));
  const a = Math.random() * Math.PI * 2;
  if (opts.hover) {
    // ★ 特大号字母：悬停在蛋糕上方（24/31两层），不随时间消失
    sprite.position.set(opts.x !== undefined ? opts.x : Math.cos(a) * 5,
                        opts.y !== undefined ? opts.y : 24,
                        opts.z !== undefined ? opts.z : 4);
    sprite.scale.set(6.5, 6.5, 1);   // ★ 字母稍小
  } else {
    sprite.position.set(Math.cos(a) * 5, 21, Math.sin(a) * 5);
    sprite.scale.set(16, 3.1, 1);
  }
  scene.add(sprite);
  wishes3D.push({
    sprite, hover: !!opts.hover,
    vy: opts.hover ? 0 : 0.045 + Math.random() * 0.03,
    age: 0, driftX: opts.hover ? 0 : (Math.random() - 0.5) * 0.02,
    fadeOut: false,
  });
}

// 全部字母就位后调用：让悬停字母一起缓缓淡出
function finishHoverLetters() {
  wishes3D.forEach(w => { if (w.hover) w.fadeOut = true; });
}

function updateWishes() {
  for (let i = wishes3D.length - 1; i >= 0; i--) {
    const w = wishes3D[i];
    w.age++;
    w.sprite.position.y += w.vy;
    w.sprite.position.x += w.driftX;
    if (w.hover) {
      // 悬停阶段完全不透明；收到收令后才缓慢淡出（每帧-0.004 ≈ 4秒褪完）
      if (w.fadeOut) {
        w.sprite.material.opacity = Math.max(0, w.sprite.material.opacity - 0.0016);   // ★ 一起慢淡出
        if (w.sprite.material.opacity <= 0) {
          scene.remove(w.sprite);
          w.sprite.material.map.dispose(); w.sprite.material.dispose();
          wishes3D.splice(i, 1);
        }
      }
    } else {
      w.sprite.material.opacity = Math.max(0, 1 - w.age / 380);
      if (w.age > 380 || w.sprite.position.y > 60) {
        scene.remove(w.sprite);
        w.sprite.material.map.dispose(); w.sprite.material.dispose();
        wishes3D.splice(i, 1);
      }
    }
  }
}

function autoFireworks(count) {
  for (let i = 0; i < count; i++) setTimeout(() => launchFirework(), i * 500);
}

// ============================================================
// 打字机祝福浮层
// ============================================================
function showWishText(text) {
  const box = document.getElementById('wish-box');
  const el = document.getElementById('wish-text');
  box.classList.add('show');
  el.textContent = '';
  let i = 0;
  clearInterval(el._timer);
  el._timer = setInterval(() => {
    el.textContent += text[i++];
    if (i >= text.length) {
      clearInterval(el._timer);
      setTimeout(() => box.classList.remove('show'), 6000);
    }
  }, 90);
}

// ============================================================
// 生日密码验证
// ============================================================
const BIRTHDAY_PIN = '1107';

function initGate() {
  const gate = document.getElementById('gate');
  if (!gate) return;
  const digits = Array.from(document.querySelectorAll('.pin-digit'));
  const btn = document.getElementById('gate-btn');
  const hint = document.getElementById('gate-hint');

  const showHint = (text, ok) => {
    hint.textContent = text;
    hint.classList.add('show');
    hint.classList.toggle('ok', !!ok);
  };

  digits.forEach((inp, i) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '').slice(0, 1);
      inp.classList.toggle('filled', !!inp.value);
      if (inp.value && i < digits.length - 1) digits[i + 1].focus();
      hint.classList.remove('show');
      if (digits.every(d => d.value)) checkPin();
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !inp.value && i > 0) digits[i - 1].focus();
      if (e.key === 'Enter') checkPin();
    });
  });
  btn.addEventListener('click', checkPin);

  function checkPin() {
    const val = digits.map(d => d.value).join('');
    if (val.length < 4) { showHint('请输满四位数字', false); return; }
    if (val === BIRTHDAY_PIN) {
      showHint('✓ 欢迎回家 🎂', true);
      setTimeout(() => {
        gate.classList.add('fade');
        setTimeout(() => gate.style.display = 'none', 950);
        digits[0].blur();
      }, 800);
    } else {
      showHint('不是这个日期哦，再想想…', false);
      digits.forEach(d => { d.classList.add('shake'); });
      setTimeout(() => digits.forEach(d => d.classList.remove('shake')), 420);
      setTimeout(() => { digits.forEach(d => { d.value = ''; d.classList.remove('filled'); }); digits[0].focus(); }, 500);
    }
  }

  setTimeout(() => digits[0].focus(), 400);
}

// ============================================================
// 渲染循环
// ============================================================
let typingGate = 0;
function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();
  const dt = Math.min(0.05, t - lastFrameT);
  lastFrameT = t;
  updateBeatLevel();
  updateDecorations(dt);   // ★ 装饰弹跳登场动画
  // ★ 星空"秦娱"：蛋糕成形后才缓缓浮现，随后持续呼吸
  if (qyStars) {
    if (cakeRevealed) {
      qyStars.visible = true;
      qyRise = Math.min(1, qyRise + dt * 0.22);
      qyStars.material.opacity = qyRise * (0.5 + Math.sin(t * 0.7) * 0.16 + Math.sin(t * 1.9) * 0.08);
    } else {
      qyStars.visible = false;
    }
  }
  hintClock += dt;
  if (hintClock >= 1) { hintClock = 0; updateHintByStage(); }   // ★ 到点自动切换提示词

  // 粒子凝聚成型（v2原逻辑：错峰螺旋汇聚）
  if (particles && revealing) {
    revealTime += dt;
    const arr = particles.geometry.attributes.position.array;
    let allDone = true;
    for (let i = 0; i < particleData.length; i++) {
      const d = particleData[i];
      if (revealTime < d.delay) { allDone = false; continue; }   // 错峰：还没轮到它
      const ease = 0.012;
      const dx = d.tx - d.cx, dy = d.ty - d.cy, dz = d.tz - d.cz;
      const swirl = Math.min(0.02, 0.9 / (Math.hypot(d.cx, d.cz) + 5));
      d.cx += dx * ease - dz * swirl;
      d.cy += dy * ease;
      d.cz += dz * ease + dx * swirl;
      arr[i*3] = d.cx; arr[i*3+1] = d.cy; arr[i*3+2] = d.cz;
      if (Math.abs(dx) > 0.04 || Math.abs(dy) > 0.04 || Math.abs(dz) > 0.04) allDone = false;
    }
    particles.geometry.attributes.position.needsUpdate = true;
    if (allDone) {
      revealing = false;
      cakeSettlePulse = 1;
      revealCandles();
      cakeRevealed = true;
      cakeUnlockAt = Date.now() + 45000;   // ★ 45秒流星时间
      wishUnlockAt = cakeUnlockAt; blowUnlockAt = cakeUnlockAt;   // ★ 一次解锁，之后全程自由
      buildDecorations();   // ★ 草莓/樱桃/小熊随蛋糕成形弹跳登场
      updateHintByStage();
    }
  }

  // 旋转（自转 + 手动拖动平滑跟随）
  rotY += (targetRotY - rotY) * 0.08;
  rotX += (targetRotX - rotX) * 0.08;
  if (cakeGroup) {
    const spin = revealing ? 0.02 : (cakeRevealed ? 0.09 : 0.03);   // ★ 成形前旋涡放慢，成形后从容自转
    cakeGroup.rotation.y = rotY + t * spin;
    cakeGroup.rotation.x = rotX * 0.3;
    if (cakeSettlePulse > 0) {
      cakeSettlePulse = Math.max(0, cakeSettlePulse - dt * 1.6);
      const s = 1 + Math.sin(cakeSettlePulse * Math.PI) * 0.05;
      cakeGroup.scale.set(s, s, s);
    } else cakeGroup.scale.set(1, 1, 1);
  }

  // T2 蓄力进度
  if (blowing) {
    blowPower = Math.min(1, blowPower + dt * 0.45);
    setBlowUI(blowPower);
    // 蓄力中火苗被"吹"歪
    flames.forEach(f => {
      f.outer.scale.x = 1.6 * (1 - blowPower * 0.5);
      f.outer.position.x += ((Math.random() - 0.5) * blowPower * 0.3);
    });
  }

  // T2 蓄力进度（在 animate 中更新）

  // 蜡烛淡入
  if (candlesVisible && candleFade > 0 && candleFade < 1) {
    candleFade = Math.min(1, candleFade + dt * 0.9);
    flames.forEach(f => {
      f.body.material.opacity = candleFade;
      f.outer.visible = true; f.inner.visible = true;
      f.outer.material.opacity = candleFade * 0.85;
      f.inner.material.opacity = candleFade * 0.85;
    });
  }

  camDist += (targetDist - camDist) * 0.08;
  camera.position.set(0, camDist * 0.3 + 2, camDist);
  camera.lookAt(0, 7, 0);

  if (candlesLit && candlesVisible) {
    const beatBoost = 1 + beatLevel * 0.9;
    flames.forEach(f => {
      const s = (1 + Math.sin(t * 12 + f.phase) * 0.15) * beatBoost;
      f.outer.scale.set(1.35 * s, 1.9 * s, 1);
      f.inner.scale.set(0.68 * s, 1.05 * s, 1);
      f.outer.position.y = f.baseY + Math.sin(t * 8 + f.phase) * 0.08 + beatLevel * 0.2;
    });
  }

  // G1 光锥随节拍微亮（体积光已停用，lightCone 恒 null，此块自动跳过）
  if (lightCone && lightCone.visible) {
    lightCone.material.opacity = 0.04 + beatLevel * 0.03 + (candlesLit ? 0.02 : 0);
  }

  // G2 极光流动（停用时 auroraMesh 为 null，跳过）
  if (auroraMesh) auroraMesh.material.uniforms.uTime.value = t;

  updateWishes();
  updateMeteors(dt);
  updateSnow(dt, t);
  updateSparkles(dt);
  updateCompliments();

  // T3 打字烟花节奏：两个词并行，每 0.3 秒各进一个字母（出现快）
  if (spellWords.length) {
    typingGate += dt;
    if (typingGate > 0.3) { typingGate = 0; updateTypingFireworks(); }
  }


  updateFireworks();
  if (composer) composer.render(); else renderer.render(scene, camera);
}
