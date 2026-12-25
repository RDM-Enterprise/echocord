/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        discord: {
          darkest: '#1e1f22',
          darker: '#2b2d31',
          dark: '#313338',
          hover: '#35373c',
          active: '#404249',
          input: '#383a40',
          blurple: '#5865f2',
          blurpleHover: '#4752c4',
          green: '#23a55a',
          red: '#f23f43',
          yellow: '#f0b232',
          text: '#dbdee1',
          muted: '#949ba4'
        }
      }
    }
  },
  plugins: []
}
