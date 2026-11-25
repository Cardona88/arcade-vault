// Atlas de frutas portado desde references/source-assets/snake-assets/sprites.js.
// Coordenadas sobre public/games/snake/fruits.png, que solo contiene la fila
// pixel-art central (y = 136–295 del original), así que `sy` es siempre 0.

export interface SpriteRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export type FruitName =
  | "banana"
  | "orange"
  | "grape"
  | "garlic"
  | "eggplant"
  | "strawberry"
  | "cherry"
  | "carrot"
  | "mushroom"
  | "broccoli"
  | "watermelon"
  | "pepper"
  | "kiwi"
  | "lemon"
  | "peach"
  | "peanut"
  | "apple"
  | "tomato"
  | "berries"
  | "grapes2"
  | "pineapple"
  | "melon";

const SH = 160;
const rect = (sx: number, sw: number): SpriteRect => ({ sx, sy: 0, sw, sh: SH });

export const FRUIT_SPRITES: Readonly<Record<FruitName, SpriteRect>> = {
  banana: rect(34, 110),
  orange: rect(186, 150),
  grape: rect(378, 110),
  garlic: rect(540, 130),
  eggplant: rect(712, 130),
  strawberry: rect(894, 110),
  cherry: rect(1066, 110),
  carrot: rect(1228, 130),
  mushroom: rect(1400, 130),
  broccoli: rect(1582, 110),
  watermelon: rect(1734, 150),
  pepper: rect(1906, 150),
  kiwi: rect(2068, 170),
  lemon: rect(2250, 140),
  peach: rect(2432, 130),
  peanut: rect(2604, 130),
  apple: rect(2786, 110),
  tomato: rect(2948, 130),
  berries: rect(3110, 150),
  grapes2: rect(3302, 110),
  pineapple: rect(3454, 150),
  melon: rect(3637, 130),
};

export const FRUIT_NAMES = Object.keys(FRUIT_SPRITES) as readonly FruitName[];
