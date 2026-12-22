import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/* ---------- 設定：所有可替換內容都來自 project-data.js 或 config.json ---------- */

const DEFAULTS = {
  brand: { name: "", logoSvg: "", primaryColor: "#1761ad", accentColor: "#0d417c", backgroundColor: "#f7f8f5" },
  dm: {
    frontImage: "", backImage: "", panelCount: 3, foldAxis: "horizontal",
    defaultFold: 0.56, flatFold: 0, maxFoldAngle: 168, panelAspectRatio: 2.12, paperGrain: 0,
  },
  exhibition: { title: "", subtitle: "", dates: [], organizer: "", links: [] },
  ui: { locale: "zh-Hant", showFoldSlider: true, showRotate: true, showZoom: true, showReset: true },
  accessibility: { alt: "", ariaLabel: "" },
};

const STRINGS = {
  "zh-Hant": {
    front: "正面 · FRONT", back: "背面 · BACK", chipFront: "上：正面", chipBack: "下：反面",
    organizer: "主辦", hintTitle: "HOW TO EXPLORE", hint: "點紙面收合／攤平 · 拖曳旋轉 · 滾輪縮放",
    fold: "折疊", flatten: "攤平", collapse: "收合", rotate: "旋轉", stop: "停止", zoomIn: "放大", zoomOut: "縮小", reset: "重置",
    descFlat: "完全攤平 · 正面／反面全幅展示", descFolded: (n) => `橫式${n}片 · 正反雙面上下折`,
    loading: "正在沿水平折線建立雙面 DM…", loadingFront: "正在讀取 DM 正面…", loadingBack: "正在讀取 DM 背面…", done: "長頁折疊完成",
    fail: "折疊 DM 載入失敗。請透過靜態伺服器開啟後重新整理。", canvas: "可上下手風琴式折疊、旋轉與縮放的橫式長頁 DM",
    areaInfo: "展覽資訊", areaSidebar: "DM 內容總覽", areaTools: "折疊 DM 操作", rangeLabel: "折疊程度",
    help: (n) => `這是一張橫式${n}片雙面 DM，沿水平折線上下交替收合。按空白鍵在折疊與完全攤平之間切換，R 鍵自動旋轉，Z 鍵放大，Home 鍵重置。`,
  },
  en: {
    front: "FRONT", back: "BACK", chipFront: "Top: front", chipBack: "Below: back",
    organizer: "Organizer", hintTitle: "HOW TO EXPLORE", hint: "Tap the paper to fold or flatten · drag to rotate · scroll to zoom",
    fold: "Fold", flatten: "Flatten", collapse: "Fold", rotate: "Rotate", stop: "Stop", zoomIn: "Zoom in", zoomOut: "Zoom out", reset: "Reset",
    descFlat: "Fully flat · front and back at full size", descFolded: (n) => `${n} landscape panels · double-sided accordion fold`,
    loading: "Building the double-sided DM…", loadingFront: "Loading the front…", loadingBack: "Loading the back…", done: "Ready",
    fail: "The folded DM could not load. Open it through a static server and refresh.", canvas: "Landscape accordion-fold DM you can fold, rotate and zoom",
    areaInfo: "Event information", areaSidebar: "DM overview", areaTools: "Folded DM controls", rangeLabel: "Fold amount",
    help: (n) => `A double-sided brochure of ${n} landscape panels folding along horizontal creases. Space toggles fold, R rotates, Z zooms, Home resets.`,
  },
};

function merge(base, extra) {
  const out = { ...base };
  for (const key of Object.keys(extra || {})) {
    const value = extra[key];
    out[key] = value && typeof value === "object" && !Array.isArray(value) && base[key] ? merge(base[key], value) : value;
  }
  return out;
}

async function loadProject() {
  if (window.DM_PROJECT) return window.DM_PROJECT;
  try {
    const response = await fetch("./config.json");
    if (response.ok) return await response.json();
  } catch (error) { /* 沒有 config.json 時用預設值 */ }
  return {};
}

const clampNumber = (value, min, max, fallback) => (Number.isFinite(Number(value)) ? THREE.MathUtils.clamp(Number(value), min, max) : fallback);
const isHex = (value) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value || "");

