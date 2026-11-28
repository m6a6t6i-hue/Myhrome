'use strict';
// Shared modules used by the Windows main process; bundled to desktop/src/shared.cjs.
const { createShield, scriptletBundle, hostOf } = require('./shield-core.cjs');
const { pageGuardSource } = require('./main-world.cjs');
const { privacySource } = require('./privacy-world.cjs');
const { initResponse, consentConfig } = require('./consent.cjs');
const { spec, fetchAll, compile, config } = require('./lists.cjs');
const { siteOf } = require('./video-guard.cjs');
module.exports = { privacySource, createShield, scriptletBundle, hostOf, pageGuardSource, initResponse, consentConfig, spec, fetchAll, compile, config, siteOf };
