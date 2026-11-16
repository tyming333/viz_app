(function () {
  "use strict";
  window.attachYoloExport = function (viewer) {
    const core = window.YoloExportCore;
    const button = document.getElementById("exportYoloBtn"), badge = document.getElementById("yoloValidationBtn");
    const dialog = document.createElement("dialog");
    dialog.id = "yoloExportDialog";
    dialog.setAttribute("aria-labelledby", "yoloExportTitle");
    dialog.innerHTML = `<div class="yolo-heading"><h2 id="yoloExportTitle">导出标准 YOLO</h2><button id="yoloCloseBtn" type="button">关闭</button></div>
      <p>按 JSON 中的图片绝对路径导出全部标注，直接写入或覆盖原图旁的同名 TXT。</p>
      <button id="yoloClassmapBtn" type="button">加载本地 classmap.json</button><input id="yoloClassmapFile" type="file" accept=".json,application/json" hidden>
      <p id="yoloClassmapStatus" role="status"></p>
      <p id="yoloSummary" role="status"></p>
      <details><summary>查看 classmap.json</summary><pre id="yoloClassmap"></pre></details>
      <details id="yoloIssueDetails"><summary id="yoloIssueTitle">问题清单</summary><div id="yoloIssues"></div></details>
      <p id="yoloExportStatus" role="status"></p>
      <div class="yolo-actions"><button id="yoloWriteBtn" type="button" disabled>开始导出</button><button id="yoloChangeDirectoryBtn" type="button" hidden>更换目录</button><button id="yoloReportBtn" type="button">下载校验报告</button></div>`;
    document.body.append(dialog);
    const byId = id => document.getElementById(id);
    const resolvePath = core.absoluteImagePath;
    const status = text => { byId("yoloExportStatus").textContent = text; };
    let report = null, busy = false, timer = 0;
    let mapping = null, mappingName = "";
    let selectedDirectory = null;

    function render(result) {
      report = result;
      const s = result.stats;
      badge.disabled = !viewer.data();
      badge.textContent = !viewer.data() ? "YOLO 校验：未导入" : !result.mappingReady ? "YOLO 校验：未加载 classmap · 查看" : "YOLO 校验：异常 " + s.abnormal + " · 查看";
      badge.title = "图片 " + s.images + "，框 " + s.objects + "，类别 " + s.classes + "，通过 " + s.passed;
      byId("yoloSummary").textContent = "图片 " + s.images + " · 框 " + s.objects + " · 映射类别 " + s.classes + " · 已用类别 " + s.usedClasses + " · 通过 " + s.passed + " · 异常 " + s.abnormal;
      byId("yoloClassmapStatus").textContent = result.mappingReady ? "已加载本地文件：" + mappingName + "；保留原编号及未使用类别。" : "尚未加载有效的本地类别映射，无法导出。";
      byId("yoloClassmap").textContent = JSON.stringify(result.mapping, null, 2);
      byId("yoloIssueTitle").textContent = "问题清单（" + result.issues.length + " 项）";
      byId("yoloIssueDetails").open = result.issues.some(item => item.severity !== "pending");
      const fragment = document.createDocumentFragment();
      const severityLabels = { pending: "待处理：", warning: "复核：", error: "异常：" };
      for (const item of result.issues.slice(0, 200)) {
        const row = document.createElement("p");
        row.textContent = severityLabels[item.severity] + item.image + (item.object === null ? "" : " · 框 " + item.object) + " · " + item.message;
        fragment.append(row);
      }
      if (result.issues.length > 200) { const p = document.createElement("p"); p.textContent = "页面显示前 200 项，完整清单可下载。"; fragment.append(p); }
      byId("yoloIssues").replaceChildren(fragment);
    }

    function updateControls() {
      for (const id of ["yoloCloseBtn", "yoloClassmapBtn", "yoloClassmapFile", "yoloReportBtn"]) byId(id).disabled = busy;
      byId("yoloWriteBtn").disabled = busy || !mapping || !viewer.data();
      byId("yoloChangeDirectoryBtn").hidden = !selectedDirectory;
      byId("yoloChangeDirectoryBtn").disabled = busy;
    }
    function showPending() {
      badge.disabled = !viewer.data();
      badge.textContent = viewer.data() ? "YOLO 校验：待校验 · 查看" : "YOLO 校验：未导入";
      badge.title = "打开后校验全部标注，导出前核验实际图片";
    }
    function refresh() {
      if (!dialog.open) { showPending(); return; }
      if (busy) return;
      render(core.analyze(viewer.data(), { mapping, resolvePath }));
      updateControls();
    }
    function markChanged() {
      clearTimeout(timer);
      showPending();
      if (dialog.open) timer = setTimeout(refresh, 250);
    }
    function open() {
      if (!dialog.open) dialog.showModal();
      status("");
      refresh();
    }
    function showError(message) {
      status(message);
      window.alert(message);
    }
    button.addEventListener("click", open);
    badge.addEventListener("click", open);
    byId("yoloCloseBtn").addEventListener("click", () => dialog.close());
    dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
    dialog.addEventListener("keydown", event => event.stopPropagation());
    document.addEventListener("drop", event => {
      if (dialog.open) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    byId("yoloClassmapBtn").addEventListener("click", () => byId("yoloClassmapFile").click());
    byId("yoloClassmapFile").addEventListener("change", async event => {
      const file = event.target.files[0];
      event.target.value = "";
      if (!file) return;
      busy = true;
      updateControls();
      let failure = "";
      try {
        mapping = core.normalizeMapping(JSON.parse((await file.text()).replace(/^\uFEFF/, "")));
        mappingName = file.name;
        status("");
      } catch (error) {
        mapping = null;
        mappingName = "";
        failure = "本地 classmap 加载失败：" + error.message;
      } finally {
        busy = false;
        refresh();
      }
      if (failure) showError(failure);
    });

    function checkIssues(result) {
      const first = result.issues.find(item => item.severity === "error");
      if (!first) return;
      render(result);
      const context = [first.image, first.object === null ? "" : "框 " + first.object];
      throw new Error([...context, first.message].filter(Boolean).join(" · "));
    }

    async function directoryReader(handle, records) {
      const { candidateRoots, relativePath } = window.LocalImageDirectory;
      let roots = candidateRoots({ image: records[0].path }, handle.name).filter(root =>
        root.split("/").pop().toLowerCase() === handle.name.toLowerCase() &&
        records.every(record => relativePath(record.path, root))
      );
      if (roots.length > 1) {
        const matches = [];
        for (const root of roots) {
          try {
            for (const record of records) {
              const parts = relativePath(record.path, root);
              const name = parts.pop();
              let directory = handle;
              for (const part of parts) directory = await directory.getDirectoryHandle(part);
              await directory.getFileHandle(name);
            }
            matches.push(root);
          } catch (error) {
            if (!["NotFoundError", "TypeMismatchError"].includes(error.name)) throw error;
          }
        }
        roots = matches;
      }
      if (roots.length !== 1) {
        throw new Error("无法匹配所选目录「" + handle.name + "」。请选择 JSON 路径中包含全部原图的共同上级目录。");
      }
      const directories = new Map([["", Promise.resolve(handle)]]);
      return async record => {
        const parts = relativePath(record.path, roots[0]);
        const name = parts.pop();
        let key = "";
        let parent = directories.get(key);
        for (const part of parts) {
          key += "/" + part;
          if (!directories.has(key)) {
            directories.set(key, parent.then(directory => directory.getDirectoryHandle(part)));
          }
          parent = directories.get(key);
        }
        const directory = await parent;
        return { file: await (await directory.getFileHandle(name)).getFile(), directory };
      };
    }

    async function verifyImages(data, handle) {
      const initial = core.analyze(data, { mapping, resolvePath });
      if (!initial.records.length) throw new Error("JSON 中没有可导出的图片。");
      checkIssues(initial);
      const readLocal = handle && await directoryReader(handle, initial.records);
      const destinations = new Map();
      const sizes = new Map(), failures = new Map();
      let next = 0, completed = 0;
      async function worker() {
        while (next < initial.records.length) {
          const record = initial.records[next++];
          try {
            let file;
            if (readLocal) {
              const source = await readLocal(record);
              file = source.file;
              destinations.set(record.name, source.directory);
            } else {
              const response = await fetch("/api/viz-local/image?path=" + encodeURIComponent(record.path));
              if (!response.ok) throw new Error((await response.json()).error);
              file = await response.blob();
            }
            const image = await createImageBitmap(file);
            const { width, height } = image;
            image.close();
            if (!(width > 0 && height > 0)) throw new Error("无法获取原图宽高");
            sizes.set(record.name, { width, height });
          } catch (error) {
            failures.set(record.name, "读取图片失败：" + error.message);
          }
          completed++;
          if (completed % 20 === 0 || completed === initial.records.length) {
            status("正在核验图片 " + completed + "/" + initial.records.length);
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(4, initial.records.length) }, worker));
      const result = core.analyze(data, { mapping, resolvePath, actualSizes: sizes });
      const abnormal = new Set(result.issues.filter(item => item.severity === "error").map(item => item.image));
      for (const [image, message] of failures) {
        result.issues.push({ image, object: null, severity: "error", message });
        abnormal.add(image);
      }
      result.stats.abnormal = abnormal.size;
      checkIssues(result);
      render(result);
      return result.records.map(record => ({
        image: record.path,
        text: record.text,
        directory: destinations.get(record.name),
        txtPath: record.txtPath
      }));
    }

    async function writeLocal(outputs) {
      let written = 0;
      for (const output of outputs) {
        let stream;
        try {
          const file = await output.directory.getFileHandle(output.txtPath.split("/").pop(), { create: true });
          stream = await file.createWritable();
          await stream.write(output.text);
          await stream.close();
          written++;
        } catch (error) {
          if (stream) await stream.abort().catch(() => {});
          throw new Error(output.txtPath + " · " + error.message + "（已写入 " + written + " 个 TXT）");
        }
      }
      return written;
    }

    async function writeServer(outputs) {
      const response = await fetch("/api/viz-local/yolo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(outputs.map(({ image, text }) => ({ image, text })))
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      return result.written;
    }

    byId("yoloChangeDirectoryBtn").addEventListener("click", () => {
      selectedDirectory = null;
      updateControls();
      byId("yoloWriteBtn").click();
    });
    byId("yoloWriteBtn").addEventListener("click", async () => {
      if (busy || !mapping || !viewer.data()) return;
      busy = true;
      updateControls();
      status("正在校验标注和图片…");
      try {
        const data = structuredClone(viewer.data());
        let handle;
        if (!window.vizLocalFiles) {
          if (!window.showDirectoryPicker) throw new Error("请用 Chrome 或 Edge 打开工具以授权图片目录。");
          try {
            handle = selectedDirectory || await window.showDirectoryPicker({
              mode: "readwrite",
              id: "viz-yolo-export"
            });
          } catch (error) {
            if (error.name !== "AbortError") {
              throw new Error("目录选择失败 · " + error.name + " · " + error.message);
            }
            showError("浏览器未返回已获读写授权的目录（AbortError）。请重新选择包含全部原图的目录，并在浏览器提示时允许读写。");
            return;
          }
          if (selectedDirectory && await handle.queryPermission({ mode: "readwrite" }) !== "granted") {
            selectedDirectory = null;
            throw new Error("目录读写授权已失效。请重新开始导出并授权目录。");
          }
          selectedDirectory = handle;
        }
        const outputs = await verifyImages(data, handle);
        status("正在写入 TXT…");
        const written = await (handle ? writeLocal(outputs) : writeServer(outputs));
        status("导出完成：" + written + " 个 TXT");
        viewer.status("YOLO 导出完成，共 " + written + " 张图片", 100);
      } catch (error) {
        showError("YOLO 导出失败：" + error.message);
      } finally {
        busy = false;
        updateControls();
      }
    });

    byId("yoloReportBtn").addEventListener("click", () => {
      if (!report) return;
      const text = JSON.stringify({ stats: report.stats, classmap: report.mapping, issues: report.issues }, null, 2);
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = "yolo-validation-report.json"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
    document.addEventListener("change", event => { if (event.target.closest?.("#bboxGrid,#labelsEditor")) markChanged(); });
    refresh();
    return { refresh, markChanged };
  };
})();
