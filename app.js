(function () {
  "use strict";

  const {
    getImageAdjustmentFilter,
    buildImageUrl,
    normalizeImagePath,
    getSharpenKernel,
    normalizeLabelZoomSize,
    getLabelZoomBounds,
    NEGATIVE_LABEL_FILTER,
    collectDataLabels,
    filterLabelOptions,
    orderLabelOptions,
    matchesLabelFilter,
    createLabelMatcher,
    matchesOverlayLabelFilter,
    isBboxContained,
    firstFilteredImageName,
    getAdjacentFilteredImage,
    isAxisAlignedRectangle,
    setRectangleHandlePosition,
    setRectangleEdgePosition,
    clampBboxToImage,
    translateBboxWithinImage,
    resolveHoverTarget,
    getImageNavigationStep,
    isCancelSelectionKey,
    getContainTransform,
    createUndoHistory,
    normalizeBatchGridSize
  } = window.ViewerCore;

  // 所有参数只调整底图显示；默认值为原图，锐化/灰度 0 表示关闭。
  // 亮度/对比度范围 0～600%，饱和度 0～200%，灰度/锐化 0～100%。
  const imageAdjustmentControls = [
    { name: "brightness", stateKey: "imageBrightness", defaultValue: 100, max: 600 },
    { name: "contrast", stateKey: "imageContrast", defaultValue: 100, max: 600 },
    { name: "saturation", stateKey: "imageSaturation", defaultValue: 100, max: 200 },
    { name: "grayscale", stateKey: "imageGrayscale", defaultValue: 0, max: 100 },
    { name: "sharpness", stateKey: "imageSharpness", defaultValue: 0, max: 100 }
  ];

  const els = {
    prefixInput: document.getElementById("prefixInput"),
    jsonFileInput: document.getElementById("jsonFileInput"),
    jsonFileNameText: document.getElementById("jsonFileNameText"),
    jsonInput: document.getElementById("jsonInput"),
    copyJsonBtn: document.getElementById("copyJsonBtn"),
    downloadJsonBtn: document.getElementById("downloadJsonBtn"),
    exportSelectedBtn: document.getElementById("exportSelectedBtn"),
    progressBar: document.getElementById("progressBar"),
    statusText: document.getElementById("statusText"),
    imageCount: document.getElementById("imageCount"),
    imageFilter: document.getElementById("imageFilter"),
    imageMatchMode: document.getElementById("imageMatchMode"),
    labelFilter: document.getElementById("labelFilter"),
    labelFilterCombobox: document.getElementById("labelFilterCombobox"),
    labelFilterSelections: document.getElementById("labelFilterSelections"),
    labelFilterMenu: document.getElementById("labelFilterMenu"),
    labelSelect: document.getElementById("labelSelect"),
    labelSelectButton: document.getElementById("labelSelectButton"),
    labelSelectText: document.getElementById("labelSelectText"),
    labelSelectMenu: document.getElementById("labelSelectMenu"),
    widthMinFilter: document.getElementById("widthMinFilter"),
    widthMaxFilter: document.getElementById("widthMaxFilter"),
    heightMinFilter: document.getElementById("heightMinFilter"),
    heightMaxFilter: document.getElementById("heightMaxFilter"),
    boxCountMinFilter: document.getElementById("boxCountMinFilter"),
    boxCountMaxFilter: document.getElementById("boxCountMaxFilter"),
    knownSizeText: document.getElementById("knownSizeText"),
    applyFiltersBtn: document.getElementById("applyFiltersBtn"),
    clearFiltersBtn: document.getElementById("clearFiltersBtn"),
    imageList: document.getElementById("imageList"),
    batchProgressPanel: document.getElementById("batchProgressPanel"),
    batchProgressText: document.getElementById("batchProgressText"),
    batchProgressRange: document.getElementById("batchProgressRange"),
    currentImageText: document.getElementById("currentImageText"),
    imageIndexText: document.getElementById("imageIndexText"),
    canvasShell: document.getElementById("canvasShell"),
    stage: document.getElementById("stage"),
    mainImage: document.getElementById("mainImage"),
    batchPreviewGrid: document.getElementById("batchPreviewGrid"),
    batchPreviewSpacer: document.getElementById("batchPreviewSpacer"),
    batchPreviewTiles: document.getElementById("batchPreviewTiles"),
    overlayCanvas: document.getElementById("overlayCanvas"),
    emptyState: document.getElementById("emptyState"),
    prevImageBtn: document.getElementById("prevImageBtn"),
    nextImageBtn: document.getElementById("nextImageBtn"),
    batchColumnsInput: document.getElementById("batchColumnsInput"),
    batchRowsInput: document.getElementById("batchRowsInput"),
    batchPreviewBtn: document.getElementById("batchPreviewBtn"),
    resetViewBtn: document.getElementById("resetViewBtn"),
    labelZoomBtn: document.getElementById("labelZoomBtn"),
    labelZoomSizeInput: document.getElementById("labelZoomSizeInput"),
    editModeBtn: document.getElementById("editModeBtn"),
    boxVisibilityBtn: document.getElementById("boxVisibilityBtn"),
    imageAdjustments: document.querySelector(".image-adjustments"),
    boxLabelBtn: document.getElementById("boxLabelBtn"),
    showAllBoxesBtn: document.getElementById("showAllBoxesBtn"),
    showContainedBoxesBtn: document.getElementById("showContainedBoxesBtn"),
    fillToggleBtn: document.getElementById("fillToggleBtn"),
    keypointVisibilityBtn: document.getElementById("keypointVisibilityBtn"),
    keypointLabelBtn: document.getElementById("keypointLabelBtn"),
    strokeWidthRange: document.getElementById("strokeWidthRange"),
    strokeWidthText: document.getElementById("strokeWidthText"),
    strokeWidthReset: document.getElementById("strokeWidthReset"),
    boxFillOpacityRange: document.getElementById("boxFillOpacityRange"),
    boxFillOpacityText: document.getElementById("boxFillOpacityText"),
    boxFillOpacityReset: document.getElementById("boxFillOpacityReset"),
    labelSizeRange: document.getElementById("labelSizeRange"),
    labelSizeText: document.getElementById("labelSizeText"),
    labelSizeReset: document.getElementById("labelSizeReset"),
    imageInfoIndex: document.getElementById("imageInfoIndex"),
    imageInfoSize: document.getElementById("imageInfoSize"),
    imageInfoObjects: document.getElementById("imageInfoObjects"),
    imageInfoZoom: document.getElementById("imageInfoZoom"),
    imageInfoCreated: document.getElementById("imageInfoCreated"),
    objectCount: document.getElementById("objectCount"),
    addRectangleBtn: document.getElementById("addRectangleBtn"),
    addQuadrilateralBtn: document.getElementById("addQuadrilateralBtn"),
    deleteObjectBtn: document.getElementById("deleteObjectBtn"),
    objectList: document.getElementById("objectList"),
    selectedBadge: document.getElementById("selectedBadge"),
    objectAttrsOptions: document.getElementById("objectAttrsOptions"),
    objectAttrsToggle: document.getElementById("objectAttrsToggle"),
    objectAttrsFields: document.getElementById("objectAttrsFields"),
    bboxSizeText: document.getElementById("bboxSizeText"),
    bboxWidthText: document.getElementById("bboxWidthText"),
    bboxHeightText: document.getElementById("bboxHeightText"),
    labelsEditor: document.getElementById("labelsEditor"),
    existingLabelPicker: document.getElementById("existingLabelPicker"),
    canvasCategoryChoices: document.getElementById("canvasCategoryChoices"),
    bboxGrid: document.getElementById("bboxGrid"),
    addKeypointBtn: document.getElementById("addKeypointBtn"),
    keypointList: document.getElementById("keypointList"),
    applyObjectBtn: document.getElementById("applyObjectBtn")
  };

  const colors = ["#4ade80", "#38bdf8", "#facc15", "#fb7185", "#a78bfa", "#2dd4bf"];
  const pointNames = ["x1", "y1", "x2", "y2", "x3", "y3", "x4", "y4"];
  const overlayContext = els.overlayCanvas.getContext("2d");

  function colorWithAlpha(color, alpha) {
    const match = /^#([0-9a-f]{6})$/i.exec(String(color || ""));
    if (!match) {
      const hsl = /^hsl\(([^)]+)\)$/i.exec(String(color || ""));
      return hsl ? "hsla(" + hsl[1] + ", " + alpha + ")" : color;
    }
    const value = match[1];
    const red = Number.parseInt(value.slice(0, 2), 16);
    const green = Number.parseInt(value.slice(2, 4), 16);
    const blue = Number.parseInt(value.slice(4, 6), 16);
    return "rgba(" + red + "," + green + "," + blue + "," + alpha + ")";
  }

  function getObjectColor(obj, objectIndex) {
    const rawLabel = obj && Array.isArray(obj.labels) ? obj.labels[0] : "";
    const label = String(rawLabel === undefined || rawLabel === null ? "" : rawLabel).trim().toLocaleLowerCase("zh-CN");
    const labelIndex = label
      ? state.labelOptions.findIndex(function findLabel(option) {
        return String(option).trim().toLocaleLowerCase("zh-CN") === label;
      })
      : -1;
    const index = labelIndex >= 0 ? labelIndex : Math.max(0, Number(objectIndex) || 0);
    if (index < colors.length) return colors[index];
    return "hsl(" + ((index * 137.508) % 360).toFixed(1) + ", 78%, 58%)";
  }

  function getBoxFillOpacity(active) {
    return Math.min(1, Math.max(0, Number(state.boxFillOpacity) / 100));
  }

  const state = {
    data: null,
    imageNames: [],
    filteredImageNames: [],
    appliedFilters: {
      image: "",
      imageMode: "contains",
      label: "",
      labelExact: [],
      widthMin: "",
      widthMax: "",
      heightMin: "",
      heightMax: "",
      boxCountMin: "",
      boxCountMax: ""
    },
    labelOptions: [],
    labelSelections: [],
    imageMeta: new Map(),
    knownImageSizes: new Map(),
    currentImage: "",
    currentImageIndex: -1,
    selectedObjectIndex: -1,
    allObjectsSelected: false,
    zoom: 1,
    panX: 0,
    panY: 0,
    drag: null,
    pan: null,
    pendingKeypointPlacement: null,
    editMode: false,
    showBoxes: true,
    showBoxLabels: true,
    showObjectAttrs: true,
    showAllOverlayObjects: false,
    showContainedBoxes: false,
    showBoxFill: true,
    boxFillOpacity: 10,
    showKeypoints: true,
    showKeypointLabels: true,
    boxStrokeWidth: 2,
    labelFontSize: 12,
    imageBrightness: 100,
    imageContrast: 100,
    imageSaturation: 100,
    imageGrayscale: 0,
    imageSharpness: 0,
    viewFrame: 0,
    overlayFrame: 0,
    imageListScrollFrame: 0,
    suppressNextClick: false,
    workerJobId: 0,
    sizeScanJobId: 0,
    sizeScanActive: false,
    sizeScanCompleted: 0,
    sizeScanTotal: 0,
    selectedImages: new Set(),
    undoHistory: createUndoHistory(50),
    hoverTarget: { kind: "none", index: -1 },
    hoverPulse: 0,
    hoverAnimationFrame: 0,
    batchPreview: false,
    batchColumns: 3,
    batchRows: 3,
    batchScrollTop: 0,
    labelZoom: false,
    labelZoomSize: 1024
  };

  let filterJobId = 0, filtering = false;
  const labelCounts = new Map();
  const preloadImages = new Map();
  let imageWorker = null;
  let loadingFileName = null;
  let openedBatchImage = "";
  let copiedObject = null;
  let draftTimer = null, restoringDraft = true, draftRevision = 0;
  let changedDuringRestore = false, applyingDraft = false;
  let draftDataRevision = 0, savedDraftDataRevision = -1, savedDraftData;
  let initializingViewer = true;
  const draftSessionKey = "viz-app.viewer-session";
  const isReload = performance.getEntriesByType("navigation")[0]?.type === "reload";
  let draftKey;
  try {
    draftKey = isReload ? sessionStorage.getItem(draftSessionKey) : null;
    if (!draftKey) draftKey = "viewer-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random());
    sessionStorage.setItem(draftSessionKey, draftKey);
  } catch (_) { draftKey = "viewer-" + Date.now() + "-" + Math.random(); }
  const draftSettings = ["showBoxes", "showBoxLabels", "showObjectAttrs", "showAllOverlayObjects", "showContainedBoxes", "showBoxFill", "boxFillOpacity", "showKeypoints", "showKeypointLabels", "boxStrokeWidth", "labelFontSize", "imageBrightness", "imageContrast", "imageSaturation", "imageGrayscale", "imageSharpness", "labelZoomSize", "batchColumns", "batchRows"];
  const draftDatabase = new Promise((resolve, reject) => {
    const request = indexedDB.open("viz-app-drafts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("本地存储被其他页面占用"));
  });
  // Attach a rejection handler immediately, including environments that disable browser storage.
  draftDatabase.catch(() => {});
  async function saveDraftNow() {
    window.clearTimeout(draftTimer);
    draftTimer = null;
    if (restoringDraft) return;
    const revision = ++draftRevision;
    try {
      const snapshot = {
        separateData: true, prefix: els.prefixInput.value,
        fileName: els.jsonFileNameText.textContent,
        currentImage: state.currentImage, objectIndex: state.selectedObjectIndex,
        attributes: window.AttributeUI.draft(),
        settings: Object.fromEntries(draftSettings.map(key => [key, state[key]])),
        filters: { ...state.appliedFilters, labelExact: state.appliedFilters.labelExact.slice() }
      };
      const data = state.data;
      const dataRevision = draftDataRevision;
      const database = await draftDatabase;
      if (revision !== draftRevision) return;
      const writeData = data !== savedDraftData || dataRevision !== savedDraftDataRevision;
      await new Promise((resolve, reject) => {
        const transaction = database.transaction("drafts", "readwrite");
        const store = transaction.objectStore("drafts");
        // Keep large annotations separate so navigation and searches only save small UI state.
        if (writeData) store.put(data, draftKey + ":data");
        store.put(snapshot, draftKey);
        transaction.oncomplete = resolve;
        transaction.onabort = transaction.onerror = () => reject(transaction.error || new Error("本地保存失败"));
      });
      if (writeData) {
        savedDraftData = data;
        savedDraftDataRevision = dataRevision;
      }
      if (revision === draftRevision) window.AttributeUI.draftStatus("已自动保存到本机，刷新后可恢复", false);
    } catch (error) {
      window.AttributeUI.draftStatus("本地自动保存失败，请导出 JSON 保存修改：" + error.message, true);
    }
  }
  function scheduleDraftSave() {
    if (initializingViewer) return;
    if (restoringDraft) {
      if (!applyingDraft) changedDuringRestore = true;
      return;
    }
    draftRevision += 1;
    window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(saveDraftNow, 200);
    window.AttributeUI.draftStatus("正在自动保存…", false);
  }
  async function restoreDraft() {
    try {
      if (!isReload) return;
      const database = await draftDatabase;
      const saved = await new Promise((resolve, reject) => {
        const store = database.transaction("drafts").objectStore("drafts");
        const request = store.get(draftKey);
        const dataRequest = store.get(draftKey + ":data");
        dataRequest.onerror = () => reject(dataRequest.error);
        dataRequest.onsuccess = () => {
          const snapshot = request.result;
          if (snapshot && snapshot.separateData) snapshot.data = dataRequest.result;
          resolve(snapshot);
        };
        request.onerror = () => reject(request.error);
      });
      // A newly imported file takes precedence over an asynchronous restore.
      if (!saved || state.data || changedDuringRestore) return;
      const result = saved.data ? validateData(saved.data) : null;
      applyingDraft = true;
      for (const key of draftSettings) {
        if (saved.settings && typeof saved.settings[key] === typeof state[key]) state[key] = saved.settings[key];
      }
      state.batchColumns = normalizeBatchGridSize(state.batchColumns);
      state.batchRows = normalizeBatchGridSize(state.batchRows);
      els.batchColumnsInput.value = String(state.batchColumns);
      els.batchRowsInput.value = String(state.batchRows);
      window.AttributeUI.restoreDraft(saved.attributes);
      els.prefixInput.value = saved.prefix || "";
      els.jsonFileNameText.textContent = saved.fileName || "";
      if (result) {
        applyLoadedPayload({ data: saved.data, ...result });
        if (state.imageNames.includes(saved.currentImage)) selectImage(saved.currentImage);
        selectObject(saved.objectIndex);
        if (saved.filters) {
          state.appliedFilters = { ...state.appliedFilters, ...saved.filters, labelExact: Array.isArray(saved.filters.labelExact) ? saved.filters.labelExact : [] };
          state.labelSelections = state.appliedFilters.labelExact.slice();
          els.imageFilter.value = saved.filters.image || "";
          els.imageMatchMode.value = saved.filters.imageMode === "exact" ? "exact" : "contains";
          els.labelFilter.value = saved.filters.label || "";
          ["widthMin", "widthMax", "heightMin", "heightMax", "boxCountMin", "boxCountMax"].forEach(key => { els[key + "Filter"].value = saved.filters[key] ?? ""; });
          state.filteredImageNames = getVisibleImageNames();
          renderImageControls();
          refreshLabelOptions();
        }
      }
      savedDraftData = state.data;
      savedDraftDataRevision = saved.separateData ? draftDataRevision : -1;
      renderAll();
      applyImageAdjustments();
      window.AttributeUI.draftStatus("已恢复本机保存的工作内容。", false);
    } catch (error) {
      window.AttributeUI.draftStatus("无法恢复本地工作内容：" + error.message, true);
    } finally {
      applyingDraft = false;
      restoringDraft = false;
      if (changedDuringRestore) scheduleDraftSave();
    }
  }
  window.addEventListener("pagehide", saveDraftNow);
  document.addEventListener("change", scheduleDraftSave);
  document.addEventListener("input", scheduleDraftSave);
  document.addEventListener("click", event => {
    if (event.target.closest("button")) scheduleDraftSave();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && draftTimer !== null) saveDraftNow(); });
  els.prefixInput.addEventListener("change", scheduleDraftSave);
  document.getElementById("clearWorkspaceBtn").addEventListener("click", async event => {
    if (!window.confirm("清空当前标注 JSON、属性配置和本机自动保存的工作内容？未导出的修改将丢失，请先导出需要保留的 JSON。")) return;
    const button = event.currentTarget;
    button.disabled = true;
    window.clearTimeout(draftTimer);
    draftTimer = null;
    draftRevision += 1;
    restoringDraft = true;
    try {
      const database = await draftDatabase;
      await new Promise((resolve, reject) => {
        const transaction = database.transaction("drafts", "readwrite");
        transaction.objectStore("drafts").delete(draftKey);
        transaction.objectStore("drafts").delete(draftKey + ":data");
        transaction.oncomplete = resolve;
        transaction.onabort = transaction.onerror = () => reject(transaction.error || new Error("清空失败"));
      });
      const url = new URL(window.location.href);
      url.hash = "";
      window.history.replaceState(null, "", url.href);
      window.location.reload();
    } catch (error) {
      restoringDraft = false;
      button.disabled = false;
      setStatus("清空本地保存失败：" + error.message, 0);
    }
  });

  function cloneData(data) {
    return data === null || data === undefined ? data : JSON.parse(JSON.stringify(data));
  }

  function recordUndoSnapshot() {
    window.yoloExporter?.markChanged();
    if (!state.data) return;
    draftDataRevision += 1;
    state.undoHistory.push({
      image: state.currentImage,
      entry: cloneData(state.data[state.currentImage]),
      objectIndex: state.selectedObjectIndex,
      allObjectsSelected: state.allObjectsSelected
    });
    scheduleDraftSave();
  }

  function clearUndoHistory() {
    state.undoHistory.clear();
  }

  function sameHoverTarget(left, right) {
    return left.kind === right.kind && left.index === right.index;
  }

  function stopHoverAnimation() {
    if (state.hoverAnimationFrame) {
      window.cancelAnimationFrame(state.hoverAnimationFrame);
      state.hoverAnimationFrame = 0;
    }
    state.hoverPulse = 0;
  }

  function animateHoverEffect(timestamp) {
    state.hoverAnimationFrame = 0;
    if ((state.hoverTarget.kind === "none" && !currentObject()) || state.drag || state.pan || state.batchPreview) {
      state.hoverPulse = 0;
      return;
    }
    state.hoverPulse = 0.5 + 0.5 * Math.sin(timestamp / 650);
    renderOverlayNow();
    state.hoverAnimationFrame = window.requestAnimationFrame(animateHoverEffect);
  }

  function setHoverTarget(target) {
    if (sameHoverTarget(state.hoverTarget, target)) return;
    state.hoverTarget = target;
    stopHoverAnimation();
    if (target.kind !== "none" && !state.drag && !state.pan && !state.batchPreview) {
      state.hoverAnimationFrame = window.requestAnimationFrame(animateHoverEffect);
    }
    renderOverlay();
  }

  function undoLastChange() {
    if (!state.editMode && !window.AttributeUI.enabled()) return false;
    const previous = state.undoHistory.pop();
    if (!previous) {
      setStatus("没有可撤销的操作", 0);
      return false;
    }
    state.data[previous.image] = previous.entry;
    refreshImageMeta(previous.image);
    selectImage(previous.image, { scrollList: true });
    state.selectedObjectIndex = previous.objectIndex;
    window.yoloExporter?.markChanged();
    draftDataRevision += 1;
    scheduleDraftSave();
    state.pendingKeypointPlacement = null;
    const objects = currentObjects();
    state.allObjectsSelected = !!previous.allObjectsSelected && objects.length > 0;
    state.selectedObjectIndex = objects.length && !state.allObjectsSelected
      ? Math.max(0, Math.min(state.selectedObjectIndex, objects.length - 1))
      : -1;
    refreshImageMeta(state.currentImage);
    refreshLabelOptions();
    renderImageControls();
    renderAll();
    setStatus("已撤销上一步操作", 100);
    return true;
  }

  function isMissingKeypoint(point) {
    return point === null || (Array.isArray(point) && point.length === 1 && point[0] === "null");
  }

  function validateObjectKeypoints(imageName, obj, objectIndex) {
    if (obj.keypoints === undefined || obj.keypoints === null) return;
    if (typeof obj.keypoints !== "object" || Array.isArray(obj.keypoints)) {
      throw new Error(imageName + " 的 object " + (objectIndex + 1) + " keypoints 必须是对象");
    }
    if (!Array.isArray(obj.keypoints.points)) {
      throw new Error(imageName + " 的 object " + (objectIndex + 1) + " keypoints.points 必须是坐标数组");
    }
    obj.keypoints.points.forEach(function eachKeypoint(point, pointIndex) {
      // Some annotations reserve a keypoint slot with null or ["null"].
      // Both forms mean the point is absent and are skipped by overlay rendering.
      if (isMissingKeypoint(point)) return;
      if (!Array.isArray(point) || point.length < 2) {
        throw new Error(imageName + " 的 object " + (objectIndex + 1) + " keypoint " + (pointIndex + 1) + " 必须是 [x, y]");
      }
      if (typeof point[0] !== "number" || !Number.isFinite(point[0]) || typeof point[1] !== "number" || !Number.isFinite(point[1])) {
        throw new Error(imageName + " 的 object " + (objectIndex + 1) + " keypoint " + (pointIndex + 1) + " 坐标不是有效数字");
      }
    });
    if (obj.keypoints.names !== undefined && obj.keypoints.names !== null && !Array.isArray(obj.keypoints.names)) {
      throw new Error(imageName + " 的 object " + (objectIndex + 1) + " keypoints.names 必须是数组");
    }
  }

  function validateData(data) {
    if (!data || Array.isArray(data) || typeof data !== "object") {
      throw new Error("JSON 根节点必须是图片名到标注内容的对象");
    }

    const imageNames = Object.keys(data);
    let objectTotal = 0;
    const meta = {};

    imageNames.forEach(function eachImage(name) {
      const entry = data[name];
      const objects = entry && entry.det && entry.det.objects;
      if (!Array.isArray(objects)) {
        throw new Error(name + " 缺少 det.objects 数组");
      }
      objects.forEach(function eachObject(obj, index) {
        if (!Array.isArray(obj.bbox) || obj.bbox.length !== 8) {
          throw new Error(name + " 的 object " + (index + 1) + " bbox 必须是 8 个数字");
        }
        obj.bbox.forEach(function eachCoord(value, coordIndex) {
          if (typeof value !== "number" || !Number.isFinite(value)) {
            throw new Error(name + " 的 object " + (index + 1) + " bbox[" + coordIndex + "] 不是有效数字");
          }
        });
        if (!Array.isArray(obj.labels)) {
          obj.labels = [];
        }
        if (!Object.prototype.hasOwnProperty.call(obj, "attrs")) {
          obj.attrs = {};
        }
        validateObjectKeypoints(name, obj, index);
      });
      objectTotal += objects.length;
      meta[name] = buildImageMetaFromObjects(name, objects);
    });

    return {
      imageNames,
      objectTotal,
      meta,
      labels: collectDataLabels(data)
    };
  }

  function buildImageMetaFromObjects(name, objects) {
    const labels = collectImageLabels(objects);
    return {
      nameLower: name.toLowerCase(),
      labelText: Array.from(labels, function lower(label) {
        return label.toLowerCase();
      }).join("\n"),
      labels: Array.from(labels),
      objectCount: objects.length
    };
  }

  function createVirtualList(container, itemHeight, buttonDatasetKey, getLabel) {
    const spacer = document.createElement("div");
    spacer.className = "virtual-spacer";
    const viewport = document.createElement("div");
    viewport.className = "virtual-viewport";
    spacer.appendChild(viewport);
    container.replaceChildren(spacer);

    const view = {
      container,
      spacer,
      viewport,
      itemHeight,
      buttonDatasetKey,
      getLabel,
      items: [],
      selectedIndex: -1,
      renderToken: 0
    };

    function render() {
      const token = ++view.renderToken;
      const height = view.items.length * view.itemHeight;
      view.spacer.style.height = height + "px";

      const scrollTop = container.scrollTop;
      const viewportHeight = container.clientHeight || 0;
      const start = Math.max(0, Math.floor(scrollTop / view.itemHeight) - 8);
      const visibleCount = Math.ceil(viewportHeight / view.itemHeight) + 16;
      const end = Math.min(view.items.length, start + visibleCount);

      const fragment = document.createDocumentFragment();
      for (let i = start; i < end; i += 1) {
        const row = document.createElement("div");
        row.className = "virtual-row";
        row.style.top = i * view.itemHeight + "px";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "image-check";
        checkbox.checked = state.selectedImages.has(view.items[i]);
        checkbox.dataset.imageIndex = String(i);
        checkbox.title = "勾选导出图片";
        const button = document.createElement("button");
        button.type = "button";
        button.dataset[view.buttonDatasetKey] = String(i);
        button.textContent = view.getLabel(view.items[i], i);
        button.title = container === els.imageList ? String(view.items[i]) : button.textContent;
        if (i === view.selectedIndex || (container === els.objectList && state.allObjectsSelected)) {
          button.classList.add("active");
        }
        row.appendChild(checkbox);
        row.appendChild(button);
        fragment.appendChild(row);
      }

      if (token === view.renderToken) {
        view.viewport.replaceChildren(fragment);
      }
    }

    container.addEventListener("scroll", render);
    new ResizeObserver(render).observe(container);

    return {
      setItems(items, selectedIndex) {
        view.items = items || [];
        view.selectedIndex = typeof selectedIndex === "number" ? selectedIndex : -1;
        render();
      },
      rerender(selectedIndex) {
        view.selectedIndex = typeof selectedIndex === "number" ? selectedIndex : view.selectedIndex;
        render();
      },
      scrollIntoView(index) {
        if (index < 0 || index >= view.items.length) return;
        const top = index * view.itemHeight;
        const bottom = top + view.itemHeight;
        if (top < container.scrollTop) {
          container.scrollTop = top;
        } else if (bottom > container.scrollTop + container.clientHeight) {
          container.scrollTop = bottom - container.clientHeight;
        }
      },
      getItems() {
        return view.items;
      }
    };
  }

  const imageListView = createVirtualList(els.imageList, 27, "imageIndex", function getImageLabel(item) {
    // 只缩短显示文字，完整路径仍作为加载、筛选及导出的图片标识。
    return String(item).replace(/\\/g, "/").split("/").pop();
  });

  const objectListView = createVirtualList(els.objectList, 19, "objectIndex", function getObjectLabel(item, index) {
    return (index + 1) + ". " + item;
  });

  function setProgress(percent) {
    els.progressBar.style.width = Math.max(0, Math.min(100, percent)) + "%";
  }

  function setStatus(text, percent) {
    els.statusText.textContent = text;
    els.statusText.hidden = !text;
    if (typeof percent === "number") {
      setProgress(percent);
    }
  }

  function imageUrl(name) {
    return imageUrlForPrefix(els.prefixInput.value, name);
  }

  function imageUrlForPrefix(prefix, name) {
    if (window.vizLocalFiles) {
      try {
        const localPath = window.YoloExportCore.absoluteImagePath(name);
        if (window.vizLocalFiles !== "win32" || !/^\/(?!\/)/.test(localPath)) {
          return "/api/viz-local/image?path=" + encodeURIComponent(localPath);
        }
      } catch (_) {
        // Relative paths and remote URLs use the normal viewer resolution.
      }
    }
    return buildImageUrl(prefix, name);
  }

  function getObjects(name) {
    if (!state.data || !state.data[name] || !state.data[name].det) return [];
    return state.data[name].det.objects || [];
  }

  function currentObjects() {
    return getObjects(state.currentImage);
  }

  function visibleOverlayObjects() {
    const objects = currentObjects();
    return objects.filter(function filterObject(obj) {
      const labels = Array.isArray(obj.labels) ? obj.labels : [];
      return matchesLabelFilter(labels, state.appliedFilters.labelExact, state.appliedFilters.label);
    });
  }

  function currentObject() {
    return currentObjects()[state.selectedObjectIndex] || null;
  }

  function parseFilterNumber(input) {
    if (!input) return null;
    const text = String(input.value || "").trim();
    if (!text) return null;
    const value = Number(text);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }

  function hasSizeFilters() {
    return (
      parseFilterNumber(els.widthMinFilter) !== null
      || parseFilterNumber(els.widthMaxFilter) !== null
      || parseFilterNumber(els.heightMinFilter) !== null
      || parseFilterNumber(els.heightMaxFilter) !== null
    );
  }

  function collectImageLabels(objects) {
    const labels = new Set();
    objects.forEach(function eachObject(obj) {
      const items = Array.isArray(obj.labels) ? obj.labels : [];
      items.forEach(function eachLabel(label) {
        const text = String(label || "").trim();
        if (text) labels.add(text);
      });
    });
    return labels;
  }

  function buildImageMeta(name) {
    const objects = getObjects(name);
    return buildImageMetaFromObjects(name, objects);
  }

  function refreshImageMeta(name) {
    if (!name) return;
    const previous = state.imageMeta.get(name);
    const next = buildImageMeta(name);
    for (const label of previous?.labels || []) updateLabelCount(label, -1);
    for (const label of next.labels) updateLabelCount(label, 1);
    state.imageMeta.set(name, next);
  }

  function labelOptionText(value) {
    return value === NEGATIVE_LABEL_FILTER ? "负样本（无 labels）" : value;
  }

  function labelValueKey(value) {
    return String(value).toLocaleLowerCase("zh-CN");
  }

  function isLabelSelected(value) {
    const valueKey = labelValueKey(value);
    return state.labelSelections.some(function matchesSelection(item) {
      return labelValueKey(item) === valueKey;
    });
  }

  function toggleLabelSelection(value) {
    const valueKey = labelValueKey(value);
    const selectedIndex = state.labelSelections.findIndex(function findSelected(item) {
      return labelValueKey(item) === valueKey;
    });
    if (selectedIndex >= 0) state.labelSelections.splice(selectedIndex, 1);
    else state.labelSelections.push(value);
  }

  function createLabelOption(value) {
    const selected = isLabelSelected(value);
    const option = document.createElement("button");
    option.type = "button";
    option.className = "label-multiselect-option" + (selected ? " is-selected" : "");
    option.dataset.labelValue = value;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(selected));

    const check = document.createElement("span");
    check.className = "label-multiselect-check";
    check.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.className = "label-multiselect-option-text";
    text.textContent = labelOptionText(value);
    option.append(check, text);
    return option;
  }

  function positionLabelMenu(menu, anchor, opening) {
    const edge = document.querySelector(".sidebar").getBoundingClientRect().right;
    const width = Math.min(320, Math.max(0, window.innerWidth - edge - 4));
    // Preserve the initial top while selected chips change the sidebar's layout.
    if (opening || !menu.style.top) menu.style.top = Math.max(4, Math.min(anchor.getBoundingClientRect().top, window.innerHeight - 80)) + "px";
    menu.style.left = Math.min(edge, Math.max(0, window.innerWidth - width)) + "px";
    menu.style.width = width + "px";
  }
  window.addEventListener("resize", () => {
    if (!els.labelSelectMenu.hidden) positionLabelMenu(els.labelSelectMenu, els.labelSelectButton, false);
    if (!els.labelFilterMenu.hidden) positionLabelMenu(els.labelFilterMenu, els.labelFilterField || els.labelFilter, false);
  });

  function setLabelFilterMenuOpen(open) {
    const nextOpen = !!open && !!state.data;
    els.labelFilter.setAttribute("aria-expanded", String(nextOpen));
    if (nextOpen) positionLabelMenu(els.labelFilterMenu, els.labelFilter, els.labelFilterMenu.hidden);
    els.labelFilterMenu.hidden = !nextOpen;
  }

  function renderLabelFilterSelections() {
    const fragment = document.createDocumentFragment();
    state.labelSelections.forEach(function addSelection(value) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "label-filter-chip";
      chip.dataset.labelValue = value;
      chip.title = "取消选择 " + labelOptionText(value);
      chip.setAttribute("aria-label", chip.title);

      const text = document.createElement("span");
      text.className = "label-filter-chip-text";
      text.textContent = labelOptionText(value);
      chip.append(text);
      fragment.appendChild(chip);
    });
    els.labelFilterSelections.replaceChildren(fragment);
  }

  function renderLabelFilterSuggestions() {
    const allOptions = [NEGATIVE_LABEL_FILTER].concat(state.labelOptions);
    const matches = filterLabelOptions(allOptions, els.labelFilter.value);
    const orderedMatches = orderLabelOptions(matches, state.labelSelections);
    const fragment = document.createDocumentFragment();
    orderedMatches.forEach(function addSuggestion(value) {
      fragment.appendChild(createLabelOption(value));
    });
    if (!orderedMatches.length) {
      const empty = document.createElement("div");
      empty.className = "label-filter-empty";
      empty.textContent = "无匹配 labels";
      fragment.appendChild(empty);
    }
    els.labelFilterMenu.replaceChildren(fragment);
  }

  function setLabelSelectOpen(open) {
    const wasOpen = !els.labelSelectMenu.hidden;
    const nextOpen = !!open && !els.labelSelectButton.disabled;
    els.labelSelect.classList.toggle("is-open", nextOpen);
    els.labelSelectButton.setAttribute("aria-expanded", String(nextOpen));
    if (nextOpen) positionLabelMenu(els.labelSelectMenu, els.labelSelectButton, !wasOpen);
    els.labelSelectMenu.hidden = !nextOpen;
    if (nextOpen && !wasOpen) els.labelSelectMenu.scrollTop = 0;
  }

  function renderLabelOptions(labels) {
    const items = Array.isArray(labels) ? labels : [];
    if (items.length !== state.labelOptions.length || items.some((label, index) => label !== state.labelOptions[index])) {
      const picker = els.existingLabelPicker;
      picker.options.length = 1;
      for (const label of items) picker.add(new Option(label, label));
    }
    els.existingLabelPicker.disabled = els.labelsEditor.disabled || !items.length;
    const originalOptions = [NEGATIVE_LABEL_FILTER].concat(items);
    const availableKeys = new Set(originalOptions.map(labelValueKey));
    state.labelOptions = items.slice();
    state.labelSelections = state.labelSelections.filter(function keepAvailable(value) {
      return availableKeys.has(labelValueKey(value));
    });

    const fragment = document.createDocumentFragment();
    const clearOption = document.createElement("button");
    clearOption.type = "button";
    clearOption.className = "label-multiselect-option label-multiselect-clear";
    clearOption.dataset.action = "clear-labels";
    clearOption.textContent = "全部 labels";
    fragment.appendChild(clearOption);

    originalOptions.forEach(function addLabelOption(value) {
      fragment.appendChild(createLabelOption(value));
    });
    const scrollTop = els.labelSelectMenu.scrollTop;
    const focusedValue = els.labelSelectMenu.contains(document.activeElement) ? document.activeElement.dataset.labelValue : null;
    els.labelSelectMenu.replaceChildren(fragment);
    if (focusedValue !== null) {
      Array.from(els.labelSelectMenu.children).find(option => option.dataset.labelValue === focusedValue)?.focus({ preventScroll: true });
    }
    els.labelSelectMenu.scrollTop = scrollTop;

    const disabled = !state.data;
    els.labelSelectButton.disabled = disabled;
    els.labelSelect.classList.toggle("is-disabled", disabled);
    if (disabled) setLabelSelectOpen(false);
    if (!state.labelSelections.length) {
      els.labelSelectText.textContent = "全部 labels";
      els.labelSelectButton.title = "";
    } else {
      const selectedText = state.labelSelections.map(labelOptionText).join("、");
      els.labelSelectText.textContent = state.labelSelections.length === 1
        ? selectedText
        : "已选 " + state.labelSelections.length + " 个 labels";
      els.labelSelectButton.title = selectedText;
    }
    renderLabelFilterSelections();
    renderLabelFilterSuggestions();
  }

  function updateLabelCount(label, delta) {
    const count = (labelCounts.get(label) || 0) + delta;
    if (count > 0) labelCounts.set(label, count);
    else labelCounts.delete(label);
  }

  function refreshLabelOptions() {
    const unique = new Map();
    for (const label of labelCounts.keys()) {
      const key = labelValueKey(label);
      if (!unique.has(key)) unique.set(key, label);
    }
    const labels = Array.from(unique.values()).sort((a, b) => a.localeCompare(b, "zh-CN", { numeric: true }));
    if (labels.length === state.labelOptions.length && labels.every((label, index) => label === state.labelOptions[index])) return;
    renderLabelOptions(labels);
  }

  function setKnownImageSize(name, width, height) {
    if (!name || !width || !height) return false;
    const prev = state.knownImageSizes.get(name);
    if (prev && prev.width === width && prev.height === height) return false;
    state.knownImageSizes.set(name, { width, height });
    return true;
  }

  function formatSliderValue(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }

  function formatBboxSize(bbox) {
    const xs = [bbox[0], bbox[2], bbox[4], bbox[6]];
    const ys = [bbox[1], bbox[3], bbox[5], bbox[7]];
    const width = Math.round(Math.max.apply(null, xs) - Math.min.apply(null, xs));
    const height = Math.round(Math.max.apply(null, ys) - Math.min.apply(null, ys));
    return width + " x " + height;
  }

  function renderBboxDimensions(obj) {
    els.bboxSizeText.textContent = obj ? formatBboxSize(obj.bbox) : "未选中";
    if (!obj) {
      els.bboxWidthText.textContent = els.bboxHeightText.textContent = "—";
      return;
    }
    const xs = obj.bbox.filter((_, index) => index % 2 === 0);
    const ys = obj.bbox.filter((_, index) => index % 2 === 1);
    els.bboxWidthText.textContent = Math.round((Math.max(...xs) - Math.min(...xs)) * 100) / 100 + " px";
    els.bboxHeightText.textContent = Math.round((Math.max(...ys) - Math.min(...ys)) * 100) / 100 + " px";
  }

  function bboxToPoints(bbox) {
    return [
      [bbox[0], bbox[1]],
      [bbox[2], bbox[3]],
      [bbox[4], bbox[5]],
      [bbox[6], bbox[7]]
    ];
  }

  function getObjectBoxType(obj) {
    return (obj && obj.attrs && obj.attrs.box_type === "rectangle")
      || !!(obj && isAxisAlignedRectangle(obj.bbox))
      ? "rectangle"
      : "quadrilateral";
  }

  function translateBbox(bbox, dx, dy) {
    return bbox.map(function translateCoordinate(value, index) {
      return Math.round(value + (index % 2 === 0 ? dx : dy));
    });
  }

  function getObjectKeypointPoints(obj) {
    if (!obj || !obj.keypoints || !Array.isArray(obj.keypoints.points)) return [];
    return obj.keypoints.points.reduce(function collectKeypoints(result, point, index) {
      if (!isMissingKeypoint(point)) {
        result.push({ point: point, index: index });
      }
      return result;
    }, []);
  }

  function getObjectKeypointName(obj, index) {
    if (!obj || !obj.keypoints || !Array.isArray(obj.keypoints.names)) return undefined;
    return obj.keypoints.names[index];
  }

  function getDefaultKeypointName(index) {
    return "p" + (index + 1);
  }

  function ensureObjectKeypoints(obj) {
    if (!obj.keypoints || typeof obj.keypoints !== "object" || Array.isArray(obj.keypoints)) {
      obj.keypoints = { names: [], format: "xy", points: [] };
    }
    if (!Array.isArray(obj.keypoints.points)) obj.keypoints.points = [];
    if (!Array.isArray(obj.keypoints.names)) obj.keypoints.names = [];
    return obj.keypoints;
  }

  function getKeypointEditorName(obj, index) {
    const name = getObjectKeypointName(obj, index);
    return name === undefined || name === null || name === "" ? getDefaultKeypointName(index) : String(name);
  }

  function clampZoom(value) {
    return Math.max(0.1, Math.min(4, value));
  }

  function createImageFilter() {
    const filters = state.appliedFilters;
    const nameFilter = filters.image.trim().toLowerCase().replace(/\\/g, "/");
    const matchLabels = createLabelMatcher(filters.labelExact, filters.label);
    const widthMin = filters.widthMin === "" ? null : Number(filters.widthMin);
    const widthMax = filters.widthMax === "" ? null : Number(filters.widthMax);
    const heightMin = filters.heightMin === "" ? null : Number(filters.heightMin);
    const heightMax = filters.heightMax === "" ? null : Number(filters.heightMax);
    const boxCountMin = filters.boxCountMin === "" ? null : Number(filters.boxCountMin);
    const boxCountMax = filters.boxCountMax === "" ? null : Number(filters.boxCountMax);

    return function filterImage(name) {
      const meta = state.imageMeta.get(name);
      if (nameFilter) {
        if (!meta) return false;
        const path = meta.nameLower.replace(/\\/g, "/");
        if (filters.imageMode === "exact") {
          if (path !== nameFilter && path.slice(path.lastIndexOf("/") + 1) !== nameFilter) return false;
        } else if (!path.includes(nameFilter)) return false;
      }
      if (!meta || !matchLabels(meta.labels)) return false;
      if (boxCountMin !== null && meta.objectCount < boxCountMin) return false;
      if (boxCountMax !== null && meta.objectCount > boxCountMax) return false;
      if (widthMin !== null || widthMax !== null || heightMin !== null || heightMax !== null) {
        const size = state.knownImageSizes.get(name);
        if (!size) return false;
        if (widthMin !== null && size.width < widthMin) return false;
        if (widthMax !== null && size.width > widthMax) return false;
        if (heightMin !== null && size.height < heightMin) return false;
        if (heightMax !== null && size.height > heightMax) return false;
      }
      return true;
    };
  }

  function getVisibleImageNames() {
    return state.imageNames.filter(createImageFilter());
  }

  function cancelFiltering() {
    filterJobId += 1;
    filtering = false;
    els.applyFiltersBtn.disabled = false;
    els.applyFiltersBtn.textContent = "确定";
    els.imageList.setAttribute("aria-busy", "false");
  }

  function updateFilterFeedback() {
    const filters = state.appliedFilters;
    const parts = [];
    if (filters.image.trim()) parts.push("图片名" + (filters.imageMode === "exact" ? "精确" : "包含") + "：" + filters.image.trim());
    if (filters.labelExact.length) parts.push("labels：" + filters.labelExact.map(labelOptionText).join("、"));
    else if (filters.label.trim()) parts.push("labels 包含：" + filters.label.trim());
    if ([filters.widthMin, filters.widthMax, filters.heightMin, filters.heightMax].some(value => String(value).trim() !== "")) parts.push("宽高筛选（仅已知尺寸）");
    if (filters.boxCountMin !== "") parts.push("框数 ≥ " + filters.boxCountMin);
    if (filters.boxCountMax !== "") parts.push("框数 ≤ " + filters.boxCountMax);
    const output = document.getElementById("filterStatus");
    output.textContent = (parts.length ? "筛选已生效：" : "全部图片：") + state.filteredImageNames.length + "/" + state.imageNames.length
      + (parts.length ? " · " + parts.join("；") : "");
  }

  function updateKnownSizeText() {
    const count = state.knownImageSizes.size + "/" + state.imageNames.length;
    els.knownSizeText.textContent = "尺寸已知 " + count;
    els.knownSizeText.title = "宽高筛选基于已知图像尺寸 " + count + "；可点击读取全部尺寸补全";
    const scanButton = document.getElementById("scanImageSizesBtn");
    scanButton.disabled = !state.imageNames.length;
    scanButton.textContent = state.sizeScanActive ? "停止读取" : "读取全部尺寸";
  }

  function cancelImageSizeScan() {
    state.sizeScanJobId += 1;
    state.sizeScanActive = false;
    state.sizeScanCompleted = 0;
    state.sizeScanTotal = 0;
  }

  function updateImageSizeScanStatus() {
    if (!state.sizeScanActive) return;
    const total = Math.max(1, state.sizeScanTotal);
    const percent = 70 + Math.round((state.sizeScanCompleted / total) * 29);
    setStatus("正在读取图片尺寸... " + state.sizeScanCompleted + "/" + state.sizeScanTotal, percent);
  }

  function loadImageSize(url) {
    return new Promise(function resolveImageSize(resolve) {
      const image = new Image();
      let settled = false;

      function finish(width, height, failed) {
        if (settled) return;
        settled = true;
        image.onload = null;
        image.onerror = null;
        resolve({
          width: width || 0,
          height: height || 0,
          failed: !!failed
        });
      }

      image.onload = function onload() {
        finish(image.naturalWidth || 0, image.naturalHeight || 0, false);
      };
      image.onerror = function onerror() {
        finish(0, 0, true);
      };
      image.src = url;
    });
  }

  async function startImageSizeScan() {
    const names = state.imageNames.filter(name => !state.knownImageSizes.has(name));
    let lastRefresh = 0;
    const jobId = state.sizeScanJobId + 1;
    const prefix = els.prefixInput.value;
    const concurrency = Math.min(6, names.length);
    let nextIndex = 0;

    state.sizeScanJobId = jobId;
    state.sizeScanActive = names.length > 0;
    state.sizeScanCompleted = 0;
    state.sizeScanTotal = names.length;
    updateKnownSizeText();

    if (!names.length) {
      setStatus("没有可读取尺寸的图片", 100);
      return;
    }

    updateImageSizeScanStatus();

    async function worker() {
      while (true) {
        const currentIndex = nextIndex;
        if (jobId !== state.sizeScanJobId || currentIndex >= names.length) return;
        nextIndex += 1;

        const name = names[currentIndex];
        const result = await loadImageSize(imageUrlForPrefix(prefix, name));
        if (jobId !== state.sizeScanJobId) return;

        if (!result.failed) {
          setKnownImageSize(name, result.width, result.height);
        }

        state.sizeScanCompleted += 1;
        if (performance.now() - lastRefresh >= 500 || state.sizeScanCompleted === state.sizeScanTotal) {
          lastRefresh = performance.now();
          updateKnownSizeText();
          if (hasSizeFilters()) renderImageControls();
          updateImageSizeScanStatus();
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, function createWorker() {
      return worker();
    }));

    if (jobId !== state.sizeScanJobId) return;

    state.sizeScanActive = false;
    window.yoloExporter?.refresh();
    renderImageControls();
    setStatus("已完成图片尺寸读取 " + state.knownImageSizes.size + "/" + state.imageNames.length, 100);
  }

  document.getElementById("scanImageSizesBtn").addEventListener("click", () => {
    if (state.sizeScanActive) {
      cancelImageSizeScan();
      updateKnownSizeText();
      renderImageControls();
      setStatus("已停止读取图片尺寸", 100);
    } else startImageSizeScan();
  });

  function clearFilters() {
    cancelFiltering();
    els.imageFilter.value = "";
    els.imageMatchMode.value = "contains";
    els.labelFilter.value = "";
    state.labelSelections = [];
    renderLabelOptions(state.labelOptions);
    setLabelFilterMenuOpen(false);
    setLabelSelectOpen(false);
    els.widthMinFilter.value = "";
    els.widthMaxFilter.value = "";
    els.heightMinFilter.value = "";
    els.heightMaxFilter.value = "";
    els.boxCountMinFilter.value = "";
    els.boxCountMaxFilter.value = "";
    state.appliedFilters = { image: "", imageMode: "contains", label: "", labelExact: [], widthMin: "", widthMax: "", heightMin: "", heightMax: "", boxCountMin: "", boxCountMax: "" };
    state.showContainedBoxes = false;
    state.batchScrollTop = 0;
    renderImageControls();
    renderBoxVisibilityToggle();
    refreshLabelZoom();
    renderAnnotationOverlays();
  }

  async function applyFilters() {
    if (!els.boxCountMinFilter.reportValidity() || !els.boxCountMaxFilter.reportValidity()) return;
    const boxCountMin = els.boxCountMinFilter.value;
    const boxCountMax = els.boxCountMaxFilter.value;
    if (boxCountMin !== "" && boxCountMax !== "" && Number(boxCountMin) > Number(boxCountMax)) {
      document.getElementById("filterStatus").textContent = "最少标注框数量不能大于最多标注框数量";
      return;
    }
    cancelFiltering();
    const jobId = filterJobId;
    setLabelFilterMenuOpen(false);
    setLabelSelectOpen(false);
    // Selected labels use OR matching; without selections, the typed text keeps fuzzy matching.
    state.appliedFilters = {
      image: els.imageFilter.value,
      imageMode: els.imageMatchMode.value,
      label: els.labelFilter.value,
      labelExact: state.labelSelections.slice(),
      widthMin: els.widthMinFilter.value,
      widthMax: els.widthMaxFilter.value,
      heightMin: els.heightMinFilter.value,
      heightMax: els.heightMaxFilter.value,
      boxCountMin,
      boxCountMax
    };
    state.batchScrollTop = 0;
    const names = state.imageNames;
    if (names.length > 10000) {
      filtering = true;
      els.applyFiltersBtn.disabled = true;
      els.applyFiltersBtn.textContent = "筛选中…";
      els.imageList.setAttribute("aria-busy", "true");
      const feedback = document.getElementById("filterStatus");
      feedback.textContent = "正在筛选：0/" + names.length;
      const matches = [], predicate = createImageFilter();
      const revision = draftDataRevision;
      // Yield between bounded batches so progress is painted and controls stay responsive.
      for (let start = 0; start < names.length; start += 8192) {
        await new Promise(resolve => window.setTimeout(resolve, 0));
        if (jobId !== filterJobId) return;
        const end = Math.min(start + 8192, names.length);
        for (let i = start; i < end; i += 1) if (predicate(names[i])) matches.push(names[i]);
        feedback.textContent = "正在筛选：" + end + "/" + names.length;
      }
      if (revision !== draftDataRevision) return applyFilters();
      cancelFiltering();
      renderImageControls(matches);
    } else {
      renderImageControls();
    }
    selectImage(firstFilteredImageName(state.filteredImageNames), { scrollList: true });
    renderBoxVisibilityToggle();
    refreshLabelZoom();
    renderAnnotationOverlays();
    setStatus("已刷新筛选结果: " + state.filteredImageNames.length + "/" + state.imageNames.length, 100);
    scheduleDraftSave();
  }

  function exportText() {
    if (!state.data) return "";
    return JSON.stringify(state.data, null, 2);
  }

  const jsonDropOverlay = document.getElementById("jsonDropOverlay");
  let fileDragDepth = 0;
  function resetFileDrag() {
    fileDragDepth = 0;
    jsonDropOverlay.hidden = true;
  }
  function isAnnotationFileDrag(event) {
    const input = event.target.closest?.('input[type="file"]');
    if (input && input !== els.jsonFileInput) return false;
    return Array.from(event.dataTransfer?.types || []).includes("Files");
  }
  document.addEventListener("dragenter", event => {
    if (!isAnnotationFileDrag(event)) return;
    event.preventDefault();
    fileDragDepth += 1;
    jsonDropOverlay.hidden = false;
  });
  document.addEventListener("dragover", event => {
    if (!isAnnotationFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  document.addEventListener("dragleave", event => {
    if (!isAnnotationFileDrag(event)) return;
    fileDragDepth = Math.max(0, fileDragDepth - 1);
    if (!fileDragDepth || !event.relatedTarget) resetFileDrag();
  });
  document.addEventListener("drop", event => {
    resetFileDrag();
    if (!isAnnotationFileDrag(event)) return;
    event.preventDefault();
    const files = Array.from(event.dataTransfer.files);
    if (files.length !== 1 || !/\.json$/i.test(files[0].name)) {
      setStatus("请每次拖入一个 .json 标注文件", 0);
      return;
    }
    readJsonFile(files[0]);
  });
  window.addEventListener("blur", resetFileDrag);
  document.addEventListener("dragend", resetFileDrag);
  document.addEventListener("keydown", event => { if (event.key === "Escape") resetFileDrag(); });

  function readJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onprogress = function onprogress(event) {
      if (event.lengthComputable) {
        setStatus("读取 JSON 文件...", Math.round((event.loaded / event.total) * 45));
      }
    };
    reader.onload = function onload() {
      loadingFileName = file.name;
      els.jsonInput.value = String(reader.result || "");
      setStatus("JSON 文件读取完成", 50);
      loadJson();
    };
    reader.onerror = function onerror() {
      setStatus("JSON 文件读取失败", 0);
    };
    reader.readAsText(file, "utf-8");
  }

  function ensureWorker() {
    if (imageWorker) return imageWorker;
    try {
      imageWorker = new Worker("./json-worker.js");
    } catch (error) {
      imageWorker = null;
      return null;
    }
    imageWorker.addEventListener("message", function onmessage(event) {
      const message = event.data || {};
      if (message.type === "progress") {
        const phaseText = message.phase === "parse" ? "解析 JSON..." : "校验数据...";
        setStatus(phaseText, message.percent);
        return;
      }
      if (message.type === "error") {
        clearUndoHistory();
        state.batchPreview = false;
        state.batchScrollTop = 0;
        cancelFiltering();
        state.data = null;
        state.imageNames = [];
        state.filteredImageNames = [];
        state.imageMeta.clear();
        renderLabelOptions([]);
        state.knownImageSizes.clear();
        preloadImages.clear();
        state.currentImage = "";
        state.currentImageIndex = -1;
        state.selectedObjectIndex = -1;
        state.allObjectsSelected = false;
        setStatus("加载失败: " + message.message, 0);
        renderFull();
        return;
      }
      if (message.type === "success") {
        confirmLoadedPayload(message.payload);
      }
    });
    imageWorker.addEventListener("error", function onerror() {
      imageWorker = null;
      setStatus("Worker 不可用，切换为主线程解析...", 8);
      window.setTimeout(function fallback() {
        loadJsonOnMainThread(els.jsonInput.value);
      }, 0);
    });
    return imageWorker;
  }

  async function confirmLoadedPayload(payload) {
    const fileName = loadingFileName;
    loadingFileName = null;
    if (await window.AttributeUI.confirmImport(payload.data)) {
      if (fileName) {
        els.jsonFileNameText.textContent = fileName;
        els.jsonFileNameText.title = els.jsonFileInput.title = fileName;
      }
      applyLoadedPayload(payload);
    }
    else setStatus("已取消导入，保留当前工作内容", 100);
  }

  function applyLoadedPayload(payload) {
    openedBatchImage = "";
    cancelFiltering();
    cancelImageSizeScan();
    clearUndoHistory();
    state.batchPreview = false;
    state.batchScrollTop = 0;
    state.data = payload.data;
    draftDataRevision += 1;
    window.yoloExporter?.markChanged();
    scheduleDraftSave();
    state.imageNames = payload.imageNames;
    state.filteredImageNames = payload.imageNames.slice();
    state.imageMeta = new Map(Object.entries(payload.meta));
    labelCounts.clear();
    for (const meta of state.imageMeta.values()) {
      for (const label of meta.labels) updateLabelCount(label, 1);
    }
    renderLabelOptions(payload.labels);
    state.knownImageSizes.clear();
    preloadImages.clear();
    state.currentImage = "";
    state.currentImageIndex = -1;
    state.selectedObjectIndex = -1;
    state.allObjectsSelected = false;
    state.selectedImages.clear();
    const firstImage = state.imageNames[0] || "";
    setStatus("已加载 " + state.imageNames.length + " 张图片，" + payload.objectTotal + " 个 objects", 70);
    renderImageControls();
    selectImage(firstImage);
    updateKnownSizeText();
  }

  function loadJsonOnMainThread(text) {
    cancelFiltering();
    try {
      setStatus("解析 JSON...", 10);
      cancelImageSizeScan();
      const parsed = JSON.parse(text);
      setStatus("校验数据...", 40);
      const result = validateData(parsed);
      confirmLoadedPayload({
        data: parsed,
        imageNames: result.imageNames,
        objectTotal: result.objectTotal,
        meta: result.meta,
        labels: result.labels
      });
    } catch (error) {
      cancelImageSizeScan();
      clearUndoHistory();
      state.batchPreview = false;
      state.batchScrollTop = 0;
      state.data = null;
      state.imageNames = [];
      state.filteredImageNames = [];
      state.imageMeta.clear();
      renderLabelOptions([]);
      state.knownImageSizes.clear();
      preloadImages.clear();
      state.currentImage = "";
      state.currentImageIndex = -1;
      state.selectedObjectIndex = -1;
      state.allObjectsSelected = false;
      state.selectedImages.clear();
      setStatus("加载失败: " + error.message, 0);
      renderFull();
    }
  }

  function loadJson() {
    const text = els.jsonInput.value;
    if (!text.trim()) {
      setStatus("请输入或导入 JSON", 0);
      return;
    }
    cancelImageSizeScan();
    state.workerJobId += 1;
    const worker = ensureWorker();
    if (!worker) {
      loadJsonOnMainThread(text);
      return;
    }
    worker.postMessage({
      type: "parse-json",
      jobId: state.workerJobId,
      text: text
    });
    setStatus("准备解析 JSON...", 2);
  }

  function renderImageControls(resultNames) {
    if (filtering) return;
    const filters = state.appliedFilters;
    document.getElementById("filterModeIndicator").hidden = !state.data || !(filters.image.trim()
      || hasAppliedLabelFilter()
      || filters.boxCountMin !== "" || filters.boxCountMax !== ""
      || [filters.widthMin, filters.widthMax, filters.heightMin, filters.heightMax].some(value => String(value).trim() !== ""));
    const visibleNames = Array.isArray(resultNames) ? resultNames : getVisibleImageNames();
    const batchItemsChanged = visibleNames.length !== state.filteredImageNames.length
      || visibleNames.some(function hasChanged(name, index) {
        return name !== state.filteredImageNames[index];
      });
    state.filteredImageNames = visibleNames;
    updateFilterFeedback();
    els.imageCount.textContent = visibleNames.length + "/" + state.imageNames.length;
    updateKnownSizeText();
    imageListView.setItems(visibleNames, visibleNames.indexOf(state.currentImage));
    updateImageSelection();
    els.batchPreviewBtn.disabled = !state.batchPreview && !visibleNames.length;
    // Keep thumbnail nodes stable while background size scanning refreshes unchanged list chrome.
    if (state.batchPreview && (batchItemsChanged || els.batchPreviewGrid.scrollTop !== state.batchScrollTop)) {
      renderBatchPreview();
    }
  }

  function renderBatchPreviewMode() {
    const active = state.batchPreview;
    els.canvasShell.classList.toggle("is-batch-preview", active);
    els.stage.hidden = active;
    els.overlayCanvas.hidden = active;
    els.batchPreviewGrid.hidden = !active;
    els.emptyState.hidden = active;
    els.batchProgressPanel.hidden = !active;
    els.batchPreviewBtn.classList.toggle("active", active);
    els.batchPreviewBtn.setAttribute("aria-pressed", String(active));
    els.batchPreviewBtn.textContent = active ? "退出批量" : "批量预览";
    els.batchPreviewBtn.disabled = !active && !state.filteredImageNames.length;
  }

  function drawBatchPreviewOverlay(canvas, image, imageName) {
    const width = canvas.clientWidth || canvas.parentElement.clientWidth || 0;
    const height = canvas.clientHeight || canvas.parentElement.clientHeight || 0;
    const transform = getContainTransform(image.naturalWidth, image.naturalHeight, width, height);
    if (!transform) return;
    const dpr = window.devicePixelRatio || 1;
    const context = canvas.getContext("2d");
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    context.save();
    context.translate(transform.offsetX, transform.offsetY);
    context.scale(transform.scale, transform.scale);
    context.beginPath();
    context.rect(0, 0, image.naturalWidth, image.naturalHeight);
    context.clip();

    const objects = getObjects(imageName);
    const containerBboxes = state.showContainedBoxes ? getFilteredContainerBboxes(objects) : [];
    objects.forEach(function drawBatchObject(obj, objectIndex) {
      if (!isObjectVisibleInOverlay(obj, objectIndex, objects, containerBboxes)) return;
      const points = bboxToPoints(obj.bbox);
      const color = getObjectColor(obj, objectIndex);
      const inverseScale = 1 / transform.scale;

      if (state.showBoxes) {
        context.save();
        context.beginPath();
        context.moveTo(points[0][0], points[0][1]);
        for (let index = 1; index < points.length; index += 1) {
          context.lineTo(points[index][0], points[index][1]);
        }
        context.closePath();
        context.lineWidth = state.boxStrokeWidth * inverseScale;
        context.strokeStyle = color;
        if (state.showBoxFill) {
          context.fillStyle = colorWithAlpha(color, getBoxFillOpacity(false));
          context.fill();
        }
        context.stroke();

        drawObjectLabel(context, points, obj, objectIndex, transform.scale, {
          left: 0, top: 0, right: image.naturalWidth, bottom: image.naturalHeight
        });
        context.restore();
      }

      if (state.showKeypoints) {
        const keypoints = getObjectKeypointPoints(obj);
        context.save();
        context.lineWidth = 1.5 * inverseScale;
        context.strokeStyle = "#ffffff";
        context.fillStyle = color;
        keypoints.forEach(function drawBatchKeypoint(keypoint) {
          context.beginPath();
          context.arc(keypoint.point[0], keypoint.point[1], 4.5 * inverseScale, 0, Math.PI * 2);
          context.fill();
          context.stroke();
          if (!state.showKeypointLabels) return;
          const rawName = getObjectKeypointName(obj, keypoint.index);
          const pointLabel = rawName === undefined || rawName === null || rawName === ""
            ? "p" + (keypoint.index + 1)
            : String(rawName);
          context.font = "700 " + Math.max(8, state.labelFontSize - 2) * inverseScale + "px Microsoft YaHei";
          context.lineWidth = Math.max(1.5, state.labelFontSize * 0.22) * inverseScale;
          context.strokeStyle = "rgba(0,0,0,0.82)";
          context.fillStyle = "#ffffff";
          const x = keypoint.point[0] + 7 * inverseScale;
          const y = keypoint.point[1] - 7 * inverseScale;
          context.strokeText(pointLabel, x, y);
          context.fillText(pointLabel, x, y);
          context.strokeStyle = "#ffffff";
          context.fillStyle = color;
        });
        context.restore();
      }
    });
    context.restore();
  }

  function renderBatchPreviewOverlays() {
    if (!state.batchPreview) return;
    els.batchPreviewGrid.querySelectorAll(".batch-preview-overlay").forEach(function redrawBatchOverlay(canvas) {
      const item = canvas.closest(".batch-preview-item");
      const image = item && item.querySelector("img");
      if (!item || !image || !image.complete || !image.naturalWidth) return;
      drawBatchPreviewOverlay(canvas, image, item.dataset.batchImageName || "");
    });
  }

  function renderAnnotationOverlays() {
    renderOverlay();
    if (state.batchPreview) renderBatchPreviewOverlays();
  }

  let batchRenderFrame = 0;
  let batchRenderedWindow = null;
  let batchRowPitch = 1;

  function renderBatchPreview(highlightCurrent = false) {
    if (!state.batchPreview) return;
    const names = state.filteredImageNames;
    const { batchColumns: columns, batchRows: rows } = state;
    const viewport = els.batchPreviewGrid;
    const height = viewport.clientHeight;
    if (!height) return;
    const dense = columns >= 6 || rows >= 6;
    const gap = dense ? 2 : 4;
    const previous = batchRenderedWindow;
    const previousPitch = batchRowPitch;
    batchRowPitch = Math.max(gap + 1, (height + gap) / rows);
    if (previous && (previous.columns !== columns || previousPitch !== batchRowPitch)) {
      const previousRow = state.batchScrollTop / previousPitch;
      const topImageIndex = Math.floor(previousRow) * previous.columns;
      const rowFraction = previousRow - Math.floor(previousRow);
      state.batchScrollTop = (Math.floor(topImageIndex / columns) + rowFraction) * batchRowPitch;
    }
    const totalRows = Math.ceil(names.length / columns);
    const contentHeight = Math.max(0, Math.round(totalRows * batchRowPitch - gap));
    const maxScrollTop = Math.max(0, contentHeight - height);
    viewport.style.setProperty("--batch-columns", String(columns));
    viewport.classList.toggle("is-dense", dense);
    els.batchPreviewSpacer.style.height = contentHeight + "px";
    els.batchPreviewTiles.style.gridAutoRows = (batchRowPitch - gap) + "px";
    if (highlightCurrent) {
      const currentIndex = names.indexOf(state.currentImage);
      if (currentIndex >= 0) {
        const rowTop = Math.floor(currentIndex / columns) * batchRowPitch;
        const rowBottom = rowTop + batchRowPitch - gap;
        if (rowBottom <= state.batchScrollTop || rowTop >= state.batchScrollTop + height) {
          state.batchScrollTop = rowTop;
        }
      }
    }
    viewport.scrollTop = Math.min(maxScrollTop, state.batchScrollTop);
    state.batchScrollTop = viewport.scrollTop;
    const firstRow = Math.floor((viewport.scrollTop + gap) / batchRowPitch);
    const lastRow = Math.ceil((viewport.scrollTop + height) / batchRowPitch);
    const first = Math.min(names.length, firstRow * columns);
    const last = Math.min(names.length, lastRow * columns);
    const position = first + 1 === last ? String(last) : (first + 1) + "–" + last;
    const progress = names.length ? position + " / " + names.length : "0 / 0";
    els.batchProgressText.textContent = progress;
    els.imageIndexText.textContent = progress;
    els.imageInfoIndex.textContent = progress;
    els.batchProgressRange.max = String(maxScrollTop);
    els.batchProgressRange.value = String(viewport.scrollTop);
    els.batchProgressRange.disabled = !maxScrollTop;
    els.batchProgressRange.setAttribute("aria-valuetext", progress);

    // Keep a row on either side of the viewport ready without mounting the entire dataset.
    const start = Math.max(0, firstRow - 1) * columns;
    const end = Math.min(names.length, (lastRow + 1) * columns);
    els.batchPreviewTiles.style.top = (start / columns * batchRowPitch) + "px";
    const width = viewport.clientWidth;
    batchRenderedWindow = { names, start, end, width, height, columns, rows };
    if (!highlightCurrent && previous?.names === names && previous.start === start && previous.end === end) {
      if (previous.width !== width || previous.height !== height || previous.columns !== columns || previous.rows !== rows) {
        window.requestAnimationFrame(renderBatchPreviewOverlays);
      }
      return;
    }
    const mounted = new Map(Array.from(els.batchPreviewTiles.children, tile => [tile.dataset.batchImageIndex, tile]));
    const fragment = document.createDocumentFragment();

    for (let absoluteIndex = start; absoluteIndex < end; absoluteIndex += 1) {
      const name = names[absoluteIndex];
      const existing = mounted.get(String(absoluteIndex));
      if (!highlightCurrent && existing?.dataset.batchImageName === name) {
        fragment.appendChild(existing);
        continue;
      }
      const button = document.createElement("button");
      const image = document.createElement("img");
      const canvas = document.createElement("canvas");
      const caption = document.createElement("span");
      const number = document.createElement("span");
      const filename = document.createElement("span");

      button.type = "button";
      button.className = "batch-preview-item";
      if (name === state.currentImage) {
        button.classList.add("is-current");
        button.setAttribute("aria-current", "true");
        if (highlightCurrent) button.classList.add("is-returning");
      }
      button.dataset.batchImageIndex = String(absoluteIndex);
      button.dataset.batchImageName = name;
      button.title = (absoluteIndex + 1) + ". " + name;
      image.src = imageUrl(name);
      image.alt = name;
      image.loading = "lazy";
      image.draggable = false;
      image.addEventListener("error", function onBatchImageError() {
        button.classList.add("is-error");
      });
      image.addEventListener("load", function onBatchImageLoad() {
        window.requestAnimationFrame(function drawLoadedBatchOverlay() {
          drawBatchPreviewOverlay(canvas, image, name);
        });
      });
      canvas.className = "batch-preview-overlay";
      canvas.setAttribute("aria-hidden", "true");
      caption.className = "batch-preview-caption";
      number.className = "batch-preview-number";
      number.textContent = String(absoluteIndex + 1);
      filename.className = "batch-preview-filename";
      filename.textContent = name;
      caption.append(number, filename);
      button.append(image, canvas, caption);
      fragment.appendChild(button);
    }

    els.batchPreviewTiles.replaceChildren(fragment);
    window.requestAnimationFrame(renderBatchPreviewOverlays);
  }

  function setBatchPreview(enabled) {
    const nextEnabled = !!enabled;
    if (nextEnabled && !state.filteredImageNames.length) {
      setStatus("没有可批量预览的图片", 0);
      return;
    }

    els.canvasCategoryChoices.hidden = true;
    if (state.batchPreview) state.batchScrollTop = els.batchPreviewGrid.scrollTop;
    state.batchPreview = nextEnabled;
    window.AttributeUI.render();
    setHoverTarget({ kind: "none", index: -1 });
    if (nextEnabled) {
      openedBatchImage = "";
      if (state.allObjectsSelected) selectObject(-1);
      state.pendingKeypointPlacement = null;
    }

    renderBatchPreviewMode();
    renderImageNavButtons();
    if (nextEnabled) {
      renderBatchPreview(true);
      return;
    }

    updateImageSelection();
    window.requestAnimationFrame(function restoreSingleImageView() {
      syncCanvasSize();
      resetView();
      renderAll();
    });
  }

  function moveBatchPreview(direction) {
    els.batchPreviewGrid.scrollTop += direction * batchRowPitch;
  }

  function renderObjects() {
    const objects = currentObjects();
    const labels = objects.map(function formatObjectLabel(obj, index) {
      const text = Array.isArray(obj.labels) && obj.labels.length ? obj.labels.join(" / ") : "未命名";
      const keypointCount = getObjectKeypointPoints(obj).length;
      const type = getObjectBoxType(obj) === "rectangle" ? "矩形" : "四点框";
      const suffix = " · " + type + (keypointCount ? " · " + keypointCount + " pts" : "");
      return (text || "object " + (index + 1)) + suffix;
    });
    els.objectCount.textContent = String(objects.length);
    els.imageInfoObjects.textContent = String(objects.length);
    objectListView.setItems(labels, state.selectedObjectIndex);
  }

  const hiddenAttrFields = new Set();

  function getObjectAttrEntries(attrs) {
    if (attrs == null) return [];
    return typeof attrs === "object" && !Array.isArray(attrs) ? Object.entries(attrs) : [["attrs", attrs]];
  }

  function renderObjectAttrOptions() {
    els.objectAttrsToggle.setAttribute("aria-pressed", String(state.showObjectAttrs));
    const names = new Set(currentObjects().flatMap(obj => getObjectAttrEntries(obj.attrs).map(([name]) => name)));
    els.objectAttrsOptions.hidden = !names.size;
    const fragment = document.createDocumentFragment();
    for (const name of names) {
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !hiddenAttrFields.has(name);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) hiddenAttrFields.delete(name);
        else hiddenAttrFields.add(name);
        renderAnnotationOverlays();
      });
      label.append(checkbox, name);
      fragment.appendChild(label);
    }
    els.objectAttrsFields.replaceChildren(fragment);
  }

  function renderEditor() {
    els.canvasCategoryChoices.hidden = true;
    const obj = currentObject();
    const editable = state.editMode && !!obj;
    els.editModeBtn.classList.toggle("active", state.editMode);
    els.editModeBtn.setAttribute("aria-pressed", String(state.editMode));
    els.editModeBtn.title = state.editMode ? "关闭标注编辑" : "开启标注编辑";
    els.addRectangleBtn.disabled = els.addQuadrilateralBtn.disabled = !canInsertObject();
    els.selectedBadge.textContent = state.allObjectsSelected
      ? "已选中 " + currentObjects().length + " 个框"
      : obj ? "#" + (state.selectedObjectIndex + 1) : "未选中";
    renderBboxDimensions(obj);
    renderObjectAttrOptions();
    els.labelsEditor.disabled = !editable;
    els.existingLabelPicker.disabled = !editable || !state.labelOptions.length;
    els.applyObjectBtn.disabled = !editable;
    els.deleteObjectBtn.disabled = !state.editMode || (!obj && !state.allObjectsSelected);
    els.addKeypointBtn.disabled = !editable;
    els.labelsEditor.value = obj ? (obj.labels || []).join("\n") : "";
    renderKeypointPlacementButton();

    const fragment = document.createDocumentFragment();
    pointNames.forEach(function eachPoint(name, index) {
      const label = document.createElement("label");
      const span = document.createElement("span");
      const input = document.createElement("input");
      span.textContent = name;
      input.type = "number";
      input.step = "1";
      input.value = obj ? String(obj.bbox[index]) : "";
      input.disabled = !editable;
      input.dataset.coordIndex = String(index);
      input.addEventListener("change", applyEditor);
      label.appendChild(span);
      label.appendChild(input);
      fragment.appendChild(label);
    });
    els.bboxGrid.replaceChildren(fragment);
    renderKeypointEditor(obj);
    window.AttributeUI.render();
  }

  function renderKeypointEditor(obj) {
    const fragment = document.createDocumentFragment();
    const keypoints = obj ? getObjectKeypointPoints(obj) : [];
    if (!obj || !keypoints.length) {
      const empty = document.createElement("div");
      empty.className = "keypoint-empty";
      empty.textContent = obj ? "暂无关键点，可通过“新增点”创建" : "未选中";
      fragment.appendChild(empty);
      els.keypointList.replaceChildren(fragment);
      return;
    }

    keypoints.forEach(function eachKeypoint(keypoint) {
      const row = document.createElement("div");
      const nameInput = document.createElement("input");
      const xInput = document.createElement("input");
      const yInput = document.createElement("input");
      const deleteBtn = document.createElement("button");
      row.className = "keypoint-row";
      row.dataset.keypointIndex = String(keypoint.index);

      nameInput.type = "text";
      nameInput.value = getKeypointEditorName(obj, keypoint.index);
      nameInput.setAttribute("aria-label", "关键点名称");
      nameInput.dataset.keypointField = "name";

      [xInput, yInput].forEach(function configureCoord(input, coordIndex) {
        input.type = "number";
        input.step = "1";
        input.value = String(keypoint.point[coordIndex]);
        input.setAttribute("aria-label", coordIndex === 0 ? "关键点 X 坐标" : "关键点 Y 坐标");
        input.dataset.keypointField = coordIndex === 0 ? "x" : "y";
      });

      deleteBtn.type = "button";
      deleteBtn.textContent = "x";
      deleteBtn.title = "删除关键点";
      deleteBtn.setAttribute("aria-label", "删除关键点");
      deleteBtn.dataset.keypointAction = "delete";
      [nameInput, xInput, yInput, deleteBtn].forEach(function lockControl(control) {
        control.disabled = !state.editMode;
      });

      row.append(nameInput, xInput, yInput, deleteBtn);
      fragment.appendChild(row);
    });
    els.keypointList.replaceChildren(fragment);
  }

  function isKeypointPlacementPending() {
    const request = state.pendingKeypointPlacement;
    return !!request && request.image === state.currentImage && request.objectIndex === state.selectedObjectIndex;
  }

  function renderKeypointPlacementButton() {
    const pending = isKeypointPlacementPending();
    els.addKeypointBtn.textContent = pending ? "取消放点" : "新增点";
    els.addKeypointBtn.classList.toggle("active", pending);
    els.addKeypointBtn.setAttribute("aria-pressed", String(pending));
    els.addKeypointBtn.title = pending ? "取消图像点击放点" : "在图像上点击选择新关键点位置";
    els.canvasShell.classList.toggle("is-placing-keypoint", pending);
  }

  function renderImageInfo() {
    const hasImage = state.currentImageIndex >= 0 && !!state.currentImage;
    const width = els.mainImage.naturalWidth || 0;
    const height = els.mainImage.naturalHeight || 0;
    const index = state.filteredImageNames.indexOf(state.currentImage);
    const position = (index >= 0 ? index + 1 : hasImage ? "—" : 0) + " / " + state.filteredImageNames.length;
    if (!state.batchPreview) {
      els.imageInfoIndex.textContent = position;
      els.imageIndexText.textContent = position;
    }
    els.imageInfoSize.textContent = width && height ? width + " x " + height : "-";
    els.imageInfoObjects.textContent = String(currentObjects().length);
    els.imageInfoZoom.textContent = Math.round(state.zoom * 100) + "%";
    els.imageInfoCreated.textContent = hasImage ? "无法读取" : "-";
  }

  function renderImageNavButtons() {
    if (state.batchPreview) {
      els.prevImageBtn.hidden = true;
      els.nextImageBtn.hidden = true;
      return;
    }
    const hasImage = !!state.currentImage;
    els.prevImageBtn.hidden = !hasImage;
    els.nextImageBtn.hidden = !hasImage;
    els.prevImageBtn.disabled = !getAdjacentFilteredImage(state.imageNames, state.filteredImageNames, state.currentImage, -1);
    els.nextImageBtn.disabled = !getAdjacentFilteredImage(state.imageNames, state.filteredImageNames, state.currentImage, 1);
  }

  function renderSliderValues() {
    els.strokeWidthRange.value = String(state.boxStrokeWidth);
    els.strokeWidthText.textContent = formatSliderValue(state.boxStrokeWidth);
    els.boxFillOpacityRange.value = String(state.boxFillOpacity);
    els.boxFillOpacityText.textContent = Math.round(state.boxFillOpacity) + "%";
    els.labelSizeRange.value = String(state.labelFontSize);
    els.labelSizeText.textContent = String(state.labelFontSize);
    imageAdjustmentControls.forEach(function renderAdjustment(control) {
      document.getElementById(control.name + "Range").value = String(state[control.stateKey]);
      document.getElementById(control.name + "Text").textContent = Math.round(state[control.stateKey]) + "%";
    });
  }

  function renderBoxVisibilityToggle() {
    if (!state.currentImage || !hasAppliedLabelFilter()) state.showContainedBoxes = false;
    els.boxVisibilityBtn.classList.toggle("active", state.showBoxes);
    els.boxVisibilityBtn.setAttribute("aria-pressed", String(state.showBoxes));
    els.boxVisibilityBtn.title = state.showBoxes ? "隐藏所有框" : "显示所有框";
    els.boxLabelBtn.classList.toggle("active", state.showBoxLabels);
    els.boxLabelBtn.setAttribute("aria-pressed", String(state.showBoxLabels));
    els.boxLabelBtn.title = state.showBoxLabels ? "隐藏框标签" : "显示框标签";
    els.showAllBoxesBtn.classList.toggle("active", state.showAllOverlayObjects);
    els.showAllBoxesBtn.setAttribute("aria-pressed", String(state.showAllOverlayObjects));
    els.showAllBoxesBtn.textContent = state.showAllOverlayObjects ? "取消显示所有框" : "显示所有框";
    els.showContainedBoxesBtn.disabled = !state.currentImage || !hasAppliedLabelFilter();
    els.showContainedBoxesBtn.classList.toggle("active", state.showContainedBoxes);
    els.showContainedBoxesBtn.setAttribute("aria-pressed", String(state.showContainedBoxes));
  }

  function renderFillToggle() {
    els.fillToggleBtn.classList.toggle("active", state.showBoxFill);
    els.fillToggleBtn.setAttribute("aria-pressed", String(state.showBoxFill));
  }

  function toggleShowAllBoxes() {
    state.showAllOverlayObjects = !state.showAllOverlayObjects;
    if (state.showAllOverlayObjects) state.showContainedBoxes = false;
    if (state.showAllOverlayObjects) state.showBoxes = true;
    renderBoxVisibilityToggle();
    refreshLabelZoom();
    renderAnnotationOverlays();
  }

  function toggleShowContainedBoxes() {
    if (!state.currentImage || !hasAppliedLabelFilter()) return;
    state.showContainedBoxes = !state.showContainedBoxes;
    if (state.showContainedBoxes) {
      state.showAllOverlayObjects = false;
      state.showBoxes = true;
    }
    renderBoxVisibilityToggle();
    refreshLabelZoom();
    renderAnnotationOverlays();
  }

  function hasAppliedLabelFilter() {
    return !!state.appliedFilters.label.trim() || state.appliedFilters.labelExact.length > 0;
  }

  function matchesAppliedOverlayFilter(obj, showAll) {
    return matchesOverlayLabelFilter(
      Array.isArray(obj.labels) ? obj.labels : [],
      state.appliedFilters.labelExact,
      state.appliedFilters.label,
      showAll
    );
  }

  function getFilteredContainerBboxes(objects) {
    return objects.filter(function matchesFilter(obj) {
      return matchesAppliedOverlayFilter(obj, false);
    }).map(function getBbox(obj) { return obj.bbox; });
  }

  function isObjectVisibleInOverlay(obj, index, objects, containerBboxes) {
    const matches = matchesAppliedOverlayFilter(obj, state.showAllOverlayObjects);
    if (matches || !state.showContainedBoxes) return matches;
    const candidates = containerBboxes || getFilteredContainerBboxes(objects);
    return candidates.some(function containsFilteredObject(bbox) {
      return isBboxContained(bbox, obj.bbox);
    });
  }

  function renderKeypointVisibilityToggle() {
    els.keypointVisibilityBtn.classList.toggle("active", state.showKeypoints);
    els.keypointVisibilityBtn.setAttribute("aria-pressed", String(state.showKeypoints));
    els.keypointVisibilityBtn.title = state.showKeypoints ? "隐藏所有关键点" : "显示所有关键点";
  }

  function renderKeypointLabelToggle() {
    els.keypointLabelBtn.classList.toggle("active", state.showKeypointLabels);
    els.keypointLabelBtn.setAttribute("aria-pressed", String(state.showKeypointLabels));
    els.keypointLabelBtn.title = state.showKeypointLabels ? "隐藏关键点标签" : "显示关键点标签";
  }

  function renderLabelZoomControls() {
    els.labelZoomBtn.classList.toggle("active", state.labelZoom);
    els.labelZoomBtn.setAttribute("aria-pressed", String(state.labelZoom));
    els.labelZoomBtn.title = state.labelZoom ? "关闭按标签缩放" : "开启按标签缩放";
    els.labelZoomSizeInput.value = String(state.labelZoomSize);
  }

  function updateImageSelection() {
    els.currentImageText.value = state.currentImage;
    els.currentImageText.title = state.currentImage || "可选中复制当前图片名";
    imageListView.rerender(state.filteredImageNames.indexOf(state.currentImage));
    renderImageNavButtons();
    renderImageInfo();
  }

  function clearOverlayCanvas() {
    canvasCategoryHits.length = 0;
    overlayContext.setTransform(1, 0, 0, 1, 0, 0);
    overlayContext.clearRect(0, 0, els.overlayCanvas.width, els.overlayCanvas.height);
  }

  function syncCanvasSize() {
    const imageWidth = els.mainImage.naturalWidth || els.mainImage.width || 0;
    const imageHeight = els.mainImage.naturalHeight || els.mainImage.height || 0;
    const canvasWidth = els.canvasShell.clientWidth || 1;
    const canvasHeight = els.canvasShell.clientHeight || 1;
    const dpr = window.devicePixelRatio || 1;
    els.overlayCanvas.width = Math.max(1, Math.round(canvasWidth * dpr));
    els.overlayCanvas.height = Math.max(1, Math.round(canvasHeight * dpr));
    els.overlayCanvas.style.width = canvasWidth + "px";
    els.overlayCanvas.style.height = canvasHeight + "px";
    overlayContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    els.stage.style.width = imageWidth ? imageWidth + "px" : "100%";
    els.stage.style.height = imageHeight ? imageHeight + "px" : "100%";
  }

  function syncOverlayCanvasSizeIfNeeded() {
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round((els.canvasShell.clientWidth || 1) * dpr));
    const height = Math.max(1, Math.round((els.canvasShell.clientHeight || 1) * dpr));
    if (els.overlayCanvas.width !== width || els.overlayCanvas.height !== height) {
      syncCanvasSize();
    }
  }

  function getRenderedLabelFontSize() {
    return Math.max(8, Math.min(28, state.labelFontSize));
  }

  function getRenderedLabelStrokeWidth() {
    return Math.max(1.5, Math.min(5, getRenderedLabelFontSize() * 0.22));
  }

  function getOverlayScale() {
    return Math.max(0.1, state.zoom || 1);
  }

  function pickObjectAtPoint(imageX, imageY) {
    const objects = currentObjects();
    const containers = state.showContainedBoxes ? getFilteredContainerBboxes(objects) : [];
    const tolerance = 4 / getOverlayScale();
    let bestIndex = -1, bestArea = Infinity;
    for (let i = objects.length - 1; i >= 0; i -= 1) {
      if (!state.allObjectsSelected && i !== state.selectedObjectIndex && !isObjectVisibleInOverlay(objects[i], i, objects, containers)) continue;
      const points = bboxToPoints(objects[i].bbox);
      const inside = pointInPolygon(imageX, imageY, points);
      const nearEdge = points.some((point, index) => {
        const next = points[(index + 1) % points.length];
        return distanceToSegment(imageX, imageY, point[0], point[1], next[0], next[1]) <= tolerance;
      });
      if (!inside && !nearEdge) continue;
      const area = Math.abs(points.reduce((sum, point, index) => {
        const next = points[(index + 1) % points.length];
        return sum + point[0] * next[1] - next[0] * point[1];
      }, 0)) / 2;
      if (area < bestArea) { bestArea = area; bestIndex = i; }
    }
    return bestIndex;
  }

  function pointInPolygon(x, y, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const xi = points[i][0];
      const yi = points[i][1];
      const xj = points[j][0];
      const yj = points[j][1];
      const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-6) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function findHandleHit(imageX, imageY) {
    const obj = currentObject();
    if (!obj) return -1;
    const threshold = 8 / getOverlayScale();
    const points = bboxToPoints(obj.bbox);
    for (let i = 0; i < points.length; i += 1) {
      const point = points[i];
      const dx = point[0] - imageX;
      const dy = point[1] - imageY;
      if (Math.sqrt(dx * dx + dy * dy) <= threshold) {
        return i;
      }
    }
    return -1;
  }

  function distanceToSegment(pointX, pointY, startX, startY, endX, endY) {
    const dx = endX - startX;
    const dy = endY - startY;
    const lengthSquared = dx * dx + dy * dy;
    const ratio = lengthSquared
      ? Math.max(0, Math.min(1, ((pointX - startX) * dx + (pointY - startY) * dy) / lengthSquared))
      : 0;
    const closestX = startX + ratio * dx;
    const closestY = startY + ratio * dy;
    return Math.hypot(pointX - closestX, pointY - closestY);
  }

  function findRectangleEdgeHit(imageX, imageY) {
    const obj = currentObject();
    if (!obj || getObjectBoxType(obj) !== "rectangle") return -1;
    const threshold = 9 / getOverlayScale();
    const points = bboxToPoints(obj.bbox);
    for (let index = 0; index < points.length; index += 1) {
      const start = points[index];
      const end = points[(index + 1) % points.length];
      if (distanceToSegment(imageX, imageY, start[0], start[1], end[0], end[1]) <= threshold) {
        return index;
      }
    }
    return -1;
  }

  function findKeypointHit(imageX, imageY) {
    const obj = currentObject();
    if (!obj) return -1;
    const threshold = 9 / getOverlayScale();
    const keypoints = getObjectKeypointPoints(obj);
    for (let i = 0; i < keypoints.length; i += 1) {
      const keypoint = keypoints[i];
      const dx = keypoint.point[0] - imageX;
      const dy = keypoint.point[1] - imageY;
      if (Math.sqrt(dx * dx + dy * dy) <= threshold) return keypoint.index;
    }
    return -1;
  }

  function updateObjectPointerCursor(event) {
    if (!state.editMode || state.batchPreview || !state.currentImage || state.drag || state.pan || isKeypointPlacementPending()) {
      els.canvasShell.classList.remove("is-object-target");
      setHoverTarget({ kind: "none", index: -1 });
      return;
    }
    const coords = getImageCoordsFromClient(event.clientX, event.clientY);
    const keypointIndex = state.showKeypoints ? findKeypointHit(coords.x, coords.y) : -1;
    const handleIndex = state.showBoxes ? findHandleHit(coords.x, coords.y) : -1;
    const edgeIndex = state.showBoxes ? findRectangleEdgeHit(coords.x, coords.y) : -1;
    const objectIndex = pickObjectAtPoint(coords.x, coords.y);
    const target = resolveHoverTarget(keypointIndex, handleIndex, edgeIndex, objectIndex, state.selectedObjectIndex);
    const isTarget = keypointIndex >= 0 || handleIndex >= 0 || edgeIndex >= 0 || objectIndex >= 0
      || findCanvasCategory(coords) !== undefined;
    setHoverTarget(target);
    els.canvasShell.classList.toggle("is-object-target", isTarget);
  }

  function drawPolygon(points, color, fillStyle, active, hovered) {
    const pulse = hovered ? state.hoverPulse : 0;
    overlayContext.save();
    overlayContext.beginPath();
    overlayContext.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) {
      overlayContext.lineTo(points[i][0], points[i][1]);
    }
    overlayContext.closePath();
    overlayContext.lineWidth = (state.boxStrokeWidth + (active ? 1.5 : 0) + pulse) / getOverlayScale();
    overlayContext.strokeStyle = color;
    if (hovered) {
      overlayContext.shadowColor = colorWithAlpha(color, 0.38 + pulse * 0.24);
      overlayContext.shadowBlur = (5 + pulse * 5) / getOverlayScale();
    }
    if (state.showBoxFill) {
      overlayContext.fillStyle = hovered
        ? colorWithAlpha(color, Math.min(1, getBoxFillOpacity(active) * (1 + pulse * 0.6)))
        : colorWithAlpha(color, getBoxFillOpacity(active));
      overlayContext.fill();
    }
    overlayContext.stroke();
    overlayContext.restore();
  }

  function drawObjectLabel(context, points, obj, index, scale, bounds) {
    if (!state.showBoxLabels) return;
    const minX = Math.min(points[0][0], points[1][0], points[2][0], points[3][0]);
    const minY = Math.min(points[0][1], points[1][1], points[2][1], points[3][1]);
    if (minX >= bounds.right || minY >= bounds.bottom
      || points.every(([x]) => x < bounds.left) || points.every(([, y]) => y < bounds.top)) return;
    const lines = (obj.labels || []).filter(Boolean);
    if (!lines.length) lines.push("object " + (index + 1));
    const categoryCount = lines.length;
    if (state.showObjectAttrs) {
      for (const [name, value] of getObjectAttrEntries(obj.attrs)) {
        if (!hiddenAttrFields.has(name)) {
          lines.push(name + "：" + (typeof value === "string" ? value : JSON.stringify(value)));
        }
      }
    }
    const fontSize = getRenderedLabelFontSize() / scale;
    const spacing = fontSize * 1.1;
    const minBaseline = bounds.top + Math.max(fontSize, 16 / scale);
    const maxBaseline = Math.max(minBaseline, bounds.bottom - spacing * (lines.length - 1));
    const x = Math.max(bounds.left, Math.min(minX, bounds.right - 48 / scale));
    const y = Math.max(minBaseline, Math.min(maxBaseline, minY - 8 / scale));
    const maxWidth = bounds.right - x;
    if (maxWidth <= 0) return;
    context.save();
    context.font = "700 " + fontSize + "px Microsoft YaHei";
    context.textBaseline = "alphabetic";
    context.lineJoin = "round";
    context.lineWidth = getRenderedLabelStrokeWidth() / scale;
    context.strokeStyle = "rgba(0,0,0,0.8)";
    context.fillStyle = "#ffffff";
    lines.forEach((line, lineIndex) => {
      const baseline = y + lineIndex * spacing;
      context.strokeText(line, x, baseline, maxWidth);
      context.fillText(line, x, baseline, maxWidth);
      if (lineIndex < categoryCount && context === overlayContext && state.editMode && state.labelOptions.length) {
        const padding = 2 / scale;
        canvasCategoryHits.push({
          index, left: x - padding, right: x + Math.min(maxWidth, context.measureText(line).width) + padding,
          top: baseline - fontSize - padding, bottom: baseline + padding
        });
      }
    });
    context.restore();
  }

  function replaceWithExistingLabel(label) {
    if (!label || !state.editMode || !currentObject() || els.labelsEditor.value === label) return;
    els.labelsEditor.value = label;
    applyEditor();
  }

  const canvasCategoryHits = [];

  function findCanvasCategory({ x, y }) {
    if (!state.editMode || !state.showBoxLabels || state.batchPreview || !state.labelOptions.length) return;
    return canvasCategoryHits.findLast(hit => x >= hit.left && x <= hit.right && y >= hit.top && y <= hit.bottom);
  }

  function showCanvasCategoryChoices(hit) {
    selectObject(hit.index);
    const choices = els.canvasCategoryChoices;
    const current = new Set(currentObject()?.labels);
    const fragment = document.createDocumentFragment();
    for (const label of state.labelOptions) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      if (current.has(label)) button.setAttribute("aria-current", "true");
      button.addEventListener("click", () => {
        choices.hidden = true;
        replaceWithExistingLabel(label);
      });
      fragment.appendChild(button);
    }
    choices.replaceChildren(fragment);
    choices.hidden = false;
    const maxLeft = Math.max(0, els.canvasShell.clientWidth - choices.offsetWidth);
    const maxTop = Math.max(0, els.canvasShell.clientHeight - choices.offsetHeight);
    choices.style.left = Math.max(0, Math.min(maxLeft, state.panX + hit.left * state.zoom)) + "px";
    choices.style.top = Math.max(0, Math.min(maxTop, state.panY + hit.bottom * state.zoom)) + "px";
    (choices.querySelector("[aria-current]") || choices.firstElementChild)?.focus({ preventScroll: true });
  }

  function drawKeypoints(keypoints, color, active) {
    if (!keypoints.length) return;
    const radius = (active ? 5.5 : 4.5) / getOverlayScale();
    overlayContext.save();
    overlayContext.lineWidth = (active ? 2.5 : 1.5) / getOverlayScale();
    overlayContext.strokeStyle = active ? "#facc15" : "#ffffff";
    overlayContext.fillStyle = color;
    keypoints.forEach(function eachKeypoint(keypoint) {
      const point = keypoint.point;
      const hovered = active && state.hoverTarget.kind === "point" && state.hoverTarget.index === keypoint.index;
      const hoverPulse = hovered ? state.hoverPulse : 0;
      overlayContext.beginPath();
      overlayContext.arc(point[0], point[1], radius + (hovered ? 2 + hoverPulse * 1.5 : 0), 0, Math.PI * 2);
      if (hovered) {
        overlayContext.shadowColor = "rgba(250,204,21," + (0.42 + hoverPulse * 0.2).toFixed(2) + ")";
        overlayContext.shadowBlur = (6 + hoverPulse * 5) / getOverlayScale();
      }
      overlayContext.fill();
      overlayContext.stroke();
      overlayContext.shadowBlur = 0;
    });
    overlayContext.restore();
  }

  function drawKeypointLabels(keypoints, obj, active) {
    if (!keypoints.length) return;
    overlayContext.save();
    overlayContext.font = "700 " + Math.max(8, getRenderedLabelFontSize() - 2) / getOverlayScale() + "px Microsoft YaHei";
    overlayContext.textBaseline = "middle";
    overlayContext.lineJoin = "round";
    overlayContext.lineWidth = getRenderedLabelStrokeWidth() / getOverlayScale();
    overlayContext.strokeStyle = "rgba(0,0,0,0.82)";
    overlayContext.fillStyle = active ? "#facc15" : "#ffffff";
    keypoints.forEach(function eachKeypointLabel(keypoint) {
      const point = keypoint.point;
      const rawName = getObjectKeypointName(obj, keypoint.index);
      const label = rawName === undefined || rawName === null || rawName === "" ? "p" + (keypoint.index + 1) : String(rawName);
      const x = point[0] + 7 / getOverlayScale();
      const y = point[1] - 7 / getOverlayScale();
      overlayContext.strokeText(label, x, y);
      overlayContext.fillText(label, x, y);
    });
    overlayContext.restore();
  }

  function drawHandles() {
    const obj = currentObject();
    if (!obj) return;
    const radius = 6 / getOverlayScale();
    const points = bboxToPoints(obj.bbox);
    overlayContext.save();
    overlayContext.lineWidth = 2 / getOverlayScale();
    overlayContext.strokeStyle = "#ef4444";
    overlayContext.fillStyle = "#ffffff";
    points.forEach(function eachPoint(point, pointIndex) {
      const hovered = state.hoverTarget.kind === "point" && state.hoverTarget.index === pointIndex;
      const pulse = hovered ? state.hoverPulse : 0;
      overlayContext.beginPath();
      overlayContext.arc(point[0], point[1], radius + (hovered ? 2 + pulse * 1.5 : 0), 0, Math.PI * 2);
      if (hovered) {
        overlayContext.shadowColor = "rgba(250,204,21," + (0.42 + pulse * 0.2).toFixed(2) + ")";
        overlayContext.shadowBlur = (6 + pulse * 5) / getOverlayScale();
      }
      overlayContext.fill();
      overlayContext.stroke();
      overlayContext.shadowBlur = 0;
    });
    overlayContext.restore();
  }

  function drawHoverEdge(points, edgeIndex, color) {
    if (edgeIndex < 0 || edgeIndex >= points.length) return;
    const start = points[edgeIndex];
    const end = points[(edgeIndex + 1) % points.length];
    const pulse = state.hoverPulse;
    overlayContext.save();
    overlayContext.beginPath();
    overlayContext.moveTo(start[0], start[1]);
    overlayContext.lineTo(end[0], end[1]);
    overlayContext.lineWidth = (state.boxStrokeWidth + 2 + pulse * 1.5) / getOverlayScale();
    overlayContext.strokeStyle = colorWithAlpha(color, 0.72 + pulse * 0.2);
    overlayContext.shadowColor = colorWithAlpha(color, 0.44 + pulse * 0.2);
    overlayContext.shadowBlur = (6 + pulse * 5) / getOverlayScale();
    overlayContext.stroke();
    overlayContext.restore();
  }

  function renderOverlayNow() {
    syncOverlayCanvasSizeIfNeeded();
    clearOverlayCanvas();
    if (!state.currentImage || !els.mainImage.naturalWidth) return;
    const dpr = window.devicePixelRatio || 1;
    overlayContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    overlayContext.translate(state.panX, state.panY);
    overlayContext.scale(state.zoom, state.zoom);
    const scale = state.zoom;
    const labelBounds = {
      left: -state.panX / scale,
      top: -state.panY / scale,
      right: (els.overlayCanvas.clientWidth - state.panX) / scale,
      bottom: (els.overlayCanvas.clientHeight - state.panY) / scale
    };
    const objects = currentObjects();
    const containerBboxes = state.showContainedBoxes ? getFilteredContainerBboxes(objects) : [];
    objects.forEach(function eachObject(obj, index) {
      const active = state.allObjectsSelected || index === state.selectedObjectIndex;
      if (!active && !isObjectVisibleInOverlay(obj, index, objects, containerBboxes)) return;
      const points = bboxToPoints(obj.bbox);
      const color = getObjectColor(obj, index);
      const hovered = index === state.selectedObjectIndex && !state.drag && !state.pan;
      if (state.showBoxes || active) {
        drawPolygon(points, color, "rgba(37,99,235,0.14)", active, hovered);
        if (hovered && state.hoverTarget.kind === "edge") drawHoverEdge(points, state.hoverTarget.index, color);
        drawObjectLabel(overlayContext, points, obj, index, scale, labelBounds);
      }
      if (state.showKeypoints) {
        const keypoints = getObjectKeypointPoints(obj);
        drawKeypoints(keypoints, color, active);
        if (state.showKeypointLabels) {
          drawKeypointLabels(keypoints, obj, active);
        }
      }
    });
    if (state.editMode && state.showBoxes) {
      drawHandles();
    }
  }

  function renderOverlay() {
    if (currentObject() && !state.hoverAnimationFrame && !state.drag && !state.pan && !state.batchPreview) {
      state.hoverAnimationFrame = window.requestAnimationFrame(animateHoverEffect);
    }
    if (state.overlayFrame) return;
    state.overlayFrame = window.requestAnimationFrame(function onframe() {
      state.overlayFrame = 0;
      renderOverlayNow();
    });
  }

  function cancelDeferredRender() {
    if (state.overlayFrame) {
      window.cancelAnimationFrame(state.overlayFrame);
      state.overlayFrame = 0;
    }
  }

  function renderImageChrome() {
    renderObjects();
    renderEditor();
    renderImageNavButtons();
    renderBoxVisibilityToggle();
    renderFillToggle();
    renderKeypointVisibilityToggle();
    renderKeypointLabelToggle();
    renderLabelZoomControls();
    renderSliderValues();
    renderImageInfo();
    applyZoom();
  }

  function renderSwitchChrome() {
    renderImageNavButtons();
    renderBoxVisibilityToggle();
    renderFillToggle();
    renderKeypointVisibilityToggle();
    renderKeypointLabelToggle();
    renderLabelZoomControls();
    renderSliderValues();
    renderImageInfo();
    applyZoom();
  }

  function renderAll() {
    renderObjects();
    renderEditor();
    renderOverlay();
    renderImageNavButtons();
    renderBoxVisibilityToggle();
    renderFillToggle();
    renderKeypointVisibilityToggle();
    renderKeypointLabelToggle();
    renderLabelZoomControls();
    renderSliderValues();
    renderImageInfo();
    applyZoom();
  }

  function renderFull() {
    window.yoloExporter?.markChanged();
    renderBatchPreviewMode();
    renderImageControls();
    renderAll();
  }

  function scrollCurrentImageIntoView() {
    const index = state.filteredImageNames.indexOf(state.currentImage);
    if (index < 0) return;
    if (state.imageListScrollFrame) {
      window.cancelAnimationFrame(state.imageListScrollFrame);
    }
    state.imageListScrollFrame = window.requestAnimationFrame(function onframe() {
      state.imageListScrollFrame = 0;
      imageListView.scrollIntoView(index);
    });
  }

  function scrollSelectedObjectIntoView() {
    objectListView.scrollIntoView(state.selectedObjectIndex);
  }

  function preloadAdjacentImages() {
    const index = state.currentImageIndex;
    if (index < 0) return;
    [index - 3, index - 2, index - 1, index + 1, index + 2, index + 3].forEach(function eachIndex(nextIndex) {
      const name = state.imageNames[nextIndex];
      if (!name || preloadImages.has(name)) return;
      const image = new Image();
      preloadImages.set(name, image);
      image.src = imageUrl(name);
    });
    if (preloadImages.size > 12) {
      const keep = new Set();
      for (let offset = -4; offset <= 4; offset += 1) {
        const name = state.imageNames[index + offset];
        if (name) keep.add(name);
      }
      Array.from(preloadImages.keys()).forEach(function cleanup(name) {
        if (!keep.has(name)) preloadImages.delete(name);
      });
    }
  }

  function selectImage(name, options) {
    scheduleDraftSave();
    const nextName = name || "";
    if (nextName && nextName === state.currentImage) {
      updateImageSelection();
      if (options && options.scrollList) {
        scrollCurrentImageIntoView();
      }
      return;
    }

    openedBatchImage = "";
    els.canvasCategoryChoices.hidden = true;
    cancelDeferredRender();
    setHoverTarget({ kind: "none", index: -1 });
    state.pendingKeypointPlacement = null;
    state.currentImage = nextName;
    state.currentImageIndex = nextName ? state.imageNames.indexOf(nextName) : -1;
    state.selectedObjectIndex = -1;
    state.allObjectsSelected = false;
    updateImageSelection();
    if (window.AttributeUI.enabled()) {
      state.selectedObjectIndex = currentObjects().findIndex(obj => matchesAppliedOverlayFilter(obj));
      renderObjects();
      renderEditor();
    }
    if (options && options.scrollList) {
      scrollCurrentImageIntoView();
    }

    if (state.currentImage) {
      clearOverlayCanvas();
      els.mainImage.src = imageUrl(state.currentImage);
      els.mainImage.alt = state.currentImage;
      els.emptyState.style.display = "none";
      setStatus("", 72);
    } else {
      els.mainImage.removeAttribute("src");
      els.emptyState.style.display = "grid";
      clearOverlayCanvas();
      renderImageChrome();
      return;
    }

    renderSwitchChrome();
  }

  function selectAdjacentImage(step) {
    const name = getAdjacentFilteredImage(state.imageNames, state.filteredImageNames, state.currentImage, step);
    if (name) selectImage(name, { scrollList: true });
  }

  function selectObject(index, selectAll = false) {
    scheduleDraftSave();
    if (state.pendingKeypointPlacement && state.pendingKeypointPlacement.objectIndex !== index) {
      state.pendingKeypointPlacement = null;
    }
    state.selectedObjectIndex = index;
    state.allObjectsSelected = selectAll;
    objectListView.rerender(state.selectedObjectIndex);
    renderEditor();
    renderBoxVisibilityToggle();
    renderOverlay();
    scrollSelectedObjectIntoView();
  }

  function cancelCanvasSelection() {
    const hadSelection = state.allObjectsSelected || state.selectedObjectIndex >= 0
      || !!state.pendingKeypointPlacement
      || !!state.drag
      || !!state.pan
      || state.hoverTarget.kind !== "none";
    state.selectedObjectIndex = -1;
    state.allObjectsSelected = false;
    state.pendingKeypointPlacement = null;
    state.drag = null;
    state.pan = null;
    state.suppressNextClick = false;
    els.canvasShell.classList.remove("is-panning", "is-object-target");
    setHoverTarget({ kind: "none", index: -1 });
    objectListView.rerender(-1);
    renderEditor();
    renderBoxVisibilityToggle();
    renderOverlay();
    if (hadSelection) scheduleDraftSave();
    return hadSelection;
  }

  function updateEditorBboxInputs() {
    const obj = currentObject();
    if (!obj) return;
    const inputs = els.bboxGrid.querySelectorAll("input");
    inputs.forEach(function eachInput(input, index) {
      input.value = String(obj.bbox[index]);
    });
  }

  function updateEditorKeypointInputs(keypointIndex) {
    const obj = currentObject();
    if (!obj || !obj.keypoints || !Array.isArray(obj.keypoints.points)) return;
    const point = obj.keypoints.points[keypointIndex];
    if (isMissingKeypoint(point)) return;
    const row = els.keypointList.querySelector('[data-keypoint-index="' + keypointIndex + '"]');
    if (!row) return;
    const xInput = row.querySelector('[data-keypoint-field="x"]');
    const yInput = row.querySelector('[data-keypoint-field="y"]');
    if (xInput) xInput.value = String(point[0]);
    if (yInput) yInput.value = String(point[1]);
  }

  function clampCurrentObjectsToImage() {
    const width = els.mainImage.naturalWidth || 0;
    const height = els.mainImage.naturalHeight || 0;
    if (!width || !height) return;
    currentObjects().forEach(function clampObject(obj) {
      obj.bbox = clampBboxToImage(obj.bbox, width, height);
    });
  }

  function applyEditor() {
    if (!state.editMode) return;
    const obj = currentObject();
    if (!obj) return;
    const inputs = Array.from(els.bboxGrid.querySelectorAll("input"));
    const next = inputs.map(function toNumber(input) {
      return Number(input.value);
    });
    if (next.length !== 8 || next.some(function invalid(value) { return !Number.isFinite(value); })) {
      setStatus("bbox 必须保持 8 个有效数字", 0);
      return;
    }
    recordUndoSnapshot();
    obj.labels = els.labelsEditor.value
      .split(/\r?\n/)
      .map(function trim(item) {
        return item.trim();
      })
      .filter(Boolean);
    const width = els.mainImage.naturalWidth || 0;
    const height = els.mainImage.naturalHeight || 0;
    obj.bbox = width && height ? clampBboxToImage(next, width, height) : next;
    refreshImageMeta(state.currentImage);
    refreshLabelOptions();
    renderImageControls();
    setStatus("已应用修改", 100);
    renderAll();
  }

  function applyKeypointEditor() {
    if (!state.editMode) return;
    const obj = currentObject();
    if (!obj) return;
    const keypoints = ensureObjectKeypoints(obj);
    const rows = Array.from(els.keypointList.querySelectorAll(".keypoint-row"));
    const values = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const pointIndex = Number(row.dataset.keypointIndex);
      const x = Number(row.querySelector('[data-keypoint-field="x"]').value);
      const y = Number(row.querySelector('[data-keypoint-field="y"]').value);
      if (!Number.isInteger(pointIndex) || !Number.isFinite(x) || !Number.isFinite(y)) {
        setStatus("关键点坐标必须是有效数字", 0);
        return;
      }
      values.push({ row, pointIndex, x, y });
    }
    recordUndoSnapshot();
    values.forEach(function applyKeypointValue(value) {
      const row = value.row;
      const pointIndex = value.pointIndex;
      const x = value.x;
      const y = value.y;
      keypoints.points[pointIndex] = [x, y];
      const name = row.querySelector('[data-keypoint-field="name"]').value.trim();
      keypoints.names[pointIndex] = name || getDefaultKeypointName(pointIndex);
    });
    refreshImageMeta(state.currentImage);
    setStatus("已应用关键点修改", 100);
    renderOverlay();
  }

  function addKeypoint() {
    if (!state.editMode) return;
    const obj = currentObject();
    if (!obj) return;
    if (isKeypointPlacementPending()) {
      state.pendingKeypointPlacement = null;
      renderKeypointPlacementButton();
      setStatus("已取消新增关键点", 100);
      return;
    }
    state.pendingKeypointPlacement = {
      image: state.currentImage,
      objectIndex: state.selectedObjectIndex
    };
    renderKeypointPlacementButton();
    setStatus("请在图像上点击，选择新关键点的位置", 100);
  }

  function placePendingKeypoint(imageX, imageY) {
    if (!state.editMode) return false;
    const request = state.pendingKeypointPlacement;
    if (!request) return false;
    if (request.image !== state.currentImage || request.objectIndex !== state.selectedObjectIndex) {
      state.pendingKeypointPlacement = null;
      renderKeypointPlacementButton();
      return false;
    }

    const width = els.mainImage.naturalWidth || 0;
    const height = els.mainImage.naturalHeight || 0;
    if (imageX < 0 || imageY < 0 || imageX > width || imageY > height) {
      setStatus("请在图像范围内点击放置关键点", 0);
      return true;
    }

    const obj = currentObjects()[request.objectIndex];
    if (!obj) {
      state.pendingKeypointPlacement = null;
      renderKeypointPlacementButton();
      setStatus("目标 object 已不存在，已取消新增关键点", 0);
      return true;
    }

    recordUndoSnapshot();
    const keypoints = ensureObjectKeypoints(obj);
    let pointIndex = keypoints.points.findIndex(isMissingKeypoint);
    if (pointIndex < 0) pointIndex = keypoints.points.length;
    keypoints.points[pointIndex] = [Math.round(imageX), Math.round(imageY)];
    if (!keypoints.names[pointIndex]) keypoints.names[pointIndex] = getDefaultKeypointName(pointIndex);
    state.selectedObjectIndex = request.objectIndex;
    state.pendingKeypointPlacement = null;
    refreshImageMeta(state.currentImage);
    renderImageControls();
    setStatus("已新增关键点", 100);
    renderAll();
    return true;
  }

  function deleteKeypoint(pointIndex) {
    if (!state.editMode) return;
    const obj = currentObject();
    if (!obj || !obj.keypoints || !Array.isArray(obj.keypoints.points)) return;
    if (!Number.isInteger(pointIndex) || pointIndex < 0 || pointIndex >= obj.keypoints.points.length) return;
    // Keep the original slot so fixed-index keypoint names remain aligned.
    recordUndoSnapshot();
    obj.keypoints.points[pointIndex] = ["null"];
    refreshImageMeta(state.currentImage);
    renderImageControls();
    setStatus("已删除关键点", 100);
    renderAll();
  }

  function addObject(boxType) {
    if (!canInsertObject()) return;
    const width = els.mainImage.naturalWidth;
    const height = els.mainImage.naturalHeight;
    let viewLeft = Math.max(0, -state.panX / state.zoom);
    let viewTop = Math.max(0, -state.panY / state.zoom);
    let viewRight = Math.min(width, (els.canvasShell.clientWidth - state.panX) / state.zoom);
    let viewBottom = Math.min(height, (els.canvasShell.clientHeight - state.panY) / state.zoom);
    if (viewRight <= viewLeft || viewBottom <= viewTop) {
      resetImageView();
      viewLeft = viewTop = 0;
      viewRight = width;
      viewBottom = height;
    }
    const left = Math.floor(viewLeft + (viewRight - viewLeft) * 0.35);
    const top = Math.floor(viewTop + (viewBottom - viewTop) * 0.35);
    const right = Math.ceil(viewLeft + (viewRight - viewLeft) * 0.65);
    const bottom = Math.ceil(viewTop + (viewBottom - viewTop) * 0.65);
    insertObject({
      labels: ["new_object"],
      bbox: [left, top, right, top, right, bottom, left, bottom],
      // box_type controls vertex editing: rectangle keeps perpendicular edges, quadrilateral is free-form.
      attrs: { box_type: boxType }
    }, boxType === "rectangle" ? "已新增矩形框" : "已新增四点框");
  }

  function canInsertObject() {
    return state.editMode && !state.batchPreview && !state.drag && !state.pan
      && !!state.data?.[state.currentImage] && els.mainImage.complete && els.mainImage.naturalWidth > 0;
  }

  function insertObject(object, status) {
    const objects = currentObjects();
    recordUndoSnapshot();
    objects.push(object);
    state.selectedObjectIndex = objects.length - 1;
    state.allObjectsSelected = false;
    state.pendingKeypointPlacement = null;
    refreshImageMeta(state.currentImage);
    refreshLabelOptions();
    renderImageControls();
    setStatus(status, 100);
    renderAll();
  }

  function getPasteOffset(coordinates, limit, distance) {
    const forward = limit - Math.max(...coordinates);
    const backward = Math.min(...coordinates);
    if (forward >= distance || forward >= backward) return Math.min(forward, distance);
    return -Math.min(backward, distance);
  }

  function pasteCopiedObject() {
    const { bbox } = copiedObject;
    const width = els.mainImage.naturalWidth;
    const height = els.mainImage.naturalHeight;
    if (bbox.some((value, index) => value < 0 || value > (index % 2 === 0 ? width : height))) {
      setStatus("复制的框超出当前图片范围", 0);
      return;
    }
    const distance = Math.round(16 / state.zoom);
    const dx = getPasteOffset([bbox[0], bbox[2], bbox[4], bbox[6]], width, distance);
    const dy = getPasteOffset([bbox[1], bbox[3], bbox[5], bbox[7]], height, distance);
    const object = cloneData(copiedObject);
    object.bbox = bbox.map((value, index) => value + (index % 2 === 0 ? dx : dy));
    object.keypoints?.points.forEach(point => {
      if (isMissingKeypoint(point)) return;
      point[0] += dx;
      point[1] += dy;
    });
    insertObject(object, dx || dy ? "已粘贴标注框" : "已粘贴标注框，框已占满图片");
  }

  function deleteObject() {
    if (!state.editMode || state.batchPreview || state.drag || state.pan) return;
    const objects = currentObjects();
    if (!objects.length || (!state.allObjectsSelected && !currentObject())) return;
    const deletedCount = state.allObjectsSelected ? objects.length : 1;
    recordUndoSnapshot();
    if (state.allObjectsSelected) objects.length = 0;
    else objects.splice(state.selectedObjectIndex, 1);
    state.allObjectsSelected = false;
    state.pendingKeypointPlacement = null;
    state.selectedObjectIndex = Math.min(state.selectedObjectIndex, objects.length - 1);
    refreshImageMeta(state.currentImage);
    refreshLabelOptions();
    renderImageControls();
    setStatus("已删除 " + deletedCount + " 个框", 100);
    renderAll();
  }

  function applyViewTransform() {
    els.stage.style.transform = "translate(" + state.panX + "px, " + state.panY + "px) scale(" + state.zoom + ")";
    els.imageInfoZoom.textContent = Math.round(state.zoom * 100) + "%";
    renderOverlay();
  }

  function applyImageAdjustments() {
    const settings = {};
    imageAdjustmentControls.forEach(function collectAdjustment(control) {
      settings[control.name] = state[control.stateKey];
    });
    document.getElementById("imageSharpenKernel").setAttribute("kernelMatrix", getSharpenKernel(settings.sharpness).join(" "));
    els.canvasShell.style.setProperty("--viewer-image-filter", getImageAdjustmentFilter(settings));
  }

  function applyZoom() {
    state.zoom = clampZoom(state.zoom);
    if (state.viewFrame) return;
    state.viewFrame = window.requestAnimationFrame(function onframe() {
      state.viewFrame = 0;
      applyViewTransform();
    });
  }

  function zoomAt(clientX, clientY, nextZoom) {
    const oldZoom = state.zoom;
    const newZoom = clampZoom(nextZoom);
    if (newZoom === oldZoom) return;

    const rect = els.canvasShell.getBoundingClientRect();
    const offsetX = clientX - rect.left;
    const offsetY = clientY - rect.top;
    const imageX = (offsetX - state.panX) / oldZoom;
    const imageY = (offsetY - state.panY) / oldZoom;

    state.zoom = newZoom;
    state.panX = offsetX - imageX * newZoom;
    state.panY = offsetY - imageY * newZoom;
    applyZoom();
  }

  function wheelZoom(event) {
    if (state.batchPreview) return;
    if (els.canvasCategoryChoices.contains(event.target)) return;
    els.canvasCategoryChoices.hidden = true;
    if (!state.currentImage || !els.mainImage.naturalWidth) return;
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * 0.0015);
    zoomAt(event.clientX, event.clientY, state.zoom * factor);
  }

  function getImageCoordsFromClient(clientX, clientY) {
    const rect = els.canvasShell.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.panX) / state.zoom,
      y: (clientY - rect.top - state.panY) / state.zoom
    };
  }

  function startPan(event) {
    if (state.batchPreview) return;
    if (els.canvasCategoryChoices.contains(event.target)) return;
    if (event.button !== 0 || state.drag || !state.currentImage) return;
    els.canvasShell.classList.remove("is-object-target");
    setHoverTarget({ kind: "none", index: -1 });
    if (isKeypointPlacementPending()) {
      if (event.target.closest && event.target.closest("button, input, textarea, select")) return;
      event.preventDefault();
      return;
    }
    const coords = getImageCoordsFromClient(event.clientX, event.clientY);
    if (findCanvasCategory(coords)) return;
    const keypointIndex = state.editMode && state.showKeypoints ? findKeypointHit(coords.x, coords.y) : -1;
    if (keypointIndex >= 0) {
      event.preventDefault();
      recordUndoSnapshot();
      state.drag = { kind: "keypoint", objectIndex: state.selectedObjectIndex, pointIndex: keypointIndex };
      els.canvasShell.setPointerCapture(event.pointerId);
      return;
    }
    const handleIndex = state.editMode && state.showBoxes ? findHandleHit(coords.x, coords.y) : -1;
    const preferredObjectIndex = state.editMode ? pickObjectAtPoint(coords.x, coords.y) : -1;
    if (preferredObjectIndex >= 0 && preferredObjectIndex !== state.selectedObjectIndex
      && handleIndex < 0) {
      event.preventDefault();
      selectObject(preferredObjectIndex);
      return;
    }
    if (handleIndex >= 0) {
      event.preventDefault();
      recordUndoSnapshot();
      state.drag = { kind: "bbox", objectIndex: state.selectedObjectIndex, pointIndex: handleIndex };
      els.canvasShell.setPointerCapture(event.pointerId);
      return;
    }

    const edgeIndex = state.editMode && state.showBoxes ? findRectangleEdgeHit(coords.x, coords.y) : -1;
    if (edgeIndex >= 0) {
      event.preventDefault();
      recordUndoSnapshot();
      state.drag = { kind: "bbox-edge", objectIndex: state.selectedObjectIndex, edgeIndex };
      els.canvasShell.setPointerCapture(event.pointerId);
      return;
    }

    const hitIndex = state.editMode ? pickObjectAtPoint(coords.x, coords.y) : -1;
    if (hitIndex >= 0) {
      event.preventDefault();
      if (hitIndex !== state.selectedObjectIndex) {
        selectObject(hitIndex);
        return;
      }
      recordUndoSnapshot();
      state.drag = {
        kind: "object",
        objectIndex: hitIndex,
        startX: coords.x,
        startY: coords.y,
        bbox: currentObjects()[hitIndex].bbox.slice()
      };
      els.canvasShell.setPointerCapture(event.pointerId);
      return;
    }

    if (event.target.closest && event.target.closest("button, input, textarea, select")) return;
    event.preventDefault();
    state.pan = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: state.panX,
      top: state.panY,
      moved: false
    };
    els.canvasShell.classList.add("is-panning");
    els.canvasShell.setPointerCapture(event.pointerId);
  }

  function movePan(event) {
    if (!state.drag && !state.pan) updateObjectPointerCursor(event);
    if (state.editMode && state.drag) {
      draftDataRevision += 1;
      const obj = currentObjects()[state.drag.objectIndex];
      if (!obj) return;
      const coords = getImageCoordsFromClient(event.clientX, event.clientY);
      if (state.drag.kind === "keypoint") {
        const keypoints = ensureObjectKeypoints(obj);
        keypoints.points[state.drag.pointIndex] = [Math.round(coords.x), Math.round(coords.y)];
        updateEditorKeypointInputs(state.drag.pointIndex);
        renderOverlay();
        return;
      }
      if (state.drag.kind === "object") {
        const width = els.mainImage.naturalWidth || 0;
        const height = els.mainImage.naturalHeight || 0;
        obj.bbox = width && height
          ? translateBboxWithinImage(state.drag.bbox, coords.x - state.drag.startX, coords.y - state.drag.startY, width, height)
          : translateBbox(state.drag.bbox, coords.x - state.drag.startX, coords.y - state.drag.startY);
      } else if (getObjectBoxType(obj) === "rectangle" && state.drag.kind === "bbox-edge") {
        obj.bbox = setRectangleEdgePosition(obj.bbox, state.drag.edgeIndex, Math.round(coords.x), Math.round(coords.y));
      } else if (getObjectBoxType(obj) === "rectangle") {
        obj.bbox = setRectangleHandlePosition(obj.bbox, state.drag.pointIndex, Math.round(coords.x), Math.round(coords.y));
      } else {
        const base = state.drag.pointIndex * 2;
        obj.bbox[base] = Math.round(coords.x);
        obj.bbox[base + 1] = Math.round(coords.y);
      }
      const width = els.mainImage.naturalWidth || 0;
      const height = els.mainImage.naturalHeight || 0;
      if (width && height) obj.bbox = clampBboxToImage(obj.bbox, width, height);
      updateEditorBboxInputs();
      renderBboxDimensions(obj);
      renderOverlay();
      return;
    }

    if (!state.pan) return;
    const dx = event.clientX - state.pan.x;
    const dy = event.clientY - state.pan.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) {
      state.pan.moved = true;
      state.suppressNextClick = true;
    }
    state.panX = state.pan.left + dx;
    state.panY = state.pan.top + dy;
    applyZoom();
  }

  function endPan() {
    if (state.drag) draftDataRevision += 1;
    state.drag = null;
    scheduleDraftSave();
    if (!state.pan) return;
    state.pan = null;
    els.canvasShell.classList.remove("is-panning");
    window.setTimeout(function resetClick() {
      state.suppressNextClick = false;
    }, 0);
  }

  function resetImageView() {
    const width = els.mainImage.naturalWidth || 0;
    const height = els.mainImage.naturalHeight || 0;
    if (!width || !height) {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      if (state.viewFrame) {
        window.cancelAnimationFrame(state.viewFrame);
        state.viewFrame = 0;
      }
      applyViewTransform();
      return;
    }
    const availableWidth = els.canvasShell.clientWidth - 24;
    const availableHeight = els.canvasShell.clientHeight - 24;
    state.zoom = Math.min(1, availableWidth / width, availableHeight / height);
    state.panX = Math.round((els.canvasShell.clientWidth - width * state.zoom) / 2);
    state.panY = Math.round((els.canvasShell.clientHeight - height * state.zoom) / 2);
    if (state.viewFrame) {
      window.cancelAnimationFrame(state.viewFrame);
      state.viewFrame = 0;
    }
    applyViewTransform();
  }

  function refreshLabelZoom() {
    if (state.labelZoom && !state.batchPreview && els.mainImage.complete) focusLabelsView();
  }

  function focusLabelsView() {
    const imageWidth = els.mainImage.naturalWidth || 0;
    const imageHeight = els.mainImage.naturalHeight || 0;
    const objects = currentObjects();
    const containers = state.showContainedBoxes ? getFilteredContainerBboxes(objects) : [];
    const visible = objects.filter((obj, index) => index === state.selectedObjectIndex
      || (state.showBoxes && isObjectVisibleInOverlay(obj, index, objects, containers)));
    const bounds = getLabelZoomBounds(visible, state.labelZoomSize, imageWidth, imageHeight);
    if (!bounds) {
      resetImageView();
      return;
    }
    const availableWidth = Math.max(1, els.canvasShell.clientWidth - 24);
    const availableHeight = Math.max(1, els.canvasShell.clientHeight - 24);
    const boundsWidth = Math.max(1, bounds.right - bounds.left);
    const boundsHeight = Math.max(1, bounds.bottom - bounds.top);
    state.zoom = clampZoom(Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight));
    state.panX = Math.round(els.canvasShell.clientWidth / 2 - ((bounds.left + bounds.right) / 2) * state.zoom);
    state.panY = Math.round(els.canvasShell.clientHeight / 2 - ((bounds.top + bounds.bottom) / 2) * state.zoom);
    if (state.viewFrame) {
      window.cancelAnimationFrame(state.viewFrame);
      state.viewFrame = 0;
    }
    applyViewTransform();
  }

  function resetView() {
    if (state.labelZoom) {
      focusLabelsView();
      return;
    }
    resetImageView();
  }

  async function copyJson() {
    const text = exportText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setStatus("已复制 JSON", 100);
    } catch (error) {
      els.jsonInput.value = text;
      els.jsonInput.select();
      setStatus("当前浏览器不允许直接复制，已选中文本", 100);
    }
  }

  function downloadJson() {
    const text = exportText();
    if (!text) return;
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "annotations_det_edited.json";
    link.click();
    URL.revokeObjectURL(link.href);
    setStatus("已导出 JSON", 100);
  }

  function toggleEditMode() {
    endPan();
    state.editMode = !state.editMode;
    state.pendingKeypointPlacement = null;
    els.canvasShell.classList.remove("is-object-target");
    setHoverTarget({ kind: "none", index: -1 });
    renderEditor();
    renderOverlay();
    setStatus(state.editMode ? "已开启标注编辑" : "已关闭标注编辑", 100);
  }

  function toggleLabelZoom() {
    state.labelZoom = !state.labelZoom;
    renderLabelZoomControls();
    resetView();
    setStatus(state.labelZoom ? "已开启按标签缩放" : "已关闭按标签缩放", 100);
  }

  function updateLabelZoomSize(value) {
    state.labelZoomSize = normalizeLabelZoomSize(value, state.labelZoomSize);
    renderLabelZoomControls();
    if (state.labelZoom) resetView();
  }

  function toggleImageExportSelection(name, checked) {
    if (checked) {
      state.selectedImages.add(name);
    } else {
      state.selectedImages.delete(name);
    }
  }

  function selectedExportNames() {
    return state.imageNames.filter(function filterSelected(name) {
      return state.selectedImages.has(name);
    });
  }

  function safeRelativeImagePath(name) {
    const normalized = normalizeImagePath(name).replace(/^\/+/, "");
    const parts = normalized.split("/").filter(function keepPart(part) {
      return part && part !== "." && part !== "..";
    });
    return parts.join("/");
  }

  async function readImageBlob(name, sourceDirectory) {
    if (sourceDirectory) {
      let directory = sourceDirectory;
      const parts = safeRelativeImagePath(name).split("/");
      const fileName = parts.pop();
      for (const part of parts) {
        directory = await directory.getDirectoryHandle(part);
      }
      const fileHandle = await directory.getFileHandle(fileName);
      return fileHandle.getFile();
    }
    const response = await fetch(imageUrl(name));
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.blob();
  }

  async function writeImageBlob(root, name, blob) {
    let directory = await root.getDirectoryHandle("images", { create: true });
    const parts = safeRelativeImagePath(name).split("/");
    const fileName = parts.pop();
    for (const part of parts) {
      directory = await directory.getDirectoryHandle(part, { create: true });
    }
    const fileHandle = await directory.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
  }

  async function exportSelected() {
    const names = selectedExportNames();
    if (!names.length) {
      setStatus("请先勾选要导出的图片", 0);
      return;
    }
    if (!window.showDirectoryPicker) {
      setStatus("当前浏览器不支持选择目录导出，请使用 Chrome 或 Edge", 0);
      return;
    }
    try {
      const root = await window.showDirectoryPicker({ mode: "readwrite" });
      let sourceDirectory = null;
      const failed = [];
      for (let index = 0; index < names.length; index += 1) {
        const name = names[index];
        try {
          const blob = await readImageBlob(name, sourceDirectory);
          await writeImageBlob(root, name, blob);
        } catch (error) {
          if (!sourceDirectory) {
            sourceDirectory = await window.showDirectoryPicker({ mode: "read" });
            try {
              const blob = await readImageBlob(name, sourceDirectory);
              await writeImageBlob(root, name, blob);
            } catch (retryError) {
              failed.push(name);
            }
          } else {
            failed.push(name);
          }
        }
        setStatus("正在导出图片... " + (index + 1) + "/" + names.length, Math.round(((index + 1) / names.length) * 90));
      }
      const exportData = {};
      names.forEach(function copySelectedData(name) {
        if (!failed.includes(name)) exportData[name] = state.data[name];
      });
      const jsonHandle = await root.getFileHandle("annotations_det_edited.json", { create: true });
      const writable = await jsonHandle.createWritable();
      await writable.write(JSON.stringify(exportData, null, 2));
      await writable.close();
      setStatus(failed.length ? "导出完成，失败 " + failed.length + " 张图片" : "导出完成，共 " + names.length + " 张图片", 100);
    } catch (error) {
      if (error && error.name === "AbortError") {
        setStatus("已取消导出", 0);
      } else {
        setStatus("导出失败: " + (error.message || error), 0);
      }
    }
  }

  function formatJson() {
    try {
      els.jsonInput.value = JSON.stringify(JSON.parse(els.jsonInput.value), null, 2);
      setStatus("已格式化 JSON", 100);
    } catch (error) {
      setStatus("格式化失败: " + error.message, 0);
    }
  }

  function shouldIgnoreImageShortcut(event) {
    const target = event.target;
    if (!target || !target.tagName) return false;
    if (target.isContentEditable) return true;
    return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
  }

  function handleImageListClick(event) {
    const button = event.target.closest ? event.target.closest("button[data-image-index]") : null;
    if (!button || !els.imageList.contains(button)) return;
    const index = Number(button.dataset.imageIndex);
    const name = state.filteredImageNames[index];
    if (typeof name === "string") {
      if (state.batchPreview) setBatchPreview(false);
      selectImage(name);
    }
  }

  function handleObjectListClick(event) {
    const button = event.target.closest ? event.target.closest("button[data-object-index]") : null;
    if (!button || !els.objectList.contains(button)) return;
    const index = Number(button.dataset.objectIndex);
    if (index === state.selectedObjectIndex) {
      cancelCanvasSelection();
      return;
    }
    selectObject(index);
    const obj = currentObject();
    if (!obj || state.batchPreview || !els.mainImage.complete
      || !(els.mainImage.naturalWidth > 0)) return;
    const canvasWidth = els.canvasShell.clientWidth;
    const canvasHeight = els.canvasShell.clientHeight;
    if (els.mainImage.naturalWidth * state.zoom <= canvasWidth
      && els.mainImage.naturalHeight * state.zoom <= canvasHeight) return;
    const xs = obj.bbox.filter((_, index) => index % 2 === 0);
    const ys = obj.bbox.filter((_, index) => index % 2 === 1);
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
    state.panX = canvasWidth / 2 - centerX * state.zoom;
    state.panY = canvasHeight / 2 - centerY * state.zoom;
    applyViewTransform();
  }

  function stopPointerBubble(event) {
    event.stopPropagation();
  }

  els.copyJsonBtn.addEventListener("click", copyJson);
  els.downloadJsonBtn.addEventListener("click", downloadJson);
  els.exportSelectedBtn.addEventListener("click", exportSelected);
  els.batchPreviewBtn.addEventListener("click", function onBatchPreviewToggle() {
    setBatchPreview(!state.batchPreview);
  });
  function applyBatchLayout() {
    state.batchColumns = normalizeBatchGridSize(els.batchColumnsInput.value);
    state.batchRows = normalizeBatchGridSize(els.batchRowsInput.value);
    els.batchColumnsInput.value = String(state.batchColumns);
    els.batchRowsInput.value = String(state.batchRows);
    if (state.batchPreview) renderBatchPreview();
    scheduleDraftSave();
  }
  els.batchColumnsInput.addEventListener("change", applyBatchLayout);
  els.batchRowsInput.addEventListener("change", applyBatchLayout);
  function scheduleBatchPreviewRender() {
    if (!state.batchPreview || batchRenderFrame) return;
    batchRenderFrame = window.requestAnimationFrame(() => {
      batchRenderFrame = 0;
      renderBatchPreview();
    });
  }
  els.batchPreviewGrid.addEventListener("scroll", () => {
    if (!state.batchPreview) return;
    state.batchScrollTop = els.batchPreviewGrid.scrollTop;
    scheduleBatchPreviewRender();
  });
  new ResizeObserver(scheduleBatchPreviewRender).observe(els.batchPreviewGrid);
  els.batchProgressRange.addEventListener("input", function onBatchProgressInput() {
    if (!state.batchPreview) return;
    els.batchPreviewGrid.scrollTop = Number(els.batchProgressRange.value);
  });
  els.batchPreviewGrid.addEventListener("click", function onBatchPreviewClick(event) {
    const button = event.target.closest ? event.target.closest("button[data-batch-image-index]") : null;
    if (!button) return;
    const name = button.dataset.batchImageName;
    if (!name || !state.data?.[name]) return;
    setBatchPreview(false);
    selectImage(name, { scrollList: true });
    openedBatchImage = name;
  });
  els.jsonFileInput.addEventListener("change", function onchange(event) {
    const file = event.target.files[0];
    readJsonFile(file);
  });
  els.applyFiltersBtn.addEventListener("click", applyFilters);
  els.clearFiltersBtn.addEventListener("click", clearFilters);
  els.labelSelectButton.addEventListener("click", function onLabelSelectButtonClick() {
    setLabelSelectOpen(els.labelSelectMenu.hidden);
  });
  els.labelSelectMenu.addEventListener("click", function onLabelSelectMenuClick(event) {
    const option = event.target.closest ? event.target.closest("button") : null;
    if (!option) return;
    if (option.dataset.action === "clear-labels") {
      state.labelSelections = [];
    } else if (option.dataset.labelValue) {
      toggleLabelSelection(option.dataset.labelValue);
    }
    if (state.labelSelections.length) els.labelFilter.value = "";
    renderLabelOptions(state.labelOptions);
    setLabelSelectOpen(true);
  });
  els.labelFilter.addEventListener("input", function onLabelFilterInput() {
    renderLabelFilterSuggestions();
    setLabelFilterMenuOpen(!!els.labelFilter.value.trim());
  });
  els.labelFilter.addEventListener("focus", function onLabelFilterFocus() {
    if (els.labelFilter.value.trim()) setLabelFilterMenuOpen(true);
  });
  els.labelFilterMenu.addEventListener("click", function onLabelFilterMenuClick(event) {
    const option = event.target.closest ? event.target.closest("button[data-label-value]") : null;
    if (!option) return;
    toggleLabelSelection(option.dataset.labelValue);
    els.labelFilter.value = "";
    renderLabelOptions(state.labelOptions);
    setLabelFilterMenuOpen(false);
    els.labelFilter.focus();
  });
  els.labelFilterSelections.addEventListener("click", function onLabelFilterSelectionClick(event) {
    const chip = event.target.closest ? event.target.closest("button[data-label-value]") : null;
    if (!chip) return;
    toggleLabelSelection(chip.dataset.labelValue);
    renderLabelOptions(state.labelOptions);
    els.labelFilter.focus();
  });
  document.addEventListener("click", function closeLabelSelectOutside(event) {
    if (!event.composedPath().includes(els.labelSelect)) setLabelSelectOpen(false);
    if (!event.composedPath().includes(els.labelFilterCombobox)) setLabelFilterMenuOpen(false);
  });
  els.labelSelect.addEventListener("keydown", function closeLabelSelectWithEscape(event) {
    if (event.key !== "Escape" || els.labelSelectMenu.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    setLabelSelectOpen(false);
    els.labelSelectButton.focus();
  });
  els.labelFilterCombobox.addEventListener("keydown", function closeLabelFilterWithEscape(event) {
    if (event.key !== "Escape" || els.labelFilterMenu.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    setLabelFilterMenuOpen(false);
    els.labelFilter.focus();
  });
  els.imageMatchMode.addEventListener("change", applyFilters);
  [els.imageFilter, els.labelFilter, els.widthMinFilter, els.widthMaxFilter, els.heightMinFilter, els.heightMaxFilter, els.boxCountMinFilter, els.boxCountMaxFilter]
    .forEach(function bindFilterEnter(input) {
      input.addEventListener("keydown", function onfilterkeydown(event) {
        if (event.key !== "Enter") return;
        event.preventDefault();
        applyFilters();
      });
    });
  els.imageList.addEventListener("click", handleImageListClick);
  els.imageList.addEventListener("change", function onImageSelectionChange(event) {
    const checkbox = event.target.closest ? event.target.closest("input.image-check") : null;
    if (!checkbox) return;
    const index = Number(checkbox.dataset.imageIndex);
    const name = state.filteredImageNames[index];
    if (typeof name === "string") toggleImageExportSelection(name, checkbox.checked);
  });
  els.objectList.addEventListener("click", handleObjectListClick);
  els.prevImageBtn.addEventListener("pointerdown", stopPointerBubble);
  els.nextImageBtn.addEventListener("pointerdown", stopPointerBubble);
  els.prevImageBtn.addEventListener("click", function onprev() {
    selectAdjacentImage(-1);
  });
  els.nextImageBtn.addEventListener("click", function onnext() {
    selectAdjacentImage(1);
  });
  els.mainImage.addEventListener("load", function onload() {
    syncCanvasSize();
    clampCurrentObjectsToImage();
    if (setKnownImageSize(state.currentImage, els.mainImage.naturalWidth || 0, els.mainImage.naturalHeight || 0)) {
      updateKnownSizeText();
      if (hasSizeFilters()) {
        renderImageControls();
      }
    }
    resetView();
    renderSwitchChrome();
    if (state.sizeScanActive) {
      updateImageSizeScanStatus();
      renderAll();
      preloadAdjacentImages();
      return;
    }
    setStatus("", 100);
    renderAll();
    preloadAdjacentImages();
  });
  els.mainImage.addEventListener("error", function onerror() {
    syncCanvasSize();
    renderEditor();
    renderOverlay();
    setStatus("图片加载失败，请检查 prefix: " + state.currentImage, 0);
  });
  els.resetViewBtn.addEventListener("click", function resetCanvasView() {
    state.labelZoom = false;
    renderLabelZoomControls();
    resetImageView();
  });
  els.labelZoomBtn.addEventListener("click", toggleLabelZoom);
  els.labelZoomSizeInput.addEventListener("change", function onLabelZoomSizeChange(event) {
    updateLabelZoomSize(event.target.value);
  });
  els.labelZoomSizeInput.addEventListener("keydown", function onLabelZoomSizeKeydown(event) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    updateLabelZoomSize(event.target.value);
    event.target.blur();
  });
  els.editModeBtn.addEventListener("click", toggleEditMode);
  els.boxVisibilityBtn.addEventListener("click", function onbox() {
    state.showBoxes = !state.showBoxes;
    renderBoxVisibilityToggle();
    refreshLabelZoom();
    renderAnnotationOverlays();
  });
  els.fillToggleBtn.addEventListener("click", function onfill() {
    state.showBoxFill = !state.showBoxFill;
    renderFillToggle();
    renderAnnotationOverlays();
  });
  els.boxLabelBtn.addEventListener("click", function onboxlabels() {
    state.showBoxLabels = !state.showBoxLabels;
    renderBoxVisibilityToggle();
    renderAnnotationOverlays();
  });
  els.showAllBoxesBtn.addEventListener("click", toggleShowAllBoxes);
  els.showContainedBoxesBtn.addEventListener("click", toggleShowContainedBoxes);
  els.keypointVisibilityBtn.addEventListener("click", function onkeypoints() {
    state.showKeypoints = !state.showKeypoints;
    renderKeypointVisibilityToggle();
    renderAnnotationOverlays();
  });
  els.keypointLabelBtn.addEventListener("click", function onkeypointlabels() {
    state.showKeypointLabels = !state.showKeypointLabels;
    renderKeypointLabelToggle();
    renderAnnotationOverlays();
  });
  els.strokeWidthRange.addEventListener("input", function oninput(event) {
    state.boxStrokeWidth = Number(event.target.value) || 2;
    renderSliderValues();
    renderAnnotationOverlays();
  });
  els.strokeWidthReset.addEventListener("click", function resetStrokeWidth() {
    state.boxStrokeWidth = 2;
    renderSliderValues();
    renderAnnotationOverlays();
  });
  els.boxFillOpacityRange.addEventListener("input", function oninput(event) {
    const value = Number(event.target.value);
    state.boxFillOpacity = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 10;
    renderSliderValues();
    renderAnnotationOverlays();
  });
  els.boxFillOpacityReset.addEventListener("click", function resetBoxFillOpacity() {
    state.boxFillOpacity = 10;
    renderSliderValues();
    renderAnnotationOverlays();
  });
  els.labelSizeRange.addEventListener("input", function oninput(event) {
    state.labelFontSize = Number(event.target.value) || 12;
    renderSliderValues();
    renderAnnotationOverlays();
  });
  els.labelSizeReset.addEventListener("click", function resetLabelSize() {
    state.labelFontSize = 12;
    renderSliderValues();
    renderAnnotationOverlays();
  });
  imageAdjustmentControls.forEach(function bindAdjustment(control) {
    document.getElementById(control.name + "Range").addEventListener("input", function onAdjustment(event) {
      const value = Number(event.target.value);
      state[control.stateKey] = Number.isFinite(value) ? Math.max(0, Math.min(control.max, value)) : control.defaultValue;
      renderSliderValues();
      applyImageAdjustments();
    });
    const resetId = "reset" + control.name.charAt(0).toUpperCase() + control.name.slice(1) + "Btn";
    document.getElementById(resetId).addEventListener("click", function resetAdjustment() {
      state[control.stateKey] = control.defaultValue;
      renderSliderValues();
      applyImageAdjustments();
    });
  });
  els.imageAdjustments.querySelectorAll('input[type="range"]').forEach(function bindFineRangeDrag(input) {
    input.addEventListener("pointerdown", function onRangePointerDown(event) {
      if (event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      input.focus();
      input.setPointerCapture(event.pointerId);
      const startX = event.clientX;
      const startValue = Number(input.value);
      const min = Number(input.min);
      const max = Number(input.max);
      const step = Number(input.step);
      const bounds = input.getBoundingClientRect();
      const thumbRadius = 3;
      const trackWidth = bounds.width - thumbRadius * 2;
      const thumbX = bounds.left + thumbRadius + (startValue - min) / (max - min) * trackWidth;
      const startedOnThumb = Math.abs(startX - thumbX) <= thumbRadius;
      let dragged = false;

      function setValue(value) {
        const bounded = Math.max(min, Math.min(max, value));
        const snapped = Math.min(max, min + Math.round((bounded - min) / step) * step);
        if (Number(input.value) === snapped) return;
        input.value = String(snapped);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }

      function onPointerMove(moveEvent) {
        const distance = moveEvent.clientX - startX;
        if (Math.abs(distance) >= 3) dragged = true;
        // Keep fine adjustment independent of the slider's width and full range.
        if (dragged) setValue(startValue + Math.round(distance / 3) * step);
      }

      function onPointerEnd(endEvent) {
        input.removeEventListener("pointermove", onPointerMove);
        input.removeEventListener("pointerup", onPointerEnd);
        input.removeEventListener("pointercancel", onPointerEnd);
        if (endEvent.type !== "pointerup" || dragged || startedOnThumb) return;
        setValue(min + (max - min) * Math.max(0, Math.min(1, (endEvent.clientX - bounds.left - thumbRadius) / trackWidth)));
      }

      input.addEventListener("pointermove", onPointerMove);
      input.addEventListener("pointerup", onPointerEnd);
      input.addEventListener("pointercancel", onPointerEnd);
    });
  });
  document.getElementById("resetImageAdjustmentsBtn").addEventListener("click", function resetImageAdjustments() {
    imageAdjustmentControls.forEach(function resetValue(control) {
      state[control.stateKey] = control.defaultValue;
    });
    renderSliderValues();
    applyImageAdjustments();
  });
  els.addRectangleBtn.addEventListener("click", function addRectangle() {
    addObject("rectangle");
  });
  els.addQuadrilateralBtn.addEventListener("click", function addQuadrilateral() {
    addObject("quadrilateral");
  });
  els.deleteObjectBtn.addEventListener("click", deleteObject);
  els.addKeypointBtn.addEventListener("click", addKeypoint);
  els.applyObjectBtn.addEventListener("click", applyEditor);
  els.labelsEditor.addEventListener("change", applyEditor);
  els.existingLabelPicker.addEventListener("change", () => {
    const picker = els.existingLabelPicker;
    const label = picker.value;
    picker.selectedIndex = 0;
    replaceWithExistingLabel(label);
  });
  els.objectAttrsToggle.addEventListener("click", () => {
    state.showObjectAttrs = !state.showObjectAttrs;
    els.objectAttrsToggle.setAttribute("aria-pressed", String(state.showObjectAttrs));
    renderAnnotationOverlays();
  });
  document.addEventListener("pointerdown", event => {
    if (!els.canvasCategoryChoices.contains(event.target)) els.canvasCategoryChoices.hidden = true;
  }, true);
  els.canvasCategoryChoices.addEventListener("focusout", event => {
    if (!els.canvasCategoryChoices.contains(event.relatedTarget)) els.canvasCategoryChoices.hidden = true;
  });
  els.keypointList.addEventListener("change", applyKeypointEditor);
  els.keypointList.addEventListener("click", function onkeypointaction(event) {
    const button = event.target.closest("[data-keypoint-action]");
    if (!button || button.dataset.keypointAction !== "delete") return;
    const row = button.closest("[data-keypoint-index]");
    if (row) deleteKeypoint(Number(row.dataset.keypointIndex));
  });
  els.canvasShell.addEventListener("wheel", wheelZoom, { passive: false });
  els.canvasShell.addEventListener("pointerdown", startPan);
  els.canvasShell.addEventListener("pointermove", movePan);
  els.canvasShell.addEventListener("pointerup", endPan);
  els.canvasShell.addEventListener("pointercancel", endPan);
  els.canvasShell.addEventListener("pointerleave", function onpointerleave() {
    els.canvasShell.classList.remove("is-object-target");
    setHoverTarget({ kind: "none", index: -1 });
  });
  els.canvasShell.addEventListener("click", function onclick(event) {
    if (els.canvasCategoryChoices.contains(event.target)) return;
    if (event.target.closest("button, input, textarea, select")) return;
    if (state.batchPreview) return;
    if (state.suppressNextClick) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!state.currentImage) return;
    const coords = getImageCoordsFromClient(event.clientX, event.clientY);
    if (placePendingKeypoint(coords.x, coords.y)) return;
    const category = findCanvasCategory(coords);
    if (category) {
      showCanvasCategoryChoices(category);
      return;
    }
    const hitIndex = pickObjectAtPoint(coords.x, coords.y);
    if (hitIndex >= 0) {
      selectObject(hitIndex);
    } else {
      cancelCanvasSelection();
    }
  }, true);
  els.canvasShell.addEventListener("dblclick", event => {
    if (state.batchPreview || !openedBatchImage || state.currentImage !== openedBatchImage
      || !state.filteredImageNames.length || state.suppressNextClick || isKeypointPlacementPending()
      || els.canvasCategoryChoices.contains(event.target)
      || event.target.closest("button, input, textarea, select")) return;
    const coords = getImageCoordsFromClient(event.clientX, event.clientY);
    if (pickObjectAtPoint(coords.x, coords.y) >= 0 || findCanvasCategory(coords)
      || (state.showKeypoints && findKeypointHit(coords.x, coords.y) >= 0)) return;
    event.preventDefault();
    setBatchPreview(true);
  });
  document.addEventListener("keydown", function onkeydown(event) {
    if (document.querySelector("dialog[open]")) return;
    if (isCancelSelectionKey(event.key)) {
      if (!els.canvasCategoryChoices.hidden) {
        els.canvasCategoryChoices.hidden = true;
        event.preventDefault();
        return;
      }
      if (cancelCanvasSelection()) event.preventDefault();
      return;
    }
    if (els.canvasCategoryChoices.contains(event.target)) return;
    if (shouldIgnoreImageShortcut(event)) return;
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === "a" && !state.batchPreview && !state.drag && !state.pan && currentObjects().length) {
        event.preventDefault();
        if (!state.allObjectsSelected) selectObject(-1, true);
        return;
      }
      if (key === "c" && !state.batchPreview && currentObject() && window.getSelection()?.isCollapsed !== false) {
        event.preventDefault();
        copiedObject = cloneData(currentObject());
        setStatus("已复制标注框", 100);
        return;
      }
      if (key === "v" && copiedObject && canInsertObject()) {
        event.preventDefault();
        if (!event.repeat) pasteCopiedObject();
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
      if ((state.editMode || window.AttributeUI.enabled()) && state.undoHistory.size() > 0) {
        event.preventDefault();
        undoLastChange();
      }
      return;
    }
    if (event.key === "Delete") {
      if (state.editMode && !state.batchPreview && (state.allObjectsSelected || currentObject())) {
        event.preventDefault();
        if (!event.repeat) deleteObject();
      }
      return;
    }
    const navigationStep = getImageNavigationStep(event.key);
    if (!navigationStep) return;
    if (state.batchPreview) {
      event.preventDefault();
      moveBatchPreview(navigationStep);
      return;
    }
    event.preventDefault();
    selectAdjacentImage(navigationStep);
  });
  window.addEventListener("resize", function onresize() {
    els.canvasCategoryChoices.hidden = true;
    syncCanvasSize();
    resetView();
    renderAnnotationOverlays();
  });

  window.AttributeUI.attach({
    object: currentObject,
    objects: currentObjects,
    data: () => state.data,
    allObjects: () => Object.entries(state.data || {}).flatMap(([image, entry]) => entry.det.objects.map((object, index) => ({ image, index, object }))),
    index: () => state.selectedObjectIndex,
    batchPreview: () => state.batchPreview,
    canUndo: () => state.undoHistory.size() > 0,
    recordUndo: recordUndoSnapshot,
    refreshObjectAttrs: () => { renderObjectAttrOptions(); renderAnnotationOverlays(); },
    saveDraft: scheduleDraftSave,
    undo: undoLastChange,
    selectObject: selectObject,
    selectFirst: () => selectObject(currentObjects().findIndex(obj => matchesAppliedOverlayFilter(obj))),
    resize: () => { syncCanvasSize(); resetView(); renderAnnotationOverlays(); }
  });
  window.addEventListener("DOMContentLoaded", () => window.attachCropExport({
    canvas: els.canvasShell,
    object: currentObject,
    imageName: () => state.currentImage,
    index: () => state.selectedObjectIndex,
    batchPreview: () => state.batchPreview,
    readImage: name => readImageBlob(name, null)
  }));
  window.addEventListener("DOMContentLoaded", () => {
    window.yoloExporter = window.attachYoloExport({
      data: () => state.data,
      status: setStatus
    });
  });
  renderFull();
  applyImageAdjustments();
  initializingViewer = false;
  restoreDraft();
})();
