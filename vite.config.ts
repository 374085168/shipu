import { defineConfig } from 'vite'

export default defineConfig(async () => {
  const uniMod = await import('@dcloudio/vite-plugin-uni')
  const uni = (uniMod.default as unknown as { default?: typeof uniMod.default }).default || uniMod.default
  const { default: UnoCSS } = await import('unocss/vite')
  return {
    plugins: [
      {
        name: 'keep-shards-out-of-main',
        transform(code: string, id: string) {
          const mainSurface = /\/src\/(pages\/|components\/|App\.vue)/.test(id)
          if (mainSurface && (code.includes('pkg-data-raw/data/shards') || code.includes('foodLoader'))) {
            throw new Error(`分包食材数据不能进主包: ${id}`)
          }
          return null
        },
      },
      UnoCSS(),
      uni(),
    ],
    server: {
      host: '0.0.0.0',
      port: 47231,
    },
  }
})
