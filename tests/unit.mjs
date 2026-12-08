import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SECTORS, LAP_LENGTH, ZOOM_LEVELS, BASE_VIEW, getSector, getShare,
  adjacentSector, getViewBox, advanceProgress, LAP_DURATION_MS
} from '../js/model.js';

test('Длины секторов образуют полную условную дистанцию круга', () => {
  const length = SECTORS.reduce((sum, sector) => sum + sector.length, 0);
  assert.ok(Math.abs(length - LAP_LENGTH) < 1e-9);
  assert.ok(Math.abs(SECTORS.reduce((sum, sector) => sum + getShare(sector.length), 0) - 100) < 1e-9);
  assert.equal(new Set(SECTORS.map(sector => sector.id)).size, 4);
});

test('Выбор соседнего сектора циклический и корректно обрабатывает неизвестный номер', () => {
  assert.equal(adjacentSector(1, -1), 4);
  assert.equal(adjacentSector(4, 1), 1);
  assert.equal(adjacentSector(2, 1), 3);
  assert.equal(adjacentSector(3, -1), 2);
  assert.equal(adjacentSector(999, 1), 1);
  assert.equal(getSector(999), undefined);
});

test('Масштаб сохраняет пропорции SVG и не выходит за пределы исходной карты', () => {
  for (let level = 0; level < ZOOM_LEVELS.length; level++) {
    for (const sector of SECTORS) {
      const view = getViewBox(level, sector.center);
      assert.ok(view.x >= 0 && view.y >= 0);
      assert.ok(view.x + view.width <= BASE_VIEW.width + 1e-8);
      assert.ok(view.y + view.height <= BASE_VIEW.height + 1e-8);
      assert.ok(Math.abs(view.width / view.height - BASE_VIEW.width / BASE_VIEW.height) < 1e-9);
      assert.ok(sector.center[0] >= view.x && sector.center[0] <= view.x + view.width);
      assert.ok(sector.center[1] >= view.y && sector.center[1] <= view.y + view.height);
      assert.equal(view.scale, ZOOM_LEVELS[level]);
    }
  }
  assert.deepEqual(getViewBox(0, [0, 0]), {x: 0, y: 0, width: 760, height: 440, scale: 1});
  assert.equal(getViewBox(99, [380, 220]).scale, ZOOM_LEVELS.at(-1));
});

test('Прогресс зависит от времени, темпа и ограничен отрезком от нуля до единицы', () => {
  assert.equal(advanceProgress(0, 50, 1), 50 / LAP_DURATION_MS);
  assert.equal(advanceProgress(0, 50, 2), 100 / LAP_DURATION_MS);
  assert.equal(advanceProgress(.4, -50, 1), .4);
  assert.equal(advanceProgress(0, 2000, 1), 100 / LAP_DURATION_MS);
  assert.equal(advanceProgress(.99, 100, 2), 1);
});
