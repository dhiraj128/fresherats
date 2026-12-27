import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: '#090B14',
        surface: 'rgba(17,21,36,0.78)',
        hairline: 'rgba(255,255,255,0.09)',
        'hairline-hover': 'rgba(99,102,241,0.45)',
        aurora: {
          indigo: '#6366F1',
          cyan: '#06B6D4',
          violet: '#7C3AED',
          royal: '#4F46E5',
        },
        ats: {
          greenhouse: '#A78BFA',
          lever: '#22D3EE',
        },
        verified: {
          fg: '#34D399',
          bg: 'rgba(6,78,59,0.40)',
        },
        trap: {
          fg: '#FBBF24',
          bg: 'rgba(120,53,15,0.40)',
        },
        ink: {
          primary: '#F8FAFC',
          secondary: '#94A3B8',
          muted: '#64748B',
        },
      },
      fontFamily: {
        heading: ['var(--font-plus-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        sans: ['var(--font-inter)', 'Inter', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'JetBrains Mono', 'monospace'],
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #7C3AED 0%, #4F46E5 50%, #06B6D4 100%)',
        'obsidian-grid':
          'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
      },
      backgroundSize: {
        'grid-24': '24px 24px',
      },
      boxShadow: {
        glass: '0 8px 32px 0 rgba(0, 0, 0, 0.36)',
        'aurora-glow': '0 0 40px -10px rgba(99, 102, 241, 0.45)',
      },
      borderRadius: {
        lg: '12px',
        md: '8px',
        sm: '6px',
      },
    },
  },
  plugins: [],
};

export default config;
