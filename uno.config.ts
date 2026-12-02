import { defineConfig, presetUno } from 'unocss'
import { presetUni } from '@uni-helper/unocss-preset-uni'

export default defineConfig({
  presets: [presetUni(), presetUno()],
  theme: {
    colors: {
      sage: '#10B981',
      ink: '#1C2B26',
      mist: '#F5F7F6',
    },
  },
})
