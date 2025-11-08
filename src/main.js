import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

const viewer = document.getElementById("viewer");
const statusEl = document.getElementById("status");
const fileInput = document.getElementById("file-input");
const directoryInput = document.getElementById("directory-input");
const clearButton = document.getElementById("clear-button");
const viewerModal = document.getElementById("viewer-modal");
const viewerBackdrop = document.getElementById("viewer-backdrop");
const viewerClose = document.getElementById("viewer-close");
const viewerModalTitle = document.getElementById("viewer-modal-title");
const modalHintEl = document.querySelector('[data-i18n="modalHint"]');
const langToggle = document.getElementById("lang-toggle");
const galleryGrid = document.getElementById("gallery-grid");
const galleryEmptyEl = document.getElementById("gallery-empty");
const galleryCountEl = document.getElementById("gallery-count");
const titleEl = document.querySelector('[data-i18n="title"]');
const subtitleEl = document.querySelector('[data-i18n="subtitle"]');
const selectFileLabel = document.querySelector('[data-i18n="selectFileButton"]');
const hintRotateEl = document.querySelector('[data-i18n="hintRotate"]');
const hintResetEl = document.querySelector('[data-i18n="hintReset"]');
const hintLightingEl = document.querySelector('[data-i18n="hintLighting"]');
const hintDropEl = document.querySelector('[data-i18n="hintDrop"]');
const galleryTitleEl = document.querySelector('[data-i18n="galleryTitle"]');
const footerEl = document.querySelector('[data-i18n="footer"]');
const htmlRoot = document.documentElement;

