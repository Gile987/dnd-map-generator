import windows from './windows-pixel-baselines.json';

/** The native Canvas backend differs by a few antialiased pixels on Windows.
 * Linux digests remain the original artwork baselines; Windows digests were
 * captured with the lockfile's @napi-rs/canvas 0.1.100 after visual comparison.
 */
export function platformPixelBaseline(linuxDigest: string): string {
  if (process.platform !== 'win32') return linuxDigest;
  return windows[linuxDigest as keyof typeof windows] ?? linuxDigest;
}
