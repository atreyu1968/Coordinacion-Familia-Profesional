const assert = require("node:assert/strict");
const net = require("node:net");
for (const options of [
  { host: "example.test", port: 443 },
  { host: "127.0.0.1", port: 5432 },
  { host: "127.0.0.1", port: 5000 },
  { path: "/tmp/.s.PGSQL.5432" },
]) {
  assert.throws(() => new net.Socket().connect(options), /AUDIT_NETWORK_BLOCKED/);
  assert.throws(() => net.createConnection(options), /AUDIT_NETWORK_BLOCKED/);
}
(async () => {
  await assert.rejects(fetch("https://example.test"), /AUDIT_NETWORK_BLOCKED/);
  console.log("AUDIT: external network, shared ports, foreign sockets and real fetch blocked");
})().catch(() => { process.exitCode = 1; });
