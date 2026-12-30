import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        film: {
          bg: '#11100F',
          surface: '#191715',
          elevated: '#221F1C',
          border: '#302B26',
          ink: '#F2EDE4',
          muted: '#A39A8E',
          dim: '#6E665D',
          accent: '#E4572E',
          accentHover: '#CF4821',
          amber: '#D89B3C',
          sage: '#3E9B6B',
          danger: '#D64545'
        }
      },
      fontFamily: {
        display: ['Bricolage Grotesque', 'sans-serif'],
        sans: ['IBM Plex Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      }
    }
  },
  plugins: []
};
export default config;
