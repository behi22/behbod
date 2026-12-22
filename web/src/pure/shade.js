// The soft shadow under someone: how much of it is left `u` of the way from its middle to its rim (it ends flat, so the
// rim never shows as a circle), and under a shoe, how much is left once its ankle is `up` metres over the ground.
export const fade = u => Math.max(0, 1 - u * u) ** 3;
const PLANTED = 0.09, GONE = 0.25;
export const underShoe = up => Math.min(1, Math.max(0, (GONE - up) / (GONE - PLANTED)));
