---
name: Transaction locks and pool saturation
description: Access and source helpers must share the lock holder's transaction connection.
---

Every indirect database read during a lock-protected transaction must use that
transaction's connection, including ACL, settings and source-resolution helpers.

**Why:** when queued transactions occupy the whole connection pool waiting for
an advisory lock, the holder deadlocks if a helper tries to borrow one more
connection. Small concurrency tests can miss this completely.

**How to apply:** use the opt-in transaction connection context for operations
whose dependency chain reads the shared database export. Keep its work awaited;
never launch detached tasks that outlive the transaction or bypass it using the
raw pool. Test more simultaneous mutations than the configured pool size, with
bounded database statement timeouts so regressions fail instead of hanging.
