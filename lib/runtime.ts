/** tweetnacl's browser entry detects `self.crypto`; NSH exposes the same native Web Crypto on globalThis. */
const globals = globalThis as typeof globalThis & { self?: typeof globalThis };
if (globals.self === undefined) Object.defineProperty(globals, "self", { value: globalThis });
