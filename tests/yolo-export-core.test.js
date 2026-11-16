const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../yolo-export-core.js");
const obj = (label, bbox = [10,20,30,20,30,60,10,60]) => ({labels:[label],bbox,attrs:{quality:'good'},keypoints:{points:[[12,25]]}});
const entry = objects => ({width:100,height:100,det:{objects}});
const actualSizes = new Map([['a.jpg',{width:100,height:100}],['b.jpg',{width:100,height:100}]]);
const analyze = (data, options = {}) => core.analyze(data, {mapping:{0:'box',1:'x',2:'a',3:'b'},...options});

test("absolute JSON paths produce sibling TXT paths and reject relative paths and URLs", () => {
  for (const [image, expected] of [
    ["D:\\dataset\\车站\\image.jpg", "D:/dataset/车站/image.txt"],
    ["\\\\server\\share\\sub\\image.png", "//server/share/sub/image.txt"],
    ["/dataset/sub/image.jpg", "/dataset/sub/image.txt"]
  ]) {
    assert.equal(core.txtPath(core.absoluteImagePath(image)), expected);
  }
  for (const image of ["sub/image.jpg", "D:image.jpg", "https://server/image.jpg", "D:/sub/../image.jpg", "//?/C:/image.jpg"]) {
    assert.throws(() => core.absoluteImagePath(image));
  }
});

