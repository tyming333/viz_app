(function () {
  "use strict";
  window.attachYoloExport = function (viewer) {
    const core = window.YoloExportCore, paths = window.LocalImageDirectory;
    const button = document.getElementById("exportYoloBtn"), badge = document.getElementById("yoloValidationBtn");
    const dialog = document.createElement("dialog");
    dialog.id = "yoloExportDialog";
    dialog.setAttribute("aria-labelledby", "yoloExportTitle");
    dialog.innerHTML = `<div class="yolo-heading"><h2 id="yoloExportTitle">导出 YOLO · 数据校验</h2><button id="yoloCloseBtn" type="button">关闭</button></div>
      <p>导出当前 JSON 的全部图片和全部框；类别编号严格使用本地 classmap.json。四点框取外接矩形，attrs 和关键点保留在原 JSON 中。</p>
      <button id="yoloClassmapBtn" type="button">加载本地 classmap.json</button><input id="yoloClassmapFile" type="file" accept=".json,application/json" hidden>
      <p id="yoloClassmapStatus" role="status">尚未加载本地类别映射。</p>
      <p id="yoloSummary" role="status"></p>
      <details><summary>查看 classmap.json</summary><pre id="yoloClassmap"></pre></details>
      <details id="yoloIssueDetails"><summary id="yoloIssueTitle">问题清单</summary><div id="yoloIssues"></div></details>
      <p>选择包含图片的数据集根目录。TXT 写在每张原图旁，classmap.json 写在第一个所选目录；不同盘符或共享目录可分别添加。</p>
      <div id="yoloDirectories"></div>
      <div class="yolo-actions"><button id="yoloDirectoryBtn" type="button">添加图片目录并校验</button><button id="yoloVerifyBtn" type="button">重新校验</button></div>
      <label class="yolo-overwrite"><input id="yoloOverwrite" type="checkbox">允许覆盖已存在的 TXT 和 classmap.json</label>
      <p id="yoloExportStatus" role="status"></p>
      <div class="yolo-actions"><button id="yoloWriteBtn" type="button" disabled>开始导出</button><button id="yoloReportBtn" type="button">下载校验报告</button></div>`;
    document.body.append(dialog);
    const byId = id => document.getElementById(id);
    const roots = [];
    const verifiedFiles = new Map();
    let report = null, prepared = null, busy = false, timer = 0;
    let mapping = null, mappingName = "";
    const resolvePath = name => paths.sourcePath({ image: name, source: viewer.imageUrl(name) });
    const status = text => { byId("yoloExportStatus").textContent = text; };
    function render(result) {
      report = result;
      const s = result.stats;
      badge.disabled = !viewer.data();
      badge.textContent = !viewer.data() ? "YOLO 校验：未导入" : !result.mappingReady ? "YOLO 校验：未加载 classmap · 查看" : "YOLO 校验：异常 " + s.abnormal + " · 未核验 " + s.pending + " · 查看";
      badge.title = "图片 " + s.images + "，框 " + s.objects + "，类别 " + s.classes + "，通过 " + s.passed;
      byId("yoloSummary").textContent = "图片 " + s.images + " · 框 " + s.objects + " · 映射类别 " + s.classes + " · 已用类别 " + s.usedClasses + " · 通过 " + s.passed + " · 异常 " + s.abnormal + " · 未核验 " + s.pending;
      byId("yoloClassmapStatus").textContent = result.mappingReady ? "已加载本地文件：" + mappingName + "；保留原编号及未使用类别。" : "尚未加载有效的本地类别映射，无法导出。";
      byId("yoloClassmap").textContent = JSON.stringify(result.mapping, null, 2);
      byId("yoloIssueTitle").textContent = "问题清单（" + result.issues.length + " 项）";
      byId("yoloIssueDetails").open = result.issues.some(item => item.severity === "error");
      const fragment = document.createDocumentFragment();
      for (const item of result.issues.slice(0, 200)) {
        const row = document.createElement("p");
        row.textContent = (item.severity === "pending" ? "未核验：" : "异常：") + item.image + (item.object === null ? "" : " · 框 " + item.object) + " · " + item.message;
        fragment.append(row);
      }
      if (result.issues.length > 200) { const p = document.createElement("p"); p.textContent = "页面显示前 200 项，完整清单可下载。"; fragment.append(p); }
      byId("yoloIssues").replaceChildren(fragment);
    }
    function updateControls() {
      for (const id of ["yoloCloseBtn", "yoloDirectoryBtn", "yoloVerifyBtn", "yoloOverwrite", "yoloReportBtn", "yoloClassmapBtn", "yoloClassmapFile"]) byId(id).disabled = busy;
      for (const input of byId("yoloDirectories").querySelectorAll("input,button")) input.disabled = busy;
      byId("yoloWriteBtn").disabled = busy || !mapping || !prepared || (prepared.existing > 0 && !byId("yoloOverwrite").checked);
      byId("yoloDirectoryBtn").disabled = busy || !mapping || !window.showDirectoryPicker;
    }
    function showPending() {
      badge.disabled = !viewer.data();
      badge.textContent = viewer.data() ? "YOLO 校验：待校验 · 查看" : "YOLO 校验：未导入";
      badge.title = "打开后校验全部数据，导出前会再次校验";
    }
    function refresh() {
      if (!dialog.open) { showPending(); return; }
      if (busy || (prepared && viewer.data() === prepared.data && viewer.prefix() === prepared.prefix)) return;
      prepared = null;
      render(core.analyze(viewer.data(), { mapping, actualSizes: viewer.actualSizes(), resolvePath }));
      updateControls();
    }
    function markChanged() {
      prepared = null;
      updateControls();
      clearTimeout(timer);
      showPending();
      if (dialog.open) timer = setTimeout(refresh, 250);
    }
    function open() {
      if (!dialog.open) dialog.showModal();
      prepared = null;
      refresh();
      status(!mapping ? "请先加载本地 classmap.json，再核对标注和目录。" : window.showDirectoryPicker ? "尚未核验目录写入权限；添加图片目录后可开始导出。" : "目录写入需要 Chrome 或 Edge。");
      byId("yoloOverwrite").checked = false;
      if (!dialog.open) dialog.showModal();
    }
    button.addEventListener("click", open);
    badge.addEventListener("click", open);
    byId("yoloCloseBtn").addEventListener("click", () => dialog.close());
    dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
    dialog.addEventListener("keydown", event => event.stopPropagation());
    document.addEventListener("drop", event => {
      if (dialog.open) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    byId("yoloOverwrite").addEventListener("change", updateControls);
    byId("yoloClassmapBtn").addEventListener("click", () => byId("yoloClassmapFile").click());
    byId("yoloClassmapFile").addEventListener("change", event => {
      const file = event.target.files[0];
      event.target.value = "";
      if (!file) return;
      run(async () => {
        prepared = null; mapping = null; mappingName = "";
        try {
          mapping = core.normalizeMapping(JSON.parse((await file.text()).replace(/^\uFEFF/, "")));
          mappingName = file.name;
        } catch (error) {
          render(core.analyze(viewer.data(), { actualSizes: viewer.actualSizes(), resolvePath }));
          throw new Error("本地 classmap 加载失败：" + error.message);
        }
        render(core.analyze(viewer.data(), { mapping, actualSizes: viewer.actualSizes(), resolvePath }));
        status("已加载本地 “" + mappingName + "”，共 " + Object.keys(mapping).length + " 个类别；按原编号校验，不自动新增类别。");
        if (roots.length) await verify();
      });
    });
    function match(path) {
      return roots.map(root => ({ root, parts: paths.relativePath(path, root.prefix) })).filter(item => item.parts).sort((a, b) => b.root.prefix.length - a.root.prefix.length)[0];
    }
    async function readFile(root, parts) {
      let parent = root.handle;
      for (const part of parts.slice(0, -1)) parent = await parent.getDirectoryHandle(part);
      const file = await (await parent.getFileHandle(parts.at(-1))).getFile();
      return { parent, file };
    }
    function renderRoots() {
      const fragment = document.createDocumentFragment();
      roots.forEach((root, index) => {
        const row = document.createElement("div"), label = document.createElement("label"), input = document.createElement("input"), remove = document.createElement("button");
        row.className = "yolo-directory";
        label.textContent = root.handle.name + " 对应的原图片根路径";
        input.type = "text"; input.value = root.prefix; input.setAttribute("aria-label", label.textContent);
        input.addEventListener("input", () => { root.prefix = input.value.trim().replace(/\\/g, "/").replace(/\/+$/, ""); prepared = null; updateControls(); status("目录映射已更改，请重新校验。"); });
        label.append(input);
        remove.textContent = "移除"; remove.type = "button";
        remove.addEventListener("click", () => { roots.splice(index, 1); prepared = null; renderRoots(); updateControls(); });
        row.append(label, remove); fragment.append(row);
      });
      byId("yoloDirectories").replaceChildren(fragment);
    }
    async function physicalRoots() {
      // Collapse nested authorizations to one physical path namespace for collision detection.
      for (const root of roots) {
        root.physical = roots.indexOf(root) + "/";
        let depth = -1;
        for (let i = 0; i < roots.length; i++) {
          const relative = await roots[i].handle.resolve(root.handle);
          if (relative && relative.length > depth) { depth = relative.length; root.physical = i + "/" + (relative.length ? relative.join("/") + "/" : ""); }
        }
      }
    }
    async function exists(parent, name) {
      try { await parent.getFileHandle(name); return true; }
      catch (error) { if (error.name === "NotFoundError") return false; throw error; }
    }
    async function verify() {
      prepared = null;
      if (!mapping) { status("请先加载本地 classmap.json。"); return; }
      if (!roots.length) { refresh(); status("请先添加图片目录。"); return; }
      const original = viewer.data();
      if (!original) { refresh(); status("请先导入 JSON。"); return; }
      const data = structuredClone(original), prefix = viewer.prefix();
      const resolved = name => paths.sourcePath({ image: name, source: viewer.urlForPrefix(prefix, name) });
      const initial = core.analyze(data, { mapping, resolvePath: resolved }), sizes = new Map(), failures = [], outputs = [], destinations = new Map();
      await physicalRoots();
      for (const root of roots) if (await root.handle.queryPermission({ mode: "readwrite" }) !== "granted") throw new Error("目录 “" + root.handle.name + "” 缺少写入权限，请重新添加目录并允许写入。");
      let next = 0, completed = 0;
      async function worker() {
        while (next < initial.records.length) {
          const record = initial.records[next++];
          try {
            const route = match(record.path);
            if (!route) throw new Error("图片不在已授权目录映射内，请添加对应目录或修改根路径");
            const { parent, file } = await readFile(route.root, route.parts);
            let dimensions = verifiedFiles.get(record.path);
            if (!dimensions || dimensions.handle !== route.root.handle || dimensions.relative !== route.parts.join("/") || dimensions.size !== file.size || dimensions.modified !== file.lastModified) {
              const bitmap = await createImageBitmap(file);
              dimensions = { width: bitmap.width, height: bitmap.height, handle: route.root.handle, relative: route.parts.join("/"), size: file.size, modified: file.lastModified };
              bitmap.close();
              verifiedFiles.set(record.path, dimensions);
            }
            sizes.set(record.name, dimensions);
            if (!record.txtPath) throw new Error("无法生成 TXT 文件名");
            const name = record.txtPath.split("/").at(-1);
            const physical = (route.root.physical + route.parts.slice(0, -1).concat(name).join("/")).toLowerCase();
            if (destinations.has(physical)) {
              const other = destinations.get(physical);
              failures.push({ image: other, object: null, severity: "error", message: "目录映射后与其他图片共用同一个 TXT" });
              throw new Error("目录映射后与 “" + other + "” 共用同一个 TXT");
            }
            destinations.set(physical, record.name);
            outputs.push({ image: record.name, parent, name, existing: await exists(parent, name) });
          } catch (error) { failures.push({ image: record.name, object: null, severity: "error", message: error.message || String(error) }); }
          completed++;
          if (completed % 20 === 0 || completed === initial.records.length) status("正在核验原图及 TXT：" + completed + "/" + initial.records.length);
        }
      }
      await Promise.all(Array.from({ length: Math.min(4, initial.records.length) }, worker));
      const result = core.analyze(data, { mapping, actualSizes: sizes, resolvePath: resolved });
      result.issues.push(...failures);
      const abnormal = new Set(result.issues.filter(item => item.severity === "error").map(item => item.image));
      result.stats.abnormal = abnormal.size;
      result.stats.passed = result.records.filter(record => record.verified && !abnormal.has(record.name)).length;
      render(result);
      if (viewer.data() !== original || viewer.prefix() !== prefix) throw new Error("数据或 prefix 已更改，请重新校验。");
      if (!result.records.length || result.issues.some(item => item.severity === "error") || result.stats.pending) {
        status("校验未全部通过，请根据问题清单修正后重新校验；尚未写入文件。"); return;
      }
      const mapExists = await exists(roots[0].handle, "classmap.json");
      prepared = { result, outputs, data: original, prefix, mapRoot: roots[0].handle, existing: outputs.filter(item => item.existing).length + Number(mapExists) };
      status("全部校验通过。将生成 " + outputs.length + " 个 TXT 和 classmap.json；已有同名文件 " + prepared.existing + " 个。" + (prepared.existing ? "勾选允许覆盖后可导出。" : "可开始导出。"));
    }
    async function run(action) {
      if (busy) return;
      busy = true; updateControls();
      try { await action(); }
      catch (error) { prepared = null; status(error.name === "AbortError" ? "已取消目录选择。" : "操作失败：" + error.message); }
      finally { busy = false; updateControls(); }
    }
    byId("yoloDirectoryBtn").addEventListener("click", () => {
      if (busy || !mapping || !window.showDirectoryPicker || !viewer.data()) return;
      // Picker must be invoked directly within this click, before any asynchronous work.
      const picker = window.showDirectoryPicker({ id: "viz-yolo-export", mode: "readwrite" });
      run(async () => {
        const handle = await picker;
        const result = core.analyze(viewer.data(), { mapping, resolvePath });
        const first = result.records.find(record => !match(record.path)) || result.records[0];
        if (!first) throw new Error("JSON 中没有图片。");
        for (const root of roots) if (await root.handle.isSameEntry(handle)) throw new Error("该目录已经添加，可直接修改原路径映射。");
        const selected = { image: first.name, source: viewer.imageUrl(first.name) };
        const found = [];
        for (const prefix of paths.candidateRoots(selected, handle.name)) {
          try { await readFile({ handle }, paths.relativePath(first.path, prefix)); found.push(prefix); }
          catch (error) { if (!["NotFoundError", "TypeMismatchError"].includes(error.name)) throw error; }
        }
        roots.push({ handle, prefix: found[0] || first.path.slice(0, first.path.lastIndexOf("/")) });
        prepared = null; renderRoots();
        if (found.length !== 1) { status("无法唯一识别目录映射，请填写所选目录对应的原路径，再点击重新校验。"); return; }
        await verify();
      });
    });
    byId("yoloVerifyBtn").addEventListener("click", () => run(verify));
    async function writeFile(parent, name, text) {
      const handle = await parent.getFileHandle(name, { create: true });
      const stream = await handle.createWritable();
      try { await stream.write(text); await stream.close(); }
      catch (error) { try { await stream.abort(); } catch (_) {} throw error; }
    }
    byId("yoloWriteBtn").addEventListener("click", () => run(async () => {
      const allowOverwrite = byId("yoloOverwrite").checked;
      // Always validate a new snapshot immediately before exporting, even after edits.
      await verify();
      if (!prepared) return;
      if (prepared.existing && !allowOverwrite) { status("存在同名文件，请先确认允许覆盖。"); return; }
      const current = prepared;
      if (viewer.data() !== current.data || viewer.prefix() !== current.prefix) throw new Error("数据已变更，请重新校验。");
      if (!allowOverwrite) {
        if (await exists(current.mapRoot, "classmap.json")) throw new Error("classmap.json 已出现，请重新确认覆盖。");
        for (const output of current.outputs) if (await exists(output.parent, output.name)) throw new Error("同名 TXT 已出现，请重新确认覆盖。");
      }
      const texts = new Map(current.result.records.map(record => [record.name, record.text]));
      let written = 0;
      try {
        await writeFile(current.mapRoot, "classmap.json", JSON.stringify(current.result.mapping, null, 2) + "\n");
        for (const output of current.outputs) {
          await writeFile(output.parent, output.name, texts.get(output.image));
          written++;
          if (written % 20 === 0 || written === current.outputs.length) status("正在导出 YOLO：" + written + "/" + current.outputs.length);
        }
      } catch (error) { throw new Error("导出未完成，已写入 " + written + " 个 TXT；请排除问题后重新导出。" + error.message); }
      prepared = null;
      status("导出完成：" + written + " 个 TXT，" + current.result.stats.classes + " 个类别，classmap.json 位于 “" + current.mapRoot.name + "”。");
      viewer.status("YOLO 导出完成，共 " + written + " 张图片", 100);
    }));
    byId("yoloReportBtn").addEventListener("click", () => {
      if (!report) return;
      const text = JSON.stringify({ stats: report.stats, classmap: report.mapping, issues: report.issues }, null, 2);
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = "yolo-validation-report.json"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
    document.addEventListener("change", event => { if (event.target.closest?.("#bboxGrid,#labelsEditor,#prefixInput")) markChanged(); });
    refresh();
    return { refresh, markChanged };
  };
})();
