const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeLabelZoomSize,
  getLabelZoomBounds,
  collectDataLabels,
  filterLabelOptions,
  orderLabelOptions,
  matchesLabelFilter,
  firstFilteredImageName,
  getAdjacentFilteredImage,
  normalizeBatchGridSize,
  getBatchPreviewWindow,
  getBatchPreviewStart,
  advanceBatchPreviewOffset,
  isAxisAlignedRectangle,
  setRectangleHandlePosition,
  setRectangleEdgePosition,
  clampBboxToImage,
  translateBboxWithinImage,
  createUndoHistory,
  resolveHoverTarget,
  getImageNavigationStep,
  NEGATIVE_LABEL_FILTER,
  matchesOverlayLabelFilter,
  isCancelSelectionKey,
  getContainTransform,
  isBboxContained,
  getLocalImagePath
} = require("../viewer-core.js");

test("returning to batch preview keeps the same thumbnail slot whenever possible", () => {
  assert.equal(getBatchPreviewStart(40, 3, 8, 15), 8);
  assert.equal(getBatchPreviewStart(40, 3, 8, 24), 24);
  assert.equal(getBatchPreviewStart(14, 3, 8, 13), 5);
  assert.equal(getBatchPreviewStart(40, 3, 8, -1), 8);
});

test("filtered navigation continues from an image that an edit removed from the results", () => {
  const images = ["a", "b", "c", "d", "e"];
  const matches = ["a", "d"];
  assert.equal(getAdjacentFilteredImage(images, matches, "c", -1), "a");
  assert.equal(getAdjacentFilteredImage(images, matches, "c", 1), "d");
  assert.equal(getAdjacentFilteredImage(images, matches, "a", 1), "d");
  assert.equal(getAdjacentFilteredImage(images, matches, "e", 1), "");
  assert.equal(getAdjacentFilteredImage(images, matches, "a", -1), "");
  assert.equal(getAdjacentFilteredImage(images, [], "c", 1), "");
});

test("local image paths decode the actual displayed URL for file confirmation", () => {
  assert.equal(getLocalImagePath("file:///D:/dataset/%E8%9E%BA%E6%AF%8D%20%23100%25.png"), "D:\\dataset\\螺母 #100%.png");
  assert.equal(getLocalImagePath("file://192.168.1.20/%E5%85%B1%E4%BA%AB/a%20b.jpg"), "\\\\192.168.1.20\\共享\\a b.jpg");
  assert.equal(getLocalImagePath("file:///home/user/images/a%20b.png"), "/home/user/images/a b.png");
  assert.equal(getLocalImagePath("https://example.test/a.png"), null);
  assert.equal(getLocalImagePath("file:///D:/invalid%ZZ.png"), null);
});

test("detects boxes fully contained by the selected box", () => {
  const outer = [10, 10, 90, 10, 90, 90, 10, 90];
  assert.equal(isBboxContained(outer, [20, 20, 40, 20, 40, 40, 20, 40]), true);
  assert.equal(isBboxContained(outer, [0, 20, 40, 20, 40, 40, 0, 40]), false);
  assert.equal(isBboxContained(outer, [20, 20, 80, 20, 80, 80, 20, 80]), true);
  const diamond = [50, 10, 90, 50, 50, 90, 10, 50];
  assert.equal(isBboxContained(diamond, [40, 40, 60, 40, 60, 60, 40, 60]), true);
  assert.equal(isBboxContained(diamond, [20, 20, 80, 20, 80, 80, 20, 80]), false);
});

test("calculates a centered minimum-size label focus region", () => {
  const objects = [
    { bbox: [700, 500, 900, 500, 900, 700, 700, 700] },
    { bbox: [1200, 800, 1400, 800, 1400, 1000, 1200, 1000] }
  ];
  assert.deepEqual(getLabelZoomBounds(objects, 1024, 2000, 1500), {
    left: 538,
    top: 238,
    right: 1562,
    bottom: 1262
  });
  assert.equal(normalizeLabelZoomSize("2048", 1024), 2048);
  assert.equal(normalizeLabelZoomSize("", 1024), 1024);
  assert.equal(normalizeLabelZoomSize("99999", 1024), 8192);
});

