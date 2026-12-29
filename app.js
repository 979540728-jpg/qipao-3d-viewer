import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const wrap = document.getElementById('canvas-wrap');
const loadingEl = document.getElementById('loading');
const loadTxt = document.getElementById('load-txt');
const fpsPill = document.getElementById('fps-pill');

// 1. Renderer (AAA ACES Filmic PBR)
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
wrap.appendChild(renderer.domElement);

// 2. Scene + Custom PS4-Grade Studio Softbox HDRI Environment (real specular softboxes for eyes, silk & skin!)
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x16151a);
scene.fog = new THREE.FogExp2(0x16151a, 0.055);

function createCinemaStudioEnv(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0c0b10);
  const addBox = (w, h, color, intensity, pos, look = [0, 1.1, 0]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(...look);
    envScene.add(m);
  };
  // Key warm beauty softbox (creates crisp window eye catchlight + cheekbone sculpt)
  addBox(3.4, 4.2, 0xfff1e2, 4.6, [-3.6, 2.9, 3.8], [0, 1.35, 0]);
  // Subtle cool fill softbox (far right)
  addBox(3.8, 3.6, 0xcadfff, 1.5, [4.6, 2.0, 2.4], [0, 1.2, 0]);
  // Overhead hairlight strip (gives silky PS4 hair-ribbon sheen!)
  addBox(4.5, 1.4, 0xfff6ed, 2.6, [0.0, 5.2, -0.4], [0, 1.5, 0]);
  // Twin edge rim strips (sculpts wine-red qipao silhouette & shoulders)
  addBox(1.8, 5.0, 0xffe0be, 4.8, [3.2, 2.3, -3.5], [0, 1.1, 0]);
  addBox(1.8, 5.0, 0xb8d4ff, 3.4, [-3.4, 2.1, -3.2], [0, 1.1, 0]);
  // Subtle warm bounce floor
  addBox(10, 10, 0x2a2528, 0.8, [0, -0.5, 0], [0, 1, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}
const envTex = createCinemaStudioEnv(renderer);
scene.environment = envTex;

// Camera + Hybrid Orbit & Free-Fly (WASD + QE + Mobile Touch)
const isMobilePortrait = () => window.innerWidth / Math.max(1, window.innerHeight) < 0.78;
const camera = new THREE.PerspectiveCamera(isMobilePortrait() ? 38 : 34, window.innerWidth / window.innerHeight, 0.05, 80);
camera.position.set(0.0, 1.02, isMobilePortrait() ? 3.55 : 3.05);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.0, isMobilePortrait() ? 0.88 : 0.96, 0.0);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.28;
controls.maxDistance = 10.0;
controls.maxPolarAngle = Math.PI * 0.52;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.update();

// Sleek Studio Stage Floor (satin dark basalt catching soft spotlight + shadows)
const floorGeo = new THREE.CircleGeometry(14, 72);
const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e1d22, roughness: 0.42, metalness: 0.16, envMapIntensity: 0.55 });
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Soft radial ground contact AO disc under feet
const aoCanvas = document.createElement('canvas'); aoCanvas.width = 128; aoCanvas.height = 128;
const aoCtx = aoCanvas.getContext('2d');
const aoGrad = aoCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
aoGrad.addColorStop(0, 'rgba(0,0,0,0.52)');
aoGrad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
aoGrad.addColorStop(1, 'rgba(0,0,0,0.0)');
aoCtx.fillStyle = aoGrad; aoCtx.fillRect(0, 0, 128, 128);
const aoTex = new THREE.CanvasTexture(aoCanvas);
const aoDisc = new THREE.Mesh(
  new THREE.PlaneGeometry(1.15, 1.15),
  new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false })
);
aoDisc.rotation.x = -Math.PI / 2;
aoDisc.position.y = 0.0015;
scene.add(aoDisc);

// Subtle pedestal accent ring
const ringGeo = new THREE.RingGeometry(0.66, 0.678, 72);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xd4a45c, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
const ring = new THREE.Mesh(ringGeo, ringMat);
ring.rotation.x = -Math.PI / 2;
ring.position.y = 0.0025;
scene.add(ring);

// 3. Cinema Sculpted 3-Point Light Rig (Rotatable Group so user can spin lights around live!)
const lightRig = new THREE.Group();
scene.add(lightRig);

