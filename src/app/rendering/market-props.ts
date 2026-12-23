import type { DrawingContext } from './drawing-context';
import type { Prop } from '../engine/model';
import { path } from './drawing-primitives';

export function drawMarketStall(ctx: DrawingContext, prop: Prop): void {
  const red = prop.variation < 0.5;
  ctx.fillStyle = '#18231b70';
  ctx.fillRect(-1.48, -0.94, 2.96, 1.88);
  // Four posts and a rough counter make the stall read as a structure at map scale.
  ctx.fillStyle = '#4e3826';
  for (const x of [-1.3, 1.2]) for (const y of [-0.78, 0.65]) ctx.fillRect(x, y, 0.11, 0.23);
  ctx.fillStyle = '#745437';
  ctx.fillRect(-1.31, 0.31, 2.62, 0.38);
  ctx.strokeStyle = '#34291f';
  ctx.lineWidth = 0.065;
  ctx.strokeRect(-1.31, 0.31, 2.62, 0.38);
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = i % 2 ? '#ac8455' : '#543b28';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.moveTo(-1.23 + i * 0.35, 0.36);
    ctx.lineTo(-1.23 + i * 0.35, 0.65);
    ctx.stroke();
  }
  // The torn awning has a different fold and color in each arrangement.
  path(
    ctx,
    red
      ? [
          [-1.42, -0.82],
          [1.32, -0.82],
          [1.42, 0.07],
          [0.78, -0.04],
          [0.33, 0.14],
          [-0.15, -0.04],
          [-0.62, 0.13],
          [-1.28, -0.1],
        ]
      : [
          [-1.34, -0.8],
          [1.42, -0.72],
          [1.27, 0.06],
          [0.67, 0.16],
          [0.15, -0.09],
          [-0.31, 0.12],
          [-0.79, -0.06],
          [-1.43, 0.09],
        ],
    red ? '#9d5b4d' : '#a88b55',
    '#443c31',
  );
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = red ? '#d4a88c90' : '#d6c29490';
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.moveTo(-1.15 + i * 0.43, -0.71);
    ctx.lineTo(-1.08 + i * 0.43, -0.1);
    ctx.stroke();
  }
  ctx.fillStyle = '#5a6a4b';
  ctx.fillRect(-0.96, 0.38, 0.29, 0.18);
  ctx.fillStyle = '#c1a974';
  ctx.fillRect(-0.33, 0.4, 0.35, 0.13);
  ctx.fillStyle = '#866045';
  ctx.fillRect(0.57, 0.39, 0.42, 0.17);
}

export function drawMarketGoods(ctx: DrawingContext, prop: Prop): void {
  ctx.fillStyle = '#17221b48';
  ctx.beginPath();
  ctx.ellipse(0, 0.18, 0.42, 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  path(
    ctx,
    [
      [-0.4, 0.03],
      [-0.17, -0.21],
      [0.12, -0.08],
      [0.35, 0.19],
      [0.08, 0.35],
      [-0.31, 0.25],
    ],
    prop.variation < 0.5 ? '#8f5b4e' : '#b09965',
    '#564237',
  );
  ctx.fillStyle = '#c9b887';
  for (const [x, y] of [
    [-0.19, 0.02],
    [0.02, -0.08],
    [0.2, 0.16],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x, y, 0.065, 0, Math.PI * 2);
    ctx.fill();
  }
}
