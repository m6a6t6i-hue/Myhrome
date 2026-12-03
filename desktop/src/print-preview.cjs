"use strict";
const { BrowserWindow, session } = require("electron");
const { randomUUID } = require("node:crypto");

async function showPrintPreview(parent, pdf, title, preferences) {
  const isolated = session.fromPartition("print-" + randomUUID());
  const url = "myhrome://preview/document.pdf";
  isolated.protocol.handle("myhrome", request => request.url === url
    ? new Response(pdf, { headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" } })
    : new Response(null, { status: 404 }));
  const preview = new BrowserWindow({
    parent, modal: true, width: 960, height: 760, title,
    autoHideMenuBar: true, webPreferences: { ...preferences, session: isolated, plugins: true }
  });
  preview.setMenu(null);
  preview.setContentProtection(parent.isContentProtected());
  preview.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  preview.webContents.on("will-navigate", event => event.preventDefault());
  preview.on("page-title-updated", event => event.preventDefault());
  preview.once("closed", () => isolated.protocol.unhandle("myhrome"));
  try {
    await preview.loadURL(url);
  } catch (error) {
    if (!preview.isDestroyed()) { preview.destroy(); throw error; }
  }
}
module.exports = { showPrintPreview };