const hemiLight = new THREE.HemisphereLight(0xffeede, 0x1b1922, 0.28);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff0de, 2.05);
keyLight.position.set(-2.6, 3.1, 2.3);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 12;
keyLight.shadow.camera.left = -1.5;
keyLight.shadow.camera.right = 1.5;
keyLight.shadow.camera.top = 2.3;
keyLight.shadow.camera.bottom = -0.3;
keyLight.shadow.bias = -0.00025;
keyLight.shadow.normalBias = 0.012;
keyLight.shadow.radius = 2.8;
lightRig.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xc4dbff, 0.36);
fillLight.position.set(2.9, 1.6, 1.8);
lightRig.add(fillLight);

const rimLightL = new THREE.SpotLight(0xffdfb8, 12.5, 10, Math.PI / 3.4, 0.65, 1.4);
rimLightL.position.set(1.9, 2.6, -2.3);
rimLightL.target.position.set(0, 1.25, 0);
lightRig.add(rimLightL); lightRig.add(rimLightL.target);

const rimLightR = new THREE.SpotLight(0xbed6ff, 8.5, 10, Math.PI / 3.4, 0.65, 1.4);
rimLightR.position.set(-2.0, 2.2, -2.2);
rimLightR.target.position.set(0, 1.15, 0);
lightRig.add(rimLightR); lightRig.add(rimLightR.target);

const eyeCatchLight = new THREE.PointLight(0xfff7ef, 0.65, 2.8, 1.8);
eyeCatchLight.position.set(-0.42, 1.76, 1.05);
lightRig.add(eyeCatchLight);

const LIGHT_PRESETS = {
  studio: {
    bg: 0x18171c, floor: 0x201f25, hemi: [0xffeede, 0x1d1b24, 0.28],
    key: [0xfff0de, 2.05], fill: [0xc4dbff, 0.36], rimL: [0xffdfb8, 12.5], rimR: [0xbed6ff, 8.5], envI: 0.58
  },
  redcarpet: {
    bg: 0x160e10, floor: 0x1e1316, hemi: [0xffd8b4, 0x221013, 0.26],
    key: [0xffcc94, 2.35], fill: [0xffa484, 0.32], rimL: [0xffb04c, 16.0], rimR: [0xe03e5a, 10.5], envI: 0.52
  },
  combat: {
    bg: 0x0b1019, floor: 0x101723, hemi: [0x92beff, 0x140f1d, 0.26],
    key: [0xc2e2ff, 2.15], fill: [0x6094ff, 0.40], rimL: [0xff3278, 18.0], rimR: [0x30e4ff, 16.0], envI: 0.48
  }
};
let curEnvIntensity = 0.58;
let modelRoot = null;

function applyLightingPreset(id) {
  const p = LIGHT_PRESETS[id] || LIGHT_PRESETS.studio;
  scene.background.setHex(p.bg);
  scene.fog.color.setHex(p.bg);
  floorMat.color.setHex(p.floor);
  hemiLight.color.setHex(p.hemi[0]); hemiLight.groundColor.setHex(p.hemi[1]); hemiLight.intensity = p.hemi[2];
  keyLight.color.setHex(p.key[0]); keyLight.intensity = p.key[1];
  fillLight.color.setHex(p.fill[0]); fillLight.intensity = p.fill[1];
  rimLightL.color.setHex(p.rimL[0]); rimLightL.intensity = p.rimL[1];
  rimLightR.color.setHex(p.rimR[0]); rimLightR.intensity = p.rimR[1];
  curEnvIntensity = p.envI;
  if (modelRoot) {
    modelRoot.traverse(o => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          const mn = (m.name || '').toLowerCase();
          if (mn.includes('cornea') || mn.includes('eye_l') || mn.includes('eye_r')) m.envMapIntensity = 1.45;
          else if (mn.includes('hair') || mn.includes('eyelash')) m.envMapIntensity = 0.22;
          else if (mn.includes('skin')) m.envMapIntensity = curEnvIntensity * 0.60;
          else m.envMapIntensity = curEnvIntensity;
        });
      }
    });
  }
}

