import { create } from 'zustand';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'syncspace-theme';
const systemQuery = window.matchMedia('(prefers-color-scheme: dark)');

function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

type ThemeState = { theme: Theme; toggle: () => void };

/** Explicit choice is saved; until then the theme follows the OS setting. */
export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: storedTheme() ?? (systemQuery.matches ? 'dark' : 'light'),
  toggle: () => {
    const theme: Theme = get().theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Private mode: the choice lasts for this tab only.
    }
    apply(theme);
    set({ theme });
  },
}));

apply(useThemeStore.getState().theme);
systemQuery.addEventListener('change', (e) => {
  if (storedTheme()) return;
  const theme: Theme = e.matches ? 'dark' : 'light';
  apply(theme);
  useThemeStore.setState({ theme });
});