test("label focus region preserves the label center near image edges and on small images", () => {
  assert.equal(getLabelZoomBounds([], 1024, 1000, 800), null);
  assert.deepEqual(getLabelZoomBounds([{ bbox: [20, 20, 40, 20, 40, 40, 20, 40] }], 1024, 400, 300), {
    left: -482,
    top: -482,
    right: 542,
    bottom: 542
  });
});

test("collects unique non-empty labels from the entire imported JSON", () => {
  const data = {
    "one.jpg": {
      det: {
        objects: [
          { labels: [" 双螺母正常 ", "bolt"] },
          { labels: ["单螺母正常", ""] }
        ]
      }
    },
    "two.jpg": {
      det: {
        objects: [
          { labels: ["BOLT", "异物"] },
          { labels: null }
        ]
      }
    }
  };

  assert.deepEqual(collectDataLabels(data), ["单螺母正常", "双螺母正常", "异物", "bolt"]);
});

test("uses an exact selected label instead of the fuzzy text filter", () => {
  assert.equal(matchesLabelFilter(["双螺母正常", "螺母"], "螺母", "双"), true);
  assert.equal(matchesLabelFilter(["双螺母正常"], "螺母", "双"), false);
  assert.equal(matchesLabelFilter(["BOLT"], "bolt", "unrelated"), true);
});

test("matches any selected dropdown label with OR semantics", () => {
  assert.equal(matchesLabelFilter(["类别B"], ["类别A", "类别B"], "unrelated"), true);
  assert.equal(matchesLabelFilter(["类别C"], ["类别A", "类别B"], "类别C"), false);
  assert.equal(matchesLabelFilter([], [NEGATIVE_LABEL_FILTER, "类别A"], ""), true);
  assert.equal(matchesLabelFilter(["类别A"], [NEGATIVE_LABEL_FILTER, "类别A"], ""), true);
});

test("moves selected label options to the top and restores their original order after cancellation", () => {
  const labels = [NEGATIVE_LABEL_FILTER, "类别A", "类别B", "类别C"];

  assert.deepEqual(orderLabelOptions(labels, ["类别C", "类别A"]), ["类别A", "类别C", NEGATIVE_LABEL_FILTER, "类别B"]);
  assert.deepEqual(orderLabelOptions(labels, ["类别C"]), ["类别C", NEGATIVE_LABEL_FILTER, "类别A", "类别B"]);
  assert.deepEqual(orderLabelOptions(labels, []), labels);
});

test("filters label suggestions by contained text while preserving their original order", () => {
  const labels = [NEGATIVE_LABEL_FILTER, "Bolt", "双螺母正常", "螺母缺失", "异物"];

  assert.deepEqual(filterLabelOptions(labels, "螺母"), ["双螺母正常", "螺母缺失"]);
  assert.deepEqual(filterLabelOptions(labels, "bolt"), ["Bolt"]);
  assert.deepEqual(filterLabelOptions(labels, "负样本"), [NEGATIVE_LABEL_FILTER]);
  assert.deepEqual(filterLabelOptions(labels, ""), labels);
});

test("keeps fuzzy label matching when no dropdown label is selected", () => {
  assert.equal(matchesLabelFilter(["双螺母正常"], "", "螺母"), true);
  assert.equal(matchesLabelFilter(["双螺母正常"], "", "异物"), false);
  assert.equal(matchesLabelFilter([], "", ""), true);
});

test("matches negative samples only when the image has no non-empty labels", () => {
  assert.equal(matchesLabelFilter([], NEGATIVE_LABEL_FILTER, ""), true);
  assert.equal(matchesLabelFilter(["", "   "], NEGATIVE_LABEL_FILTER, ""), true);
  assert.equal(matchesLabelFilter(["", "缺陷"], NEGATIVE_LABEL_FILTER, ""), false);
});