// 4. Load Character Web3D GLB (with animations + morphs + feathered alphaHash hair cards!)
let mixer = null;
let actions = {};
let activeAction = null;
let isPlaying = true;
let animSpeed = 1.0;
let morphMeshes = [];
let autoRotateModel = false;

const ANIM_LABELS = {
  '01_Idle_Graceful':    '优雅呼吸站姿',
  '02_WingChun_Guard':   '咏春起手警戒',
  '03_WingChun_Combo':   '咏春连环冲拳',
  '04_FrontKick_Strike': '旗袍正蹬踢腿',
  '05_RedCarpet_Pose':   '红毯回眸定妆',
};

const loader = new GLTFLoader();
loader.load(
  './assets/qipao_web3d.glb?v=2',
  (gltf) => {
    modelRoot = gltf.scene;
    scene.add(modelRoot);

    const twoPassHairQueue = [];
    modelRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false; // prevent animation bounding-box clipping!

      if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
        morphMeshes.push(obj);
      }

      const upgradePhysical = (src) => {
        if (src.isMeshPhysicalMaterial) return src;
        const pm = new THREE.MeshPhysicalMaterial({
          name: src.name, color: src.color.clone(), map: src.map,
          normalMap: src.normalMap, normalScale: src.normalScale ? src.normalScale.clone() : new THREE.Vector2(1, 1),
          roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap,
          aoMap: src.aoMap, alphaMap: src.alphaMap,
          roughness: src.roughness, metalness: src.metalness,
          transparent: src.transparent, opacity: src.opacity, side: src.side,
        });
        return pm;
      };

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const newMats = mats.map((origM) => {
        if (!origM) return origM;
        const mn = (origM.name || '').toLowerCase();
        const m = upgradePhysical(origM);
        // Enable anisotropy on all diffuse/normal textures for crisp close-up detail
        const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        [m.map, m.normalMap, m.roughnessMap].forEach(tex => { if (tex) tex.anisotropy = maxAniso; });

        // PS4-grade 2-Pass Feathered Hair (Pass 1 opaque alphaTest core + Pass 2 silky transparent edge!)
        if (mn.includes('hair_cards_dense')) {
          m.transparent = false;
          m.alphaHash = false;
          m.alphaTest = 0.58;
          m.depthWrite = true;
          m.side = THREE.DoubleSide;
          m.roughness = 0.40;
          m.metalness = 0.0;
          m.sheen = 0.38;
          m.sheenRoughness = 0.34;
          m.sheenColor = new THREE.Color(0x3a2d26);
          m.normalScale.set(1.0, 1.0);
          m.envMapIntensity = 0.24;
          m.needsUpdate = true;
          twoPassHairQueue.push({ obj, mat: m });
        } else if (mn.includes('hair_cards_wisps') || mn.includes('hair_cards')) {
          m.transparent = true;
          m.alphaHash = false;
          m.alphaTest = 0.01;
          m.depthWrite = false;
          m.opacity = 0.85;
          m.side = THREE.DoubleSide;
          m.roughness = 0.44;
          m.metalness = 0.0;
          m.envMapIntensity = 0.20;
          obj.renderOrder = 3;
          m.needsUpdate = true;
        } else if (mn.includes('hair_scalp') || mn.includes('hair_bun')) {
          m.roughness = 0.54;
          m.metalness = 0.0;
          m.sheen = 0.24;
          m.sheenRoughness = 0.44;
          m.sheenColor = new THREE.Color(0x281f1a);
          m.envMapIntensity = 0.20;
          m.needsUpdate = true;
        } else if (mn.includes('eyelash')) {
          m.transparent = true;
          m.alphaHash = false;
          m.alphaTest = 0.03;
          m.depthWrite = false;
          m.side = THREE.DoubleSide;
          m.roughness = 0.42;
          m.envMapIntensity = 0.16;
          obj.renderOrder = 4;
          m.needsUpdate = true;
        } else if (mn.includes('cornea') || mn.includes('eye_l') || mn.includes('eye_r')) {
          // Wet glossy PS4 cinema eye reflection + crisp softbox catchlights
          m.transparent = false;
          m.roughness = 0.03;
          m.metalness = 0.0;
          m.clearcoat = 1.0;
          m.clearcoatRoughness = 0.01;
          m.ior = 1.42;
          m.envMapIntensity = 1.75;
          m.needsUpdate = true;
        } else if (mn.includes('skin')) {
          // Natural matte-satin film skin: soft warm SSS peach-fuzz sheen + subtle pore micro-normal (zero oily plastic shine!)
          m.color.setHex(0xf4e6dc);
          m.roughness = 0.52;
          m.metalness = 0.0;
          m.clearcoat = 0.04;
          m.clearcoatRoughness = 0.54;
          m.specularIntensity = 0.36;
          m.sheen = 0.42;
          m.sheenRoughness = 0.68;
          m.sheenColor = new THREE.Color(0xffc7ae);
          m.normalScale.set(0.42, 0.42);
          m.envMapIntensity = curEnvIntensity * 0.46;
          m.needsUpdate = true;
        } else if (mn.includes('qipao_silk')) {
          // Couture woven wine-crimson silk damask: rich velvet grazing sheen + woven brocade texture (not latex shiny!)
          m.side = THREE.DoubleSide;
          m.roughness = 0.48;
          m.sheen = 1.0;
          m.sheenRoughness = 0.38;
          m.sheenColor = new THREE.Color(0xff6b7c);
          m.clearcoat = 0.04;
          m.clearcoatRoughness = 0.55;
          m.normalScale.set(0.95, 0.95);
          m.envMapIntensity = 0.72;
          m.needsUpdate = true;
        } else if (mn.includes('goldpiping')) {
          m.color.setHex(0xe0b462);
          m.metalness = 0.90;
          m.roughness = 0.26;
          m.envMapIntensity = 1.45;
          m.needsUpdate = true;
        } else if (mn.includes('heels_satin')) {
          m.roughness = 0.28;
          m.clearcoat = 0.55;
          m.clearcoatRoughness = 0.18;
          m.envMapIntensity = 1.05;
          m.needsUpdate = true;
        }
        return m;
      });
      obj.material = Array.isArray(obj.material) ? newMats : newMats[0];
    });

    // Attach Pass-2 silky transparent feathered hair layer sharing the exact same skeleton (zero sorting glitches + ultra-soft hairline!)
    for (const { obj, mat } of twoPassHairQueue) {
      if (!obj.parent) continue;
      const softMat = mat.clone();
      softMat.transparent = true;
      softMat.alphaTest = 0.01;
      softMat.depthWrite = false;
      softMat.opacity = 0.92;
      softMat.needsUpdate = true;
      let pass2;
      if (obj.isSkinnedMesh) {
        pass2 = new THREE.SkinnedMesh(obj.geometry, softMat);
        pass2.bind(obj.skeleton, obj.bindMatrix);
      } else {
        pass2 = new THREE.Mesh(obj.geometry, softMat);
      }
      pass2.name = obj.name + '_SoftEdgePass';
      pass2.position.copy(obj.position);
      pass2.quaternion.copy(obj.quaternion);
      pass2.scale.copy(obj.scale);
      pass2.castShadow = false;
      pass2.receiveShadow = true;
      pass2.frustumCulled = false;
      pass2.renderOrder = 2;
      obj.parent.add(pass2);
    }

    // Bind all exported looping animations
    const animBtnsWrap = document.getElementById('anim-btns');
    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(modelRoot);
      const sorted = [...gltf.animations].sort((a, b) => a.name.localeCompare(b.name));
      sorted.forEach((clip, i) => {
        const act = mixer.clipAction(clip);
        act.setLoop(THREE.LoopRepeat, Infinity);
        actions[clip.name] = act;

        const btn = document.createElement('button');
        btn.textContent = ANIM_LABELS[clip.name] || clip.name;
        btn.dataset.anim = clip.name;
        if (i === 0) btn.classList.add('active');
        btn.addEventListener('click', () => switchAnim(clip.name));
        animBtnsWrap.appendChild(btn);
      });
      switchAnim(sorted[0].name, true);
    }

    applyLightingPreset('studio');
    loadingEl.classList.add('hidden');
  },
  (xhr) => {
    if (xhr.total > 0) {
      loadTxt.textContent = `加载 3D 角色资产中... ${Math.round((xhr.loaded / xhr.total) * 100)}%`;
    }
  },
  (err) => {
    loadTxt.textContent = '加载失败：' + (err.message || err);
    console.error(err);
  }
);

