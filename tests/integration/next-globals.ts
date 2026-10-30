import { AsyncLocalStorage } from "node:async_hooks"

// The Next.js server installs AsyncLocalStorage on globalThis before it loads any of its modules; Proxy needs it.
Object.assign(globalThis, { AsyncLocalStorage })
