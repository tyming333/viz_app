// node attribute-annotator/tests/browser-smoke.cjs <artifact-directory>
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");
const root = path.resolve(__dirname, "../..");
const artifacts = path.resolve(process.argv[2]);
fs.mkdirSync(artifacts, { recursive: true });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) {
  for (let i = 0; i < 100; i++) { const value = await fn(); if (value) return value; await pause(100); }
  throw new Error("Timed out waiting for attribute annotator");
}
let browser, ws;
const server = http.createServer((req, res) => {
  const file = path.resolve(root, new URL(req.url, "http://localhost").pathname.slice(1) || "index.html");
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (error, bytes) => {
    if (error) { res.writeHead(404); res.end(); return; }
    res.setHeader("Content-Type", ({ ".html": "text/html", ".js": "text/javascript", ".css": "text/css" })[path.extname(file)] || "application/octet-stream");
    res.end(bytes);
  });
});
(async () => {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const profile = fs.mkdtempSync(path.join(artifacts, "edge-profile-"));
  browser = spawn(process.env.VIEWER_TEST_BROWSER || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { windowsHide: true, stdio: "ignore" });
  browser.on("error", error => console.error(error));
  const port = await until(() => fs.existsSync(path.join(profile, "DevToolsActivePort")) && fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]);
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws = new WebSocket(pages.find(page => page.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener("open", resolve, { once: true }); ws.addEventListener("error", reject, { once: true }); });
  let nextId = 0;
  const pending = new Map(), exceptions = [];
  ws.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message)); else entry.resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails);
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timed out: ${method}`)); }, 15000);
    pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const undo = () => evaluate("document.dispatchEvent(new KeyboardEvent('keydown', {key:'z',ctrlKey:true,bubbles:true}))");
  const click = id => evaluate(`document.getElementById('${id}').click()`);
  const fileInput = async (selector, file) => {
    const documentNode = await call("DOM.getDocument");
    const input = await call("DOM.querySelector", { nodeId: documentNode.root.nodeId, selector });
    await call("DOM.setFileInputFiles", { nodeId: input.nodeId, files: [file] });
  };
  const stateButton = (key, value) => `Array.from(document.querySelectorAll('[data-attribute-option]')).find(button=>button.dataset.attributeKey===${JSON.stringify(key)} && button.dataset.attributeOption===${JSON.stringify(value)})`;
  const choose = (key, value) => evaluate(`${stateButton(key, value)}.click()`);
  await call("Page.enable");
  await call("Runtime.enable");
  await call("DOM.enable");
  await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const url = process.env.ATTRS_TEST_FILE_URL ? require("node:url").pathToFileURL(path.join(root, "attribute-annotator/index.html")).href : `http://127.0.0.1:${server.address().port}/attribute-annotator/index.html`;
  await call("Page.navigate", { url });
  await until(() => evaluate("!!window.AttributeUI && document.getElementById('attrsConfigDialog').open"));
  assert.equal(await evaluate("document.getElementById('appSwitcher').value"), "viewer");
  assert.equal(await evaluate("Array.from(document.getElementById('appSwitcher').options).some(option=>option.value==='attribute-annotator')"), false);
  assert.equal(await evaluate("document.getElementById('attrsConfigRows')===null && document.getElementById('attrsAddBtn')===null && document.getElementById('attrsPresetBtn')===null"), true);
  await call("Page.captureScreenshot").then(result => fs.writeFileSync(path.join(artifacts, "config.png"), Buffer.from(result.data, "base64")));
  const config = {
    "螺母数量": ["明确可辨", "存疑", "不可辨"],
    "螺母轮廓及棱角": ["清晰", "基本可辨", "不可辨"],
    "螺杆轮廓": ["清晰", "基本可辨", "不可辨"],
    "曝光": ["正常", "轻微过曝", "严重过曝"]
  };
  const configFile = path.join(artifacts, "attrs-selection-table-test.json");
  fs.writeFileSync(configFile, JSON.stringify(config));
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(root, "attribute-annotator/attrs-selection-table.example.json"), "utf8"))).length, 12);
  await fileInput("#attrsConfigFile", configFile);
  await until(() => evaluate("!document.getElementById('attrsConfigDialog').open && document.getElementById('attrsConfigSummary').textContent.includes('4 个')"));
  await click("attrsConfigureBtn");
  const invalidConfig = path.join(artifacts, "invalid-attrs-selection-table.json");
  fs.writeFileSync(invalidConfig, JSON.stringify({}));
  await fileInput("#attrsConfigFile", invalidConfig);
  await until(() => evaluate("document.getElementById('attrsConfigError').textContent.length>0"));
  assert.equal(await evaluate("document.getElementById('attrsConfigDialog').open"), true);
  await evaluate(`(() => {
    const create=URL.createObjectURL.bind(URL);
    URL.createObjectURL=blob=>{if(blob.type.startsWith('application/json'))window.lastJsonBlob=blob;return create(blob);};
    HTMLAnchorElement.prototype.click=function(){};
  })()`);
  await fileInput("#attrsConfigFile", configFile);
  await until(() => evaluate("!document.getElementById('attrsConfigDialog').open && document.getElementById('attrsConfigError').textContent===''"));
  if (process.env.ATTRS_CONFIG_ONLY) {
    assert.deepEqual(exceptions, []);
    console.log("Attribute configuration browser smoke passed", artifacts);
    return;
  }
  const fixture = await evaluate(`(() => {
    const c=document.createElement('canvas');c.width=640;c.height=182;
    const ctx=c.getContext('2d');ctx.fillStyle='#e8edf0';ctx.fillRect(0,0,640,182);
    ctx.fillStyle='#687c89';ctx.fillRect(56,102,34,72);ctx.fillStyle='#8b9296';ctx.fillRect(300,75,60,60);
    const bytes=Uint8Array.from(atob(c.toDataURL().split(',')[1]), value=>value.charCodeAt(0));
    const makeImage=()=>URL.createObjectURL(new Blob([bytes], {type:'image/png'}));
    const image=makeImage();
    const objects=[{labels:['正常无遮挡螺母'],bbox:[56,102,90,102,90,174,56,174],attrs:{original:'keep',box_type:'rectangle',count:2,metadata:{source:'original'},旧属性:'保留'}},{labels:['备用螺母'],bbox:[300,75,360,75,360,135,300,135],attrs:{}}];
    const data={[image]:{width:640,height:182,custom:'keep',det:{objects}}};
    const image2=makeImage(); data[image2]={width:640,height:182,det:{objects:structuredClone(objects)}};
    const image3=makeImage(); data[image3]={width:640,height:182,det:{objects:[]}};
    const image4=makeImage(); const malformed=structuredClone(objects[0]);malformed.attrs=['正常'];
    data[image4]={width:640,height:182,det:{objects:[malformed]}};
    return data;
  })()`);
  const dataFile = path.join(artifacts, "annotations.json");
  fs.writeFileSync(dataFile, JSON.stringify(fixture));
  await click("attrsValidateImports");
  await fileInput("#jsonFileInput", dataFile);
  await until(() => evaluate("document.getElementById('attrsDataImportDialog').open"));
  await click("attrsDataImportConfirm");
  await until(() => evaluate("document.getElementById('mainImage').naturalWidth===640 && document.getElementById('selectedBadge').textContent==='#1'"));
  assert.equal(await evaluate("document.getElementById('editModeBtn').getAttribute('aria-pressed')"), "false");
  assert.equal(await evaluate("['attrsTarget','attrsObjectSelect','attrsUndoBtn','attrsReuseBtn'].every(id=>!document.getElementById(id))"), true);
  assert.equal(await evaluate("document.getElementById('attrsProgress').parentElement===document.getElementById('attrsConfigureBtn').parentElement"), true);
  await choose("螺母轮廓及棱角", "清晰");
  await choose("螺杆轮廓", "清晰");
  await choose("螺母数量", "明确可辨");
  await choose("螺母数量", "存疑");
  await click("downloadJsonBtn");
  let data = JSON.parse(await evaluate("lastJsonBlob.text()"));
  const first = Object.keys(fixture)[0], second = Object.keys(fixture)[1];
  assert.deepEqual(data[first].det.objects[0].attrs, {旧属性:'保留', original:'keep', box_type:'rectangle', count:2, metadata:{source:'original'}, 螺母轮廓及棱角:'清晰', 螺杆轮廓:'清晰', 螺母数量:'存疑'});
  assert.equal(data[first].custom, "keep");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true}))");
  await click("downloadJsonBtn");
  data = JSON.parse(await evaluate("lastJsonBlob.text()"));
  assert.deepEqual(data[first].det.objects[0].attrs, {旧属性:'保留', original:'keep', box_type:'rectangle', count:2, metadata:{source:'original'}, 螺母轮廓及棱角:'清晰', 螺杆轮廓:'清晰', 螺母数量:'明确可辨'});
  assert.equal(await evaluate(`${stateButton("螺母数量", "明确可辨")}.getAttribute('aria-pressed')`), "true");
  await evaluate("document.querySelector('[data-attribute-clear=螺母轮廓及棱角]').click()");
  await click("downloadJsonBtn");
  data = JSON.parse(await evaluate("lastJsonBlob.text()"));
  assert.equal('螺母轮廓及棱角' in data[first].det.objects[0].attrs, false);
  assert.equal(data[first].det.objects[0].attrs['螺杆轮廓'], '清晰');
  await undo();
  await evaluate(`document.querySelector('[data-object-index="1"]').click()`);
  await choose("螺母数量", "不可辨");
  await undo();
  await click("downloadJsonBtn");
  data = JSON.parse(await evaluate("lastJsonBlob.text()"));
  await choose("螺母数量", "不可辨");
  await click("boxLabelBtn");
  await click("nextImageBtn");
  await until(() => evaluate("document.getElementById('selectedBadge').textContent==='#1'"));
  assert.equal(await evaluate("document.getElementById('boxLabelBtn').getAttribute('aria-pressed')"), "false");
  assert.equal(await evaluate(`${stateButton("螺母数量", "存疑")}.getAttribute('aria-pressed')`), "false");
  await choose("曝光", "轻微过曝");
  await click("downloadJsonBtn");
  data = JSON.parse(await evaluate("lastJsonBlob.text()"));
  assert.deepEqual(data[second].det.objects[0].attrs, {旧属性:'保留', original:'keep', box_type:'rectangle', count:2, metadata:{source:'original'}, 曝光:'轻微过曝'});
  assert.deepEqual(data[first].det.objects[1].attrs, {螺母数量:'不可辨'});
  await click("batchPreviewBtn");
  assert.equal(await evaluate("Array.from(document.querySelectorAll('[data-attribute-option]')).every(button=>button.disabled)"), true);
  await click("batchPreviewBtn");
  await click("nextImageBtn");
  await until(() => evaluate("document.getElementById('selectedBadge').textContent==='未选中'"));
  assert.equal(await evaluate("Array.from(document.querySelectorAll('[data-attribute-option]')).every(button=>button.disabled)"), true);
  await click("prevImageBtn");
  await click("boxLabelBtn");
  await choose("螺母数量", "明确可辨");
  await click("nextImageBtn");
  await click("nextImageBtn");
  await until(() => evaluate("document.getElementById('attrsMessage').textContent.includes('不是')"));
  assert.equal(await evaluate("Array.from(document.querySelectorAll('[data-attribute-option]')).every(button=>button.disabled)"), true);
  await click("downloadJsonBtn");
  data = JSON.parse(await evaluate("lastJsonBlob.text()"));
  assert.deepEqual(data[Object.keys(fixture)[3]].det.objects[0].attrs, ['正常']);
  const editedFile = path.join(artifacts, "annotations-edited.json");
  fs.writeFileSync(editedFile, JSON.stringify(data));
  await fileInput("#jsonFileInput", editedFile);
  await until(() => evaluate("document.getElementById('attrsDataImportDialog').open"));
  assert.equal(await evaluate("document.getElementById('attrsImportValidation').textContent.includes('校验失败 1 个框')"), true);
  await click("attrsDataImportConfirm");
  await until(() => evaluate(`document.getElementById('attrsMessage').textContent==='' && ${stateButton("螺母数量", "明确可辨")}.getAttribute('aria-pressed')==='true'`));
  assert.equal(await evaluate(`${stateButton("螺母轮廓及棱角", "清晰")}.getAttribute('aria-pressed')`), "true");
  assert.equal(await evaluate(`${stateButton("螺杆轮廓", "清晰")}.getAttribute('aria-pressed')`), "true");
  assert.equal(await evaluate(`${stateButton("螺母数量", "明确可辨")}.getAttribute('aria-pressed')`), "true");
  await click("nextImageBtn");
  await until(() => evaluate("document.getElementById('mainImage').complete && document.getElementById('mainImage').naturalWidth===640"));
  await click("labelZoomBtn");
  await pause(150);
  assert.equal(await evaluate("(() => {const c=document.getElementById('canvasShell').getBoundingClientRect(),p=document.querySelector('.attribute-panel').getBoundingClientRect();return c.width>250 && p.left>=c.right-1 && c.height>300;})()"), true);
  assert.equal(await evaluate("(() => {const container=document.getElementById('attrsChoices'), groups=Array.from(container.children), columns=new Set(groups.map(group=>Math.round(group.getBoundingClientRect().left))); return getComputedStyle(container).columnCount==='2' && columns.size===2;})()"), true);
  // Folding the panel preserves configuration, selections, annotations and canvas fit.
  const beforeToggle = data;
  await click("attrsModeBtn");
  assert.equal(await evaluate("document.getElementById('attrsPanel').hidden"), true);
  await click("attrsModeBtn");
  assert.equal(await evaluate("document.getElementById('attrsPanel').hidden"), false);
  assert.equal(await evaluate("document.getElementById('attrsConfigDialog').open"), false);
  assert.equal(await evaluate(`${stateButton("曝光", "轻微过曝")}.getAttribute('aria-pressed')`), "true");
  // Box editing and attribute editing use the same object and history.
  await click("editModeBtn");
  await evaluate("const input=document.getElementById('labelsEditor');input.value='修改后的框';input.dispatchEvent(new Event('change'))");
  await click("downloadJsonBtn");
  data = JSON.parse(await evaluate("lastJsonBlob.text()"));
  assert.deepEqual(data[second].det.objects[0].labels, ['修改后的框']);
  assert.deepEqual(data[second].det.objects[0].attrs, beforeToggle[second].det.objects[0].attrs);
  await undo();
  await click("editModeBtn");
  await click("downloadJsonBtn");
  data = JSON.parse(await evaluate("lastJsonBlob.text()"));
  assert.deepEqual(data[second].det.objects[0].labels, fixture[second].det.objects[0].labels);
  await fileInput("#jsonFileInput", dataFile);
  await until(() => evaluate("document.getElementById('attrsDataImportDialog').open"));
  await click("attrsDataImportCancel");
  await click("downloadJsonBtn");
  assert.deepEqual(JSON.parse(await evaluate("lastJsonBlob.text()")), data);
  assert.equal(await evaluate("document.getElementById('jsonFileNameText').textContent"), "annotations-edited.json");
  await pause(150);
  await call("Page.captureScreenshot").then(result => fs.writeFileSync(path.join(artifacts, "desktop.png"), Buffer.from(result.data, "base64")));
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await evaluate("document.querySelector('.attribute-workspace').scrollIntoView()");
  await pause(150);
  assert.equal(await evaluate("document.documentElement.scrollWidth<=window.innerWidth"), true);
  await call("Page.captureScreenshot").then(result => fs.writeFileSync(path.join(artifacts, "mobile.png"), Buffer.from(result.data, "base64")));
  // Reload restores data, configuration, panel visibility and the active selection.
  await until(() => evaluate("document.getElementById('attrsDraftStatus').textContent.includes('已自动保存')"));
  const savedSelection = await evaluate("({image:document.getElementById('currentImageText').value,index:document.getElementById('selectedBadge').textContent})");
  await call("Page.reload");
  await until(() => evaluate("document.getElementById('attrsDraftStatus').textContent.includes('已恢复')"));
  assert.equal(await evaluate("document.getElementById('attrsPanel').hidden"), false);
  assert.equal(await evaluate("document.getElementById('attrsConfigDialog').open"), false);
  assert.equal(await evaluate("document.querySelectorAll('.attribute-group').length"), 4);
  assert.deepEqual(await evaluate("({image:document.getElementById('currentImageText').value,index:document.getElementById('selectedBadge').textContent})"), savedSelection);
  await evaluate("(() => {const create=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{if(blob.type.startsWith('application/json'))window.lastJsonBlob=blob;return create(blob);};HTMLAnchorElement.prototype.click=function(){};})()");
  await click("downloadJsonBtn");
  assert.deepEqual(JSON.parse(await evaluate("lastJsonBlob.text()")), data);
  // Clearing through the UI removes the draft and configuration, including after another reload.
  await evaluate("window.confirm=()=>false");
  await click("clearWorkspaceBtn");
  assert.equal(await evaluate("document.querySelectorAll('.attribute-group').length"), 4);
  await evaluate("window.confirm=()=>true");
  await click("clearWorkspaceBtn");
  await until(() => evaluate("document.getElementById('jsonFileNameText').textContent==='未选择文件' && !document.getElementById('clearWorkspaceBtn').disabled"));
  assert.equal(await evaluate("document.getElementById('currentImageText').value"), "");
  assert.equal(await evaluate("document.getElementById('attrsPanel').hidden"), true);
  await call("Page.reload");
  await until(() => evaluate("!!window.AttributeUI"));
  assert.equal(await evaluate("document.getElementById('jsonFileNameText').textContent"), "未选择文件");
  // Ordinary entry leaves the attribute panel closed and does not require configuration.
  const viewerUrl = process.env.ATTRS_TEST_FILE_URL ? require("node:url").pathToFileURL(path.join(root, "index.html")).href : `http://127.0.0.1:${server.address().port}/index.html`;
  await call("Page.navigate", { url: viewerUrl });
  await until(() => evaluate("!!window.AttributeUI && document.getElementById('attrsModeBtn')"));
  assert.equal(await evaluate("document.getElementById('attrsPanel').hidden"), true);
  assert.equal(await evaluate("document.getElementById('attrsConfigDialog').open"), false);
  assert.equal(await evaluate("document.getElementById('attrsValidateImports').checked"), false);
  await evaluate(`(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([${JSON.stringify(JSON.stringify(fixture))}], "dropped.json", { type: "application/json" }));
    document.body.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  })()`);
  await until(() => evaluate("document.getElementById('jsonFileNameText').textContent==='dropped.json'"));
  assert.equal(await evaluate("document.getElementById('attrsDataImportDialog').open"), false);
  await click("attrsModeBtn");
  assert.equal(await evaluate("document.getElementById('attrsConfigDialog').open"), true);
  await click("attrsConfigClose");
  await click("attrsValidateImports");
  await fileInput("#jsonFileInput", dataFile);
  await until(() => evaluate("document.getElementById('attrsDataImportDialog').open"));
  assert.equal(await evaluate("document.getElementById('attrsDataImportConfirm').disabled"), true);
  await click("attrsReuseOnImport");
  assert.equal(await evaluate("document.getElementById('attrsDataImportConfirm').disabled"), false);
  await click("attrsDataImportConfirm");
  await until(() => evaluate("document.getElementById('selectedBadge').textContent==='#1'"));
  assert.deepEqual(exceptions, []);
  console.log("Attribute annotation browser smoke passed", artifacts);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  if (ws) ws.close();
  if (browser) browser.kill();
  server.close();
});
