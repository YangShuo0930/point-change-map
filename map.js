"use strict";

const CHANGE_MAP_COLORS = {
  Unchanged: "#72827c",
  Removed: "#bd504e",
  Edited: "#6652a7",
  Added: "#007b64",
  Moved: "#956007",
};
const METRES_PER_DEGREE = Math.PI * 6371000 / 180;

function wrappedLongitude(longitude) {
  return ((longitude + 180) % 360 + 360) % 360 - 180;
}

function roundedStep(value) {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const leading = value / magnitude;
  return (leading >= 5 ? 5 : leading >= 2 ? 2 : 1) * magnitude;
}

class ChangeMap {
  constructor(canvas, onSelect) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.onSelect = onSelect;
    this.width = 0;
    this.height = 0;
    this.scale = 1;
    this.fitScale = 1;
    this.center = [0, 0];
    this.reference = null;
    this.points = new Map();
    this.groups = new Map(Object.keys(CHANGE_MAP_COLORS).map(status => [status, []]));
    this.selected = null;
    this.pointer = null;
    this.frame = null;

    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", event => this.startPan(event));
    canvas.addEventListener("pointermove", event => this.pan(event));
    canvas.addEventListener("pointerup", event => this.finishPan(event));
    canvas.addEventListener("pointercancel", () => {
      this.pointer = null;
      canvas.style.cursor = "grab";
    });
    canvas.addEventListener("wheel", event => {
      if (document.activeElement !== canvas) return;
      event.preventDefault();
      const [x, y] = this.eventPixel(event);
      this.zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, x, y);
    }, { passive: false });
    canvas.addEventListener("keydown", event => this.handleKey(event));
    canvas.style.cursor = "grab";
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (width === 0 || height === 0) return;
    const wasHidden = !this.width;
    if (!wasHidden) {
      const factor = Math.min(width / this.width, height / this.height);
      this.scale *= factor;
      this.fitScale *= factor;
    }
    this.width = width;
    this.height = height;
    this.ratio = Math.min(3, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(width * this.ratio);
    const pixelHeight = Math.round(height * this.ratio);
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    if (wasHidden && this.points.size) this.fit();
    else this.scheduleDraw();
  }

  setRows(rows, fit = true) {
    if (rows.length && (fit || !this.reference)) {
      let south = 90;
      let north = -90;
      let longitudeSin = 0;
      let longitudeCos = 0;
      for (const row of rows) {
        for (const point of [row.before, row.after]) {
          if (!point) continue;
          const [longitude, latitude] = point;
          south = Math.min(south, latitude);
          north = Math.max(north, latitude);
          longitudeSin += Math.sin(longitude * Math.PI / 180);
          longitudeCos += Math.cos(longitude * Math.PI / 180);
        }
      }
      const latitude = (south + north) / 2;
      this.reference = {
        longitude: Math.atan2(longitudeSin, longitudeCos) * 180 / Math.PI,
        latitude,
        metresPerLongitude: METRES_PER_DEGREE * Math.max(0.001, Math.cos(latitude * Math.PI / 180)),
      };
    }
    this.points.clear();
    for (const group of this.groups.values()) group.length = 0;
    for (const row of rows) {
      const location = this.project(row.after || row.before);
      const origin = row.status === "Moved" && row.before ? this.project(row.before) : null;
      const point = { id: row.id, location, origin, status: row.status };
      this.points.set(row.id, point);
      this.groups.get(row.status).push(point);
    }
    if (!this.points.has(this.selected)) this.selected = null;
    if (fit) this.fit();
    else this.scheduleDraw();
  }

  project([longitude, latitude]) {
    const reference = this.reference;
    return [
      wrappedLongitude(longitude - reference.longitude) * reference.metresPerLongitude,
      (latitude - reference.latitude) * METRES_PER_DEGREE,
    ];
  }

  screen([x, y]) {
    return [
      this.width / 2 + (x - this.center[0]) * this.scale,
      this.height / 2 - (y - this.center[1]) * this.scale,
    ];
  }

  fit() {
    if (!this.points.size || !this.width) {
      this.scheduleDraw();
      return;
    }
    let west = Infinity;
    let east = -Infinity;
    let south = Infinity;
    let north = -Infinity;
    for (const point of this.points.values()) {
      for (const [x, y] of point.origin ? [point.location, point.origin] : [point.location]) {
        west = Math.min(west, x);
        east = Math.max(east, x);
        south = Math.min(south, y);
        north = Math.max(north, y);
      }
    }
    this.center = [(west + east) / 2, (south + north) / 2];
    this.fitScale = Math.min(
      Math.max(1, this.width - 86) / Math.max(20, east - west),
      Math.max(1, this.height - 82) / Math.max(20, north - south),
    );
    this.scale = this.fitScale;
    this.scheduleDraw();
  }

  setSelected(id) {
    this.selected = id;
    const point = this.points.get(id);
    if (point) {
      const [x, y] = this.screen(point.location);
      if (x < 22 || y < 24 || x > this.width - 22 || y > this.height - 26) {
        this.center = [...point.location];
      }
    }
    this.scheduleDraw();
  }

  zoom(factor, x = this.width / 2, y = this.height / 2) {
    if (!this.points.size || !Number.isFinite(factor) || factor <= 0) return;
    const prior = this.scale;
    this.scale = Math.min(this.fitScale * 200, Math.max(this.fitScale / 12, prior * factor));
    const offset = 1 / prior - 1 / this.scale;
    this.center[0] += (x - this.width / 2) * offset;
    this.center[1] -= (y - this.height / 2) * offset;
    this.scheduleDraw();
  }

  eventPixel(event) {
    const rect = this.canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  startPan(event) {
    if (this.pointer || event.button !== 0 || !this.points.size) return;
    const [x, y] = this.eventPixel(event);
    this.pointer = { id: event.pointerId, x, y, center: [...this.center], moved: false };
    this.canvas.focus({ preventScroll: true });
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.style.cursor = "grabbing";
  }

  pan(event) {
    const pointer = this.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    const [x, y] = this.eventPixel(event);
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    pointer.moved ||= Math.hypot(dx, dy) > 4;
    if (!pointer.moved) return;
    this.center = [pointer.center[0] - dx / this.scale, pointer.center[1] + dy / this.scale];
    this.scheduleDraw();
  }

  finishPan(event) {
    const pointer = this.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    this.pointer = null;
    this.canvas.style.cursor = "grab";
    if (pointer.moved) return;
    const [x, y] = this.eventPixel(event);
    let bestId = null;
    let bestDistance = event.pointerType === "touch" ? 22 ** 2 : 13 ** 2;
    for (const point of this.points.values()) {
      for (const position of point.origin ? [point.location, point.origin] : [point.location]) {
        const [pointX, pointY] = this.screen(position);
        const distance = (pointX - x) ** 2 + (pointY - y) ** 2;
        if (distance < bestDistance) {
          bestId = point.id;
          bestDistance = distance;
        }
      }
    }
    if (bestId !== null) this.onSelect(bestId);
  }

  handleKey(event) {
    if (!this.points.size) return;
    const movement = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
    }[event.key];
    if (movement) {
      this.center[0] += 48 * movement[0] / this.scale;
      this.center[1] += 48 * movement[1] / this.scale;
      this.scheduleDraw();
    } else if (event.key === "+" || event.key === "=") {
      this.zoom(1.2);
    } else if (event.key === "-") {
      this.zoom(1 / 1.2);
    } else {
      return;
    }
    event.preventDefault();
  }

  scheduleDraw() {
    if (this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.draw();
    });
  }

  draw() {
    if (!this.width || !this.context) return;
    const ctx = this.context;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.fillStyle = "#f2f6ef";
    ctx.fillRect(0, 0, this.width, this.height);
    this.drawGrid();
    if (!this.points.size) {
      ctx.fillStyle = "#50645a";
      ctx.textAlign = "center";
      ctx.font = "500 14px system-ui";
      ctx.fillText("No points to display", this.width / 2, this.height / 2);
      ctx.textAlign = "left";
      return;
    }
    this.drawMoves();
    this.drawPoints();
    this.drawScale();
    this.drawSelection();
  }

  drawGrid() {
    const ctx = this.context;
    ctx.strokeStyle = "#d8e3d9";
    ctx.fillStyle = "#62766e";
    ctx.lineWidth = 1;
    ctx.font = "10px system-ui";
    const steps = [
      { size: this.reference?.metresPerLongitude, pixels: 100, axis: 0 },
      { size: METRES_PER_DEGREE, pixels: 78, axis: 1 },
    ];
    for (const { size, pixels, axis } of steps) {
      if (!size || !this.points.size) {
        const length = axis === 0 ? this.width : this.height;
        ctx.beginPath();
        for (let p = 20; p < length; p += 38) this.gridLine(p, axis);
        ctx.stroke();
        continue;
      }
      const reference = axis === 0 ? this.reference.longitude : this.reference.latitude;
      const extent = axis === 0 ? this.width : this.height;
      const middle = this.center[axis] / size + reference;
      const span = extent / (this.scale * size);
      const step = roundedStep(pixels / (this.scale * size));
      const places = Math.min(9, Math.max(0, -Math.floor(Math.log10(step))));
      const min = Math.ceil((middle - span / 2) / step);
      const max = Math.floor((middle + span / 2) / step);
      ctx.beginPath();
      for (let tick = min; tick <= max; tick++) {
        const value = tick * step;
        if (axis === 1 && Math.abs(value) > 90) continue;
        const pixel = extent / 2 + (axis === 0 ? 1 : -1) * (value - middle) * size * this.scale;
        this.gridLine(pixel, axis);
        const degrees = axis === 0 ? wrappedLongitude(value) : value;
        const direction = axis === 0 ? (degrees < 0 ? "W" : "E") : (degrees < 0 ? "S" : "N");
        const label = Math.abs(degrees).toFixed(places) + "°" + direction;
        if (axis === 0 && pixel < this.width - 61) ctx.fillText(label, pixel + 4, 14);
        if (axis === 1 && pixel > 20 && pixel < this.height - 36) ctx.fillText(label, 5, pixel - 4);
      }
      ctx.stroke();
    }
  }

  gridLine(pixel, axis) {
    const ctx = this.context;
    if (axis === 0) {
      ctx.moveTo(pixel, 0);
      ctx.lineTo(pixel, this.height);
    } else {
      ctx.moveTo(0, pixel);
      ctx.lineTo(this.width, pixel);
    }
  }

  visible(x, y, margin = 10) {
    return x >= -margin && y >= -margin && x <= this.width + margin && y <= this.height + margin;
  }

  drawMoves() {
    const ctx = this.context;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = CHANGE_MAP_COLORS.Moved;
    ctx.beginPath();
    for (const point of this.groups.get("Moved")) {
      if (!point.origin) continue;
      const [x, y] = this.screen(point.origin);
      const [endX, endY] = this.screen(point.location);
      if (Math.max(x, endX) < -8 || Math.min(x, endX) > this.width + 8 ||
          Math.max(y, endY) < -8 || Math.min(y, endY) > this.height + 8) continue;
      ctx.moveTo(x, y);
      ctx.lineTo(endX, endY);
    }
    ctx.stroke();
    ctx.beginPath();
    for (const point of this.groups.get("Moved")) {
      if (!point.origin) continue;
      const [x, y] = this.screen(point.origin);
      if (!this.visible(x, y)) continue;
      ctx.moveTo(x + 4, y);
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
    }
    ctx.stroke();
  }

  drawPoints() {
    const ctx = this.context;
    const radius = this.points.size < 100 ? 5.5 : this.points.size < 2000 ? 4 : 2;
    for (const [status, points] of this.groups) {
      ctx.fillStyle = ctx.strokeStyle = CHANGE_MAP_COLORS[status];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const point of points) {
        const [x, y] = this.screen(point.location);
        if (!this.visible(x, y)) continue;
        if (status === "Edited") {
          ctx.moveTo(x, y - radius);
          ctx.lineTo(x + radius, y);
          ctx.lineTo(x, y + radius);
          ctx.lineTo(x - radius, y);
          ctx.closePath();
        } else {
          ctx.moveTo(x + radius, y);
          ctx.arc(x, y, radius, 0, 2 * Math.PI);
        }
      }
      if (status === "Removed") ctx.stroke();
      else ctx.fill();
    }
  }

  drawScale() {
    const ctx = this.context;
    const metres = roundedStep(100 / this.scale);
    const x = this.width - 23;
    const y = this.height - 16;
    const left = x - metres * this.scale;
    ctx.fillStyle = "#f2f6ef";
    ctx.fillRect(left - 5, y - 20, x - left + 10, 28);
    ctx.strokeStyle = "#42564d";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(left, y - 4);
    ctx.lineTo(left, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y - 4);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillStyle = "#42564d";
    ctx.font = "11px system-ui";
    const magnitude = metres >= 1000 ? metres / 1000 : metres;
    const units = metres >= 1000 ? " km" : " m";
    ctx.fillText("~" + Number(magnitude.toPrecision(3)) + units, x, y - 7);
    ctx.textAlign = "left";
  }

  drawSelection() {
    const point = this.points.get(this.selected);
    if (!point) return;
    const ctx = this.context;
    const [x, y] = this.screen(point.location);
    if (!this.visible(x, y)) return;
    ctx.strokeStyle = "#15352b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, 2 * Math.PI);
    ctx.stroke();

    const label = String(point.id).slice(0, 42);
    ctx.font = "600 12px system-ui";
    const boxWidth = Math.min(this.width - 10, ctx.measureText(label).width + 14);
    const left = Math.max(5, Math.min(x + 14, this.width - boxWidth - 5));
    const top = Math.max(5, y - 25);
    ctx.fillStyle = "#15352b";
    ctx.fillRect(left, top, boxWidth, 22);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, left + 7, top + 15, boxWidth - 14);
  }
}

if (typeof module !== "undefined") module.exports = { ChangeMap };
