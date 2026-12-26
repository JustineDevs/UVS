import assert from "node:assert/strict";
import test from "node:test";
import { cmsPaneResizeWidth } from "./useCmsPaneResize";

test("CMS pane resize keeps the left pane inside its bounds", () => {
  assert.equal(
    cmsPaneResizeWidth({
      pane: "left",
      clientX: 0,
      boundsLeft: 100,
      boundsRight: 1100,
      surfaceWidth: 1000,
      leftPaneWidth: 290,
      rightPaneWidth: 310,
    }),
    220,
  );
  assert.equal(
    cmsPaneResizeWidth({
      pane: "left",
      clientX: 900,
      boundsLeft: 100,
      boundsRight: 1600,
      surfaceWidth: 1500,
      leftPaneWidth: 290,
      rightPaneWidth: 310,
    }),
    460,
  );
});

test("CMS pane resize keeps the right pane inside its bounds", () => {
  assert.equal(
    cmsPaneResizeWidth({
      pane: "right",
      clientX: 1100,
      boundsLeft: 100,
      boundsRight: 1100,
      surfaceWidth: 1000,
      leftPaneWidth: 290,
      rightPaneWidth: 310,
    }),
    260,
  );
  assert.equal(
    cmsPaneResizeWidth({
      pane: "right",
      clientX: 100,
      boundsLeft: 100,
      boundsRight: 1600,
      surfaceWidth: 1500,
      leftPaneWidth: 290,
      rightPaneWidth: 310,
    }),
    480,
  );
});