function switchAnim(name, instant = false) {
  const next = actions[name];
  if (!next || next === activeAction) return;
  next.reset().setEffectiveTimeScale(isPlaying ? animSpeed : 0).setEffectiveWeight(1).play();
  if (activeAction && !instant) {
    activeAction.crossFadeTo(next, 0.35, true);
  }
  activeAction = next;
  document.querySelectorAll('#anim-btns button').forEach(b => b.classList.toggle('active', b.dataset.anim === name));
  // Auto-sync subtle fierce expression when entering Wing Chun combat moves!
  if (name.includes('WingChun') || name.includes('Kick')) {
    setFierce(0.42);
    setSmile(0.0);
  } else if (name.includes('RedCarpet')) {
    setFierce(0.0);
    setSmile(0.28);
  } else {
    setFierce(0.0);
    setSmile(0.08);
  }
}

// 5. Camera Presets with Smooth Glide
const CAM_PRESETS = {
  face:  { pos: new THREE.Vector3(0.00, 1.59, 0.62), tgt: new THREE.Vector3(0.00, 1.56, 0.00) },
  r3q:   { pos: new THREE.Vector3(0.46, 1.56, 0.78), tgt: new THREE.Vector3(0.00, 1.48, 0.00) },
  front: { pos: new THREE.Vector3(0.00, 1.04, 2.95), tgt: new THREE.Vector3(0.00, 0.94, 0.00) },
  side:  { pos: new THREE.Vector3(2.85, 1.06, 0.05), tgt: new THREE.Vector3(0.00, 0.96, 0.00) },
  back:  { pos: new THREE.Vector3(0.00, 1.15, -2.75), tgt: new THREE.Vector3(0.00, 1.02, 0.00) },
};
let camGlide = null;
let curCamKey = 'front';

