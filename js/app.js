import {
  SECTORS, getSector, adjacentSector, getShare, getViewBox,
  ZOOM_LEVELS, advanceProgress, clamp
} from './model.js';

const $ = id => document.getElementById(id);
const format = (value, decimals) => value.toLocaleString('ru-RU', {
  minimumFractionDigits: decimals, maximumFractionDigits: decimals
});

const svg = $('track-svg');
const sectorGroups = [...svg.querySelectorAll('[data-sector]')];
const sectorButtons = [...document.querySelectorAll('[data-select-sector]')];
const details = document.querySelector('.details');
let selectedSector = 1;
let zoomLevel = 0;

function updateZoom(announce = true) {
  const { x, y, width, height, scale } = getViewBox(zoomLevel, getSector(selectedSector).center);
  svg.setAttribute('viewBox', [x, y, width, height].map(value => value.toFixed(2)).join(' '));
  const percent = Math.round(scale * 100);
  $('zoom-reset').textContent = percent + '%';
  $('zoom-out').disabled = zoomLevel === 0;
  $('zoom-in').disabled = zoomLevel === ZOOM_LEVELS.length - 1;
  if (announce) $('map-status').textContent = 'Масштаб ' + percent + '%. Центр — выбранный сектор.';
}

function selectSector(id, announce = true) {
  const sector = getSector(id);
  if (!sector) return;
  selectedSector = id;

  // Выбор на карте, в карточках и в панели характеристик синхронизируется.
  for (const group of sectorGroups) group.setAttribute('aria-pressed', String(Number(group.dataset.sector) === id));
  for (const button of sectorButtons) button.setAttribute('aria-pressed', String(Number(button.dataset.selectSector) === id));
  for (const item of SECTORS) details.classList.toggle('sector-' + item.id, item.id === id);
  $('detail-number').firstChild.nodeValue = String(id).padStart(2, '0') + ' ';
  $('sector-title').textContent = sector.name;
  $('sector-description').textContent = sector.description;
  $('sector-length').textContent = format(sector.length, 2) + ' км';
  $('sector-type').textContent = sector.type;
  $('sector-share').textContent = format(getShare(sector.length), 1) + '%';
  $('sector-position').textContent = id + ' из ' + SECTORS.length;
  updateZoom(false);
  if (announce) $('sector-announcement').textContent = 'Выбран сектор ' + id + ': ' + sector.name + '. Длина ' + format(sector.length, 2) + ' км.';
}

for (const group of sectorGroups) {
  const id = Number(group.dataset.sector);
  group.addEventListener('click', () => selectSector(id));
  group.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectSector(id);
    }
  });
}
for (const button of sectorButtons) {
  button.addEventListener('click', () => {
    const id = Number(button.dataset.selectSector);
    selectSector(id);
    const group = sectorGroups.find(item => Number(item.dataset.sector) === id);
    group?.focus({ preventScroll: true });
    document.querySelector('.map-panel').scrollIntoView({ block: 'start' });
  });
}
$('previous-sector').addEventListener('click', () => selectSector(adjacentSector(selectedSector, -1)));
$('next-sector').addEventListener('click', () => selectSector(adjacentSector(selectedSector, 1)));
$('zoom-in').addEventListener('click', () => {
  zoomLevel = Math.min(zoomLevel + 1, ZOOM_LEVELS.length - 1);
  updateZoom();
});
$('zoom-out').addEventListener('click', () => {
  zoomLevel = Math.max(0, zoomLevel - 1);
  updateZoom();
});
$('zoom-reset').addEventListener('click', () => {
  zoomLevel = 0;
  updateZoom();
});

$('show-sectors').addEventListener('change', event => {
  svg.classList.toggle('no-colors', !event.target.checked);
  $('map-status').textContent = event.target.checked ? 'Цвета секторов включены.' : 'Цвета секторов отключены.';
});
$('show-direction').addEventListener('change', event => {
  $('direction-layer').style.display = event.target.checked ? '' : 'none';
  $('map-status').textContent = event.target.checked ? 'Направление показано.' : 'Направление скрыто.';
});
selectSector(1, false);
updateZoom(false);

// Позиция рассчитывается по длине настоящей SVG-кривой, а не по набору заранее заданных точек.
const path = $('route-path');
const marker = $('rider');
let pathLength = 0;
let frame = null;
let lastTime = null;
let progress = 0;
let speed = 1;
let playing = false;
let lastPercent = -1;

function renderProgress() {
  const distance = progress * pathLength;
  const point = path.getPointAtLength(distance);
  const next = path.getPointAtLength((distance + 1.5) % pathLength);
  const angle = Math.atan2(next.y - point.y, next.x - point.x) * 180 / Math.PI;
  marker.setAttribute('transform', 'translate(' + point.x.toFixed(2) + ' ' + point.y.toFixed(2) + ') rotate(' + angle.toFixed(2) + ')');
  const percent = Math.round(progress * 100);
  if (percent !== lastPercent) {
    $('lap-progress').value = percent;
    $('progress-value').textContent = percent + '%';
    lastPercent = percent;
  }
}

function setPlaying(value, message) {
  playing = value;
  $('play').textContent = playing ? 'Ⅱ Пауза' : (progress >= 1 ? '▶︎ Новый круг' : (progress > 0 ? '▶︎ Продолжить' : '▶︎ Запустить'));
  $('simulation-status').textContent = message;
  if (!playing && frame !== null) {
    cancelAnimationFrame(frame);
    frame = null;
  }
  lastTime = null;
  if (playing && frame === null) frame = requestAnimationFrame(tick);
}

function tick(time) {
  if (!playing) return;
  const elapsed = lastTime === null ? 0 : time - lastTime;
  lastTime = time;
  progress = advanceProgress(progress, elapsed, speed);
  renderProgress();
  if (progress >= 1) {
    frame = null;
    setPlaying(false, 'Демонстрационный круг завершён.');
    return;
  }
  frame = requestAnimationFrame(tick);
}

function initSimulation() {
  try {
    pathLength = path.getTotalLength();
    if (!Number.isFinite(pathLength) || pathLength <= 0) throw new Error('Не удалось получить длину контура.');
    renderProgress();
  } catch {
    $('simulation-status').textContent = 'Браузер не поддерживает анимацию по SVG-кривой. Остальные функции карты доступны.';
    for (const id of ['play', 'restart', 'speed', 'lap-progress']) $(id).disabled = true;
    return;
  }

  $('play').addEventListener('click', () => {
    if (playing) {
      setPlaying(false, 'Демонстрация приостановлена.');
    } else {
      if (progress >= 1) { progress = 0; renderProgress(); }
      setPlaying(true, 'Маркер движется по трассе.');
    }
  });
  $('restart').addEventListener('click', () => {
    progress = 0;
    renderProgress();
    setPlaying(false, 'Круг сброшен. Готово к запуску.');
  });
  $('speed').addEventListener('change', event => {
    const value = Number(event.target.value);
    if ([.5, 1, 2].includes(value)) speed = value;
  });
  $('lap-progress').addEventListener('input', event => {
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) return;
    progress = clamp(value / 100, 0, 1);
    renderProgress();
    if (progress >= 1) setPlaying(false, 'Демонстрационный круг завершён.');
    else if (!playing) setPlaying(false, 'Положение маркера изменено.');
  });

  // Скрытая вкладка не продолжает вычислять кадры анимации.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) setPlaying(false, 'Демонстрация приостановлена: вкладка скрыта.');
  });
  window.addEventListener('pagehide', () => {
    if (playing) setPlaying(false, 'Демонстрация приостановлена.');
  });
}
initSimulation();
