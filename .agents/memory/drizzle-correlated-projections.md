---
name: Drizzle correlated projections
description: Outer identifiers in correlated SELECT projections can lose their qualifier and bind to an inner table.
---

Preserve explicit outer-table qualification in correlated SQL used as a Drizzle
SELECT field; exercise tests where parent and child sequence IDs differ.

**Why:** Drizzle can strip qualifiers from interpolated Column objects in a
single-table projection. A nested `id` then binds to the child table, so results
look correct on a fresh fixture with matching sequences but fail with real data.

**How to apply:** Use a fixed, developer-owned qualified SQL identifier for the
outer reference when needed, never raw user input. Include unrelated parent rows
or run the relevant isolated suites together so tests do not depend on sequences
starting at the same value.
