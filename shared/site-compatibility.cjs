'use strict';
// Shared policy for complex video sites, independent of renderer dependencies.
function isComplexVideoSite(host) {
  return /(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$/i.test(host);
}
module.exports = { isComplexVideoSite };
