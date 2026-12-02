/// <reference types="vite/client" />

declare module '*.json' {
  const value: unknown
  export default value
}

interface UniCloudCall {
  callFunction: (opts: { name: string; data?: unknown }) => Promise<{ result: unknown }>
}

declare const uniCloud: UniCloudCall

declare module '*.vue' {
  import { DefineComponent } from 'vue'
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/ban-types
  const component: DefineComponent<{}, {}, any>
  export default component
}
