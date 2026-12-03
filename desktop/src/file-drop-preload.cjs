"use strict";
const { ipcRenderer, webUtils } = require("electron");

// Let upload controls, editors and sites with their own drop handler consume the drop.
function handlesFiles(event) {
  return event.isTrusted && !event.defaultPrevented &&
    event.dataTransfer?.types.includes("Files") &&
    !event.composedPath().some(node => node.matches?.('input, textarea, [contenteditable]:not([contenteditable="false"])'));
}
window.addEventListener("dragover", event => {
  if (handlesFiles(event)) event.preventDefault();
});
window.addEventListener("drop", event => {
  if (!handlesFiles(event)) return;
  const paths = Array.from(event.dataTransfer.files).slice(0, 32)
    .map(file => webUtils.getPathForFile(file)).filter(Boolean);
  if (!paths.length) return;
  event.preventDefault();
  ipcRenderer.send("myhrome:dropped-files", paths);
});
