// Все характеристики относятся к вымышленной трассе и используются только для демонстрации.
export const SECTORS = Object.freeze([
  {
    id: 1, name: 'Стартовая прямая', length: .94, type: 'Прямая и дуга',
    description: 'Длинный прямой участок и плавный переход в первый поворот. Здесь начинается и заканчивается демонстрационный круг.',
    center: [365, 338]
  },
  {
    id: 2, name: 'Северная дуга', length: .82, type: 'Широкая дуга',
    description: 'Протяжённый разворот соединяет правую часть кольца с коротким прямым отрезком в северной части схемы.',
    center: [565, 115]
  },
  {
    id: 3, name: 'Связка поворотов', length: .71, type: 'Чередование дуг',
    description: 'Несколько последовательных изменений направления образуют наиболее извилистый участок учебной конфигурации.',
    center: [329, 174]
  },
  {
    id: 4, name: 'Финальная дуга', length: .73, type: 'Замыкающая дуга',
    description: 'Плавная левая часть кольца возвращает демонстрационный маркер к старту и замыкает маршрут.',
    center: [82, 238]
  }
]);

export const LAP_LENGTH = 3.20;
export const BASE_VIEW = Object.freeze({ width: 760, height: 440 });
export const ZOOM_LEVELS = Object.freeze([1, 1.2, 1.4, 1.6]);
export const LAP_DURATION_MS = 14_000;
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function getSector(id) {
  return SECTORS.find(sector => sector.id === id);
}

export function adjacentSector(current, direction) {
  const currentIndex = SECTORS.findIndex(sector => sector.id === current);
  if (currentIndex === -1) return SECTORS[0].id;
  const index = (currentIndex + Math.sign(direction) + SECTORS.length) % SECTORS.length;
  return SECTORS[index].id;
}

export function getShare(length) {
  return length / LAP_LENGTH * 100;
}

// Масштабирование происходит относительно выбранного сектора с ограничением границ карты.
export function getViewBox(level, center) {
  const scale = ZOOM_LEVELS[clamp(Math.round(level), 0, ZOOM_LEVELS.length - 1)];
  const width = BASE_VIEW.width / scale;
  const height = BASE_VIEW.height / scale;
  const x = clamp(center[0] - width / 2, 0, BASE_VIEW.width - width);
  const y = clamp(center[1] - height / 2, 0, BASE_VIEW.height - height);
  return { x, y, width, height, scale };
}

export function advanceProgress(progress, elapsed, speed) {
  // Большие интервалы после временной остановки кадров не должны резко перемещать маркер.
  const delta = clamp(elapsed, 0, 100);
  return clamp(progress + delta * speed / LAP_DURATION_MS, 0, 1);
}
