/** Board colour themes. Free ones are open to everyone; `pro` ones need ChessForge Pro. */
export interface BoardThemeDef {
  readonly id: string;
  readonly label: string;
  readonly light: string;
  readonly dark: string;
  readonly pro: boolean;
}

export const BOARD_THEMES: readonly BoardThemeDef[] = [
  { id: 'green', label: 'Green', light: '#e9ecd2', dark: '#6f9a59', pro: false },
  { id: 'brown', label: 'Brown', light: '#f0dab5', dark: '#b48762', pro: false },
  { id: 'blue', label: 'Blue', light: '#dee6ee', dark: '#7593b0', pro: false },
  { id: 'grey', label: 'Grey', light: '#dcdcdc', dark: '#8f8f8f', pro: false },
  { id: 'walnut', label: 'Walnut', light: '#e6c99f', dark: '#7a4f2d', pro: true },
  { id: 'marble', label: 'Marble', light: '#f2f0ec', dark: '#9aa4ad', pro: true },
  { id: 'coral', label: 'Coral', light: '#f6e3da', dark: '#d07a64', pro: true },
  { id: 'midnight', label: 'Midnight', light: '#c9c6e3', dark: '#5d55a0', pro: true },
];

export const DEFAULT_BOARD_THEME = 'green';

export function boardThemeOf(id: string): BoardThemeDef {
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0];
}

/** Piece colour styles. The shapes are the same; fills and outline change. */
export interface PieceSetDef {
  readonly id: string;
  readonly label: string;
  readonly pro: boolean;
  readonly white: readonly [string, string, string];
  readonly black: readonly [string, string, string];
  readonly stroke: string;
  readonly strokeWidth: number;
  /** Gradient (shaded) or solid fill. */
  readonly shaded: boolean;
}

export const PIECE_SETS: readonly PieceSetDef[] = [
  { id: 'classic', label: 'Classic', pro: false, white: ['#ffffff', '#f3f1ea', '#d6d1c4'], black: ['#5a5753', '#383633', '#1f1e1c'], stroke: '#1b1a19', strokeWidth: 2.6, shaded: true },
  { id: 'flat', label: 'Flat', pro: true, white: ['#fbfbf8', '#fbfbf8', '#fbfbf8'], black: ['#2d2c2a', '#2d2c2a', '#2d2c2a'], stroke: '#111', strokeWidth: 3.4, shaded: false },
  { id: 'regal', label: 'Gold & Ebony', pro: true, white: ['#fff3c4', '#f2cf62', '#b98a1d'], black: ['#4a3b55', '#2a2033', '#140f19'], stroke: '#2b1d05', strokeWidth: 2.6, shaded: true },
];

export const DEFAULT_PIECE_SET = 'classic';

export function pieceSetOf(id: string): PieceSetDef {
  return PIECE_SETS.find((s) => s.id === id) ?? PIECE_SETS[0];
}

/** Defines a `.theme-<id>` class (setting --light and --dark) for every board theme. Render once. */
export function BoardThemeStyles() {
  const css = BOARD_THEMES.map((t) => `.theme-${t.id}{--light:${t.light};--dark:${t.dark}}`).join('');
  return <style>{css}</style>;
}

/** CSS class giving a variant its accent colour (--vc). Player-made games share one. */
export const variantClass = (id: string): string => (id.startsWith('custom-') ? 'v-custom' : `v-${id}`);