test('export uses imported class IDs and unused classes without changing source metadata',()=>{
  const data={'a.jpg':entry([obj('乙'),obj('甲')]),'b.jpg':entry([obj('乙'),obj('丙')])};
  const mapping={4:'乙',9:'甲',30:'丙',50:'未使用'};
  const before=structuredClone(data), result=analyze(data,{mapping,actualSizes});
  assert.deepEqual({...result.mapping},mapping);
  assert.equal(result.stats.classes,4); assert.equal(result.stats.usedClasses,3); assert.equal(result.stats.abnormal,0); assert.equal(result.stats.passed,2);
  assert.equal(result.records[0].text,'4 0.20000000 0.40000000 0.20000000 0.40000000\n9 0.20000000 0.40000000 0.20000000 0.40000000\n');
  assert.deepEqual(data,before);
});
test('quadrilaterals use the enclosing rectangle; negative images generate empty TXT',()=>{
  const result=analyze({'a.jpg':entry([obj('box',[10,30,50,10,90,60,20,90])]),'b.jpg':entry([])},{actualSizes});
  assert.equal(result.records[0].text,'0 0.50000000 0.50000000 0.80000000 0.80000000\n');
  assert.equal(result.records[1].text,''); assert.equal(result.stats.objects,1);
});
test('images awaiting decode are omitted from issues and cannot produce TXT',()=>{
  const result=analyze({'a.jpg':entry([obj('box')])});
  assert.equal(result.stats.pending,1); assert.equal(result.stats.passed,0); assert.equal(result.stats.abnormal,0);
  assert.deepEqual(result.issues, []);
  assert.equal(result.records[0].text, null);
});
test('only decoded image dimensions determine box validation and normalization', () => {
  for (const dimensions of [{}, {width: 1, height: 1}, {width: "invalid", height: 0}]) {
    const data = {"a.jpg": {...dimensions, det: {objects: [obj("box")]}}};
    const result = analyze(data, {actualSizes});
    assert.deepEqual(result.issues, []);
    assert.equal(result.records[0].text, "0 0.20000000 0.40000000 0.20000000 0.40000000\n");
  }
  const tooSmall = new Map([["a.jpg", {width: 25, height: 100}]]);
  const result = analyze({"a.jpg": entry([obj("box")])}, {actualSizes: tooSmall});
  assert.equal(result.records[0].text, null);
  assert.match(result.issues[0].message, /超出图片边界/);
});
test('empty, multi-valued and non-string labels identify their object and block export',()=>{
  const objects=[{...obj('x'),labels:[]},{...obj('x'),labels:['a','b']},{...obj('x'),labels:[123]}];
  const result=analyze({'a.jpg':entry(objects)},{actualSizes});
  assert.deepEqual(result.issues.filter(x=>x.severity==='error').map(x=>x.object),[1,2,3]);
  assert.equal(result.issues[0].message, "空标签");
  assert.equal(result.records[0].text,null);
});
test("high overlap warns for same-class boxes and keeps both YOLO rows", () => {
  const objects = [
    obj("box"),
    obj(" box ", [11,20,31,20,31,60,11,60]),
    obj("box", [12,20,32,20,32,60,12,60]),
    obj("x")
  ];
  const checked = analyze({"a.jpg": entry(objects)}, {actualSizes});
  assert.deepEqual(checked.issues.map(issue => [issue.object, issue.severity]), [[2, "warning"], [3, "warning"]]);
  assert.match(checked.issues[0].message, /框 1.*90\.5%/);
  assert.match(checked.issues[1].message, /框 2.*90\.5%/);
  assert.equal(checked.stats.abnormal, 0);
  assert.equal(checked.records[0].text.trim().split("\n").length, 4);
});
test('invalid, zero-area, nonfinite, out-of-bounds and vanishingly small boxes are rejected',()=>{
  for(const bbox of [[1,2],Array(8).fill(2),[NaN,0,3,0,3,2,0,2],[-1,0,2,0,2,2,-1,2],[0,0,120,0,120,3,0,3],[0,0,1e-10,0,1e-10,1e-10,0,1e-10]]) {
    assert.equal(analyze({'a.jpg':entry([obj('x',bbox)])},{actualSizes}).stats.abnormal,1);
  }
});
test('TXT collisions include extension and case conflicts but preserve distinct subdirectories',()=>{
  const conflict=analyze({'D:/imgs/a.jpg':entry([]),'d:/IMGS/a.png':entry([])});
  assert.equal(conflict.stats.abnormal,2);
  assert.equal(analyze({'D:/imgs/x/a.jpg':entry([]),'D:/imgs/y/a.jpg':entry([])}).stats.abnormal,0);
  assert.throws(()=>core.txtPath('D:/imgs/../a.jpg'),/无效目录段/);
});
test('imported mapping supports special label names and never grows for a new dataset',()=>{
  const mapping={3:'__proto__',7:'constructor'};
  assert.deepEqual({...analyze({'a.jpg':entry([obj('__proto__'),obj('constructor')])},{mapping}).mapping},mapping);
  const result=analyze({'b.jpg':entry([obj('新类别')])},{mapping,actualSizes});
  assert.deepEqual({...result.mapping},mapping); assert.equal(result.stats.abnormal,1); assert.equal(result.records[0].text,null);
  assert.match(result.issues.find(x=>x.severity==='error').message,/新类别.*不在本地 classmap/);
});
test('missing classmap never auto-generates IDs or permits even negative-only export',()=>{
  for(const data of [{'a.jpg':entry([obj('box')])},{'a.jpg':entry([])}]) {
    const result=core.analyze(data,{actualSizes});
    assert.equal(result.mappingReady,false); assert.deepEqual({...result.mapping},{});
    assert.equal(result.stats.passed,0); assert.equal(result.records[0].text,null);
    assert.match(result.issues[0].message,/加载本地 classmap/);
  }
});
test('local classmap rejects malformed IDs, duplicate names and malformed values',()=>{
  for(const value of [null,[],{}, {'-1':'x'},{'01':'x'},{'1.5':'x'},{'9007199254740992':'x'},{0:''},{0:12},{0:'x',2:' x '}]) {
    assert.throws(()=>core.normalizeMapping(value));
  }
  const mapping={0:'普通',30:'未出现类别'};
  assert.deepEqual({...core.normalizeMapping(mapping)},mapping);
});
