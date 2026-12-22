import type { Prop, CavernCharacter } from '../engine/model';
import { Random } from '../engine/random';
import type { DrawingContext } from './drawing-context';

export function drawStalagmite(ctx: DrawingContext, prop: Prop): void {
  const lean = (prop.variation - 0.5) * 0.18;
  ctx.fillStyle = '#0c1015a0';
  ctx.beginPath();
  ctx.ellipse(0.08, 0.13, 0.42, 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5b6269';
  ctx.beginPath();
  ctx.moveTo(-0.36, 0.27);
  ctx.lineTo(lean - 0.05, -0.46);
  ctx.lineTo(0.33, 0.26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#899097';
  ctx.beginPath();
  ctx.moveTo(-0.36, 0.27);
  ctx.lineTo(lean - 0.05, -0.46);
  ctx.lineTo(lean + 0.04, 0.19);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b2b4ae';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(lean - 0.05, -0.46);
  ctx.lineTo(lean - 0.2, 0.12);
  ctx.stroke();
}

export function drawCaveMushroom(
  ctx: DrawingContext,
  prop: Prop,
  character: CavernCharacter,
): void {
  ctx.save();
  ctx.translate(prop.x + 0.5, prop.y + 0.5);
  const fungal = character === 'Fungal';
  ctx.fillStyle = fungal ? '#4cddd558' : '#9f8d6740';
  ctx.beginPath();
  ctx.ellipse(0, 0.16, 0.38, 0.27, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const x = -0.22 + i * 0.21;
    const y = 0.09 - (i % 2) * 0.1;
    ctx.strokeStyle = fungal ? '#b9e8db' : '#b9ad92';
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.moveTo(x, y + 0.17);
    ctx.lineTo(x, y - 0.04);
    ctx.stroke();
    ctx.fillStyle = fungal ? (i % 2 ? '#57bec5' : '#91ede3') : '#b49b71';
    ctx.beginPath();
    ctx.ellipse(x, y - 0.07, 0.11, 0.075, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function poolOutline(ctx: DrawingContext, width: number, height: number, inset: number): void {
  const left = -width / 2 + inset;
  const right = width / 2 - inset;
  const top = -height / 2 + inset;
  const bottom = height / 2 - inset;
  const bend = 0.22;
  ctx.beginPath();
  ctx.moveTo(left + bend, top);
  ctx.lineTo(right - bend, top + 0.03);
  ctx.quadraticCurveTo(right, top, right, top + bend);
  ctx.lineTo(right - 0.04, bottom - bend);
  ctx.quadraticCurveTo(right, bottom, right - bend, bottom);
  ctx.lineTo(left + bend, bottom - 0.03);
  ctx.quadraticCurveTo(left, bottom, left, bottom - bend);
  ctx.lineTo(left + 0.04, top + bend);
  ctx.quadraticCurveTo(left, top, left + bend, top);
  ctx.closePath();
}

function naturalPoolOutline(
  ctx: DrawingContext,
  width: number,
  height: number,
  inset: number,
  variation: number,
): void {
  const random = new Random(Math.floor(variation * 0xffffffff) || 1);
  const left = -width / 2 + inset;
  const right = width / 2 - inset;
  const top = -height / 2 + inset;
  const bottom = height / 2 - inset;
  const edge = () => 0.04 + random.next() * 0.32;
  const points: readonly (readonly [number, number])[] = [
    [left + 0.34, top + edge()],
    [left + width * 0.34, top + edge()],
    [right - 0.35, top + edge()],
    [right - edge(), top + 0.34],
    [right - edge(), top + height * 0.55],
    [right - edge(), bottom - 0.32],
    [right - 0.36, bottom - edge()],
    [left + width * 0.55, bottom - edge()],
    [left + 0.34, bottom - edge()],
    [left + edge(), bottom - 0.32],
    [left + edge(), top + height * 0.42],
    [left + edge(), top + 0.33],
  ];
  const midpoint = (a: readonly [number, number], b: readonly [number, number]) =>
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  const start = midpoint(points[points.length - 1]!, points[0]!);
  ctx.beginPath();
  ctx.moveTo(...start);
  for (let i = 0; i < points.length; i++) {
    const point = points[i]!;
    const next = midpoint(point, points[(i + 1) % points.length]!);
    ctx.quadraticCurveTo(point[0], point[1], next[0], next[1]);
  }
  ctx.closePath();
}

/** Water stays inside its occupied cells so a pool can meet the cave wall. */
export function drawCavernPool(ctx: DrawingContext, prop: Prop, deep: boolean): void {
  const width = prop.footprint?.width ?? 1;
  const height = prop.footprint?.height ?? 1;
  const legacy = deep ? width === 3 && height === 2 : width === 4 && height === 2;
  const outline = (inset: number) =>
    legacy
      ? poolOutline(ctx, width, height, inset)
      : naturalPoolOutline(ctx, width, height, inset, prop.variation);
  outline(0.035);
  ctx.fillStyle = deep ? '#7c9da0' : '#b0c5bd';
  ctx.fill();
  outline(0.11);
  ctx.fillStyle = deep ? '#102a3c' : '#458b91';
  ctx.fill();
  if (deep) {
    outline(0.26);
    ctx.fillStyle = '#071927';
    ctx.fill();
    ctx.strokeStyle = '#67a6b28c';
  } else {
    ctx.fillStyle = '#a8d4c77d';
    for (const [x, y] of [
      [-1.15, -0.23],
      [-0.38, 0.3],
      [0.57, -0.18],
      [1.24, 0.28],
    ] as const) {
      if (x < -width / 2 + 0.18 || x > width / 2 - 0.18) continue;
      ctx.beginPath();
      ctx.ellipse(x, y, 0.16, 0.08, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#c5e8d69c';
  }
  ctx.lineWidth = 0.035;
  for (let i = 0; i < 3; i++) {
    const y = -0.42 + i * 0.38 + prop.variation * 0.06;
    ctx.beginPath();
    ctx.moveTo(-width / 2 + 0.35 + i * 0.1, y);
    ctx.quadraticCurveTo(0, y - 0.17, width / 2 - 0.36 - i * 0.14, y + 0.05);
    ctx.stroke();
  }
}

export function drawCrystalGrotto(ctx: DrawingContext, prop: Prop): void {
  ctx.fillStyle = '#36c7d438';
  ctx.beginPath();
  ctx.ellipse(0, 0.17, 0.92, 0.76, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c3038';
  ctx.beginPath();
  ctx.ellipse(0, 0.41, 0.86, 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  const crystals = [
    { x: -0.48, y: 0.27, width: 0.35, top: -0.58 },
    { x: 0.11, y: 0.16, width: 0.42, top: -0.83 },
    { x: 0.5, y: 0.36, width: 0.31, top: -0.33 },
    { x: -0.08, y: 0.55, width: 0.25, top: -0.19 },
  ];
  for (const crystal of crystals) {
    const tip = crystal.x + (prop.variation - 0.5) * 0.1;
    ctx.fillStyle = '#246b91';
    ctx.beginPath();
    ctx.moveTo(crystal.x - crystal.width, crystal.y);
    ctx.lineTo(tip, crystal.top);
    ctx.lineTo(crystal.x + crystal.width, crystal.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#72dce3';
    ctx.beginPath();
    ctx.moveTo(crystal.x - crystal.width, crystal.y);
    ctx.lineTo(tip, crystal.top);
    ctx.lineTo(crystal.x + 0.04, crystal.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b9f3e9';
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.moveTo(tip, crystal.top);
    ctx.lineTo(crystal.x + 0.04, crystal.y);
    ctx.stroke();
  }
}