test("show-all overlay mode bypasses labels filtering until it is cancelled", () => {
  assert.equal(matchesOverlayLabelFilter(["类别B"], "类别A", "", false), false);
  assert.equal(matchesOverlayLabelFilter(["类别B"], "类别A", "", true), true);
  assert.equal(matchesOverlayLabelFilter(["类别B"], "类别A", "", false), false);
});

test("chooses the first filtered image and clears the target for an empty result", () => {
  assert.equal(firstFilteredImageName?.(["second.jpg", "third.jpg"]), "second.jpg");
  assert.equal(firstFilteredImageName?.([]), "");
});

test("normalizes a user-entered batch grid size to the supported 2 through 10 range", () => {
  assert.equal(normalizeBatchGridSize?.(""), 3);
  assert.equal(normalizeBatchGridSize?.("4"), 4);
  assert.equal(normalizeBatchGridSize?.("4.9"), 4);
  assert.equal(normalizeBatchGridSize?.("1"), 2);
  assert.equal(normalizeBatchGridSize?.("99"), 10);
});

test("keeps the final batch window full when enough images remain", () => {
  assert.deepEqual(getBatchPreviewWindow?.(20, 3, 18), {
    start: 11,
    end: 20,
    capacity: 9,
    maxStart: 11,
    percent: 100
  });
  assert.deepEqual(getBatchPreviewWindow?.(5, 3, 4), {
    start: 0,
    end: 5,
    capacity: 9,
    maxStart: 0,
    percent: 100
  });
});

test("moves the batch preview by one grid row and clamps at both ends", () => {
  assert.equal(advanceBatchPreviewOffset?.(40, 4, 0, 1), 4);
  assert.equal(advanceBatchPreviewOffset?.(40, 4, 4, -1), 0);
  assert.equal(advanceBatchPreviewOffset?.(18, 4, 0, 1), 2);
  assert.equal(advanceBatchPreviewOffset?.(18, 4, 2, 1), 2);
});

test("keeps rectangle corner editing axis-aligned", () => {
  const bbox = [10, 20, 110, 20, 110, 80, 10, 80];
  assert.equal(isAxisAlignedRectangle?.(bbox), true);
  assert.deepEqual(setRectangleHandlePosition?.(bbox, 0, 35, 5), [35, 5, 110, 5, 110, 80, 35, 80]);
  assert.deepEqual(setRectangleHandlePosition?.(bbox, 2, 140, 95), [10, 20, 140, 20, 140, 95, 10, 95]);
});

test("keeps rectangle edge editing axis-aligned", () => {
  const bbox = [10, 20, 110, 20, 110, 80, 10, 80];
  assert.deepEqual(setRectangleEdgePosition?.(bbox, 0, 0, 5), [10, 5, 110, 5, 110, 80, 10, 80]);
  assert.deepEqual(setRectangleEdgePosition?.(bbox, 1, 140, 0), [10, 20, 140, 20, 140, 80, 10, 80]);
  assert.deepEqual(setRectangleEdgePosition?.(bbox, 2, 0, 95), [10, 20, 110, 20, 110, 95, 10, 95]);
  assert.deepEqual(setRectangleEdgePosition?.(bbox, 3, 35, 0), [35, 20, 110, 20, 110, 80, 35, 80]);
});

test("clamps bbox coordinates to the image boundary", () => {
  assert.deepEqual(clampBboxToImage?.([-10, 5, 120, 5, 120, 90, -10, 90], 100, 80), [0, 5, 100, 5, 100, 80, 0, 80]);
  assert.deepEqual(clampBboxToImage?.([10, 20, 40, 15, 35, 70, 5, 75], 100, 80), [10, 20, 40, 15, 35, 70, 5, 75]);
});

test("limits whole-bbox movement so its outer bounds stay in the image", () => {
  const bbox = [10, 20, 40, 20, 40, 60, 10, 60];
  assert.deepEqual(translateBboxWithinImage?.(bbox, 100, 100, 100, 80), [70, 40, 100, 40, 100, 80, 70, 80]);
  assert.deepEqual(translateBboxWithinImage?.(bbox, -100, -100, 100, 80), [0, 0, 30, 0, 30, 40, 0, 40]);
});

