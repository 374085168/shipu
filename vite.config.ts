import { defineConfig } from 'vite'

export default defineConfig(async () => {
  const uniMod = await import('@dcloudio/vite-plugin-uni')
  const uni = (uniMod.default as unknown as { default?: typeof uniMod.default }).default || uniMod.default
  const { default: UnoCSS } = await import('unocss/vite')
  return {
    plugins: [UnoCSS(), uni()],
    server: {
      host: '0.0.0.0',
      port: 47231,
    },
  }
})
