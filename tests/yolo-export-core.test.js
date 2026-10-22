const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../yolo-export-core.js");
const obj = (label, bbox = [10,20,30,20,30,60,10,60]) => ({labels:[label],bbox,attrs:{quality:'good'},keypoints:{points:[[12,25]]}});
const entry = objects => ({width:100,height:100,det:{objects}});
const actualSizes = new Map([['a.jpg',{width:100,height:100}],['b.jpg',{width:100,height:100}]]);

test('classmap follows first appearance in all images and export preserves source metadata',()=>{
  const data={'a.jpg':entry([obj('乙'),obj('甲')]),'b.jpg':entry([obj('乙'),obj('丙')])};
  const before=structuredClone(data), result=core.analyze(data,{actualSizes});
  assert.deepEqual({...result.mapping},{0:'乙',1:'甲',2:'丙'});
  assert.equal(result.stats.classes,3); assert.equal(result.stats.abnormal,0); assert.equal(result.stats.passed,2);
  assert.equal(result.records[0].text,'0 0.20000000 0.40000000 0.20000000 0.40000000\n1 0.20000000 0.40000000 0.20000000 0.40000000\n');
  assert.deepEqual(data,before);
});
test('quadrilaterals use the enclosing rectangle; negative images generate empty TXT',()=>{
  const result=core.analyze({'a.jpg':entry([obj('box',[10,30,50,10,90,60,20,90])]),'b.jpg':entry([])},{actualSizes});
  assert.equal(result.records[0].text,'0 0.50000000 0.50000000 0.80000000 0.80000000\n');
  assert.equal(result.records[1].text,''); assert.equal(result.stats.objects,1);
});
test('missing actual images remain unverified even when declared dimensions are present',()=>{
  const result=core.analyze({'a.jpg':entry([obj('box')])});
  assert.equal(result.stats.pending,1); assert.equal(result.stats.passed,0); assert.equal(result.stats.abnormal,0);
  assert.equal(result.issues[0].severity,'pending');
});
test('actual dimensions recover absent metadata but mismatched or invalid declarations are errors',()=>{
  const data={'a.jpg':{det:{objects:[obj('box')]}},'b.jpg':{...entry([]),width:80}};
  const result=core.analyze(data,{actualSizes});
  assert.equal(result.records[0].width,100); assert.equal(result.records[0].text.split(' ')[1],'0.20000000');
  assert.match(result.records[1].issues[0].message,/宽高与实际图片不一致/);
  assert.equal(result.stats.abnormal,1);
});
test('empty, multi-valued and non-string labels identify their object and block export',()=>{
  const objects=[{...obj('x'),labels:[]},{...obj('x'),labels:['a','b']},{...obj('x'),labels:[123]}];
  const result=core.analyze({'a.jpg':entry(objects)},{actualSizes});
  assert.deepEqual(result.issues.filter(x=>x.severity==='error').map(x=>x.object),[1,2,3]);
  assert.equal(result.records[0].text,null);
});
test('invalid, zero-area, nonfinite, out-of-bounds and vanishingly small boxes are rejected',()=>{
  for(const bbox of [[1,2],Array(8).fill(2),[NaN,0,3,0,3,2,0,2],[-1,0,2,0,2,2,-1,2],[0,0,120,0,120,3,0,3],[0,0,1e-10,0,1e-10,1e-10,0,1e-10]]) {
    assert.equal(core.analyze({'a.jpg':entry([obj('x',bbox)])},{actualSizes}).stats.abnormal,1);
  }
});
test('TXT collisions include extension and case conflicts but preserve distinct subdirectories',()=>{
  const conflict=core.analyze({'D:/imgs/a.jpg':entry([]),'d:/IMGS/a.png':entry([])});
  assert.equal(conflict.stats.abnormal,2);
  assert.equal(core.analyze({'D:/imgs/x/a.jpg':entry([]),'D:/imgs/y/a.jpg':entry([])}).stats.abnormal,0);
  assert.throws(()=>core.txtPath('D:/imgs/../a.jpg'),/无效目录段/);
});
test('mapping keys remain safe for special label names and class numbering resets for new JSON',()=>{
  assert.deepEqual({...core.analyze({'a.jpg':entry([obj('__proto__'),obj('constructor')])}).mapping},{0:'__proto__',1:'constructor'});
  assert.deepEqual({...core.analyze({'b.jpg':entry([obj('新类别')])}).mapping},{0:'新类别'});
});
