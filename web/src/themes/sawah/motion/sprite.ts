/** Frames in the character's sheet, in the order art/character.py renders them. */
export const IDLE = 0
export const BLINK = 1
export const TURN = 2
export const WALK = [3, 4, 5, 6, 7, 8, 9, 10]
export const WAVE = [11, 12]

/** Milliseconds per step of a walk. */
export const TICK = 1_000 / 30
