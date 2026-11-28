// What the Cache Tax mod adds to `$`, when it is installed (absent, and a call throws, when it is not).
// plan-tax reads it for the "kept warm" and "cold now" words and works without it. Declared here, not in the
// manifest's contract, because plan-tax does not add this noun itself.
export {}

declare module 'claude-code' {
  interface EngineInterface {
    cacheTax?: {
      status: () => Promise<{ keepwarm: 'on' | 'stopped' | 'off'; leftMs: number; cold: boolean | null; coldWrites: number }>
    }
  }
}
