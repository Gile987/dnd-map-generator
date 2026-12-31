import type { RoomLockRequest, RoomShuffleRequest } from './engine/object-editor/room-locks';
import type { RoomPurposeRequest } from './engine/object-editor/room-purpose-command';
import { doorIsOpen } from './engine/dungeon-doors';
import type { DoorToggleRequest } from './engine/dungeon-doors';
import type { ObjectEditRequest } from './workbench/object-editor/object-editor';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  afterNextRender,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import type { MapDocument, MapType } from './engine/model';
import { mapDimensions } from './engine/model';
import { PIXELS_PER_TILE } from './rendering/resolution';
import { Icon } from './icon';
import { Library } from './save/library';
import { MapPanel } from './workbench/map-panel/map-panel';
import { SettingsPanel } from './workbench/settings-panel/settings-panel';
import { WorkbenchSession } from './workbench/workbench-session';
import { ExportOptions } from './workbench/export-options/export-options';
import { roomsDraftError, seedDraftError } from './workbench/settings-draft';
import type { DraftChange } from './workbench/settings-draft';
import type { Candidate } from './workbench/workbench-session';
import {
  MAP_GENERATED_STATUS,
  MAP_LEGENDS,
  MAP_OPENED_STATUS,
  MAP_RESTORED_STATUS,
  MAP_SHUFFLED_STATUS,
} from './workbench/presentation';

type Operation = 'generation' | 'details' | 'export';

function yieldForUi(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

@Component({
  selector: 'app-root',
  imports: [Icon, Library, MapPanel, SettingsPanel, ExportOptions],
  providers: [WorkbenchSession],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.map-focused]': 'focused()',
    '[class.object-editing]': 'objectEditing()',
    '(keydown.escape)': 'escapeFocus($event)',
  },
})
export class App {
  private readonly session = inject(WorkbenchSession);
  private readonly injector = inject(Injector);
  private readonly mapPanel = viewChild(MapPanel);
  protected readonly objectEditing = computed(() => this.mapPanel()?.objectEditing() ?? false);
  private workbenchScroll = { x: 0, y: 0 };
  private readonly mapType = this.session.mapType;
  protected readonly map = this.session.map;
  protected readonly mapLegend = computed(() => MAP_LEGENDS[this.map().type]);
  protected readonly currentMap = this.session.currentMap;
  protected readonly comparison = this.session.comparison;
  protected readonly draft = this.session.draft;
  protected readonly pending = this.session.pending;
  protected readonly generationEffect = this.session.generationEffect;
  protected readonly shuffleHistory = this.session.shuffleHistory;
  protected readonly grid = signal(true);
  protected readonly showSecrets = signal(false);
  protected readonly focused = signal(false);
  protected readonly busy = signal<Operation | null>(null);
  protected readonly error = signal('');
  protected readonly status = signal('Your dungeon is ready.');
  protected readonly attempted = signal(false);
  protected readonly exportSize = computed(() => {
    const { width, height } = mapDimensions(this.map());
    return `${width * PIXELS_PER_TILE} × ${height * PIXELS_PER_TILE} px`;
  });

  protected pinCurrent(): void {
    if (this.busy() || this.comparison().selected === 'pinned') return;
    this.session.pinCurrent();
    this.status.set(
      'Current map pinned for this session. Generate or Shuffle to explore another candidate.',
    );
  }

  protected selectCandidate(candidate: Candidate): void {
    if (this.busy()) return;
    this.session.selectCandidate(candidate);
    this.status.set(
      `Showing ${this.comparison().selected === 'pinned' ? 'Pinned' : 'Current'}. Save and Export use this candidate.`,
    );
  }

  protected clearPin(): void {
    if (this.busy()) return;
    this.session.clearPin();
    this.status.set('Pin cleared. Showing Current. Your library is unchanged.');
    afterNextRender(() => this.mapPanel()?.focusPinControl(), { injector: this.injector });
  }

  protected setFocused(focused: boolean): void {
    if (focused === this.focused()) return;
    if (focused) this.workbenchScroll = { x: window.scrollX, y: window.scrollY };
    this.focused.set(focused);
    afterNextRender(
      {
        write: () => {
          this.mapPanel()?.focusViewControl();
          window.scrollTo({
            left: focused ? 0 : this.workbenchScroll.x,
            top: focused ? 0 : this.workbenchScroll.y,
            behavior: 'instant',
          });
        },
      },
      { injector: this.injector },
    );
  }

  protected escapeFocus(event: Event): void {
    if (
      !this.focused() ||
      event.defaultPrevented ||
      (event.target instanceof Element && event.target.closest('dialog[open]'))
    )
      return;
    event.preventDefault();
    this.setFocused(false);
  }

  protected async selectMapType(type: MapType): Promise<void> {
    if (this.busy()) return;
    if (type === this.mapType()) return;
    await this.run('generation', () => {
      this.session.selectMapType(type);
      this.status.set(MAP_RESTORED_STATUS[type]);
    });
  }

