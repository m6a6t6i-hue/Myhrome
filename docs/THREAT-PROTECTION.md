# Threat protection 0.5.1

Source: Phishing.Database, https://github.com/Phishing-Database/Phishing.Database, MIT license, Copyright (c) 2018-2025 Phishing.Database Contributors. Myhrome downloads the public ACTIVE-NOW URL list directly from the project through HTTPS. No browsing URLs, cookies, or history are sent to the list server. This is not a comprehensive Safe Browsing service.

The list loads asynchronously, cached locally, refreshed on application startup when older than 24 hours, or via Settings. A failed refresh retains a usable cache for up to seven days since retrieval. A fresh installation without network access is not protected by this list; status is visible in Settings. The age displayed is retrieval time, not the age of upstream data. Only exact URLs (excluding fragment) are matched, not whole hosts or arbitrary paths. Normalization differs between Java and Node for unusual URLs. False positives remain possible. No automatic navigation override in this release.

Executable warnings are based on filename/MIME, not file content or malware scanning. Legitimate APK and EXE downloads are still possible. The existing native save dialog title is used on Windows; Android uses the existing confirmation. No changes to media exporters or download services.

Device smoke tests: startup online/offline, existing cache, failed refresh, ordinary browsing, redirects, private tabs, test fixture URL matches, legitimate APK/EXE download, MP4/MP3 and ZIP download, cancellation, address-bar X. Do not visit actual malicious URLs to test.