test("keeps undo snapshots in last-in-first-out order within the configured limit", () => {
  const history = createUndoHistory?.(2);
  history.push({ value: 1 });
  history.push({ value: 2 });
  history.push({ value: 3 });

  assert.equal(history.size(), 2);
  assert.deepEqual(history.pop(), { value: 3 });
  assert.deepEqual(history.pop(), { value: 2 });
  assert.equal(history.pop(), null);

  history.push({ value: 4 });
  history.clear();
  assert.equal(history.size(), 0);
});

test("prioritizes hover feedback targets and limits body feedback to the selected object", () => {
  assert.deepEqual(resolveHoverTarget?.(2, 1, 0, 3, 3), { kind: "point", index: 2 });
  assert.deepEqual(resolveHoverTarget?.(-1, 1, 0, 3, 3), { kind: "point", index: 1 });
  assert.deepEqual(resolveHoverTarget?.(-1, -1, 0, 3, 3), { kind: "edge", index: 0 });
  assert.deepEqual(resolveHoverTarget?.(-1, -1, -1, 3, 3), { kind: "object", index: 3 });
  assert.deepEqual(resolveHoverTarget?.(-1, -1, -1, 2, 3), { kind: "none", index: -1 });
});

test("maps WASD and arrow keys to adjacent image navigation", () => {
  ["w", "a", "W", "A", "ArrowLeft", "ArrowUp"].forEach((key) => {
    assert.equal(getImageNavigationStep?.(key), -1);
  });
  ["s", "d", "S", "D", "ArrowRight", "ArrowDown"].forEach((key) => {
    assert.equal(getImageNavigationStep?.(key), 1);
  });
  assert.equal(getImageNavigationStep?.("Delete"), 0);
});

test("recognizes Escape as the cancel-selection shortcut", () => {
  assert.equal(isCancelSelectionKey?.("Escape"), true);
  assert.equal(isCancelSelectionKey?.("Esc"), true);
  assert.equal(isCancelSelectionKey?.("Delete"), false);
});

test("calculates object-fit contain transforms for batch preview overlays", () => {
  assert.deepEqual(getContainTransform?.(200, 100, 100, 100), {
    scale: 0.5,
    offsetX: 0,
    offsetY: 25,
    width: 100,
    height: 50
  });
  assert.deepEqual(getContainTransform?.(100, 200, 100, 100), {
    scale: 0.5,
    offsetX: 25,
    offsetY: 0,
    width: 50,
    height: 100
  });
  assert.equal(getContainTransform?.(0, 100, 100, 100), null);
});

test("compiled label matchers preserve exact OR, fuzzy, negative and empty semantics", () => {
  const { createLabelMatcher, NEGATIVE_LABEL_FILTER } = require("../viewer-core.js");
  const fixtures = [[], [""], ["螺母"], ["ABC", "abc"], ["def", "螺母"], [null]];
  for (const [exact, fuzzy, expected] of [
    [[], "", [true, true, true, true, true, true]],
    [[], "B", [false, false, false, true, false, false]],
    [["abc", "螺母"], "ignored", [false, false, true, true, true, false]],
    [[NEGATIVE_LABEL_FILTER], "", [true, true, false, false, false, true]],
    [[NEGATIVE_LABEL_FILTER, "abc"], "", [true, true, false, true, false, true]]
  ]) {
    const compiled = createLabelMatcher(exact, fuzzy);
    assert.deepEqual(fixtures.map(compiled), expected);
    assert.deepEqual(fixtures.map(compiled), expected);
  }
  const exact = createLabelMatcher(["ABC", "螺母"], "ignored");
  assert.equal(exact([" abc "]), true);
  assert.equal(exact(["abc123"]), false);
  assert.equal(createLabelMatcher([], "螺")(["螺母"]), true);
  assert.equal(createLabelMatcher([NEGATIVE_LABEL_FILTER], "")([]), true);
});
