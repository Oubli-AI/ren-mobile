/* The few curves the voice screen moves on. */
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const smooth = (x) => x * x * (3 - 2 * x)
export const mix = (a, b, x) => a + (b - a) * x
/** Oubli's own curve, cubic-bezier(0.19, 1, 0.22, 1), as the function it approximates. */
export const settle = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -10 * x))
