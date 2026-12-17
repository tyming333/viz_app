(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ViewerCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const NEGATIVE_LABEL_FILTER = "__viz_negative_sample__";

  function normalizeAdjustment(value, fallback, maximum) {
    const parsed = Number(value);
    return value === undefined || value === null || !Number.isFinite(parsed)
      ? fallback : Math.max(0, Math.min(maximum, parsed));
  }

  function normalizeImagePath(name) {
    return String(name || "").trim().replace(/\\/g, "/");
  }

  function isAbsoluteImagePath(name) {
    const normalized = normalizeImagePath(name);
    return /^[a-z]+:\/\//i.test(normalized)
      || /^file:\/\//i.test(normalized)
      || /^[a-z]:\//i.test(normalized)
      || normalized.startsWith("//");
  }

  function imagePathToUrl(name) {
    const normalized = normalizeImagePath(name);
    let url = normalized;
    if (/^[a-z]:\//i.test(normalized)) url = "file:///" + normalized;
    else if (normalized.startsWith("//")) url = "file:" + normalized;
    return encodeURI(url).replace(/#/g, "%23");
  }

  function normalizeImagePrefix(prefix) {
    const value = String(prefix || "").trim();
    if (!value) return "";
    const normalized = normalizeImagePath(value);
    let url = normalized;
    if (normalized.startsWith("//")) url = "file:" + normalized;
    else if (/^[a-z]:\//i.test(normalized)) url = "file:///" + normalized;
    if (!url.endsWith("/")) url += "/";
    return encodeURI(url).replace(/#/g, "%23");
  }

  function buildImageUrl(prefix, name) {
    return isAbsoluteImagePath(name)
      ? imagePathToUrl(name)
      : normalizeImagePrefix(prefix) + imagePathToUrl(name);
  }

  function getLocalImagePath(source) {
    try {
      const url = new URL(source);
      if (url.protocol !== "file:") return null;
      const path = decodeURIComponent(url.pathname);
      if (url.hostname) return ("//" + url.hostname + path).replace(/\//g, "\\");
      if (/^\/[a-z]:\//i.test(path)) return path.slice(1).replace(/\//g, "\\");
      return path;
    } catch (_) { return null; }
  }

  function getImageAdjustmentFilter(settings) {
    const values = settings || {};
    const filter =
      "brightness(" + (normalizeAdjustment(values.brightness, 100, 600) / 100).toFixed(2) + ") " +
      "contrast(" + (normalizeAdjustment(values.contrast, 100, 600) / 100).toFixed(2) + ") " +
      "saturate(" + (normalizeAdjustment(values.saturation, 100, 200) / 100).toFixed(2) + ") " +
      "grayscale(" + (normalizeAdjustment(values.grayscale, 0, 100) / 100).toFixed(2) + ")";
    // 关闭锐化时跳过 SVG 滤镜，保持默认显示路径轻量。
    return filter + (normalizeAdjustment(values.sharpness, 0, 100) > 0 ? ' url("#imageSharpenFilter")' : "");
  }

  function getSharpenKernel(value) {
    const amount = normalizeAdjustment(value, 0, 100) / 100;
    const neighbor = amount === 0 ? 0 : -amount;
    // 四邻域锐化核的权重和恒为 1，避免整体亮度随锐化强度改变。
    return [0, neighbor, 0, neighbor, 1 + 4 * amount, neighbor, 0, neighbor, 0];
  }

  function normalizeLabel(value) {
    return String(value === undefined || value === null ? "" : value).trim();
  }

  function labelKey(value) {
    return normalizeLabel(value).toLocaleLowerCase("zh-CN");
  }

  function collectDataLabels(data) {
    const labelsByKey = new Map();
    Object.values(data && typeof data === "object" ? data : {}).forEach(function eachEntry(entry) {
      const objects = entry && entry.det && Array.isArray(entry.det.objects) ? entry.det.objects : [];
      objects.forEach(function eachObject(obj) {
        const labels = obj && Array.isArray(obj.labels) ? obj.labels : [];
        labels.forEach(function eachLabel(label) {
          const text = normalizeLabel(label);
          const key = labelKey(text);
          if (key && !labelsByKey.has(key)) labelsByKey.set(key, text);
        });
      });
    });
    return Array.from(labelsByKey.values()).sort(function sortLabels(left, right) {
      return left.localeCompare(right, "zh-CN", { numeric: true });
    });
  }

  function filterLabelOptions(labels, query) {
    const items = Array.isArray(labels) ? labels : [];
    const queryKey = labelKey(query);
    if (!queryKey) return items.slice();
    return items.filter(function matchesQuery(label) {
      const searchValue = label === NEGATIVE_LABEL_FILTER ? "负样本（无 labels）" : label;
      return labelKey(searchValue).includes(queryKey);
    });
  }

  function orderLabelOptions(labels, selectedLabels) {
    const items = Array.isArray(labels) ? labels : [];
    const selectedKeys = new Set((Array.isArray(selectedLabels) ? selectedLabels : [selectedLabels])
      .map(labelKey)
      .filter(Boolean));
    return items.filter(function isSelected(label) {
      return selectedKeys.has(labelKey(label));
    }).concat(items.filter(function isNotSelected(label) {
      return !selectedKeys.has(labelKey(label));
    }));
  }

  function createLabelMatcher(exactLabel, fuzzyText) {
    const exactKeys = new Set((Array.isArray(exactLabel) ? exactLabel : [exactLabel])
      .map(normalizeLabel).filter(Boolean).map(labelKey));
    const fuzzyKey = labelKey(fuzzyText);
    const includeNegative = exactKeys.has(labelKey(NEGATIVE_LABEL_FILTER));
    // Most images reuse the same few labels. Normalize and match each distinct label once.
    const cache = new Map();
    return function matchesLabels(labels) {
      const items = Array.isArray(labels) ? labels : [];
      if (!exactKeys.size && !fuzzyKey) return true;
      if (exactKeys.size && includeNegative && !items.some(label => normalizeLabel(label) !== "")) return true;
      return items.some(label => {
        if (!cache.has(label)) {
          const key = labelKey(label);
          cache.set(label, exactKeys.size ? exactKeys.has(key) : key.includes(fuzzyKey));
        }
        return cache.get(label);
      });
    };
  }

  function matchesLabelFilter(labels, exactLabel, fuzzyText) {
    return createLabelMatcher(exactLabel, fuzzyText)(labels);
  }

  function matchesOverlayLabelFilter(labels, exactLabel, fuzzyText, showAllObjects) {
    return !!showAllObjects || matchesLabelFilter(labels, exactLabel, fuzzyText);
  }

  function firstFilteredImageName(imageNames) {
    return Array.isArray(imageNames) && imageNames.length ? String(imageNames[0] || "") : "";
  }

  function getAdjacentFilteredImage(imageNames, filteredNames, currentImage, direction) {
    const filteredIndex = filteredNames.indexOf(currentImage);
    if (filteredIndex >= 0) return filteredNames[filteredIndex + direction] || "";
    if (!filteredNames.length) return "";
    const currentIndex = imageNames.indexOf(currentImage);
    if (currentIndex < 0) return direction > 0 ? firstFilteredImageName(filteredNames) : "";

    // An edit can remove the current image from the filtered list while it is still open.
    const matches = new Set(filteredNames);
    for (let i = currentIndex + direction; i >= 0 && i < imageNames.length; i += direction) {
      if (matches.has(imageNames[i])) return imageNames[i];
    }
    return "";
  }

  function rectangleBounds(bbox) {
    const xs = [bbox[0], bbox[2], bbox[4], bbox[6]];
    const ys = [bbox[1], bbox[3], bbox[5], bbox[7]];
    return {
      left: Math.min.apply(null, xs),
      top: Math.min.apply(null, ys),
      right: Math.max.apply(null, xs),
      bottom: Math.max.apply(null, ys)
    };
  }

  function isBboxContained(container, candidate) {
    if (![container, candidate].every(function validBbox(bbox) {
      return Array.isArray(bbox) && bbox.length === 8 && bbox.every(Number.isFinite);
    })) return false;
    const polygon = [0, 2, 4, 6].map(function point(index) {
      return [container[index], container[index + 1]];
    });
    const area = polygon.reduce(function signedArea(sum, point, index) {
      const next = polygon[(index + 1) % polygon.length];
      return sum + point[0] * next[1] - next[0] * point[1];
    }, 0);
    if (Math.abs(area) < 1e-8) return false;
    function inside(x, y) {
      let result = false;
      for (let edge = 0, previous = polygon.length - 1; edge < polygon.length; previous = edge, edge += 1) {
        const start = polygon[previous];
        const end = polygon[edge];
        const cross = (end[0] - start[0]) * (y - start[1]) - (end[1] - start[1]) * (x - start[0]);
        if (Math.abs(cross) < 1e-8 && x >= Math.min(start[0], end[0]) && x <= Math.max(start[0], end[0])
          && y >= Math.min(start[1], end[1]) && y <= Math.max(start[1], end[1])) return true;
        if ((start[1] > y) !== (end[1] > y)
          && x < (end[0] - start[0]) * (y - start[1]) / (end[1] - start[1]) + start[0]) result = !result;
      }
      return result;
    }
    for (let index = 0; index < candidate.length; index += 2) {
      const x = candidate[index];
      const y = candidate[index + 1];
      if (!inside(x, y)) return false;
      const next = (index + 2) % candidate.length;
      const endX = candidate[next];
      const endY = candidate[next + 1];
      if (!inside((x + endX) / 2, (y + endY) / 2)) return false;
      for (let edge = 0; edge < polygon.length; edge += 1) {
        const start = polygon[edge];
        const end = polygon[(edge + 1) % polygon.length];
        const crossStart = (endX - x) * (start[1] - y) - (endY - y) * (start[0] - x);
        const crossEnd = (endX - x) * (end[1] - y) - (endY - y) * (end[0] - x);
        const crossFrom = (end[0] - start[0]) * (y - start[1]) - (end[1] - start[1]) * (x - start[0]);
        const crossTo = (end[0] - start[0]) * (endY - start[1]) - (end[1] - start[1]) * (endX - start[0]);
        if (crossStart * crossEnd < -1e-8 && crossFrom * crossTo < -1e-8) return false;
      }
    }
    return true;
  }

  function normalizeLabelZoomSize(value, fallback) {
    const defaultValue = Number.isFinite(Number(fallback)) ? Number(fallback) : 1024;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return defaultValue;
    return Math.max(64, Math.min(8192, Math.round(parsed)));
  }

  function getLabelZoomBounds(objects, minimumSize, imageWidth, imageHeight) {
    const items = Array.isArray(objects) ? objects : [];
    const bounds = items.reduce(function collectBounds(result, object) {
      const bbox = object && object.bbox;
      if (!Array.isArray(bbox) || bbox.length !== 8 || bbox.some(function invalid(value) {
        return typeof value !== "number" || !Number.isFinite(value);
      })) return result;
      const next = rectangleBounds(bbox);
      if (!result) return next;
      return {
        left: Math.min(result.left, next.left),
        top: Math.min(result.top, next.top),
        right: Math.max(result.right, next.right),
        bottom: Math.max(result.bottom, next.bottom)
      };
    }, null);
    if (!bounds) return null;

    const target = normalizeLabelZoomSize(minimumSize, 1024);
    const width = Math.max(target, bounds.right - bounds.left);
    const height = Math.max(target, bounds.bottom - bounds.top);
    const centerX = (bounds.left + bounds.right) / 2;
    const centerY = (bounds.top + bounds.bottom) / 2;
    // Allow padding outside the image so edge labels retain their bounding-box center.
    const left = centerX - width / 2;
    const top = centerY - height / 2;
    return { left, top, right: left + width, bottom: top + height };
  }

  function isAxisAlignedRectangle(bbox) {
    if (!Array.isArray(bbox) || bbox.length !== 8 || bbox.some((value) => typeof value !== "number" || !Number.isFinite(value))) {
      return false;
    }
    const points = [[bbox[0], bbox[1]], [bbox[2], bbox[3]], [bbox[4], bbox[5]], [bbox[6], bbox[7]]];
    return points[0][1] === points[1][1]
      && points[1][0] === points[2][0]
      && points[2][1] === points[3][1]
      && points[3][0] === points[0][0]
      && points[0][0] !== points[2][0]
      && points[0][1] !== points[2][1];
  }

  function boundsToRectangle(bounds) {
    return [bounds.left, bounds.top, bounds.right, bounds.top, bounds.right, bounds.bottom, bounds.left, bounds.bottom];
  }

  function setRectangleHandlePosition(bbox, handleIndex, x, y) {
    const bounds = rectangleBounds(bbox);
    const opposite = [
      [bounds.right, bounds.bottom],
      [bounds.left, bounds.bottom],
      [bounds.left, bounds.top],
      [bounds.right, bounds.top]
    ][handleIndex] || [bounds.right, bounds.bottom];
    const next = {
      left: Math.min(x, opposite[0]),
      top: Math.min(y, opposite[1]),
      right: Math.max(x, opposite[0]),
      bottom: Math.max(y, opposite[1])
    };
    return boundsToRectangle(next);
  }

  function setRectangleEdgePosition(bbox, edgeIndex, x, y) {
    const bounds = rectangleBounds(bbox);
    if (edgeIndex === 0) bounds.top = y;
    if (edgeIndex === 1) bounds.right = x;
    if (edgeIndex === 2) bounds.bottom = y;
    if (edgeIndex === 3) bounds.left = x;
    return boundsToRectangle({
      left: Math.min(bounds.left, bounds.right),
      top: Math.min(bounds.top, bounds.bottom),
      right: Math.max(bounds.left, bounds.right),
      bottom: Math.max(bounds.top, bounds.bottom)
    });
  }

  function clampBboxToImage(bbox, imageWidth, imageHeight) {
    if (!Array.isArray(bbox) || bbox.length !== 8 || !Number.isFinite(imageWidth) || !Number.isFinite(imageHeight)) {
      return Array.isArray(bbox) ? bbox.slice() : bbox;
    }
    return bbox.map(function clampCoordinate(value, index) {
      const limit = index % 2 === 0 ? imageWidth : imageHeight;
      return Math.max(0, Math.min(limit, value));
    });
  }

  function translateBboxWithinImage(bbox, dx, dy, imageWidth, imageHeight) {
    if (!Array.isArray(bbox) || bbox.length !== 8 || !Number.isFinite(imageWidth) || !Number.isFinite(imageHeight)) {
      return Array.isArray(bbox) ? bbox.slice() : bbox;
    }
    const bounds = rectangleBounds(bbox);
    const limitedDx = Math.max(-bounds.left, Math.min(imageWidth - bounds.right, dx));
    const limitedDy = Math.max(-bounds.top, Math.min(imageHeight - bounds.bottom, dy));
    return bbox.map(function translateCoordinate(value, index) {
      return Math.round(value + (index % 2 === 0 ? limitedDx : limitedDy));
    });
  }

  function resolveHoverTarget(keypointIndex, handleIndex, edgeIndex, objectIndex, selectedObjectIndex) {
    if (Number.isInteger(keypointIndex) && keypointIndex >= 0) {
      return { kind: "point", index: keypointIndex };
    }
    if (Number.isInteger(handleIndex) && handleIndex >= 0) {
      return { kind: "point", index: handleIndex };
    }
    if (Number.isInteger(edgeIndex) && edgeIndex >= 0) {
      return { kind: "edge", index: edgeIndex };
    }
    if (Number.isInteger(objectIndex) && objectIndex === selectedObjectIndex) {
      return { kind: "object", index: objectIndex };
    }
    return { kind: "none", index: -1 };
  }

  function getImageNavigationStep(key) {
    const normalized = String(key || "").toLowerCase();
    if (["arrowleft", "arrowup", "a", "w"].includes(normalized)) return -1;
    if (["arrowright", "arrowdown", "d", "s"].includes(normalized)) return 1;
    return 0;
  }

  function isCancelSelectionKey(key) {
    return key === "Escape" || key === "Esc";
  }

  function getContainTransform(sourceWidth, sourceHeight, containerWidth, containerHeight) {
    if (![sourceWidth, sourceHeight, containerWidth, containerHeight].every(function isPositive(value) {
      return Number.isFinite(value) && value > 0;
    })) return null;
    const scale = Math.min(containerWidth / sourceWidth, containerHeight / sourceHeight);
    const width = sourceWidth * scale;
    const height = sourceHeight * scale;
    return {
      scale,
      offsetX: (containerWidth - width) / 2,
      offsetY: (containerHeight - height) / 2,
      width,
      height
    };
  }

  function createUndoHistory(limit) {
    const maxEntries = Math.max(1, Math.floor(Number(limit) || 50));
    const entries = [];
    return {
      push(snapshot) {
        entries.push(snapshot);
        while (entries.length > maxEntries) entries.shift();
      },
      pop() {
        return entries.length ? entries.pop() : null;
      },
      clear() {
        entries.length = 0;
      },
      size() {
        return entries.length;
      }
    };
  }

  function normalizeBatchGridSize(value) {
    if (value === null || value === undefined || String(value).trim() === "") return 3;
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed)) return 3;
    return Math.max(2, Math.min(10, parsed));
  }

  function getBatchPreviewWindow(total, gridSize, requestedStart) {
    const safeTotal = Math.max(0, Math.floor(Number(total) || 0));
    const size = normalizeBatchGridSize(gridSize);
    const capacity = size * size;
    const maxStart = Math.max(0, safeTotal - capacity);
    const start = Math.max(0, Math.min(maxStart, Math.floor(Number(requestedStart) || 0)));
    const end = Math.min(safeTotal, start + capacity);
    return {
      start,
      end,
      capacity,
      maxStart,
      percent: safeTotal ? Math.round((end / safeTotal) * 100) : 0
    };
  }

  function advanceBatchPreviewOffset(total, gridSize, currentStart, direction) {
    const size = normalizeBatchGridSize(gridSize);
    const windowState = getBatchPreviewWindow(total, size, currentStart);
    const step = Number(direction) < 0 ? -size : size;
    return Math.max(0, Math.min(windowState.maxStart, windowState.start + step));
  }

  function getBatchPreviewStart(total, gridSize, currentStart, imageIndex) {
    const size = normalizeBatchGridSize(gridSize);
    const { start, end } = getBatchPreviewWindow(total, size, currentStart);
    if (imageIndex < 0 || (imageIndex >= start && imageIndex < end)) return start;
    const rowStart = Math.floor(imageIndex / size) * size;
    return getBatchPreviewWindow(total, size, rowStart).start;
  }

  return {
    getImageAdjustmentFilter,
    normalizeImagePath,
    isAbsoluteImagePath,
    imagePathToUrl,
    normalizeImagePrefix,
    buildImageUrl,
    getLocalImagePath,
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
    normalizeBatchGridSize,
    getBatchPreviewWindow,
    getBatchPreviewStart,
    advanceBatchPreviewOffset
  };
});
