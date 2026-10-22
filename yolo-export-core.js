(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YoloExportCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  function txtPath(path) {
    const normalized = String(path).replace(/\\/g, "/");
    if (normalized.split("/").some(part => part === "." || part === ".." || part.includes("\0"))) throw new Error("图片路径含无效目录段");
    if (!/\.(?:jpg|jpeg|png|bmp|webp|tif|tiff|gif|avif)$/i.test(normalized)) throw new Error("图片路径缺少支持的扩展名");
    return normalized.replace(/\.[^/.]+$/, ".txt");
  }
  function bounds(bbox) {
    if (!Array.isArray(bbox) || bbox.length !== 8 || !bbox.every(Number.isFinite)) throw new Error("bbox 必须是 8 个有效数字");
    const xs = bbox.filter((_, i) => i % 2 === 0), ys = bbox.filter((_, i) => i % 2 === 1);
    const result = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (result[2] <= result[0] || result[3] <= result[1]) throw new Error("外接矩形宽高必须大于 0");
    return result;
  }
  function analyze(data, options = {}) {
    const records = [], issues = [], mapping = Object.create(null), ids = new Map(), targets = new Map();
    const issue = (record, message, index = null, severity = "error") => {
      const item = { image: record?.name || "", object: index === null ? null : index + 1, severity, message };
      issues.push(item);
      if (record) record.issues.push(item);
    };
    if (!data || Array.isArray(data) || typeof data !== "object") {
      issue(null, "请先导入图片名到标注内容的 JSON 对象");
      return { mapping, records, issues, stats: { images: 0, objects: 0, classes: 0, passed: 0, abnormal: 0, pending: 0 } };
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
      record.verified = !!actual && actual.width > 0 && actual.height > 0;
      const declaredWidth = entry?.width, declaredHeight = entry?.height;
      const declared = Number.isFinite(declaredWidth) && declaredWidth > 0 && Number.isFinite(declaredHeight) && declaredHeight > 0;
      if ((declaredWidth !== undefined || declaredHeight !== undefined) && !declared) issue(record, "JSON 图片宽高无效");
      if (record.verified && declared && (declaredWidth !== actual.width || declaredHeight !== actual.height)) issue(record, "JSON 宽高与实际图片不一致：" + declaredWidth + "×" + declaredHeight + " / " + actual.width + "×" + actual.height);
      record.width = record.verified ? actual.width : declared ? declaredWidth : 0;
      record.height = record.verified ? actual.height : declared ? declaredHeight : 0;
      if (!record.verified) issue(record, "实际图片存在性及尺寸未核验", null, "pending");
      const objects = entry?.det?.objects;
      if (!Array.isArray(objects)) { issue(record, "缺少 det.objects 数组"); continue; }
      const rows = [];
      objects.forEach((obj, index) => {
        objectCount++;
        const labels = obj?.labels;
        if (Array.isArray(labels)) for (const label of labels) {
          if (typeof label === "string" && label.trim() && !ids.has(label.trim())) {
            const id = ids.size; ids.set(label.trim(), id); mapping[id] = label.trim();
          }
        }
        const validLabel = Array.isArray(labels) && labels.length === 1 && typeof labels[0] === "string" && !!labels[0].trim();
        if (!validLabel) issue(record, "普通 YOLO 检测要求每个框恰好有一个非空字符串标签", index);
        try {
          const [left, top, right, bottom] = bounds(obj?.bbox);
          if (left < 0 || top < 0 || (record.width && right > record.width + 1e-6) || (record.height && bottom > record.height + 1e-6)) throw new Error("框坐标超出图片边界");
          record.objects.push({ index, label: validLabel ? labels[0].trim() : null, bounds: [left, top, right, bottom] });
        } catch (error) { issue(record, error.message, index); }
      });
      if (record.width > 0 && record.height > 0 && !record.issues.some(item => item.severity === "error")) {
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
    return { mapping, records, issues, stats: { images: records.length, objects: objectCount, classes: ids.size,
      passed: records.filter(record => record.verified && !record.issues.some(item => item.severity === "error")).length,
      abnormal, pending } };
  }
  return { analyze, txtPath, bounds };
});
