import type { Config } from 'tailwindcss'
import plugin from 'tailwindcss/plugin'

// Oubli colour story (DESIGN.md / docs/brand.md): Smoked Obsidian & Warm Alabaster neutrals
// ignited by one primary colour — Electric Orange ("ember" / "volt").
// 600 (#F05206) is the light-mode primary (AA white contrast); 400 (#FF832B) and 500 (#FF6B1A)
// carry the luminous dark-mode electric orange glow.
const EMBER = {
  '50': '#FFF5EC',
  '100': '#FFE7D1',
  '200': '#FFCCA0',
  '300': '#FFA763',
  '400': '#FF832B',
  '500': '#FF6B1A',
  '600': '#F05206',
  '700': '#C93E04',
  '800': '#9F3108',
  '900': '#7E2A0C',
  '950': '#451304',
}

// Smoked Obsidian neutrals: warm alabaster paper in Light (50-300), then deep velvety charcoal
// and obsidian smoke in Dark (400-950). Warm enough to harmonize with Electric Orange, never blue.
const SMOKE = {
  '50': '#F4F2EE',
  '100': '#EAE7E1',
  '200': '#DCD8D0',
  '300': '#C4BEB4',
  '400': '#9A9791',
  '500': '#73716D',
  '600': '#52514E',
  '700': '#2E313B',
  '800': '#1E2028',
  '900': '#101115',
  '950': '#08090C',
}

// Warnings use rich signal gold so they remain visually distinct from the Electric Orange primary.
const SIGNAL = {
  '50': '#FEFCE8',
  '100': '#FEF5C3',
  '200': '#FDE98B',
  '300': '#FBD74B',
  '400': '#F7C11E',
  '500': '#E5A608',
  '600': '#C48204',
  '700': '#9C5E07',
  '800': '#804B0E',
  '900': '#6B3E12',
  '950': '#3E2006',
}

