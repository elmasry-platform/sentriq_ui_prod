import test from "node:test"
import assert from "node:assert/strict"
import { closeWithSave, escapeClosesScreen, screenTrapsTab, trapTarget } from "./modal-keys.ts"

test("trap wraps Tab from last to first and Shift+Tab from first to last", () => {
  assert.equal(trapTarget(5, 4, false), 0)
  assert.equal(trapTarget(5, 0, true), 4)
  assert.equal(trapTarget(5, 2, false), null)
  assert.equal(trapTarget(5, 2, true), null)
})
test("trap pulls focus back in when it is outside, and ignores an empty modal", () => {
  assert.equal(trapTarget(5, -1, false), 0)
  assert.equal(trapTarget(5, -1, true), 4)
  assert.equal(trapTarget(0, -1, false), null)
})
test("Escape closes the screen, but not under a smaller dialog or when already handled", () => {
  assert.equal(escapeClosesScreen("Escape", false, false), true)
  assert.equal(escapeClosesScreen("Escape", true, false), false)
  assert.equal(escapeClosesScreen("Escape", false, true), false)
  assert.equal(escapeClosesScreen("Enter", false, false), false)
})
test("close with unsaved edits saves first; a failed save keeps the screen open", () => {
  let saves = 0
  assert.equal(closeWithSave(true, () => { saves++; return true }), "close"); assert.equal(saves, 0)
  assert.equal(closeWithSave(false, () => { saves++; return true }), "close"); assert.equal(saves, 1)
  assert.equal(closeWithSave(false, () => false), "stay")
})

test("Escape is ignored during IME composition and on a select", () => {
  assert.equal(escapeClosesScreen("Escape", false, false, true), false)
  assert.equal(escapeClosesScreen("Escape", false, false, false, "SELECT"), false)
  assert.equal(escapeClosesScreen("Escape", false, false, false, "INPUT"), true)
})
test("screen Tab trap steps aside for a nested dialog or a handled event", () => {
  assert.equal(screenTrapsTab("Tab", false, false), true)
  assert.equal(screenTrapsTab("Tab", true, false), false)
  assert.equal(screenTrapsTab("Tab", false, true), false)
  assert.equal(screenTrapsTab("Enter", false, false), false)
})
