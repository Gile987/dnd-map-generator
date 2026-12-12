import type { Prop, CavernCharacter } from '../engine/model';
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