const PROJECT = merge(DEFAULTS, await loadProject());
const T = STRINGS[PROJECT.ui.locale] || STRINGS["zh-Hant"];
const PANEL_COUNT = Math.round(clampNumber(PROJECT.dm.panelCount, 2, 6, 3));
const PANEL_HEIGHT = 3.25;
if (PROJECT.dm.foldAxis === "vertical") console.warn("foldAxis: vertical 尚未支援，先以 horizontal 顯示。");

const CONFIG = {
  panel: {
    width: PANEL_HEIGHT * clampNumber(PROJECT.dm.panelAspectRatio, 0.3, 4, 2.12),
    height: PANEL_HEIGHT,
    thickness: 0.045,
    count: PANEL_COUNT,
    maxFoldAngle: THREE.MathUtils.degToRad(clampNumber(PROJECT.dm.maxFoldAngle, 1, 180, 168)),
    defaultFold: clampNumber(PROJECT.dm.defaultFold, 0, 1, 0.56),
    openFold: clampNumber(PROJECT.dm.flatFold, 0, 1, 0),
  },
  camera: {
    fov: 30,
    minDistance: 5.5,
    maxDistance: 78,
    fitPadding: 1.24,
  },
};

const stage = document.querySelector("#stage");
const loader = document.querySelector("#loader");
const loaderCopy = document.querySelector("#loader-copy");
const loaderBar = document.querySelector("#loader-bar");
const foldToggle = document.querySelector("#fold-toggle");
const foldRange = document.querySelector("#fold-range");
const foldPercent = document.querySelector("#fold-percent");
const foldDescription = document.querySelector("#fold-description");
const rotateToggle = document.querySelector("#rotate-toggle");
const zoomToggle = document.querySelector("#zoom-toggle");
const resetViewButton = document.querySelector("#reset-view");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function logoUrl(source) {
  const text = (source || "").trim();
  if (!text) return "";
  // 行內 SVG 轉成 blob 交給 <img> 顯示：<img> 裡的 SVG 不會執行 script。
  if (text.startsWith("<")) return URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  return text;
}

function text(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value;
}

function buildThumbs(rowId, image) {
  const row = document.getElementById(rowId);
  row.replaceChildren();
  for (let index = 0; index < PANEL_COUNT; index += 1) {
    const thumb = document.createElement("span");
    thumb.className = "thumb";
    thumb.style.aspectRatio = String(CONFIG.panel.width / CONFIG.panel.height);
    if (image) {
      thumb.style.backgroundImage = `url(${JSON.stringify(image)})`;
      thumb.style.backgroundSize = `100% ${PANEL_COUNT * 100}%`;
      thumb.style.backgroundPosition = `center ${(index / (PANEL_COUNT - 1)) * 100}%`;
    }
    row.append(thumb);
  }
}