function goCamera(key) {
  const p = CAM_PRESETS[key];
  if (!p) return;
  curCamKey = key;
  const targetPos = p.pos.clone();
  const targetLook = p.tgt.clone();
  if (isMobilePortrait()) {
    const scale = (key === 'face' || key === 'r3q') ? 1.28 : 1.18;
    if (key === 'front' || key === 'side' || key === 'back') targetLook.y -= 0.06;
    targetPos.sub(targetLook).multiplyScalar(scale).add(targetLook);
  }
  camGlide = {
    t: 0, dur: 0.55,
    p0: camera.position.clone(), p1: targetPos,
    t0: controls.target.clone(), t1: targetLook
  };
  document.querySelectorAll('button[data-cam]').forEach(b => b.classList.toggle('active', b.dataset.cam === key));
}

// 6. WASD + QE Free-Fly Movement + Right-Drag FPS Look + Optional Pointer Lock (F)
const keys = {};
let isPointerLocked = false;
let rmbDown = false;
let lastMouse = { x: 0, y: 0 };

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (['w','a','s','d','q','e'].includes(k)) camGlide = null;
  if (k === '1') goCamera('face');
  if (k === '2') goCamera('r3q');
  if (k === '3') goCamera('front');
  if (k === '4') goCamera('side');
  if (k === '5') goCamera('back');
  if (k === 'h') document.body.classList.toggle('hud-hidden');
  if (k === 'f') togglePointerLock();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

function togglePointerLock() {
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  } else {
    renderer.domElement.requestPointerLock?.();
  }
}
document.addEventListener('pointerlockchange', () => {
  isPointerLocked = (document.pointerLockElement === renderer.domElement);
  controls.enabled = !isPointerLocked;
  document.getElementById('btn-fps').classList.toggle('active', isPointerLocked);
});

// Right-mouse drag rotates camera in-place like UE5 viewport! (Mouse only; touch uses OrbitControls + virtual joystick)
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button === 2 && !isPointerLocked) {
    rmbDown = true; controls.enabled = false;
    lastMouse.x = e.clientX; lastMouse.y = e.clientY;
    camGlide = null;
  }
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse' && e.button === 2) { rmbDown = false; if (!isPointerLocked) controls.enabled = true; }
});
window.addEventListener('pointermove', (e) => {
  let dx = 0, dy = 0;
  if (isPointerLocked) { dx = e.movementX; dy = e.movementY; }
  else if (rmbDown) { dx = e.clientX - lastMouse.x; dy = e.clientY - lastMouse.y; lastMouse.x = e.clientX; lastMouse.y = e.clientY; }
  else return;

  const dist = Math.max(0.25, camera.position.distanceTo(controls.target));
  const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  euler.y -= dx * 0.0026;
  euler.x = Math.max(-Math.PI * 0.46, Math.min(Math.PI * 0.46, euler.x - dy * 0.0026));
  camera.quaternion.setFromEuler(euler);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  controls.target.copy(camera.position).addScaledVector(fwd, dist);
});

