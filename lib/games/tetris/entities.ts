// Tablero, piezas y funciones puras del Tetris, portadas desde
// references/started-games/03-tetris/game.js. Sin estado de módulo: cada
// función recibe todo lo que necesita.

import { COLS, PIECE_COUNT, PIECES, ROWS, WALL_KICKS } from "./constants";

export type PieceType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8; // I O T S Z J L N(tuerca)
export type Cell = 0 | PieceType; // 0 = vacía
export type Board = Cell[][]; // ROWS × COLS, origen arriba a la izquierda
export type Shape = Cell[][]; // matriz cuadrada

export interface Piece {
  type: PieceType;
  shape: Shape;
  x: number; // columna de la esquina superior izquierda de shape
  y: number; // fila de la esquina superior izquierda de shape
}

export function createBoard(): Board {
  return Array.from({ length: ROWS }, () => new Array<Cell>(COLS).fill(0));
}

/** Pieza uniforme entre las 8, en su posición de aparición. */
export function randomPiece(): Piece {
  const type = (Math.floor(Math.random() * PIECE_COUNT) + 1) as PieceType;
  const shape = PIECES[type].map((row) => [...row]) as Shape;
  return {
    type,
    shape,
    x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2),
    y: 0,
  };
}

/** true si `shape` en (ox, oy) se sale del tablero o pisa un bloque fijado. */
export function collide(board: Board, shape: Shape, ox: number, oy: number): boolean {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

/** Rotación horaria de una matriz. */
export function rotateCW(shape: Shape): Shape {
  const rows = shape.length;
  const cols = shape[0].length;
  const result: Shape = Array.from({ length: cols }, () => new Array<Cell>(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      result[c][rows - 1 - r] = shape[r][c];
    }
  }
  return result;
}

/**
 * Rota la pieza en sentido horario probando los wall kicks.
 * Devuelve la pieza rotada o null si ninguna posición cabe.
 */
export function tryRotate(board: Board, piece: Piece): Piece | null {
  const rotated = rotateCW(piece.shape);
  for (const kick of WALL_KICKS) {
    if (!collide(board, rotated, piece.x + kick, piece.y)) {
      return { ...piece, shape: rotated, x: piece.x + kick };
    }
  }
  return null;
}

/** Fija la pieza en el tablero (muta `board`). */
export function merge(board: Board, piece: Piece): void {
  const { shape, x, y } = piece;
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      const cell = shape[r][c];
      if (!cell) continue;
      const by = y + r;
      // Una pieza fijada por encima del tablero no tiene fila donde escribir.
      if (by >= 0 && by < ROWS) board[by][x + c] = cell;
    }
  }
}

/** Elimina las filas completas (muta `board`) y devuelve cuántas eran. */
export function clearLines(board: Board): number {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every((v) => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array<Cell>(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  return cleared;
}

/** Fila donde aterrizaría la pieza si cayera en vertical. */
export function ghostY(board: Board, piece: Piece): number {
  let gy = piece.y;
  while (!collide(board, piece.shape, piece.x, gy + 1)) gy++;
  return gy;
}