function applyProject() {
  const { brand, dm, exhibition, ui, accessibility } = PROJECT;
  const root = document.documentElement;
  root.lang = PROJECT.ui.locale === "en" ? "en" : "zh-Hant";
  if (isHex(brand.primaryColor)) root.style.setProperty("--blue", brand.primaryColor);
  if (isHex(brand.accentColor)) root.style.setProperty("--blue-deep", brand.accentColor);
  if (isHex(brand.backgroundColor)) root.style.setProperty("--paper", brand.backgroundColor);

  const title = exhibition.title || brand.name;
  if (title) document.title = `${title}｜Folded DM`;
  document.querySelectorAll("[data-title]").forEach((node) => { node.textContent = title; });
  const logo = logoUrl(brand.logoSvg);
  document.querySelectorAll("[data-logo]").forEach((node) => {
    if (logo) node.src = logo; else node.hidden = true;
    if (node.alt) node.alt = brand.name || title;
  });
  text("edition", exhibition.subtitle || "");

  text("label-front", T.front);
  text("label-back", T.back);
  text("chip-front", T.chipFront);
  text("chip-back", T.chipBack);
  buildThumbs("thumbs-front", dm.frontImage);
  buildThumbs("thumbs-back", dm.backImage);

  const meta = document.getElementById("meta-list");
  meta.replaceChildren();
  const rows = (Array.isArray(exhibition.dates) ? exhibition.dates : []).map((d) => [d.label, d.value]);
  if (exhibition.organizer) rows.push([T.organizer, exhibition.organizer]);
  for (const [label, value] of rows) {
    const row = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label || "";
    dd.textContent = value || "";
    row.append(dt, dd);
    meta.append(row);
  }
  meta.hidden = rows.length === 0;
  const links = document.getElementById("meta-links");
  links.replaceChildren();
  for (const link of exhibition.links || []) {
    if (!/^https?:\/\//i.test(link?.url || "")) continue;
    const a = document.createElement("a");
    a.href = link.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = link.label || link.url;
    links.append(a);
  }

  text("hint-title", T.hintTitle);
  text("hint-copy", T.hint);
  text("fold-label", T.fold);
  text("loader-copy", T.loading);
  text("canvas-help", accessibility.alt ? `${accessibility.alt} ${T.help(PANEL_COUNT)}` : T.help(PANEL_COUNT));
  rotateToggle.querySelector("span").textContent = T.rotate;
  zoomToggle.querySelector("span").textContent = T.zoomIn;
  resetViewButton.querySelector("span").textContent = T.reset;

  document.getElementById("fold-slider").hidden = !ui.showFoldSlider;
  rotateToggle.hidden = !ui.showRotate;
  zoomToggle.hidden = !ui.showZoom;
  resetViewButton.hidden = !ui.showReset;
  document.getElementById("stage").setAttribute("aria-label", accessibility.ariaLabel || T.canvas);
  document.querySelector(".topbar").setAttribute("aria-label", T.areaInfo);
  document.querySelector(".sidebar").setAttribute("aria-label", T.areaSidebar);
  document.querySelector(".toolbar").setAttribute("aria-label", T.areaTools);
  foldRange.setAttribute("aria-label", T.rangeLabel);
}

applyProject();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.1, 120);
const renderer = new THREE.WebGLRenderer({
  alpha: true,
  antialias: true,
  powerPreference: "high-performance",
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.domElement.id = "dm-canvas";
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute("role", "application");
renderer.domElement.setAttribute("aria-describedby", "canvas-help");
renderer.domElement.setAttribute("aria-label", PROJECT.accessibility.ariaLabel || T.canvas);
stage.insertBefore(renderer.domElement, loader);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !reduceMotion;
controls.dampingFactor = 0.065;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.rotateSpeed = 0.48;
controls.zoomSpeed = 0.72;
controls.panSpeed = 0.52;
controls.minDistance = CONFIG.camera.minDistance;
controls.maxDistance = CONFIG.camera.maxDistance;
controls.minPolarAngle = Math.PI * 0.2;
controls.maxPolarAngle = Math.PI * 0.8;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.75;

scene.add(new THREE.HemisphereLight(0xffffff, 0xa0a39f, 2.25));

const keyLight = new THREE.DirectionalLight(0xffffff, 3.1);
keyLight.position.set(-3, 8, 16);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -22;
keyLight.shadow.camera.right = 22;
keyLight.shadow.camera.top = 20;
keyLight.shadow.camera.bottom = -20;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 50;
keyLight.shadow.bias = -0.00015;
keyLight.shadow.radius = 6;
scene.add(keyLight);

const floatRoot = new THREE.Group();
const presentationRoot = new THREE.Group();
const chainRoot = new THREE.Group();
floatRoot.add(presentationRoot);
presentationRoot.add(chainRoot);
scene.add(floatRoot);

const shadowPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 24),
  new THREE.ShadowMaterial({ color: 0x273039, transparent: true, opacity: 0.08 }),
);
shadowPlane.receiveShadow = true;
presentationRoot.add(shadowPlane);

const hinges = [];
const pageSurfaces = [];
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const modelSize = new THREE.Vector3(CONFIG.panel.width, CONFIG.panel.height, 0.1);

let foldAmount = CONFIG.panel.defaultFold;
let foldTarget = CONFIG.panel.defaultFold;
let pointerDown = null;
let autoFit = true;
let zoomed = false;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`無法載入 ${url}`));
    image.src = url;
  });
}