const config: Config = {
  // `dark:` is the .dark class (the installed `class` strategy, `&:is(.dark *)`). In Glass every text
  // field (`.ron-field`) is also a Dark island, in both inks (src/index.css § Fields). `:where()` keeps
  // the island selectors at the specificity of the class strategy.
  darkMode: ['variant', ['&:is(.dark *)', '&:is(:where(html.glass) .ron-field)', '&:is(:where(html.glass) .ron-field *)']],
  content: [
    './index.html',
    './context-surface.html',
    './src/**/*.{ts,tsx,jsx}',
    './src/components/catalyst/**/*.{ts,tsx,jsx}',
    '!./src/**/node_modules/**',
  ],
  theme: {
    extend: {
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        // Every legacy accent scale resolves to Oubli's Electric Orange so all existing classes inherit it.
        accent: {
          DEFAULT: '#FF6B1A',
          foreground: 'hsl(var(--accent-foreground))',
        },
        'accent-indigo': '#FF6B1A',
        'accent-light': '#FF832B',
        'accent-muted': '#FFA763',
        'accent-subtle': '#FFCCA0',
        ember: EMBER,
        volt: EMBER,
        blurple: EMBER,
        indigo: EMBER,
        violet: EMBER,
        purple: EMBER,
        orange: EMBER,
        zinc: SMOKE,
        slate: SMOKE,
        gray: SMOKE,
        neutral: SMOKE,
        stone: SMOKE,
        amber: SIGNAL,
        yellow: SIGNAL,
        surface: {
          '0': '#FAF9F7',
          '50': '#F4F2EE',
          '100': '#EAE7E1',
          '200': '#DCD8D0',
          '300': '#C4BEB4',
          '400': '#9A9791',
          '500': '#73716D',
          '600': '#52514E',
          '700': '#2E313B',
          '800': '#1E2028',
          '850': '#16181E',
          '900': '#101115',
          '950': '#08090C',
        },
        ink: {
          DEFAULT: '#111114',
          secondary: '#4C4A47',
          muted: '#76736E',
          ghost: '#C4BEB4',
          inverse: '#F5F3EF',
          'inverse-secondary': '#B6B4AF',
          'inverse-muted': '#81807C',
        },
        success: '#22C574',
        warning: '#F5B71B',
        danger: '#F03E47',
        info: '#FF832B',
        royal: {
          DEFAULT: '#FF6B1A',
          light: '#FF832B',
          dark: '#C93E04',
          purple: '#7E2A0C',
        },
        'ron-white': '#FAF9F7',
        'ron-text': '#111114',
        'ron-black': '#101115',
        'ron-smoke': '#16181E',
      },
      fontFamily: {
        // Editorial Masthead: Panchang. Display headlines: Clash Display. UI/Body: Switzer. Mono: Fragment Mono.
        masthead: ['Panchang', 'Clash Display', 'system-ui', 'sans-serif'],
        display: ['Clash Display', 'Switzer', 'system-ui', 'sans-serif'],
        sans: ['Switzer', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
        mono: ['Fragment Mono', 'ui-monospace', 'Menlo', 'monospace'],
        georgia: ['Clash Display', 'Switzer', 'sans-serif'],
        raleway: ['Switzer', 'system-ui', 'sans-serif'],
      },
      fontWeight: {
        thin: '200',
        extralight: '200',
        light: '300',
        normal: '400',
        medium: '500',
        semibold: '600',
        bold: '700',
        extrabold: '800',
        black: '800',
        'raleway-thin': '300',
        'raleway-extralight': '300',
        'raleway-light': '300',
        'raleway-bold': '600',
      },
      fontSize: {
        // Editorial poster scale set in Clash Display: bold minimalism with crisp word spacing.
        'display-2xl': ['4.5rem', { lineHeight: '0.96', letterSpacing: '-0.022em', fontWeight: '600' }],
        'display-xl': ['3.75rem', { lineHeight: '0.98', letterSpacing: '-0.02em', fontWeight: '600' }],
        'display-lg': ['3rem', { lineHeight: '1.02', letterSpacing: '-0.018em', fontWeight: '600' }],
        'display-md': ['2.25rem', { lineHeight: '1.06', letterSpacing: '-0.015em', fontWeight: '600' }],
        'display-sm': ['1.75rem', { lineHeight: '1.12', letterSpacing: '-0.012em', fontWeight: '600' }],
        'body-xl': ['1.25rem', { lineHeight: '1.68', fontWeight: '400' }],
        'body-lg': ['1.125rem', { lineHeight: '1.65', fontWeight: '400' }],
        'body-md': ['0.96875rem', { lineHeight: '1.6', fontWeight: '400' }],
        'body-sm': ['0.875rem', { lineHeight: '1.5', fontWeight: '400' }],
        'body-xs': ['0.75rem', { lineHeight: '1.45', fontWeight: '500' }],
        label: ['0.6875rem', { lineHeight: '1', letterSpacing: '0.14em', fontWeight: '500' }],
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '112': '28rem',
        '128': '32rem',
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgb(17 17 20 / 0.05)',
        soft: '0 4px 16px -4px rgb(17 17 20 / 0.08)',
        medium: '0 8px 28px -8px rgb(17 17 20 / 0.14)',
        bold: '0 14px 40px -12px rgb(17 17 20 / 0.22)',
        dramatic: '0 28px 72px -18px rgb(8 9 12 / 0.55)',
        // Floating smoked-glass layers: deep obsidian weight with clean top specular separation.
        float: '0 22px 54px -18px rgb(6 7 10 / 0.48), 0 0 0 1px rgb(255 255 255 / 0.04)',
        // Crisp editorial offsets (used selectively on badges).
        sticker: '2px 2px 0 0 #111114',
        'sticker-inverse': '2px 2px 0 0 #F5F3EF',
        'sticker-volt': '3px 3px 0 0 #FF6B1A',
        // Luminous Electric Orange glow — matching Motivator's radiant CTA on smoked obsidian.
        'glow-accent': '0 6px 28px -4px rgb(255 107 26 / 0.48), 0 0 12px -2px rgb(255 131 43 / 0.3)',
        'glow-accent-lg': '0 12px 52px -8px rgb(255 107 26 / 0.52), 0 0 24px -4px rgb(255 131 43 / 0.28)',
        'dark-subtle': '0 1px 3px 0 rgb(0 0 0 / 0.42)',
        'dark-soft': '0 6px 20px -4px rgb(0 0 0 / 0.58)',
        'dark-medium': '0 12px 32px -6px rgb(0 0 0 / 0.72)',
        'dark-bold': '0 20px 56px -12px rgb(0 0 0 / 0.85)',
        'inner-soft': 'inset 0 1px 0 0 rgb(255 255 255 / 0.06)',
        'inner-dark': 'inset 0 2px 6px 0 rgb(0 0 0 / 0.45)',
        glass: '0 12px 38px -8px rgb(6 7 10 / 0.42), inset 0 1px 0 rgb(255 255 255 / 0.08)',
        'glass-hover': '0 18px 50px -10px rgb(6 7 10 / 0.56), inset 0 1px 0 rgb(255 255 255 / 0.12)',
        'glass-dark': '0 16px 48px -10px rgb(0 0 0 / 0.78), inset 0 1px 0 rgb(255 255 255 / 0.09)',
      },
      animation: {
        'fade-in': 'fadeIn 0.5s cubic-bezier(0.19, 1, 0.22, 1)',
        'fade-up': 'fadeUp 0.6s cubic-bezier(0.19, 1, 0.22, 1)',
        'fade-down': 'fadeDown 0.6s cubic-bezier(0.19, 1, 0.22, 1)',
        'scale-in': 'scaleIn 0.4s cubic-bezier(0.19, 1, 0.22, 1)',
        'slide-in-right': 'slideInRight 0.5s cubic-bezier(0.19, 1, 0.22, 1)',
        'slide-in-left': 'slideInLeft 0.5s cubic-bezier(0.19, 1, 0.22, 1)',
        'pulse-subtle': 'pulseSubtle 3s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 2.4s ease-in-out infinite',
        shimmer: 'shimmer 2s linear infinite',
        'slide-in': 'slideIn 400ms cubic-bezier(0.19, 1, 0.22, 1)',
        glow: 'glow 2.4s ease-in-out infinite',
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        fadeUp: { '0%': { opacity: '0', transform: 'translateY(16px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        fadeDown: { '0%': { opacity: '0', transform: 'translateY(-16px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        scaleIn: { '0%': { opacity: '0', transform: 'scale(0.95)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        slideInRight: { '0%': { opacity: '0', transform: 'translateX(24px)' }, '100%': { opacity: '1', transform: 'translateX(0)' } },
        slideInLeft: { '0%': { opacity: '0', transform: 'translateX(-24px)' }, '100%': { opacity: '1', transform: 'translateX(0)' } },
        pulseSubtle: { '0%, 100%': { opacity: '1' }, '50%': { opacity: '0.7' } },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 28px -4px rgba(255, 107, 26, 0.42)' },
          '50%': { boxShadow: '0 0 46px -2px rgba(255, 131, 43, 0.62)' },
        },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
        slideIn: { '0%': { transform: 'translateX(100%)', opacity: '0' }, '100%': { transform: 'translateX(0)', opacity: '1' } },
        glow: { '0%, 100%': { opacity: '0.5' }, '50%': { opacity: '1' } },
        'accordion-down': { from: { height: '0' }, to: { height: 'var(--radix-accordion-content-height)' } },
        'accordion-up': { from: { height: 'var(--radix-accordion-content-height)' }, to: { height: '0' } },
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.19, 1, 0.22, 1)',
        'bounce-soft': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        'ease-out-expo': 'cubic-bezier(0.19, 1, 0.22, 1)',
      },
      transitionDuration: {
        '250': '250ms',
        '350': '350ms',
        '400': '400ms',
        '450': '450ms',
        '600': '600ms',
      },
      backdropBlur: {
        xs: '2px',
        glass: '40px',
        'glass-light': '20px',
      },
    },
  },
  plugins: [
    plugin(function ({ addUtilities, addBase, theme }) {
      addBase({
        html: {
          '-webkit-font-smoothing': 'antialiased',
          '-moz-osx-font-smoothing': 'grayscale',
          'text-rendering': 'optimizeLegibility',
        },
      })

      addUtilities({
        '.surface-primary': {
          'background-color': theme('colors.surface.0'),
          '@apply dark:bg-surface-900': {},
        },
        '.surface-elevated': {
          'background-color': theme('colors.surface.50'),
          '@apply dark:bg-surface-850': {},
        },
        '.surface-card': {
          'background-color': theme('colors.surface.0'),
          border: `1px solid ${theme('colors.surface.200')}`,
          '@apply dark:bg-surface-850 dark:border-surface-800': {},
        },
        '.text-primary': {
          color: theme('colors.ink.DEFAULT'),
          '@apply dark:text-ink-inverse': {},
        },
        '.text-secondary': {
          color: theme('colors.ink.secondary'),
          '@apply dark:text-ink-inverse-secondary': {},
        },
        '.text-muted': {
          color: theme('colors.ink.muted'),
          '@apply dark:text-ink-inverse-muted': {},
        },
        '.interactive': {
          transition: 'all 200ms cubic-bezier(0.19, 1, 0.22, 1)',
          '&:hover': { transform: 'translateY(-1px)' },
          '&:active': { transform: 'translateY(0) scale(0.98)' },
        },
        '.focus-ring': {
          '&:focus-visible': {
            outline: 'none',
            'box-shadow': `0 0 0 2px ${theme('colors.surface.0')}, 0 0 0 4px ${theme('colors.ember.600')}`,
          },
        },
        '.dark .focus-ring': {
          '&:focus-visible': {
            'box-shadow': `0 0 0 2px ${theme('colors.surface.900')}, 0 0 0 4px ${theme('colors.ember.400')}`,
          },
        },
        '.text-gradient': {
          background: `linear-gradient(135deg, ${theme('colors.ember.500')} 0%, ${theme('colors.ember.300')} 100%)`,
          '-webkit-background-clip': 'text',
          '-webkit-text-fill-color': 'transparent',
          'background-clip': 'text',
        },
        '.divider-horizontal': {
          height: '1px',
          background: `linear-gradient(90deg, transparent, ${theme('colors.surface.200')}, transparent)`,
          '@apply dark:from-transparent dark:via-surface-700 dark:to-transparent': {},
        },
        '.scrollbar-none': {
          '-ms-overflow-style': 'none',
          'scrollbar-width': 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        },
        '.scrollbar-thin': {
          'scrollbar-width': 'thin',
          '&::-webkit-scrollbar': { width: '6px', height: '6px' },
          '&::-webkit-scrollbar-track': { background: 'transparent' },
          '&::-webkit-scrollbar-thumb': { background: theme('colors.surface.200'), 'border-radius': '3px' },
          '&::-webkit-scrollbar-thumb:hover': { background: theme('colors.surface.300') },
        },
        '.dark .scrollbar-thin': {
          '&::-webkit-scrollbar-thumb': { background: theme('colors.surface.700') },
          '&::-webkit-scrollbar-thumb:hover': { background: theme('colors.surface.600') },
        },
        // Smoked Glassmorphism primitives — translucent obsidian glass with fine specular rim.
        '.glass-bold': {
          background: 'rgba(250, 249, 247, 0.80)',
          'backdrop-filter': 'blur(26px) saturate(130%)',
          '-webkit-backdrop-filter': 'blur(26px) saturate(130%)',
          border: '1px solid rgba(17, 17, 20, 0.08)',
          'box-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 12px 32px -12px rgba(17, 17, 20, 0.18)',
        },
        '.dark .glass-bold': {
          background: 'rgba(20, 22, 29, 0.74)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          'box-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 16px 44px -12px rgba(0, 0, 0, 0.74)',
        },
        '.glass-card': {
          background: 'rgba(250, 249, 247, 0.74)',
          'backdrop-filter': 'blur(22px) saturate(125%)',
          '-webkit-backdrop-filter': 'blur(22px) saturate(125%)',
          border: '1px solid rgba(17, 17, 20, 0.08)',
          'border-radius': '18px',
        },
        '.dark .glass-card': {
          background: 'linear-gradient(180deg, rgba(28, 30, 39, 0.64) 0%, rgba(16, 17, 22, 0.78) 100%)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          'box-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 14px 38px -14px rgba(0, 0, 0, 0.65)',
        },
        '.glass-subtle': {
          background: 'rgba(17, 17, 20, 0.03)',
          'backdrop-filter': 'blur(14px)',
          '-webkit-backdrop-filter': 'blur(14px)',
          border: '1px solid rgba(17, 17, 20, 0.07)',
        },
        '.dark .glass-subtle': {
          background: 'rgba(255, 255, 255, 0.035)',
          border: '1px solid rgba(255, 255, 255, 0.07)',
        },
        '.elevated': {
          transform: 'translateY(-2px)',
          'box-shadow': '0 14px 44px -10px rgba(8, 9, 12, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
        },
        '.glass-ultra': {
          background: 'rgba(250, 249, 247, 0.88)',
          'backdrop-filter': 'blur(28px) saturate(130%)',
          '-webkit-backdrop-filter': 'blur(28px) saturate(130%)',
          border: '1px solid rgba(17, 17, 20, 0.07)',
        },
        '.dark .glass-ultra': {
          background: 'rgba(16, 17, 22, 0.84)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
        },
        '.glass-frosted': {
          background: 'rgba(250, 249, 247, 0.74)',
          'backdrop-filter': 'blur(18px)',
          '-webkit-backdrop-filter': 'blur(18px)',
          border: '1px solid rgba(17, 17, 20, 0.06)',
        },
        '.dark .glass-frosted': {
          background: 'rgba(22, 24, 30, 0.78)',
          border: '1px solid rgba(255, 255, 255, 0.07)',
        },
        '.drag-region': {
          '-webkit-app-region': 'drag',
        },
        '.no-drag': {
          '-webkit-app-region': 'no-drag',
        },
        '.no-select': {
          '-webkit-user-select': 'none',
          '-moz-user-select': 'none',
          '-ms-user-select': 'none',
          'user-select': 'none',
        },
      })
    }),
  ],
}

export default config
