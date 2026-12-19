import type { Config } from 'tailwindcss'
export default { content: ['./index.html','./*.{ts,tsx}'], darkMode: ['class','[data-theme="dark"]'],
 theme: { extend: {
  colors: { canvas:'var(--canvas)', surface:'var(--surface)', ink:'var(--ink)', mute:'var(--mute)', hair:'var(--hair)', accent:'var(--accent)', neg:'var(--neg)', pos:'var(--pos)' },
  borderRadius: { card:'16px', ctl:'10px' },
  fontFamily: { sans:['-apple-system','BlinkMacSystemFont','"SF Pro Text"','"Segoe UI"','Roboto','sans-serif'] },
  transitionTimingFunction: { spring:'cubic-bezier(.32,.72,0,1)' } } } } satisfies Config
