/**
 * Marks a number as our own count, computed from facilities.json at build time, so the
 * source gate leaves it alone. The marks are invisible and the gate strips them, so use
 * this only on pages src/middleware.ts covers. Never wrap a hand-typed number.
 */
export const OWN_NUMBER = /\u2063[^\u2064]*\u2064/g;
export const OWN_MARKS = /[\u2063\u2064]/g;

/** @param {number | string} n */
export const own = (n) => `\u2063${n}\u2064`;
