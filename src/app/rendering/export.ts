import { renderMap } from './render-map';
import { PIXELS_PER_TILE } from './resolution';
import { exportBounds } from './export-bounds';
import { assertNever } from '../engine/model';
import type { MapDocument } from '../engine/model';
import { EXPORT_PRESETS, exportDimensions } from './export-presets';
import type { ExportPreset } from './export-presets';
import { downloadBlob } from '../browser/download';

export function exportFilename(map: MapDocument, showSecrets = false, towerFloor?: number): string {
  if (towerFloor !== undefined) exportBounds(map, towerFloor, showSecrets);
  const seed =
    map.seed
      .normalize('NFKD')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'dungeon';
  const type = map.type;
  if (type === 'tower') {
    const scope =
      towerFloor === undefined ? `${map.layout.floors.length}floors` : `floor-${towerFloor}`;
    const laboratoryFloor = map.decoration.laboratoryFloor;
    const laboratoryVisible =
      laboratoryFloor !== undefined &&
      (towerFloor === undefined || towerFloor === laboratoryFloor) &&
      (showSecrets || !map.layout.floors.find((floor) => floor.number === laboratoryFloor)?.secret);
    const observatoryFloor = map.decoration.observatoryFloor;
    const observatoryVisible =
      observatoryFloor !== undefined &&
      (towerFloor === undefined || towerFloor === observatoryFloor) &&
      (showSecrets ||
        !map.layout.floors.find((floor) => floor.number === observatoryFloor)?.secret);
    const observatory = observatoryVisible ? `-observatory-floor-${observatoryFloor}` : '';
    const laboratory = laboratoryVisible ? `-laboratory-floor-${laboratoryFloor}` : '';
    return `encounter-${seed}-tower-${scope}${map.layout.stairStyle ? '-' + map.layout.stairStyle : ''}${laboratory}${observatory}${map.objectEdits ? '-customized' : ''}-${map.decoration.density.toLowerCase()}-r${map.decoration.revision}-v${map.version}${map.layout.portalFloor !== null ? (showSecrets ? '-gm-secrets' : '-player') : ''}.png`;
  }
  if (type === 'courtyard') {
    // The original look keeps its historical filename; other looks append theirs.
    const look =
      map.decoration.character === 'Overgrown' ? '' : `-${map.decoration.character.toLowerCase()}`;
    return `encounter-${seed}-courtyard${look}${map.decoration.fountain ? '-dry-fountain' : ''}${map.decoration.wagon ? '-collapsed-wagon' : ''}${map.decoration.well ? '-stone-well' : ''}${map.decoration.market ? '-ruined-market' : ''}${map.objectEdits ? '-customized' : ''}-${map.decoration.density.toLowerCase()}-r${map.decoration.revision}-v${map.version}.png`;
  }
  if (type === 'dungeon') {
    const preset = map.decoration.preset.toLowerCase();
    const scene = map.decoration.scene === 'Forgotten study' ? '-forgotten-study' : '';
    return `encounter-${seed}-${preset}${map.decoration.roomTheme ? '-' + map.decoration.roomTheme.toLowerCase().replaceAll(' ', '-') : ''}${map.decoration.ritual ? '-ritual-site' : ''}${map.decoration.furniture === 'dining-table' ? '-dining-table' : ''}${map.decoration.landmark && map.decoration.landmark !== 'None' ? '-' + map.decoration.landmark : ''}${scene}${map.objectEdits ? '-customized' : ''}-${map.decoration.density.toLowerCase()}-r${map.decoration.revision}-v${map.version}.png`;
  }
  if (type === 'forest') {
    const scene = map.decoration.scene === 'Abandoned camp' ? '-abandoned-camp' : '';
    return `encounter-${seed}-forest-${map.decoration.character.toLowerCase()}${map.decoration.landmark && map.decoration.landmark !== 'None' ? '-' + map.decoration.landmark : ''}${scene}${map.decoration.fallenTree ? '-fallen-ancient-tree' : ''}${map.objectEdits ? '-customized' : ''}-${map.decoration.density.toLowerCase()}-r${map.decoration.revision}-v${map.version}.png`;
  }
  if (type === 'cavern')
    return `encounter-${seed}-cavern-${map.decoration.character.toLowerCase()}${map.decoration.crystalGrotto ? '-crystal-grotto' : ''}${map.decoration.shallowPool ? '-shallow-pool' : ''}${map.decoration.deepPool ? '-deep-pool' : ''}${map.objectEdits ? '-customized' : ''}-${map.decoration.density.toLowerCase()}-r${map.decoration.revision}-v${map.version}.png`;
  return assertNever(map);
}

export function configuredExportFilename(
  map: MapDocument,
  grid: boolean,
  opacity: number,
  preset: ExportPreset = EXPORT_PRESETS[0],
  showSecrets = false,
  towerFloor?: number,
  showLayerIndicators = false,
): string {
  const suffix = grid ? `grid-${opacity}pct` : 'grid-off';
  const { width, height } = exportBounds(map, towerFloor, showSecrets);
  const target =
    preset.id === 'standard'
      ? towerFloor === undefined
        ? ''
        : `-${width}x${height}-${preset.pixelsPerTile}px`
      : `-${preset.id}-${width}x${height}-${preset.pixelsPerTile}px`;
  return exportFilename(map, showSecrets, towerFloor).replace(
    /\.png$/,
    `${target}-${suffix}${showLayerIndicators ? '-layers' : ''}.png`,
  );
}

export async function createPng(
  map: MapDocument,
  grid: boolean,
  gridOpacity?: number,
  pixelsPerTile: number = PIXELS_PER_TILE,
  showSecrets = false,
  towerFloor?: number,
  showLayerIndicators = false,
): Promise<Blob> {
  // Validate the request before allocating either drawing surface.
  const bounds = exportBounds(map, towerFloor, showSecrets);
  const dimensions = exportDimensions(pixelsPerTile, map);
  const canvas = document.createElement('canvas');
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext('2d');
  if (!context)
    throw new Error('PNG export is unavailable because a drawing surface could not be created.');
  renderMap(context, map, { grid, gridOpacity, pixelsPerTile, showSecrets, showLayerIndicators });
  let output = canvas;
  if (towerFloor !== undefined) {
    output = document.createElement('canvas');
    output.width = bounds.width * pixelsPerTile;
    output.height = bounds.height * pixelsPerTile;
    const cropped = output.getContext('2d');
    if (!cropped)
      throw new Error('PNG export is unavailable because a drawing surface could not be created.');
    // Crop at integer pixels without resampling. Repositioning vector commands can
    // subtly change antialiasing, especially in historical artwork.
    cropped.drawImage(
      canvas,
      bounds.x * pixelsPerTile,
      bounds.y * pixelsPerTile,
      output.width,
      output.height,
      0,
      0,
      output.width,
      output.height,
    );
  }
  return new Promise((resolve, reject) =>
    output.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The browser could not create a PNG. Please try exporting again.'));
    }, 'image/png'),
  );
}

export async function downloadPng(
  map: MapDocument,
  grid: boolean,
  showSecrets = false,
): Promise<void> {
  const blob = await createPng(map, grid, undefined, PIXELS_PER_TILE, showSecrets);
  downloadBlob(blob, exportFilename(map, showSecrets));
}
