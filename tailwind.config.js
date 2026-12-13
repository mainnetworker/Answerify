/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: [
    "./index.html",
    "./src/renderer/**/*.{js,ts,jsx,tsx}"
  ],
  theme: {
    extend: {
      // Colours come from CSS variables in index.css so they follow the Windows light/dark setting
      colors: {
        paper: token('paper'),
        panel: token('panel'),
        sunken: token('sunken'),
        line: token('line'),
        text: token('text'),
        muted: token('muted'),
        faint: token('faint'),
        ink: { DEFAULT: token('ink'), hover: token('ink-hover') },
        'on-ink': token('on-ink'),
        ok: token('ok'),
        err: token('err'),
        warn: token('warn'),
        overlay: token('overlay'),
      },
      fontFamily: {
        sans: ['"Segoe UI Variable Text"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        display: ['"Segoe UI Variable Display"', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
