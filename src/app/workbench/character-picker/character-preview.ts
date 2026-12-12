import { Directive, effect, input, signal } from '@angular/core';
import type { CharacterSample } from '../../rendering/character-sample';
import { EXPORT_WIDTH, EXPORT_HEIGHT, PIXELS_PER_TILE } from '../../rendering/resolution';

// Cache only the small image URLs, not full-size canvases or maps.
const images = new Map<string, string>();

@Directive({ selector: 'img[forgeCharacterPreview]', host: { '[src]': 'source()' } })
export class CharacterPreview {
  readonly choice = input.required<CharacterSample>({ alias: 'forgeCharacterPreview' });
  protected readonly source = signal('');

  constructor() {
    effect((onCleanup) => {
      const choice = this.choice(),
        key = `${choice.type}:${choice.id}`;
      const cached = images.get(key);
      if (cached) {
        this.source.set(cached);
        return;
      }
      this.source.set('');
      let active = true;
      onCleanup(() => {
        active = false;
      });
      void this.render(choice, key, () => active).catch(() => {
        if (active) this.source.set('');
      });
    });
  }

  private async render(choice: CharacterSample, key: string, active: () => boolean): Promise<void> {
    const [{ characterSample }, { renderMap }] = await Promise.all([
      import('../../rendering/character-sample'),
      import('../../rendering/render-map'),
    ]);
    if (!active()) return;
    const full = document.createElement('canvas');
    full.width = EXPORT_WIDTH;
    full.height = EXPORT_HEIGHT;
    const context = full.getContext('2d');
    if (!context) return;
    const { map, region } = characterSample(choice);
    renderMap(context, map, { grid: false, pixelsPerTile: PIXELS_PER_TILE });
    const preview = document.createElement('canvas');
    preview.width = 480;
    preview.height = 300;
    const target = preview.getContext('2d');
    if (!target) return;
    target.drawImage(
      full,
      region.x * PIXELS_PER_TILE,
      region.y * PIXELS_PER_TILE,
      region.width * PIXELS_PER_TILE,
      region.height * PIXELS_PER_TILE,
      0,
      0,
      480,
      300,
    );
    const url = preview.toDataURL();
    images.set(key, url);
    if (active()) this.source.set(url);
  }
}
