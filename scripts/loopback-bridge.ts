// A byte pipe for CI's offline build (scripts/ci-build-offline.sh): each connection to <listen> is joined to <target>,
// each a Unix socket path or host:port. A Unix socket crosses network namespaces; a loopback port does not.
import net from "node:net"

const address = (a: string) => {
  if (a.startsWith("/")) return { path: a }
  const [host, port] = a.split(":")
  return { host: host!, port: Number(port) }
}
const [listen, target] = process.argv.slice(2)
if (!listen || !target) throw new Error("Usage: node scripts/loopback-bridge.ts <listen> <target>")
net
  .createServer((client) => {
    const upstream = net.connect(address(target))
    client.pipe(upstream).pipe(client)
    client.on("error", () => upstream.destroy())
    upstream.on("error", () => client.destroy())
  })
  .listen(address(listen))
