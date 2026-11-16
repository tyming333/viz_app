(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YoloExportCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const sameClassOverlapThreshold = 0.9;
  function normalizeMapping(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).length) throw new Error('classmap 必须是非空的“类别编号: 类别名称”JSON 对象');
    const mapping = Object.create(null), names = new Set();
    for (const [id, name] of Object.entries(value)) {
      if (!/^(0|[1-9]\d*)$/.test(id) || !Number.isSafeInteger(Number(id))) throw new Error("无效类别编号：" + id);
      if (typeof name !== "string" || !name.trim()) throw new Error("类别 " + id + " 缺少有效名称");
      if (names.has(name.trim())) throw new Error("类别名称重复：" + name.trim());
      names.add(name.trim()); mapping[id] = name;
    }
    return mapping;
  }
  function txtPath(path) {
    const normalized = String(path).replace(/\\/g, "/");
    if (normalized.split("/").some(part => part === "." || part === ".." || part.includes("\0"))) throw new Error("图片路径含无效目录段");
    if (!/\.(?:jpg|jpeg|png|bmp|webp|tif|tiff|gif|avif)$/i.test(normalized)) throw new Error("图片路径缺少支持的扩展名");
    return normalized.replace(/\.[^/.]+$/, ".txt");
  }
  function absoluteImagePath(name) {
    const normalized = name.replace(/\\/g, "/");
    const root = normalized.match(/^(?:[a-z]:\/|\/\/[^/]+\/[^/]+\/|\/(?!\/))/i);
    const parts = root && normalized.slice(root[0].length).split("/");
    if (!parts || /^\/\/[?.]\//.test(normalized) || parts.some(part => !part || /[:\u0000-\u001f]/.test(part))) {
      throw new Error("JSON 图片路径必须是本机绝对路径");
    }
    txtPath(normalized);
    return normalized;
  }
  function bounds(bbox) {
    if (!Array.isArray(bbox) || bbox.length !== 8 || !bbox.every(Number.isFinite)) throw new Error("bbox 必须是 8 个有效数字");
    const xs = bbox.filter((_, i) => i % 2 === 0), ys = bbox.filter((_, i) => i % 2 === 1);
    const result = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (result[2] <= result[0] || result[3] <= result[1]) throw new Error("外接矩形宽高必须大于 0");
    return result;
  }
  function intersectionOverUnion(a, b) {
    const width = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
    const height = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
    if (width <= 0 || height <= 0) return 0;
    const intersection = width * height;
    const areaA = (a[2] - a[0]) * (a[3] - a[1]);
    const areaB = (b[2] - b[0]) * (b[3] - b[1]);
    return intersection / (areaA + areaB - intersection);
  }
  function analyze(data, options = {}) {
    const records = [], issues = [], ids = new Map(), targets = new Map(), used = new Set();
    let mapping = Object.create(null), mappingReady = false;
    const issue = (record, message, index = null, severity = "error") => {
      const item = { image: record?.name || "", object: index === null ? null : index + 1, severity, message };
      issues.push(item);
      if (record) record.issues.push(item);
    };
    if (options.mapping === undefined || options.mapping === null) issue(null, "请先加载本地 classmap.json 类别映射", null, "pending");
    else {
      try {
        mapping = normalizeMapping(options.mapping);
        for (const [id, name] of Object.entries(mapping)) ids.set(name.trim(), Number(id));
        mappingReady = true;
      } catch (error) { issue(null, error.message); }
    }
    if (!data || Array.isArray(data) || typeof data !== "object") {
      issue(null, "请先导入图片名到标注内容的 JSON 对象");
      return { mapping, mappingReady, records, issues, stats: { images: 0, objects: 0, classes: ids.size, usedClasses: 0, passed: 0, abnormal: 0, pending: 0 } };
    }
    let objectCount = 0;
    for (const [name, entry] of Object.entries(data)) {
      const record = { name, path: name, txtPath: null, issues: [], width: 0, height: 0, text: null, objects: [], verified: false };
      records.push(record);
      try {
        record.path = options.resolvePath ? options.resolvePath(name) : name;
        record.txtPath = txtPath(record.path);
        const target = record.txtPath.toLocaleLowerCase();
        if (targets.has(target)) {
          const other = targets.get(target);
          issue(record, "与 “" + other.name + "” 共用同一个 TXT 路径");
          if (!other.issues.some(item => item.message.includes("共用同一个 TXT"))) issue(other, "与 “" + name + "” 共用同一个 TXT 路径");
        } else targets.set(target, record);
      } catch (error) { issue(record, error.message); }
      const actual = options.actualSizes?.get(name);
      record.verified = Number.isFinite(actual?.width) && actual.width > 0 &&
        Number.isFinite(actual?.height) && actual.height > 0;
      if (record.verified) {
        record.width = actual.width;
        record.height = actual.height;
      }
      const objects = entry?.det?.objects;
      if (!Array.isArray(objects)) { issue(record, "缺少 det.objects 数组"); continue; }
      const rows = [];
      const objectsByLabel = new Map();
      objects.forEach((obj, index) => {
        objectCount++;
        const labels = obj?.labels;
        const validLabel = Array.isArray(labels) && labels.length === 1 && typeof labels[0] === "string" && !!labels[0].trim();
        if (labels == null || (Array.isArray(labels) &&
            (labels.length === 0 || (labels.length === 1 && typeof labels[0] === "string" && !labels[0].trim())))) {
          issue(record, "空标签", index);
        } else if (!validLabel) {
          issue(record, "普通 YOLO 检测要求每个框恰好有一个非空字符串标签", index);
        }
        if (validLabel && mappingReady) {
          if (!ids.has(labels[0].trim())) issue(record, "类别 “" + labels[0].trim() + "” 不在本地 classmap.json 中", index);
          else used.add(labels[0].trim());
        }
        try {
          const [left, top, right, bottom] = bounds(obj?.bbox);
          if (left < 0 || top < 0 || (record.width && right > record.width + 1e-6) || (record.height && bottom > record.height + 1e-6)) throw new Error("框坐标超出图片边界");
          const object = { index, label: validLabel ? labels[0].trim() : null, bounds: [left, top, right, bottom] };
          record.objects.push(object);
          if (validLabel) {
            let peers = objectsByLabel.get(object.label);
            if (!peers) objectsByLabel.set(object.label, peers = []);
            for (const peer of peers) {
              const overlap = intersectionOverUnion(object.bounds, peer.bounds);
              if (overlap >= sameClassOverlapThreshold) {
                issue(record, "与框 " + (peer.index + 1) + " 的同类标签「" + object.label + "」高度重叠（IoU " + (overlap * 100).toFixed(1) + "%）", index, "warning");
              }
            }
            peers.push(object);
          }
        } catch (error) { issue(record, error.message, index); }
      });
      if (mappingReady && record.verified && !record.issues.some(item => item.severity === "error")) {
        for (const obj of record.objects) {
          const [left, top, rawRight, rawBottom] = obj.bounds;
          const right = Math.min(record.width, rawRight), bottom = Math.min(record.height, rawBottom);
          const values = [(left + right) / (2 * record.width), (top + bottom) / (2 * record.height), (right - left) / record.width, (bottom - top) / record.height].map(value => value.toFixed(8));
          if (Number(values[2]) <= 0 || Number(values[3]) <= 0) issue(record, "归一化后的框太小，保留 8 位小数后宽高为 0", obj.index);
          rows.push([ids.get(obj.label), ...values].join(" "));
        }
        record.text = rows.length ? rows.join("\n") + "\n" : "";
      }
    }
    const abnormal = records.filter(record => record.issues.some(item => item.severity === "error")).length;
    const pending = records.filter(record => !record.verified).length;
    return { mapping, mappingReady, records, issues, stats: { images: records.length, objects: objectCount, classes: ids.size, usedClasses: used.size,
      passed: records.filter(record => mappingReady && record.verified && !record.issues.some(item => item.severity === "error")).length,
      abnormal, pending } };
  }
  return { analyze, normalizeMapping, absoluteImagePath, txtPath, bounds };
});
