/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['"JetBrains Mono"', 'monospace'],
        display: ['"Orbitron"', 'monospace'],
      },
      colors: {
        void: '#020408',
        panel: '#060d14',
        surface: '#0a1520',
        edge: '#0f2035',
        plasma: '#00d4ff',
        flux: '#00ff9f',
        pulse: '#ff006e',
        amber: '#ffb800',
        dim: '#1a3a5c',
      },
      boxShadow: {
        plasma: '0 0 20px rgba(0,212,255,0.3), 0 0 60px rgba(0,212,255,0.1)',
        flux: '0 0 20px rgba(0,255,159,0.3), 0 0 60px rgba(0,255,159,0.1)',
        pulse: '0 0 20px rgba(255,0,110,0.4), 0 0 60px rgba(255,0,110,0.15)',
      },
    },
  },
  plugins: [],
}
