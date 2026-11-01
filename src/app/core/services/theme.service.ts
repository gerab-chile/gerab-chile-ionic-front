import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { DEFAULT_THEME_COLOR, isThemeColor, ThemeColorName } from '../constants/theme-colors';
import { Theme, ThemeMode } from '../models/theme.model';

const THEME_KEY = 'theme';
// Último color de marca, para pintar el login y la carga antes de iniciar sesión.
const BRAND_COLOR_KEY = 'gerab.brand-color';

/**
 * Apariencia:
 * - modo (claro por defecto, noche u «sistema») y dirección: preferencia de cada dispositivo;
 * - color: color de marca (data-theme).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly #media = window.matchMedia('(prefers-color-scheme: dark)');
  readonly #systemDark = signal(this.#media.matches);

  public theme = signal<Theme>(this.#load());

  /** Modo efectivo: con "system" resuelve según el dispositivo. */
  readonly $resolvedMode = computed<'light' | 'dark'>(() => {
    const mode = this.theme().mode;
    return mode === 'system' ? (this.#systemDark() ? 'dark' : 'light') : mode;
  });

  constructor() {
    const onChange = (event: MediaQueryListEvent) => this.#systemDark.set(event.matches);
    this.#media.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => this.#media.removeEventListener('change', onChange));

    effect(() => {
      const theme = this.theme();
      const html = document.documentElement;
      // Solo se cambia el modo: <html> también lleva las clases de plataforma de Ionic (.ios / .md, .native).
      html.classList.toggle('dark', this.$resolvedMode() === 'dark');
      html.classList.toggle('light', this.$resolvedMode() === 'light');
      html.setAttribute('data-theme', theme.color);
      html.setAttribute('dir', theme.direction);
      // El color se guarda aparte (setBrandColor).
      localStorage.setItem(THEME_KEY, JSON.stringify({ v: 2, mode: theme.mode, direction: theme.direction }));
    });
  }

  public get isDark(): boolean {
    return this.$resolvedMode() === 'dark';
  }

  setMode(mode: ThemeMode) {
    this.theme.update((theme) => ({ ...theme, mode }));
  }

  setDirection(direction: string) {
    this.theme.update((theme) => ({ ...theme, direction }));
  }

  /** Aplica el color de marca (o el predeterminado si no es válido). */
  setBrandColor(color: string | null | undefined) {
    const next: ThemeColorName = isThemeColor(color) ? color : DEFAULT_THEME_COLOR;
    localStorage.setItem(BRAND_COLOR_KEY, next);
    this.theme.update((theme) => ({ ...theme, color: next }));
  }

  #load(): Theme {
    const storedColor = localStorage.getItem(BRAND_COLOR_KEY);
    const color = isThemeColor(storedColor) ? storedColor : DEFAULT_THEME_COLOR;
    try {
      const stored = JSON.parse(localStorage.getItem(THEME_KEY) ?? 'null');
      // Celular y administración: claro por defecto. La central y las tablets fuerzan .dark en su plantilla.
      const mode: ThemeMode = stored?.v === 2 && ['system', 'light', 'dark'].includes(stored.mode) ? stored.mode : 'light';
      return { mode, color, direction: stored?.direction === 'rtl' ? 'rtl' : 'ltr' };
    } catch {
      return { mode: 'light', color, direction: 'ltr' };
    }
  }
}