// 7. Live Morph Expressions & Natural Blinking
const expr = { smile: 0.08, fierce: 0.0, mouth: 0.0, autoBlink: true };
let blinkTimer = 2.6;
let blinkVal = 0.0;

function setMorph(name, val) {
  for (const m of morphMeshes) {
    const idx = m.morphTargetDictionary[name];
    if (idx !== undefined) m.morphTargetInfluences[idx] = val;
  }
}
function setSmile(v) {
  expr.smile = v;
  document.getElementById('sl-smile').value = v;
  document.getElementById('v-smile').textContent = v.toFixed(2);
}
function setFierce(v) {
  expr.fierce = v;
  document.getElementById('sl-fierce').value = v;
  document.getElementById('v-fierce').textContent = v.toFixed(2);
}
function updateExpressions(dt) {
  if (!morphMeshes.length) return;
  if (expr.autoBlink) {
    blinkTimer -= dt;
    if (blinkTimer <= -0.16) {
      blinkTimer = 2.6 + Math.random() * 3.2;
    }
    blinkVal = (blinkTimer < 0) ? Math.sin(((-blinkTimer) / 0.16) * Math.PI) : 0.0;
  } else {
    blinkVal = 0.0;
  }
  setMorph('Eye_Blink_L', Math.max(0, Math.min(1, blinkVal)));
  setMorph('Eye_Blink_R', Math.max(0, Math.min(1, blinkVal)));
  setMorph('Mouth_Smile_L', expr.smile * 0.65);
  setMorph('Mouth_Smile_R', expr.smile * 0.65);
  setMorph('Mouth_Smile_Sharp_L', expr.smile * 0.25);
  setMorph('Mouth_Smile_Sharp_R', expr.smile * 0.25);
  setMorph('Brow_Drop_L', expr.fierce * 0.65);
  setMorph('Brow_Drop_R', expr.fierce * 0.65);
  setMorph('Brow_Compress_L', expr.fierce * 0.72);
  setMorph('Brow_Compress_R', expr.fierce * 0.72);
  setMorph('Eye_Squint_L', expr.fierce * 0.35);
  setMorph('Eye_Squint_R', expr.fierce * 0.35);
  setMorph('V_Lip_Open', expr.mouth * 0.55);
  setMorph('Jaw_Open', expr.mouth * 0.22);
}

// 8. Wire UI Controls
document.querySelectorAll('button[data-cam]').forEach(b => b.addEventListener('click', () => goCamera(b.dataset.cam)));
document.getElementById('btn-fps').addEventListener('click', togglePointerLock);
document.getElementById('hud-restore').addEventListener('click', () => document.body.classList.remove('hud-hidden'));

document.getElementById('btn-play').addEventListener('click', () => {
  isPlaying = !isPlaying;
  document.getElementById('anim-state').textContent = isPlaying ? '播放中' : '已暂停';
  if (activeAction) activeAction.setEffectiveTimeScale(isPlaying ? animSpeed : 0);
});
document.getElementById('sl-speed').addEventListener('input', (e) => {
  animSpeed = parseFloat(e.target.value);
  document.getElementById('v-speed').textContent = animSpeed.toFixed(2) + 'x';
  if (activeAction && isPlaying) activeAction.setEffectiveTimeScale(animSpeed);
});
document.getElementById('sl-smile').addEventListener('input', (e) => setSmile(parseFloat(e.target.value)));
document.getElementById('sl-fierce').addEventListener('input', (e) => setFierce(parseFloat(e.target.value)));
document.getElementById('sl-mouth').addEventListener('input', (e) => {
  expr.mouth = parseFloat(e.target.value);
  document.getElementById('v-mouth').textContent = expr.mouth.toFixed(2);
});
document.getElementById('chk-blink').addEventListener('change', (e) => { expr.autoBlink = e.target.checked; });
document.getElementById('chk-turn').addEventListener('change', (e) => { autoRotateModel = e.target.checked; });

