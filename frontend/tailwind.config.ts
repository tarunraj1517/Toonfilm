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
          accent: '#E4572E',
          amber: '#D89B3C',
          sage: '#3E9B6B'
        }
      }
    }
  },
  plugins: []
};
export default config;
