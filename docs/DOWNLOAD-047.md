# 0.9.47 Android downloads

Explicit Android notification group with an active foreground summary and grouped completion/error notifications. Cancelled downloads remove their notification. Completed items retain the exact-file open action.

Retry transient connection failures and timeouts instead of treating timeouts as user cancellation. Respect permanent HTTP errors; report the actual HTTP status. Limit HLS to two simultaneous segment requests per task and process failures in completion order. Three independent service jobs remain supported. Network requests already use the application-owned Gecko runtime; this change does not bypass server access controls or guarantee availability of expiring URLs after page closure. Live captures still require playback. Validate close, back, minimize, and three queued jobs on a device with an ordinary downloadable test stream.