  protected randomizeSeed(): void {
    if (this.busy()) return;
    const values = crypto.getRandomValues(new Uint32Array(2));
    this.updateDraft({
      type: this.mapType(),
      changes: {
        seed: `${this.mapType()}-${Array.from(values, (value) => value.toString(16).padStart(8, '0')).join('')}`,
      },
    });
  }

  protected resetChanges(): void {
    if (this.busy()) return;
    this.session.resetChanges();
    this.attempted.set(false);
    this.error.set('');
    this.status.set('Pending settings reset. Your displayed map is unchanged.');
  }

  protected async assignRoomPurpose(request: RoomPurposeRequest): Promise<void> {
    await this.run('details', async () => {
      const result = await this.session.assignRoomPurpose(request);
      if (!result.ok) throw new Error(result.error);
      this.status.set(
        `Room ${request.roomId + 1} purpose applied. Undo restores the previous arrangement. Save to keep your changes.`,
      );
    });
  }

  protected lockRoom(request: RoomLockRequest): void {
    if (this.busy()) return;
    const result = this.session.lockRoom(request);
    this.error.set(result.ok ? '' : result.error);
    if (result.ok)
      this.status.set(
        `Room ${request.roomId + 1} ${request.locked ? 'locked for Shuffle' : 'unlocked'}. Undo restores the previous state. Save to keep your changes.`,
      );
  }

  protected editObjects(request: ObjectEditRequest): void {
    if (this.busy()) return;
    const result = this.session.editObjects(request.source, request.command);
    this.error.set(result.ok ? '' : result.error);
    if (result.ok)
      this.status.set(
        'Map objects updated. Undo restores the previous arrangement. Save to keep your changes.',
      );
  }

  protected toggleDoor(request: DoorToggleRequest): void {
    if (this.busy()) return;
    const result = this.session.toggleDoor(request.source, request.id);
    this.error.set(result.ok ? '' : result.error);
    if (result.ok)
      this.status.set(
        `Door ${doorIsOpen(result.document, request.id) ? 'opened' : 'closed'}. Undo restores its previous state. Save to keep your changes.`,
      );
  }

  protected async shuffle(request: RoomShuffleRequest): Promise<void> {
    await this.run('details', async () => {
      if (request.source !== this.currentMap())
        throw new Error('Current changed. Choose Shuffle again.');
      if (request.source.type === 'dungeon' && request.source.objectEdits) {
        const result = await this.session.shuffleRooms(request);
        if (!result.ok) throw new Error(result.error);
        this.status.set(
          'Unlocked rooms shuffled. Locked rooms, additions, doors, layout and pending settings are preserved. Undo restores the previous arrangement.',
        );
        return;
      }
      if (!this.session.shuffle())
        throw new Error('Those details could not be shuffled. Your displayed map is unchanged.');
      this.status.set(MAP_SHUFFLED_STATUS[this.map().type]);
    });
  }

  protected async restoreShuffle(direction: 'undo' | 'redo'): Promise<void> {
    if (this.busy() || this.shuffleHistory()[direction] === 0) return;
    await this.run('details', () => {
      if (direction === 'undo') this.session.undoShuffle();
      else this.session.redoShuffle();
      this.status.set(
        `Change ${direction === 'undo' ? 'undone' : 'redone'}. Showing detail revision ${this.map().decoration.revision}.`,
      );
    });
  }

  protected openSaved(map: MapDocument): void {
    if (this.busy()) return;
    this.session.openSaved(map);
    this.attempted.set(false);
    this.error.set('');
    this.status.set(MAP_OPENED_STATUS[map.type]);
  }

  protected async export(): Promise<void> {
    await this.run('export', async () => {
      const { downloadPng } = await import('./rendering/export');
      await downloadPng(this.map(), this.grid(), this.showSecrets());
      this.exportReady();
    });
  }

  protected exportReady(): void {
    this.error.set('');
    this.status.set(
      `Your ${this.exportSize().replace(' px', '')} PNG is ready. Check your downloads.`,
    );
  }

  protected updateDraft(change: DraftChange): void {
    if (this.busy()) return;
    this.session.updateDraft(change);
    this.attempted.set(false);
    this.error.set('');
  }

  protected async generate(): Promise<void> {
    if (this.busy() || !this.pending()) return;
    this.attempted.set(true);
    const validation = this.session.validationError();
    if (validation) {
      const draft = this.session.draft();
      this.error.set(!seedDraftError(draft) && !roomsDraftError(draft) ? validation : '');
      return;
    }

    await this.run('generation', () => {
      const result = this.session.generate(true);
      if (!result.ok) throw new Error(result.error);
      this.attempted.set(false);
      this.status.set(
        result.layoutChanged
          ? MAP_GENERATED_STATUS[this.mapType()]
          : 'Settings applied. Your layout and detail revision are preserved.',
      );
    });
    if (!this.error()) {
      afterNextRender({ write: () => this.mapPanel()?.focusMap() }, { injector: this.injector });
    }
  }

  private async run(kind: Operation, action: () => void | Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(kind);
    this.error.set('');
    await yieldForUi();
    try {
      await action();
    } catch (error: unknown) {
      this.error.set(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Your last map is still available; please try again.',
      );
    } finally {
      this.busy.set(null);
    }
  }
}