function makePanelTexture(image, panelIndex) {
  const sourceY = Math.round((image.naturalHeight * panelIndex) / PANEL_COUNT);
  const sourceEnd = Math.round((image.naturalHeight * (panelIndex + 1)) / PANEL_COUNT);
  const sourceHeight = sourceEnd - sourceY;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = sourceHeight;
  const context = canvas.getContext("2d", { alpha: false });
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    image,
    0,
    sourceY,
    image.naturalWidth,
    sourceHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

function artworkMaterial(texture) {
  return new THREE.MeshBasicMaterial({ map: texture, side: THREE.FrontSide, toneMapped: false });
}

function addPanel(frontTexture, backTexture, index) {
  const { width, height, thickness } = CONFIG.panel;
  const hinge = new THREE.Group();
  hinge.name = `horizontal-fold-${index + 1}`;

  if (index === 0) {
    chainRoot.add(hinge);
  } else {
    hinge.position.y = -height;
    hinges[index - 1].add(hinge);
  }

  const bodyGeometry = new THREE.BoxGeometry(width, height, thickness);
  bodyGeometry.translate(0, -height / 2, 0);
  const body = new THREE.Mesh(
    bodyGeometry,
    new THREE.MeshStandardMaterial({ color: 0xd4d6d1, roughness: 0.98, metalness: 0 }),
  );
  body.castShadow = true;
  hinge.add(body);

  const faceGeometry = new THREE.PlaneGeometry(width - 0.025, height - 0.025);
  const front = new THREE.Mesh(faceGeometry, artworkMaterial(frontTexture));
  front.name = `front-panel-${index + 1}`;
  front.position.set(0, -height / 2, thickness / 2 + 0.0025);
  front.castShadow = true;
  hinge.add(front);

  const back = new THREE.Mesh(faceGeometry, artworkMaterial(backTexture));
  back.name = `back-panel-${index + 1}`;
  back.position.set(0, -height / 2, -thickness / 2 - 0.0025);
  back.rotation.y = Math.PI;
  back.castShadow = true;
  hinge.add(back);

  const crease = new THREE.Mesh(
    // 摺線與紙同色、半徑不超過紙厚，攤平時不會像印在紙上的線。
    new THREE.CylinderGeometry(thickness * 0.45, thickness * 0.45, width - 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0xdcded9, roughness: 0.95 }),
  );
  crease.rotation.z = Math.PI / 2;
  crease.castShadow = true;
  hinge.add(crease);

  hinges.push(hinge);
  pageSurfaces.push(front, back);
}

function updateFoldGeometry(value) {
  const { width, height, maxFoldAngle } = CONFIG.panel;
  const angle = maxFoldAngle * value;

  let y = 0;
  let z = 0;
  let cumulative = 0;
  let minY = 0;
  let maxY = 0;
  let minZ = 0;
  let maxZ = 0;

  hinges.forEach((hinge, index) => {
    // 長頁折在收合時保留逐片遞減的角度差，形成參考影片中的扇形層次。
    const fanScale = index === 0 ? 1 : 1 - (index - 1) * 0.07;
    const localAngle = index === 0 ? 0 : (index % 2 === 1 ? -angle : angle) * fanScale;
    hinge.rotation.x = localAngle;
    cumulative += localAngle;

    const endY = y - height * Math.cos(cumulative);
    const endZ = z - height * Math.sin(cumulative);
    minY = Math.min(minY, y, endY);
    maxY = Math.max(maxY, y, endY);
    minZ = Math.min(minZ, z, endZ);
    maxZ = Math.max(maxZ, z, endZ);
    y = endY;
    z = endZ;
  });

  chainRoot.position.set(0, -(minY + maxY) / 2, -(minZ + maxZ) / 2);
  modelSize.set(width, Math.max(maxY - minY, height * 0.28), Math.max(maxZ - minZ, 0.1));
  shadowPlane.position.set(0, 0, -modelSize.z / 2 - 0.48);
  shadowPlane.scale.set((width + 5) / 40, (modelSize.y + 5) / 24, 1);

  foldPercent.textContent = `${Math.round(value * 100)}%`;
  foldDescription.textContent = value < 0.015 ? T.descFlat : T.descFolded(PANEL_COUNT);
  foldRange.value = String(Math.round(value * 100));
}

