// Test-process safety boundary, never loaded by application workflows.
const net = require("node:net");
const path = require("node:path");
const root = process.env.COORDINA_AUDIT_ROOT;
if (!root || !/^\/tmp\/coordina-db-test\.[A-Za-z0-9]+$/.test(root)) {
  throw new Error("Audit requires the existing private temporary-cluster root");
}
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  // net.createConnection passes an already-normalized argument array to Socket.
  const options = Array.isArray(args[0]) ? args[0][0] : net._normalizeArgs(args)[0];
  const socket = path.join(root, "socket", ".s.PGSQL.55439");
  const allowed = options.path
    ? options.path === socket || (
      path.dirname(options.path) === path.join(root, "tmp", `tsx-${process.getuid()}`)
      && /^[A-Za-z0-9-]+\.pipe$/.test(path.basename(options.path)))
    : ["127.0.0.1", "::1", "localhost"].includes(options.host || "localhost")
      && Number(options.port) >= 32768 && Number(options.port) <= 65535;
  if (!allowed) throw new Error("AUDIT_NETWORK_BLOCKED: only private PostgreSQL and ephemeral loopback test servers are allowed");
  return connect.apply(this, args);
};
// Provider calls must be explicitly mocked by each suite, not silently skipped.
globalThis.fetch = async () => {
  throw new Error("AUDIT_NETWORK_BLOCKED: real fetch is disabled; mock the provider");
};