const translations = {
  ru: {
    title: "Просмотрщик STL",
    subtitle: "Загрузите STL-файл, чтобы просмотреть модель в 3D.",
    selectFileButton: "Выбрать STL файл",
    selectDirectoryButton: "Выбрать папку со STL",
    clearButton: "Очистить",
    modal: {
      title: "Просмотр модели",
      hint: "Используйте мышь для управления моделью. Нажмите Esc, чтобы закрыть.",
      close: "Закрыть просмотр",
    },
    hints: {
      rotate: "Используйте мышь для вращения, колесико — для масштаба, ПКМ — для панорамирования.",
      reset: "Нажмите <kbd>R</kbd>, чтобы сбросить камеру.",
      lighting: "Нажмите <kbd>L</kbd>, чтобы переключить освещение.",
      drop: "Вы также можете перетащить STL-файл в область просмотра.",
    },
    footer: "На основе three.js",
    dropOverlay: "Перетащите STL-файл",
    langToggleLabel: "EN",
    langToggleAria: "Переключить интерфейс на английский",
    gallery: {
      title: "Галерея моделей",
      empty: "Выберите папку со STL-файлами, чтобы увидеть галерею.",
      count: (count) => {
        const mod10 = count % 10;
        const mod100 = count % 100;
        if (mod10 === 1 && mod100 !== 11) return `${count} файл`;
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} файла`;
        return `${count} файлов`;
      },
      loading: "Генерация превью…",
      open: "Открыть",
      error: "Ошибка превью",
    },
    status: {
      idle: "Файл не загружен.",
      loading: ({ name }) => `Загрузка ${name}…`,
      loaded: ({ name }) => `Загружен ${name}`,
      error: ({ name }) => `Не удалось загрузить ${name}`,
      invalid: "Выберите файл с расширением .stl.",
      scanning: ({ total }) => `Найдено STL-файлов: ${total}`,
      previewing: ({ index, total }) => `Создание превью ${index} из ${total}…`,
      invalidDirectory: "В выбранной папке нет STL-файлов.",
      httpRequired: "Запустите страницу через локальный сервер (например, http://localhost:8000) и попробуйте снова.",
    },
  },
  en: {
    title: "STL Viewer",
    subtitle: "Load an STL file to inspect the model in 3D.",
    selectFileButton: "Select STL File",
    selectDirectoryButton: "Select STL Folder",
    clearButton: "Clear",
    modal: {
      title: "Model Viewer",
      hint: "Use the mouse to navigate the model. Press Esc to close.",
      close: "Close viewer",
    },
    hints: {
      rotate: "Use the mouse to rotate the view, scroll to zoom, right-click to pan.",
      reset: "Press <kbd>R</kbd> to reset the camera.",
      lighting: "Press <kbd>L</kbd> to toggle lighting mode.",
      drop: "You can also drag and drop an STL file onto the viewer.",
    },
    footer: "Powered by three.js",
    dropOverlay: "Drop STL file",
    langToggleLabel: "RU",
    langToggleAria: "Switch interface language to Russian",
    gallery: {
      title: "Model Gallery",
      empty: "Choose a folder with STL files to build the gallery.",
      count: (count) => `${count} file${count === 1 ? "" : "s"}`,
      loading: "Generating preview…",
      open: "Open",
      error: "Preview failed",
    },
    status: {
      idle: "No file loaded.",
      loading: ({ name }) => `Loading ${name}…`,
      loaded: ({ name }) => `Loaded ${name}`,
      error: ({ name }) => `Failed to load ${name}`,
      invalid: "Please select a file with .stl extension.",
      scanning: ({ total }) => `Found ${total} STL file${total === 1 ? "" : "s"}`,
      previewing: ({ index, total }) => `Rendering preview ${index} of ${total}…`,
      invalidDirectory: "No STL files found in the selected folder.",
      httpRequired: "Serve the page over HTTP (e.g. http://localhost:8000) and try again.",
    },
  },
};

const STATUS_META = {
  invalid: { isError: true },
  error: { isError: true },
  invalidDirectory: { isError: true },
  httpRequired: { isError: true },
};

let currentLang = localStorage.getItem("stl-viewer-lang") === "en" ? "en" : "ru";
let currentStatusKey = "idle";
let currentStatusPayload = {};

const GALLERY_PREVIEW_SIZE = 220;
const galleryItems = [];
let activeGalleryElement = null;
let isModalOpen = false;
let currentViewerTitle = "";
const rendererSizeBuffer = new THREE.Vector2();

function capitalize(word) {
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : "";
}

function resolveStatusMessage(key, payload = {}) {
  if (!key) return "";
  const dict = translations[currentLang]?.status?.[key];
  if (!dict) return "";
  return typeof dict === "function" ? dict(payload) : dict;
}

function updateStatusText() {
  const message = resolveStatusMessage(currentStatusKey, currentStatusPayload);
  statusEl.textContent = message || currentStatusKey;
}

function setStatus(key, payload = {}) {
  currentStatusKey = key;
  currentStatusPayload = payload;
  const isError = STATUS_META[key]?.isError ?? false;
  statusEl.style.color = isError ? "#ff9393" : "rgba(255, 255, 255, 0.85)";
  statusEl.dataset.i18n = `status${capitalize(key)}`;
  updateStatusText();
}

function formatGalleryCount(count) {
  const formatter = translations[currentLang]?.gallery?.count;
  if (typeof formatter === "function") {
    return formatter(count);
  }
  return `${count}`;
}

function updateGalleryCount(count) {
  if (!galleryCountEl) return;
  galleryCountEl.textContent = formatGalleryCount(count);
  galleryCountEl.dataset.count = String(count);
}

function updateGalleryEmptyState() {
  const hasItems = galleryItems.length > 0;
  if (galleryEmptyEl) {
    galleryEmptyEl.style.display = hasItems ? "none" : "";
  }
  if (galleryGrid) {
    galleryGrid.style.display = hasItems ? "grid" : "none";
  }
}

function setActiveGalleryCard(element) {
  if (activeGalleryElement && activeGalleryElement !== element) {
    activeGalleryElement.classList.remove("is-active");
  }
  activeGalleryElement = element || null;
  if (activeGalleryElement) {
    activeGalleryElement.classList.add("is-active");
    activeGalleryElement.focus({ preventScroll: true });
  }
}

function clearGallery() {
  if (galleryGrid) {
    galleryGrid.replaceChildren();
  }
  galleryItems.length = 0;
  setActiveGalleryCard(null);
  updateGalleryCount(0);
  updateGalleryEmptyState();
}

function getModalStrings() {
  return translations[currentLang]?.modal || { title: "Model Viewer", hint: "" };
}

function setViewerTitle(title) {
  currentViewerTitle = title || "";
  const strings = getModalStrings();
  const finalTitle = currentViewerTitle || strings.title;
  if (viewerModalTitle) {
    viewerModalTitle.textContent = finalTitle;
  }
}

function openViewerModal(title) {
  if (!viewerModal) return;
  viewerModal.hidden = false;
  document.body.classList.add("viewer-modal-open");
  isModalOpen = true;
  setViewerTitle(title);
  requestAnimationFrame(() => {
    resizeRenderer({ forceFit: !!currentMesh });
  });
}

function closeViewerModal() {
  if (!viewerModal) return;
  viewerModal.hidden = true;
  document.body.classList.remove("viewer-modal-open");
  isModalOpen = false;
  if (viewer) viewer.classList.remove("is-dragging");
}

function clearApplicationState() {
  clearCurrentMesh();
  controls.reset();
  controls.update();
  isHighContrast = false;
  clearGallery();
  if (fileInput) fileInput.value = "";
  if (directoryInput) directoryInput.value = "";
  closeViewerModal();
  setViewerTitle("");
  setStatus("idle");
}

function getFileDisplayPath(file) {
  if (!file) return "";
  return file.webkitRelativePath && file.webkitRelativePath.length > 0 ? file.webkitRelativePath : file.name;
}

function applyTranslations() {
  const dict = translations[currentLang];
  if (!dict) return;

  htmlRoot.lang = currentLang;
  document.title = dict.title;
  if (titleEl) titleEl.textContent = dict.title;
  if (subtitleEl) subtitleEl.textContent = dict.subtitle;
  if (selectFileLabel) selectFileLabel.textContent = dict.selectFileButton;
  const directoryLabel = document.querySelector('[data-i18n="selectDirectoryButton"]');
  if (directoryLabel) directoryLabel.textContent = dict.selectDirectoryButton;
  if (clearButton) {
    clearButton.textContent = dict.clearButton;
    clearButton.setAttribute("title", dict.clearButton);
  }
  if (hintRotateEl) hintRotateEl.textContent = dict.hints.rotate;
  if (hintResetEl) hintResetEl.innerHTML = dict.hints.reset;
  if (hintLightingEl) hintLightingEl.innerHTML = dict.hints.lighting;
  if (hintDropEl) hintDropEl.textContent = dict.hints.drop;
  if (galleryTitleEl) galleryTitleEl.textContent = dict.gallery.title;
  if (galleryEmptyEl) galleryEmptyEl.textContent = dict.gallery.empty;
  if (footerEl) footerEl.textContent = dict.footer;
  if (viewer) viewer.dataset.dropLabel = dict.dropOverlay;
  if (langToggle) {
    langToggle.textContent = dict.langToggleLabel;
    langToggle.setAttribute("aria-label", dict.langToggleAria);
    langToggle.setAttribute("title", dict.langToggleAria);
  }
  if (modalHintEl) modalHintEl.textContent = dict.modal.hint;
  if (viewerClose) {
    viewerClose.setAttribute("aria-label", dict.modal.close);
    viewerClose.setAttribute("title", dict.modal.close);
  }
  setViewerTitle(currentViewerTitle);

  updateGalleryCount(galleryItems.length);
  const galleryStrings = dict.gallery;
  galleryItems.forEach((item) => {
    if (!item) return;
    const displayPath = item.file._stlViewerDisplayPath || getFileDisplayPath(item.file);
    item.displayPath = displayPath;
    item.element.title = item.displayPath;
    switch (item.state) {
      case "loading":
        item.statusEl.textContent = galleryStrings.loading;
        break;
      case "ready":
        item.statusEl.textContent = galleryStrings.open;
        break;
      case "error":
        item.statusEl.textContent = galleryStrings.error;
        break;
      default:
        break;
    }
    const nameEl = item.element.querySelector(".gallery-name");
    if (nameEl) {
      nameEl.textContent = item.displayPath;
    }
  });

  updateGalleryEmptyState();
  updateStatusText();
}

setStatus("idle");
applyTranslations();

if (langToggle) {
  langToggle.addEventListener("click", () => {
    currentLang = currentLang === "ru" ? "en" : "ru";
    localStorage.setItem("stl-viewer-lang", currentLang);
    applyTranslations();
  });
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setClearColor(0x0d1015, 1);
viewer.appendChild(renderer.domElement);
console.debug("[STL Viewer] Renderer initialized");

function resizeRenderer({ forceFit = false } = {}) {
  if (!viewer) return;
  const modalVisible = !viewerModal || !viewerModal.hidden;
  if (!modalVisible) {
    return;
  }

  const rect = viewer.getBoundingClientRect();
  let width = rect.width;
  let height = rect.height;

  if (width < 2 || height < 2) {
    const parentRect = viewer.parentElement?.getBoundingClientRect();
    width = parentRect?.width || 640;
    height = parentRect?.height || width * 0.75;
  }

  const safeWidth = Math.max(2, Math.floor(width));
  const safeHeight = Math.max(2, Math.floor(height));

  renderer.getSize(rendererSizeBuffer);
  if (rendererSizeBuffer.x !== safeWidth || rendererSizeBuffer.y !== safeHeight) {
    renderer.setSize(safeWidth, safeHeight, true);
  }

  const newAspect = safeWidth / safeHeight;
  if (camera.aspect !== newAspect) {
    camera.aspect = newAspect;
    camera.updateProjectionMatrix();
  }

  if (currentMesh && forceFit) {
    fitCameraToObject(currentMesh);
  } else {
    controls.update();
  }
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1015);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
camera.position.set(0, 0.3, 1.2);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = false;
controls.dampingFactor = 0;
controls.screenSpacePanning = true;
controls.minDistance = 0.05;
controls.maxDistance = 1000;
controls.enableZoom = true;
controls.zoomSpeed = 1.2;

const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
const directionalLight = new THREE.DirectionalLight(0xffffff, 0.85);
directionalLight.position.set(2, 3, 4);

const fillLight = new THREE.DirectionalLight(0x88aaff, 0.6);
fillLight.position.set(-3, 2, -4);

scene.add(ambientLight, directionalLight, fillLight);

const gridHelper = new THREE.GridHelper(10, 20, 0x2a2c30, 0x15171a);
gridHelper.material.opacity = 0.2;
gridHelper.material.transparent = true;
scene.add(gridHelper);

const axisHelper = new THREE.AxesHelper(0.1);
scene.add(axisHelper);

const loader = new STLLoader();
const material = new THREE.MeshStandardMaterial({
  color: 0xd6e4ff,
  metalness: 0.15,
  roughness: 0.2,
  side: THREE.DoubleSide,
});

function createGalleryCard(file) {
  const displayPath = file._stlViewerDisplayPath || getFileDisplayPath(file);

  const element = document.createElement("button");
  element.type = "button";
  element.className = "gallery-card is-loading";
  element.dataset.state = "loading";

  const thumb = document.createElement("div");
  thumb.className = "gallery-thumb";

  const image = document.createElement("img");
  image.alt = displayPath;
  image.decoding = "async";
  thumb.appendChild(image);

  const meta = document.createElement("div");
  meta.className = "gallery-meta";

  const nameEl = document.createElement("span");
  nameEl.className = "gallery-name";
  nameEl.textContent = displayPath;

  const statusEl = document.createElement("span");
  statusEl.className = "gallery-status";
  const galleryStrings = translations[currentLang]?.gallery || translations.en.gallery;
  statusEl.textContent = galleryStrings.loading;

  meta.append(nameEl, statusEl);
  element.append(thumb, meta);
  element.title = displayPath;

  element.addEventListener("click", () => {
    setActiveGalleryCard(element);
    openViewerModal(displayPath);
    loadStlFromFile(file, { displayName: displayPath });
  });

  return {
    element,
    image,
    statusEl,
    file,
    displayPath,
    state: "loading",
  };
}

async function generatePreview(file) {
  const arrayBuffer = await file.arrayBuffer();
  const geometry = loader.parse(arrayBuffer);

  geometry.computeVertexNormals();
  geometry.center();

  const previewScene = new THREE.Scene();
  previewScene.background = new THREE.Color(0x0d1015);

  const ambient = new THREE.AmbientLight(0xffffff, 0.7);
  const directional = new THREE.DirectionalLight(0xffffff, 0.85);
  directional.position.set(1.4, 1.2, 2.2);
  const fill = new THREE.DirectionalLight(0x88aaff, 0.45);
  fill.position.set(-1.6, 1.4, -1.8);

  previewScene.add(ambient, directional, fill);

  const previewMaterial = new THREE.MeshStandardMaterial({
    color: 0xd6e4ff,
    metalness: 0.2,
    roughness: 0.3,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, previewMaterial);
  previewScene.add(mesh);

  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const originalCenter = center.clone();
  const radius = sphere.radius || 1;
  const maxDimension = Math.max(box.getSize(new THREE.Vector3()).x, box.getSize(new THREE.Vector3()).y, box.getSize(new THREE.Vector3()).z, 1);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100);
  const scaleFactor = Math.min(1, 1.8 / maxDimension);
  mesh.scale.setScalar(scaleFactor);

  const scaledCenter = originalCenter.clone().multiplyScalar(scaleFactor);
  mesh.position.sub(originalCenter).add(scaledCenter);

  const scaledRadius = Math.max(radius * scaleFactor, 0.15);
  const distance = scaledRadius * 3.4 + 0.4;
  const previewCenter = scaledCenter.clone();

  camera.position.set(previewCenter.x + distance, previewCenter.y + distance * 0.6, previewCenter.z + distance);
  camera.lookAt(previewCenter);

  const previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  previewRenderer.setPixelRatio(1);
  previewRenderer.setSize(GALLERY_PREVIEW_SIZE, GALLERY_PREVIEW_SIZE, false);
  previewRenderer.render(previewScene, camera);

  const dataUrl = previewRenderer.domElement.toDataURL("image/png");

  previewRenderer.dispose();
  previewRenderer.forceContextLoss?.();

  previewMaterial.dispose();
  geometry.dispose();
  mesh.removeFromParent();
  previewScene.clear();

  return dataUrl;
}

async function buildGallery(files) {
  console.debug("[STL Viewer] buildGallery start", { total: files.length });
  clearGallery();
  if (!files.length) {
    updateGalleryEmptyState();
    return;
  }

  const total = files.length;
  for (let index = 0; index < total; index += 1) {
    const file = files[index];
    const item = createGalleryCard(file);
    console.debug("[STL Viewer] Gallery card created", { index: index + 1, path: item.displayPath });
    galleryItems.push(item);
    if (galleryGrid) {
      galleryGrid.appendChild(item.element);
    }

    updateGalleryCount(galleryItems.length);
    updateGalleryEmptyState();

    try {
      setStatus("previewing", { index: index + 1, total, name: file.name });
      const previewUrl = await generatePreview(file);
      item.image.src = previewUrl;
      item.image.alt = `${item.displayPath} preview`;
      item.element.classList.remove("is-loading");
      item.element.classList.add("is-ready");
      item.element.dataset.state = "ready";
      const galleryStrings = translations[currentLang]?.gallery || translations.en.gallery;
      item.statusEl.textContent = galleryStrings.open;
      item.state = "ready";
      console.debug("[STL Viewer] Preview ready", { index: index + 1, path: item.displayPath });
    } catch (error) {
      console.error("Failed to generate preview", error);
      item.element.classList.remove("is-loading");
      item.element.classList.add("is-error");
      item.element.dataset.state = "error";
      const galleryStrings = translations[currentLang]?.gallery || translations.en.gallery;
      item.statusEl.textContent = galleryStrings.error;
      item.state = "error";
    }
  }

  updateGalleryEmptyState();
  setStatus("idle");
  console.debug("[STL Viewer] buildGallery complete");
}

let currentMesh = null;
let isHighContrast = false;

function clearCurrentMesh() {
  if (!currentMesh) return;
  currentMesh.geometry.dispose();
  currentMesh.material.dispose();
  scene.remove(currentMesh);
  currentMesh = null;
}

function fitCameraToObject(mesh) {
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const size = box.getSize(new THREE.Vector3());

  const radius = sphere.radius || 1;
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);

  const minFov = Math.min(vFov, hFov);
  const distance = radius / Math.sin(minFov / 2);
  const offset = 5.4;

  const maxDim = Math.max(size.x, size.y, size.z, 1e-6);
  const heightRatio = THREE.MathUtils.clamp(size.y / maxDim, 0, 1);
  const phiDegrees = 42 + heightRatio * 18; // 42°..60°
  const thetaDegrees = 135;

  const spherical = new THREE.Spherical(distance * offset, THREE.MathUtils.degToRad(phiDegrees), THREE.MathUtils.degToRad(thetaDegrees));
  const offsetVec = new THREE.Vector3().setFromSpherical(spherical);

  camera.position.copy(center.clone().add(offsetVec));
  camera.lookAt(center);
  controls.target.copy(center);

  const distanceToTarget = camera.position.distanceTo(center);
  controls.minDistance = Math.max(radius / 50, 0.01);
  controls.maxDistance = Math.max(distanceToTarget * 5, radius * 500);

  controls.update();

  camera.near = Math.max(radius / 25, 0.01);
  camera.far = radius * 200;
  camera.updateProjectionMatrix();
}

async function loadStlFromFile(file, options = {}) {
  if (!file) return;

  console.debug("[STL Viewer] loadStlFromFile called", {
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    displayName: options.displayName,
  });

  if (!file.name.toLowerCase().endsWith(".stl")) {
    setStatus("invalid");
    return;
  }

  const displayName = options.displayName || file.name;

  setStatus("loading", { name: displayName });

  try {
    const arrayBuffer = await file.arrayBuffer();
    console.debug("[STL Viewer] ArrayBuffer loaded", { bytes: arrayBuffer.byteLength });
    const geometry = loader.parse(arrayBuffer);
    console.debug("[STL Viewer] Geometry parsed", {
      vertexCount: geometry.attributes?.position?.count ?? "unknown",
      hasNormals: !!geometry.attributes?.normal,
    });

    geometry.computeVertexNormals();
    geometry.center();

    const mesh = new THREE.Mesh(geometry, material.clone());
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    clearCurrentMesh();
    scene.add(mesh);
    currentMesh = mesh;
    console.debug("[STL Viewer] Mesh added to scene");

    fitCameraToObject(mesh);
    resizeRenderer({ forceFit: true });
    if (!isModalOpen) {
      openViewerModal(displayName);
    }
    setStatus("loaded", { name: displayName });
  } catch (error) {
    console.error(error);
    setStatus("error", { name: displayName });
  }
}

fileInput.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) {
    console.debug("[STL Viewer] File selected via input", { name: file.name });
    setActiveGalleryCard(null);
    if (!file.name.toLowerCase().endsWith(".stl")) {
      setStatus("invalid");
    } else {
      openViewerModal(file.name);
      loadStlFromFile(file, { displayName: file.name });
    }
  }
  event.target.value = "";
});

if (directoryInput) {
  directoryInput.addEventListener("change", async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    console.debug("[STL Viewer] Directory selection changed", {
      fileCount: files.length,
      protocol: window.location.protocol,
    });

    if (!files.length) {
      clearGallery();
      const statusKey = window.location.protocol === "file:" ? "httpRequired" : "invalidDirectory";
      setStatus(statusKey);
      return;
    }

    const stlEntries = files
      .map((file) => {
        const displayPath = getFileDisplayPath(file);
        const normalized = displayPath.toLowerCase();
        const isStl = normalized.endsWith(".stl");
        if (!isStl) {
          console.debug("[STL Viewer] Skipping non-STL file", { name: file.name, displayPath });
        }
        return {
          file,
          displayPath,
          isStl,
        };
      })
      .filter((entry) => entry.isStl)
      .sort((a, b) => a.displayPath.localeCompare(b.displayPath, undefined, { numeric: true, sensitivity: "base" }));

    if (!stlEntries.length) {
      clearGallery();
      setStatus("invalidDirectory");
      console.debug("[STL Viewer] No STL files found in directory");
      return;
    }

    const stlFiles = stlEntries.map((entry) => {
      entry.file._stlViewerDisplayPath = entry.displayPath;
      return entry.file;
    });

    clearGallery();
    console.debug("[STL Viewer] Building gallery", { total: stlFiles.length });

    setStatus("scanning", { total: stlFiles.length });

    try {
      await buildGallery(stlFiles);
    } catch (error) {
      console.error("Failed to build gallery", error);
      clearGallery();
      setStatus("invalidDirectory");
    }
  });
}

if (clearButton) {
  clearButton.addEventListener("click", () => {
    clearApplicationState();
  });
}

window.addEventListener("resize", resizeRenderer);

viewer.addEventListener("dragover", (event) => {
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  viewer.classList.add("is-dragging");
});

viewer.addEventListener("dragleave", () => {
  viewer.classList.remove("is-dragging");
});

viewer.addEventListener("drop", (event) => {
  event.preventDefault();
  viewer.classList.remove("is-dragging");
  const [file] = event.dataTransfer.files;
  if (file) {
    console.debug("[STL Viewer] File dropped onto viewer", { name: file.name });
    setActiveGalleryCard(null);
    if (!file.name.toLowerCase().endsWith(".stl")) {
      setStatus("invalid");
    } else {
      openViewerModal(file.name);
      loadStlFromFile(file, { displayName: file.name });
    }
    fileInput.value = "";
  }
});

viewer.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
  },
  { passive: false }
);

resizeRenderer();

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && isModalOpen) {
    closeViewerModal();
    return;
  }
  if (!isModalOpen) return;
  if (event.key.toLowerCase() === "r") {
    controls.reset();
    if (currentMesh) fitCameraToObject(currentMesh);
  }

  if (event.key.toLowerCase() === "l") {
    isHighContrast = !isHighContrast;
    const color = isHighContrast ? 0xffffff : 0xd6e4ff;
    const metalness = isHighContrast ? 0 : 0.15;
    const roughness = isHighContrast ? 0.8 : 0.2;

    if (currentMesh) {
      currentMesh.material.color.setHex(color);
      currentMesh.material.metalness = metalness;
      currentMesh.material.roughness = roughness;
    }
  }
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

animate();

if (viewerClose) {
  viewerClose.addEventListener("click", () => {
    closeViewerModal();
  });
}

if (viewerBackdrop) {
  viewerBackdrop.addEventListener("click", () => {
    closeViewerModal();
  });
}