function viewOffset() {
  return window.innerWidth > 760 ? { x: 2.65, y: 0 } : { x: 0, y: -0.55 };
}

function syncViewOffset() {
  const offset = viewOffset();
  const shiftX = offset.x - controls.target.x;
  const shiftY = offset.y - controls.target.y;
  controls.target.x = offset.x;
  controls.target.y = offset.y;
  camera.position.x += shiftX;
  camera.position.y += shiftY;
  floatRoot.position.x = offset.x;
  floatRoot.position.y = offset.y;
}

function fittedDistance() {
  const verticalFov = THREE.MathUtils.degToRad(camera.fov);
  const availableAspect = camera.aspect * (window.innerWidth > 760 ? 0.62 : 0.9);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * availableAspect);
  const visibleWidth = modelSize.x + modelSize.z * 0.38;
  const visibleHeight = modelSize.y + modelSize.z * 0.42;
  const byWidth = visibleWidth / 2 / Math.tan(horizontalFov / 2);
  // 扣掉頂部列與底部工具列佔的高度，攤平時整張紙才不會被蓋住。
  const topbar = document.querySelector(".topbar").offsetHeight;
  const toolbarTop = document.querySelector(".toolbar").getBoundingClientRect().top;
  const reserved = topbar + Math.max(0, window.innerHeight - toolbarTop) + 24;
  const usable = THREE.MathUtils.clamp((window.innerHeight - reserved) / window.innerHeight, 0.5, 1);
  const byHeight = visibleHeight / 2 / (Math.tan(verticalFov / 2) * usable);
  const base = Math.max(byWidth, byHeight) * CONFIG.camera.fitPadding;
  return THREE.MathUtils.clamp(base * (zoomed ? 0.62 : 1), CONFIG.camera.minDistance, CONFIG.camera.maxDistance);
}

function updateCameraFit() {
  if (!autoFit) return;
  const offset = camera.position.clone().sub(controls.target);
  const current = offset.length();
  const desired = fittedDistance();
  const next = THREE.MathUtils.lerp(current, desired, reduceMotion ? 1 : 0.08);
  offset.setLength(next);
  camera.position.copy(controls.target).add(offset);
}

function setFoldTarget(value) {
  foldTarget = THREE.MathUtils.clamp(value, 0, 1);
  const folded = foldTarget > 0.38;
  foldToggle.setAttribute("aria-pressed", String(folded));
  foldToggle.querySelector("span").textContent = folded ? T.flatten : T.collapse;
  foldRange.value = String(Math.round(foldTarget * 100));
  autoFit = true;
}

function toggleFold() {
  setFoldTarget(foldTarget > 0.38 ? CONFIG.panel.openFold : CONFIG.panel.defaultFold);
}

function setZoom(value) {
  zoomed = value;
  zoomToggle.setAttribute("aria-pressed", String(zoomed));
  zoomToggle.firstChild.textContent = zoomed ? "− " : "＋ ";
  zoomToggle.querySelector("span").textContent = zoomed ? T.zoomOut : T.zoomIn;
  autoFit = true;
}

function setAutoRotate(value) {
  controls.autoRotate = value;
  rotateToggle.setAttribute("aria-pressed", String(value));
  rotateToggle.querySelector("span").textContent = value ? T.stop : T.rotate;
}

function resetView() {
  setAutoRotate(false);
  zoomed = false;
  zoomToggle.setAttribute("aria-pressed", "false");
  zoomToggle.firstChild.textContent = "＋ ";
  zoomToggle.querySelector("span").textContent = T.zoomIn;
  setFoldTarget(CONFIG.panel.defaultFold);
  presentationRoot.rotation.set(0, 0, -0.025);
  controls.target.set(0, 0, 0);
  syncViewOffset();
  const distance = fittedDistance();
  const offset = viewOffset();
  // 俯角提高到約 25°，56% 時中間那片才不會只剩一條側邊。
  const viewDirection = new THREE.Vector3(0.2, 0.48, 1).normalize().multiplyScalar(distance);
  camera.position.set(
    offset.x + viewDirection.x,
    offset.y + viewDirection.y,
    viewDirection.z,
  );
  controls.update();
  autoFit = true;
}

