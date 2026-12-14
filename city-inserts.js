// Installed as city-inserts.js in the published build. Normal editable ink
// keeps both planned shots usable without a video dependency.
import { shot } from "./model.js";
export const cityExcerpts = [];
export const cityAssets = () => [];

export function cityShot(cue, caption, kind) {
  const sketch = [];
  const ink = (colour, width, ...points) =>
    sketch.push({ colour, width, points });
  const blue = "#437586",
    fog = "#b1c7c9",
    red = "#b35436";
  const wide = kind === "wake";
  const horizon = wide ? 0.5 : 0.31;
  ink(
    fog,
    5,
    [0, horizon],
    [0.13, horizon - 0.07],
    [0.18, horizon - 0.05],
    [0.24, horizon - 0.09],
    [0.39, horizon],
    [0.58, horizon - 0.02],
    [0.72, horizon - 0.08],
    [0.78, horizon - 0.06],
    [0.92, horizon - 0.1],
    [1, horizon - 0.03],
  );
  ink(blue, 3, [0, horizon], [1, horizon]);
  for (let i = 0; i < 34; i++) {
    const x = (i * 0.38197) % 1,
      y = horizon + (0.05 + (i % 11) * 0.083) * (1 - horizon);
    ink(fog, 2, [x, y], [x + 0.025, y - 0.006], [x + 0.07, y]);
  }
  if (wide) {
    ink(red, 5, [0, 0.43], [1, 0.38]);
    ink(
      red,
      2,
      [0, 0.37],
      [0.12, 0.29],
      [0.23, 0.14],
      [0.31, 0.26],
      [0.4, 0.32],
      [0.48, 0.34],
      [0.57, 0.31],
      [0.66, 0.24],
      [0.73, 0.11],
      [0.81, 0.23],
      [1, 0.33],
    );
    for (const [x, y] of [
      [0.23, 0.14],
      [0.73, 0.11],
    ]) {
      for (const dx of [-0.014, 0.014])
        ink(red, 4, [x + dx, y - 0.02], [x + dx, 0.51]);
      for (let j = 0; j < 5; j++)
        ink(red, 3, [x - 0.014, y + j * 0.067], [x + 0.014, y + j * 0.067]);
    }
    for (const d of [-1, 1]) {
      ink(
        blue,
        4,
        [0.5, 0.53],
        [0.5 + d * 0.03, 0.62],
        [0.5 + d * 0.11, 0.77],
        [0.5 + d * 0.39, 1],
      );
      ink(
        blue,
        2,
        [0.5 + d * 0.07, 0.63],
        [0.5 + d * 0.19, 0.78],
        [0.5 + d * 0.46, 0.91],
      );
    }
  } else {
    for (const [x, y, k] of [
      [0.06, 0.49, 0.68],
      [0.25, 0.56, 1],
      [0.49, 0.45, 1.25],
      [0.76, 0.53, 0.88],
    ]) {
      const bird = (...pts) =>
        ink("#203e4d", 4, ...pts.map(([a, b]) => [x + a * k, y + b * k]));
      bird(
        [0, -0.04],
        [0.05, -0.08],
        [0.085, 0.01],
        [0.117, -0.055],
        [0.19, -0.07],
      );
      bird(
        [0.05, 0.015],
        [0.09, 0.022],
        [0.11, 0.003],
        [0.126, 0.005],
        [0.16, 0.024],
        [0.12, 0.02],
      );
      ink(
        blue,
        3,
        [x + 0.01, y + 0.12],
        [x + 0.08 * k, y + 0.11],
        [x + 0.15 * k, y + 0.12],
      );
    }
  }
  return {
    ...shot(cue, "To film · " + caption),
    paper: true,
    sketch,
    duration: wide ? 3 : 2.75,
  };
}
