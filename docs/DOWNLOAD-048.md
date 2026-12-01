# 0.9.48 stream export

Serialize Media3 export sessions independently of concurrent download workers to reduce hardware codec contention. Report export queue state. Watchdog now measures actual input, progress and output activity using a monotonic clock, not output file size alone. Increase inactivity limit to 180 seconds. Preserve exact Media3 error code for diagnostics. Existing content validation and access boundaries remain unchanged. Device reproduction required; no assertion that the reported failure is resolved.