function onResize() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  camera.aspect = width / Math.max(height, 1);
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  syncViewOffset();
  autoFit = true;
}

function pageAtPointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(pageSurfaces, false)[0]?.object || null;
}

function bindEvents() {
  foldToggle.addEventListener("click", toggleFold);
  foldRange.addEventListener("input", () => setFoldTarget(Number(foldRange.value) / 100));
  rotateToggle.addEventListener("click", () => setAutoRotate(!controls.autoRotate));
  zoomToggle.addEventListener("click", () => setZoom(!zoomed));
  resetViewButton.addEventListener("click", resetView);

  renderer.domElement.addEventListener("pointerdown", (event) => {
    pointerDown = { x: event.clientX, y: event.clientY, at: performance.now() };
  });

  renderer.domElement.addEventListener("pointerup", (event) => {
    if (!pointerDown) return;
    const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
    const elapsed = performance.now() - pointerDown.at;
    pointerDown = null;
    if (moved < 7 && elapsed < 560 && pageAtPointer(event)) toggleFold();
  });

  renderer.domElement.addEventListener("pointercancel", () => { pointerDown = null; });
  renderer.domElement.addEventListener("dblclick", () => setZoom(!zoomed));
  controls.addEventListener("start", () => { autoFit = false; });

  window.addEventListener("keydown", (event) => {
    // 焦點在按鈕、滑桿或連結上時，讓它們用自己的鍵盤操作；也不攔瀏覽器快捷鍵。
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("button, input, a")) return;
    if (event.code === "Space") {
      event.preventDefault();
      toggleFold();
    }
    if (event.key.toLowerCase() === "r") setAutoRotate(!controls.autoRotate);
    if (event.key.toLowerCase() === "z") setZoom(!zoomed);
    if (event.key === "Home") resetView();
  });
  window.addEventListener("resize", onResize, { passive: true });
}

function animate(time) {
  requestAnimationFrame(animate);

  const remainingFold = Math.abs(foldTarget - foldAmount);
  if (remainingFold > 0.00001) {
    foldAmount = remainingFold < 0.0005
      ? foldTarget
      : THREE.MathUtils.lerp(foldAmount, foldTarget, reduceMotion ? 1 : 0.085);
    updateFoldGeometry(foldAmount);
  }

  // 保持紙面完全靜止，避免細字與紙紋在次像素間移動而產生電子閃爍。
  floatRoot.position.y = viewOffset().y;
  presentationRoot.rotation.z = -0.025;
  updateCameraFit();
  controls.update();
  renderer.render(scene, camera);
}

async function init() {
  loaderBar.style.transform = "scaleX(.16)";
  loaderCopy.textContent = T.loadingFront;
  const firstSheet = await loadImage(PROJECT.dm.frontImage);
  loaderBar.style.transform = "scaleX(.5)";
  loaderCopy.textContent = T.loadingBack;
  const secondSheet = await loadImage(PROJECT.dm.backImage);

  const panels = Array.from({ length: CONFIG.panel.count }, (_, index) => index);
  const frontTextures = panels.map((index) => makePanelTexture(firstSheet, index));
  const backTextures = panels.map((index) => makePanelTexture(secondSheet, index));

  for (let index = 0; index < CONFIG.panel.count; index += 1) {
    addPanel(frontTextures[index], backTextures[index], index);
  }

  updateFoldGeometry(foldAmount);
  bindEvents();
  onResize();
  resetView();

  loaderBar.style.transform = "scaleX(1)";
  loaderCopy.textContent = T.done;
  window.setTimeout(() => loader.classList.add("is-done"), reduceMotion ? 0 : 260);
  animate(performance.now());
}

init().catch((error) => {
  console.error(error);
  loader.classList.add("is-done");
  const message = document.createElement("div");
  message.className = "fatal-error";
  message.textContent = T.fail;
  document.body.appendChild(message);
});