document.querySelectorAll('#light-btns button').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#light-btns button').forEach(x => x.classList.toggle('active', x === b));
    applyLightingPreset(b.dataset.light);
  });
});
document.getElementById('sl-lyaw').addEventListener('input', (e) => {
  const deg = parseFloat(e.target.value);
  document.getElementById('v-lyaw').textContent = `${deg}°`;
  lightRig.rotation.y = THREE.MathUtils.degToRad(deg - 32);
});
document.getElementById('sl-exp').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  document.getElementById('v-exp').textContent = v.toFixed(2);
  renderer.toneMappingExposure = v;
});
document.getElementById('btn-shot').addEventListener('click', () => {
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.download = `qipao_3d_${Date.now()}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
});

// 8b. Mobile Quick Dock + Double-Tap Zoom + Virtual WASD/QE Joystick
const joyVec = { x: 0, y: 0, z: 0 };
const panelEl = document.getElementById('panel');
const mobPanelBtn = document.getElementById('mob-panel');
const mobJoyBtn = document.getElementById('mob-joy');
const joyWrap = document.getElementById('joy-wrap');
const joyKnob = document.getElementById('joy-knob');
const qeWrap = document.getElementById('qe-wrap');
const mobHint = document.getElementById('mob-hint');

if (mobHint) setTimeout(() => mobHint.classList.add('fade'), 5500);

const toggleMobPanel = (force) => {
  const open = (typeof force === 'boolean') ? force : !panelEl.classList.contains('mob-open');
  panelEl.classList.toggle('mob-open', open);
  mobPanelBtn?.classList.toggle('active', open);
};
mobPanelBtn?.addEventListener('click', () => toggleMobPanel());
document.getElementById('panel-close-mob')?.addEventListener('click', () => toggleMobPanel(false));

const MOB_CAM_CYCLE = ['face', 'r3q', 'front', 'back'];
const MOB_CAM_NAMES = { face: '特写', r3q: '侧颜', front: '全身', back: '背面' };
let mobCamIdx = 2;
document.getElementById('mob-cam')?.addEventListener('click', (e) => {
  mobCamIdx = (mobCamIdx + 1) % MOB_CAM_CYCLE.length;
  const key = MOB_CAM_CYCLE[mobCamIdx];
  goCamera(key);
  e.currentTarget.textContent = '机位:' + MOB_CAM_NAMES[key];
});

document.getElementById('mob-anim')?.addEventListener('click', (e) => {
  const names = Object.keys(actions);
  if (!names.length) return;
  const curName = names.find(n => actions[n] === activeAction) || names[0];
  const nextName = names[(names.indexOf(curName) + 1) % names.length];
  switchAnim(nextName);
  const shortLabel = (ANIM_LABELS[nextName] || nextName).slice(0, 4);
  e.currentTarget.textContent = shortLabel;
});

mobJoyBtn?.addEventListener('click', () => {
  const show = !joyWrap.classList.contains('show');
  joyWrap.classList.toggle('show', show);
  qeWrap.classList.toggle('show', show);
  mobJoyBtn.classList.toggle('active', show);
  if (!show) { joyVec.x = joyVec.y = joyVec.z = 0; }
});

// Virtual thumbstick drag (supports multi-touch simultaneously with right-thumb camera orbit!)
let joyPid = null;
const JOY_MAX = 36;
const updateJoy = (clientX, clientY) => {
  const rect = joyWrap.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = clientX - cx, dy = clientY - cy;
  const len = Math.hypot(dx, dy);
  if (len > JOY_MAX) { dx = (dx / len) * JOY_MAX; dy = (dy / len) * JOY_MAX; }
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  joyVec.x = dx / JOY_MAX;
  joyVec.y = dy / JOY_MAX;
  camGlide = null;
};
const resetJoy = () => {
  joyPid = null; joyVec.x = 0; joyVec.y = 0;
  joyKnob.style.transform = 'translate(0px, 0px)';
};
joyWrap?.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); e.preventDefault();
  joyPid = e.pointerId; joyWrap.setPointerCapture(e.pointerId);
  updateJoy(e.clientX, e.clientY);
});
joyWrap?.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPid) return;
  e.stopPropagation(); e.preventDefault();
  updateJoy(e.clientX, e.clientY);
});
joyWrap?.addEventListener('pointerup', (e) => { if (e.pointerId === joyPid) resetJoy(); });
joyWrap?.addEventListener('pointercancel', (e) => { if (e.pointerId === joyPid) resetJoy(); });

const bindHoldBtn = (id, dir) => {
  const el = document.getElementById(id);
  if (!el) return;
  const on = (e) => { e.stopPropagation(); e.preventDefault(); el.classList.add('pressed'); joyVec.z = dir; camGlide = null; };
  const off = (e) => { e.stopPropagation(); el.classList.remove('pressed'); if (joyVec.z === dir) joyVec.z = 0; };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
};
bindHoldBtn('btn-up', 1);
bindHoldBtn('btn-dn', -1);

// Double-tap canvas on touch screens toggles smoothly between 全身 <-> 面部特写
let lastTapTime = 0, lastTapX = 0, lastTapY = 0;
renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return;
  const now = performance.now();
  if (now - lastTapTime < 280 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 26) {
    goCamera(curCamKey === 'face' ? 'front' : 'face');
    lastTapTime = 0;
  } else {
    lastTapTime = now; lastTapX = e.clientX; lastTapY = e.clientY;
  }
});

// 9. Main 60FPS Loop
const clock = new THREE.Clock();
let fpsAcc = 0, fpsFrames = 0;
const tmpFwd = new THREE.Vector3(), tmpRight = new THREE.Vector3(), tmpMove = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (mixer) mixer.update(dt);
  updateExpressions(dt);

  if (autoRotateModel && modelRoot) {
    modelRoot.rotation.y += dt * 0.45;
  }

  // Smooth Camera Preset Glide
  if (camGlide) {
    camGlide.t += dt / camGlide.dur;
    const s = Math.min(1, camGlide.t);
    const e = s < 0.5 ? 4*s*s*s : 1 - Math.pow(-2*s + 2, 3) / 2;
    camera.position.lerpVectors(camGlide.p0, camGlide.p1, e);
    controls.target.lerpVectors(camGlide.t0, camGlide.t1, e);
    if (s >= 1) camGlide = null;
  }

  // Smooth WASD + QE Free Movement + Mobile Virtual Joystick (always available!)
  const spd = (keys['shift'] ? 3.2 : (keys['alt'] ? 0.30 : 1.15)) * dt;
  camera.getWorldDirection(tmpFwd);
  tmpRight.crossVectors(tmpFwd, camera.up).normalize();
  tmpMove.set(0, 0, 0);
  if (keys['w']) tmpMove.addScaledVector(tmpFwd, spd);
  if (keys['s']) tmpMove.addScaledVector(tmpFwd, -spd);
  if (keys['d']) tmpMove.addScaledVector(tmpRight, spd);
  if (keys['a']) tmpMove.addScaledVector(tmpRight, -spd);
  if (keys['e']) tmpMove.y += spd;
  if (keys['q']) tmpMove.y -= spd;
  if (Math.abs(joyVec.y) > 0.06) tmpMove.addScaledVector(tmpFwd, -joyVec.y * spd);
  if (Math.abs(joyVec.x) > 0.06) tmpMove.addScaledVector(tmpRight, joyVec.x * spd);
  if (joyVec.z !== 0) tmpMove.y += joyVec.z * spd * 0.85;

  if (tmpMove.lengthSq() > 0) {
    camera.position.add(tmpMove);
    controls.target.add(tmpMove);
    if (camera.position.y < 0.08) camera.position.y = 0.08;
  }

  if (controls.enabled) controls.update();
  renderer.render(scene, camera);

  fpsAcc += dt; fpsFrames++;
  if (fpsAcc >= 0.4) {
    fpsPill.textContent = `${Math.round(fpsFrames / fpsAcc)} FPS`;
    fpsAcc = 0; fpsFrames = 0;
  }
}
animate();

window.addEventListener('resize', () => {
  camera.fov = isMobilePortrait() ? 38 : 34;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Expose quick debug hook for automated visual checks
window.__YM_VIEWER = { goCamera, switchAnim, applyLightingPreset, setSmile, setFierce };
