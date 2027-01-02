'use strict';
// the parts of three.js (r158) that place things: quaternions, matrices, eulers, the scene tree (written from the usual formulas)
module.exports = function (T, dummy) {
  const V3 = T.Vector3;
  if (!V3.prototype.clampLength) V3.prototype.clampLength = function (lo, hi) { const l = Math.hypot(this.x, this.y, this.z), k = Math.max(lo, Math.min(hi, l)) / (l || 1); this.x *= k; this.y *= k; this.z *= k; return this; };
  class Quaternion {
    constructor(x, y, z, w) { this._x = x || 0; this._y = y || 0; this._z = z || 0; this._w = w === undefined ? 1 : w; this._cb = null; }
    get x() { return this._x; } set x(v) { this._x = v; this._c(); } get y() { return this._y; } set y(v) { this._y = v; this._c(); }
    get z() { return this._z; } set z(v) { this._z = v; this._c(); } get w() { return this._w; } set w(v) { this._w = v; this._c(); }
    _c() { if (this._cb) this._cb(); return this; }
    set(x, y, z, w) { this._x = x; this._y = y; this._z = z; this._w = w; return this._c(); }
    clone() { return new Quaternion(this._x, this._y, this._z, this._w); } copy(q) { return this.set(q.x, q.y, q.z, q.w); } identity() { return this.set(0, 0, 0, 1); }
    _onChange(f) { this._cb = f; return this; }
    setFromEuler(e, up) {
      const c1 = Math.cos(e._x / 2), c2 = Math.cos(e._y / 2), c3 = Math.cos(e._z / 2), s1 = Math.sin(e._x / 2), s2 = Math.sin(e._y / 2), s3 = Math.sin(e._z / 2);
      let x, y, z, w;
      switch (e._order) {
        case 'YXZ': x = s1 * c2 * c3 + c1 * s2 * s3; y = c1 * s2 * c3 - s1 * c2 * s3; z = c1 * c2 * s3 - s1 * s2 * c3; w = c1 * c2 * c3 + s1 * s2 * s3; break;
        case 'ZXY': x = s1 * c2 * c3 - c1 * s2 * s3; y = c1 * s2 * c3 + s1 * c2 * s3; z = c1 * c2 * s3 + s1 * s2 * c3; w = c1 * c2 * c3 - s1 * s2 * s3; break;
        case 'ZYX': x = s1 * c2 * c3 - c1 * s2 * s3; y = c1 * s2 * c3 + s1 * c2 * s3; z = c1 * c2 * s3 - s1 * s2 * c3; w = c1 * c2 * c3 + s1 * s2 * s3; break;
        case 'YZX': x = s1 * c2 * c3 + c1 * s2 * s3; y = c1 * s2 * c3 + s1 * c2 * s3; z = c1 * c2 * s3 - s1 * s2 * c3; w = c1 * c2 * c3 - s1 * s2 * s3; break;
        case 'XZY': x = s1 * c2 * c3 - c1 * s2 * s3; y = c1 * s2 * c3 - s1 * c2 * s3; z = c1 * c2 * s3 + s1 * s2 * c3; w = c1 * c2 * c3 + s1 * s2 * s3; break;
        default: x = s1 * c2 * c3 + c1 * s2 * s3; y = c1 * s2 * c3 - s1 * c2 * s3; z = c1 * c2 * s3 + s1 * s2 * c3; w = c1 * c2 * c3 - s1 * s2 * s3;
      }
      this._x = x; this._y = y; this._z = z; this._w = w; if (up !== false) this._c(); return this;
    }
    setFromAxisAngle(a, t) { const s = Math.sin(t / 2); return this.set(a.x * s, a.y * s, a.z * s, Math.cos(t / 2)); }
    setFromRotationMatrix(m) {
      const e = m.elements, m11 = e[0], m12 = e[4], m13 = e[8], m21 = e[1], m22 = e[5], m23 = e[9], m31 = e[2], m32 = e[6], m33 = e[10], tr = m11 + m22 + m33; let s;
      if (tr > 0) { s = 0.5 / Math.sqrt(tr + 1); return this.set((m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s); }
      if (m11 > m22 && m11 > m33) { s = 2 * Math.sqrt(1 + m11 - m22 - m33); return this.set(0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s); }
      if (m22 > m33) { s = 2 * Math.sqrt(1 + m22 - m11 - m33); return this.set((m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s); }
      s = 2 * Math.sqrt(1 + m33 - m11 - m22); return this.set((m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s);
    }
    setFromUnitVectors(a, b) {
      let r = a.dot(b) + 1, x, y, z;
      if (r < Number.EPSILON) { r = 0; if (Math.abs(a.x) > Math.abs(a.z)) { x = -a.y; y = a.x; z = 0; } else { x = 0; y = -a.z; z = a.y; } } else { x = a.y * b.z - a.z * b.y; y = a.z * b.x - a.x * b.z; z = a.x * b.y - a.y * b.x; }
      return this.set(x, y, z, r).normalize();
    }
    length() { return Math.hypot(this._x, this._y, this._z, this._w); } dot(q) { return this._x * q._x + this._y * q._y + this._z * q._z + this._w * q._w; }
    angleTo(q) { return 2 * Math.acos(Math.abs(Math.min(1, Math.max(-1, this.dot(q))))); }
    normalize() { const l = this.length(); return l ? this.set(this._x / l, this._y / l, this._z / l, this._w / l) : this.set(0, 0, 0, 1); }
    conjugate() { return this.set(-this._x, -this._y, -this._z, this._w); } invert() { return this.conjugate(); }
    multiply(q) { return this.multiplyQuaternions(this, q); } premultiply(q) { return this.multiplyQuaternions(q, this); }
    multiplyQuaternions(a, b) { const ax = a._x, ay = a._y, az = a._z, aw = a._w, bx = b._x, by = b._y, bz = b._z, bw = b._w; return this.set(ax * bw + aw * bx + ay * bz - az * by, ay * bw + aw * by + az * bx - ax * bz, az * bw + aw * bz + ax * by - ay * bx, aw * bw - ax * bx - ay * by - az * bz); }
    slerp(q, t) {
      if (t === 0) return this; if (t === 1) return this.copy(q);
      const x = this._x, y = this._y, z = this._z, w = this._w; let c = w * q._w + x * q._x + y * q._y + z * q._z, qx = q._x, qy = q._y, qz = q._z, qw = q._w;
      if (c < 0) { c = -c; qx = -qx; qy = -qy; qz = -qz; qw = -qw; } if (c >= 1) return this;
      const s2 = 1 - c * c; if (s2 <= Number.EPSILON) { const s = 1 - t; this._w = s * w + t * qw; this._x = s * x + t * qx; this._y = s * y + t * qy; this._z = s * z + t * qz; return this.normalize(); }
      const s = Math.sqrt(s2), h = Math.atan2(s, c), ra = Math.sin((1 - t) * h) / s, rb = Math.sin(t * h) / s; return this.set(x * ra + qx * rb, y * ra + qy * rb, z * ra + qz * rb, w * ra + qw * rb);
    }
    slerpQuaternions(a, b, t) { return this.copy(a).slerp(b, t); } equals(q) { return q._x === this._x && q._y === this._y && q._z === this._z && q._w === this._w; }
    toArray(a, o) { a = a || []; o = o || 0; a[o] = this._x; a[o + 1] = this._y; a[o + 2] = this._z; a[o + 3] = this._w; return a; } fromArray(a, o) { o = o || 0; return this.set(a[o], a[o + 1], a[o + 2], a[o + 3]); }
  }
  class Euler {
    constructor(x, y, z, o) { this._x = x || 0; this._y = y || 0; this._z = z || 0; this._order = o || 'XYZ'; this._cb = null; }
    get x() { return this._x; } set x(v) { this._x = v; this._c(); } get y() { return this._y; } set y(v) { this._y = v; this._c(); } get z() { return this._z; } set z(v) { this._z = v; this._c(); }
    get order() { return this._order; } set order(v) { this._order = v; this._c(); }
    _c() { if (this._cb) this._cb(); return this; } _onChange(f) { this._cb = f; return this; }
    set(x, y, z, o) { this._x = x; this._y = y; this._z = z; if (o) this._order = o; return this._c(); }
    copy(e) { this._x = e.x; this._y = e.y; this._z = e.z; this._order = e.order || this._order; return this._c(); } clone() { return new Euler(this._x, this._y, this._z, this._order); }
    setFromRotationMatrix(m, order, up) {
      const e = m.elements, m11 = e[0], m12 = e[4], m13 = e[8], m21 = e[1], m22 = e[5], m23 = e[9], m31 = e[2], m32 = e[6], m33 = e[10], cl = (v) => Math.max(-1, Math.min(1, v)); order = order || this._order;
      switch (order) {
        case 'YXZ': this._x = Math.asin(-cl(m23)); if (Math.abs(m23) < 0.9999999) { this._y = Math.atan2(m13, m33); this._z = Math.atan2(m21, m22); } else { this._y = Math.atan2(-m31, m11); this._z = 0; } break;
        case 'ZXY': this._x = Math.asin(cl(m32)); if (Math.abs(m32) < 0.9999999) { this._y = Math.atan2(-m31, m33); this._z = Math.atan2(-m12, m22); } else { this._y = 0; this._z = Math.atan2(m21, m11); } break;
        case 'ZYX': this._y = Math.asin(-cl(m31)); if (Math.abs(m31) < 0.9999999) { this._x = Math.atan2(m32, m33); this._z = Math.atan2(m21, m11); } else { this._x = 0; this._z = Math.atan2(-m12, m22); } break;
        case 'YZX': this._z = Math.asin(cl(m21)); if (Math.abs(m21) < 0.9999999) { this._x = Math.atan2(-m23, m22); this._y = Math.atan2(-m31, m11); } else { this._x = 0; this._y = Math.atan2(m13, m33); } break;
        case 'XZY': this._z = Math.asin(-cl(m12)); if (Math.abs(m12) < 0.9999999) { this._x = Math.atan2(m32, m22); this._y = Math.atan2(m13, m11); } else { this._x = Math.atan2(-m23, m33); this._y = 0; } break;
        default: this._y = Math.asin(cl(m13)); if (Math.abs(m13) < 0.9999999) { this._x = Math.atan2(-m23, m33); this._z = Math.atan2(-m12, m11); } else { this._x = Math.atan2(m32, m22); this._z = 0; }
      }
      this._order = order; if (up !== false) this._c(); return this;
    }
    setFromQuaternion(q, order, up) { return this.setFromRotationMatrix(_m.makeRotationFromQuaternion(q), order, up); }
    reorder(o) { const q = new Quaternion().setFromEuler(this); return this.setFromQuaternion(q, o); }
  }
  class Matrix4 {
    constructor() { this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
    set(a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p) { const t = this.elements; t[0] = a; t[4] = b; t[8] = c; t[12] = d; t[1] = e; t[5] = f; t[9] = g; t[13] = h; t[2] = i; t[6] = j; t[10] = k; t[14] = l; t[3] = m; t[7] = n; t[11] = o; t[15] = p; return this; }
    identity() { return this.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); } clone() { return new Matrix4().copy(this); } copy(m) { const a = this.elements, b = m.elements; for (let i = 0; i < 16; i++) a[i] = b[i]; return this; }
    fromArray(a, o) { o = o || 0; for (let i = 0; i < 16; i++) this.elements[i] = a[i + o]; return this; } toArray(a, o) { a = a || []; o = o || 0; for (let i = 0; i < 16; i++) a[o + i] = this.elements[i]; return a; }
    compose(p, q, s) {
      const te = this.elements, x = q._x, y = q._y, z = q._z, w = q._w, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2, sx = s.x, sy = s.y, sz = s.z;
      te[0] = (1 - (yy + zz)) * sx; te[1] = (xy + wz) * sx; te[2] = (xz - wy) * sx; te[3] = 0; te[4] = (xy - wz) * sy; te[5] = (1 - (xx + zz)) * sy; te[6] = (yz + wx) * sy; te[7] = 0; te[8] = (xz + wy) * sz; te[9] = (yz - wx) * sz; te[10] = (1 - (xx + yy)) * sz; te[11] = 0; te[12] = p.x; te[13] = p.y; te[14] = p.z; te[15] = 1; return this;
    }
    decompose(p, q, s) {
      const te = this.elements; let sx = Math.hypot(te[0], te[1], te[2]); const sy = Math.hypot(te[4], te[5], te[6]), sz = Math.hypot(te[8], te[9], te[10]); if (this.determinant() < 0) sx = -sx;
      p.x = te[12]; p.y = te[13]; p.z = te[14]; const m = new Matrix4().copy(this), e = m.elements; for (let i = 0; i < 3; i++) { e[i] /= sx; e[4 + i] /= sy; e[8 + i] /= sz; } q.setFromRotationMatrix(m); s.x = sx; s.y = sy; s.z = sz; return this;
    }
    determinant() { const e = this.elements; return e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5]); }
    makeRotationFromQuaternion(q) { return this.compose(_zero, q, _one); } makeRotationFromEuler(e) { return this.compose(_zero, new Quaternion().setFromEuler(e), _one); }
    makeBasis(x, y, z) { return this.set(x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, 0, 0, 0, 1); }
    extractBasis(x, y, z) { x.setFromMatrixColumn(this, 0); y.setFromMatrixColumn(this, 1); z.setFromMatrixColumn(this, 2); return this; }
    makeTranslation(x, y, z) { if (x && x.x !== undefined) return this.set(1, 0, 0, x.x, 0, 1, 0, x.y, 0, 0, 1, x.z, 0, 0, 0, 1); return this.set(1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1); }
    makeScale(x, y, z) { return this.set(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1); }
    makeRotationX(t) { const c = Math.cos(t), s = Math.sin(t); return this.set(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1); } makeRotationY(t) { const c = Math.cos(t), s = Math.sin(t); return this.set(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1); } makeRotationZ(t) { const c = Math.cos(t), s = Math.sin(t); return this.set(c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); }
    makeRotationAxis(a, t) { return this.makeRotationFromQuaternion(new Quaternion().setFromAxisAngle(a, t)); }
    lookAt(eye, target, up) {
      const z = new V3().subVectors(eye, target); if (z.lengthSq() === 0) z.z = 1; z.normalize(); const x = new V3().crossVectors(up, z); if (x.lengthSq() === 0) { if (Math.abs(up.z) === 1) z.x += 0.0001; else z.z += 0.0001; z.normalize(); x.crossVectors(up, z); } x.normalize(); const y = new V3().crossVectors(z, x), e = this.elements;
      e[0] = x.x; e[4] = y.x; e[8] = z.x; e[1] = x.y; e[5] = y.y; e[9] = z.y; e[2] = x.z; e[6] = y.z; e[10] = z.z; return this;
    }
    multiply(m) { return this.multiplyMatrices(this, m); } premultiply(m) { return this.multiplyMatrices(m, this); }
    multiplyMatrices(A, B) { const a = A.elements, b = B.elements, t = this.elements, r = _r; for (let c = 0; c < 4; c++) { const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3]; for (let i = 0; i < 4; i++) r[c * 4 + i] = a[i] * b0 + a[4 + i] * b1 + a[8 + i] * b2 + a[12 + i] * b3; } for (let i = 0; i < 16; i++) t[i] = r[i]; return this; }
    multiplyScalar(s) { for (let i = 0; i < 16; i++) this.elements[i] *= s; return this; }
    setPosition(x, y, z) { const e = this.elements; if (x.x !== undefined) { e[12] = x.x; e[13] = x.y; e[14] = x.z; } else { e[12] = x; e[13] = y; e[14] = z; } return this; } copyPosition(m) { const e = m.elements; return this.setPosition(e[12], e[13], e[14]); }
    scale(v) { const e = this.elements; for (let i = 0; i < 4; i++) { e[i] *= v.x; e[4 + i] *= v.y; e[8 + i] *= v.z; } return this; }
    getMaxScaleOnAxis() { const e = this.elements; return Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); }
    transpose() { const e = this.elements; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const t = e[i * 4 + j]; e[i * 4 + j] = e[j * 4 + i]; e[j * 4 + i] = t; } return this; }
    invert() { // (an affine one)
      const e = this.elements, a = e[0], b = e[4], c = e[8], d = e[1], f = e[5], g = e[9], h = e[2], i = e[6], j = e[10], x = e[12], y = e[13], z = e[14], A = f * j - g * i, B = g * h - d * j, C = d * i - f * h, det = a * A + b * B + c * C; if (!det) return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); const k = 1 / det;
      const m = [A * k, (c * i - b * j) * k, (b * g - c * f) * k, B * k, (a * j - c * h) * k, (c * d - a * g) * k, C * k, (b * h - a * i) * k, (a * f - b * d) * k];
      return this.set(m[0], m[1], m[2], -(m[0] * x + m[1] * y + m[2] * z), m[3], m[4], m[5], -(m[3] * x + m[4] * y + m[5] * z), m[6], m[7], m[8], -(m[6] * x + m[7] * y + m[8] * z), 0, 0, 0, 1);
    }
  }
  const _r = new Array(16), _zero = new V3(0, 0, 0), _one = new V3(1, 1, 1), _m = new Matrix4();
  Object.assign(V3.prototype, {});
  const def = (k, f) => Object.defineProperty(V3.prototype, k, { value: f, writable: true, configurable: true });
  def('applyMatrix4', function (m) { const e = m.elements, x = this.x, y = this.y, z = this.z, w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]); return this.set((e[0] * x + e[4] * y + e[8] * z + e[12]) * w, (e[1] * x + e[5] * y + e[9] * z + e[13]) * w, (e[2] * x + e[6] * y + e[10] * z + e[14]) * w); });
  def('applyQuaternion', function (q) { const vx = this.x, vy = this.y, vz = this.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w, tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx); return this.set(vx + qw * tx + qy * tz - qz * ty, vy + qw * ty + qz * tx - qx * tz, vz + qw * tz + qx * ty - qy * tx); });
  def('applyEuler', function (e) { return this.applyQuaternion(new Quaternion().setFromEuler(e)); });
  def('transformDirection', function (m) { const e = m.elements, x = this.x, y = this.y, z = this.z; return this.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z).normalize(); });
  def('setFromMatrixPosition', function (m) { const e = m.elements; return this.set(e[12], e[13], e[14]); }); def('setFromMatrixColumn', function (m, i) { return this.fromArray(m.elements, i * 4); });
  def('setFromMatrixScale', function (m) { const e = m.elements; return this.set(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); });
  def('angleTo', function (v) { const d = Math.sqrt(this.lengthSq() * v.lengthSq()); return d ? Math.acos(Math.max(-1, Math.min(1, this.dot(v) / d))) : Math.PI / 2; });
  const _q = new Quaternion(), _v = new V3(), AX = [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)];
  class Obj {
    constructor() {
      this.children = []; this.parent = null; this.name = ''; this.position = new V3(); this.scale = new V3(1, 1, 1); this.up = new V3(0, 1, 0);
      const e = this.rotation = new Euler(), q = this.quaternion = new Quaternion(); e._onChange(() => q.setFromEuler(e, false)); q._onChange(() => e.setFromQuaternion(q, undefined, false));
      this.matrix = new Matrix4(); this.matrixWorld = new Matrix4(); this.matrixAutoUpdate = true; this.matrixWorldAutoUpdate = true; this.userData = {}; this.visible = true; this.layers = dummy(); this.renderOrder = 0;
    }
    add(...o) { for (const x of o) { if (x && x.parent && x.parent.remove) try { x.parent.remove(x); } catch (e) { /* a stub */ } this.children.push(x); try { x.parent = this; } catch (e) { /* a stub */ } } return this; }
    attach(o) { this.updateWorldMatrix(true, false); const m = new Matrix4().copy(this.matrixWorld).invert(); if (o.parent) { o.parent.updateWorldMatrix(true, false); m.multiply(o.parent.matrixWorld); } o.updateMatrix(); o.matrix.premultiply(m); o.matrix.decompose(o.position, o.quaternion, o.scale); this.add(o); return this; }
    remove(...o) { for (const x of o) { const i = this.children.indexOf(x); if (i >= 0) { this.children.splice(i, 1); try { x.parent = null; } catch (e) { /* a stub */ } } } return this; } removeFromParent() { if (this.parent) this.parent.remove(this); return this; } clear() { for (const c of this.children) c.parent = null; this.children.length = 0; return this; }
    traverse(f) { f(this); for (const c of this.children) if (c instanceof Obj) c.traverse(f); } traverseVisible(f) { if (!this.visible) return; f(this); for (const c of this.children) if (c instanceof Obj) c.traverseVisible(f); } traverseAncestors(f) { let p = this.parent; while (p) { f(p); p = p.parent; } }
    updateMatrix() { this.matrix.compose(this.position, this.quaternion, this.scale); }
    updateMatrixWorld() { if (this.matrixAutoUpdate) this.updateMatrix(); if (this.parent && this.parent.matrixWorld && this.parent instanceof Obj) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix); for (const c of this.children) if (c instanceof Obj && !(c.isMesh && !c.children.length && !c._need)) c.updateMatrixWorld(); }
    updateWorldMatrix(up, down) { if (up && this.parent instanceof Obj) this.parent.updateWorldMatrix(true, false); if (this.matrixAutoUpdate) this.updateMatrix(); if (this.parent instanceof Obj) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix); if (down) for (const c of this.children) if (c instanceof Obj) c.updateWorldMatrix(false, true); }
    getWorldPosition(v) { this.updateWorldMatrix(true, false); return v.setFromMatrixPosition(this.matrixWorld); }
    getWorldQuaternion(q) { this.updateWorldMatrix(true, false); this.matrixWorld.decompose(new V3(), q, new V3()); return q; } getWorldScale(s) { this.updateWorldMatrix(true, false); this.matrixWorld.decompose(new V3(), new Quaternion(), s); return s; }
    getWorldDirection(v) { this.updateWorldMatrix(true, false); const e = this.matrixWorld.elements; return v.set(e[8], e[9], e[10]).normalize(); }
    localToWorld(v) { this.updateWorldMatrix(true, false); return v.applyMatrix4(this.matrixWorld); } worldToLocal(v) { this.updateWorldMatrix(true, false); return v.applyMatrix4(_m.copy(this.matrixWorld).invert()); }
    lookAt(x, y, z) { const t = x.x !== undefined ? x : new V3(x, y, z); this.updateWorldMatrix(true, false); const p = new V3().setFromMatrixPosition(this.matrixWorld), m = new Matrix4(); if (this.isCamera) m.lookAt(p, t, this.up); else m.lookAt(t, p, this.up); this.quaternion.setFromRotationMatrix(m); if (this.parent instanceof Obj) { const r = new Quaternion(); this.parent.matrixWorld.decompose(new V3(), r, new V3()); this.quaternion.premultiply(r.invert()); } }
    rotateOnAxis(a, t) { _q.setFromAxisAngle(a, t); this.quaternion.multiply(_q); return this; } rotateX(t) { return this.rotateOnAxis(AX[0], t); } rotateY(t) { return this.rotateOnAxis(AX[1], t); } rotateZ(t) { return this.rotateOnAxis(AX[2], t); }
    translateOnAxis(a, d) { _v.copy(a).applyQuaternion(this.quaternion); this.position.addScaledVector(_v, d); return this; } translateX(d) { return this.translateOnAxis(AX[0], d); } translateY(d) { return this.translateOnAxis(AX[1], d); } translateZ(d) { return this.translateOnAxis(AX[2], d); }
    applyMatrix4(m) { this.updateMatrix(); this.matrix.premultiply(m); this.matrix.decompose(this.position, this.quaternion, this.scale); return this; }
    getObjectByName(n) { if (this.name === n) return this; for (const c of this.children) { const r = c.getObjectByName && c instanceof Obj && c.getObjectByName(n); if (r) return r; } }
    copy(s) { this.position.copy(s.position); this.quaternion.copy(s.quaternion); this.scale.copy(s.scale); this.visible = s.visible; for (const c of s.children) this.add(c.clone()); return this; } clone() { const o = new this.constructor(this.geometry, this.material, this.count); return o.copy(this); } addEventListener() {} removeEventListener() {} dispatchEvent() {}
  }
  class Camera extends Obj { constructor() { super(); this.isCamera = true; this.fov = 75; this.aspect = 16 / 9; this.projectionMatrix = new Matrix4(); this.matrixWorldInverse = new Matrix4(); } updateProjectionMatrix() {} }
  class Mesh extends Obj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g || dummy(); this.material = m || dummy(); } }
  class Bone extends Obj { constructor() { super(); this.isBone = true; } }
  class Skeleton { constructor(b, inv) { this.bones = b || []; this.boneInverses = inv || []; this.boneMatrices = new Float32Array(this.bones.length * 16); } update() {} calculateInverses() {} pose() {} dispose() {} }
  class SkinnedMesh extends Mesh { constructor(g, m) { super(g, m); this.isSkinnedMesh = true; } bind(s) { this.skeleton = s; } normalizeSkinWeights() {} }
  class InstancedMesh extends Mesh { constructor(g, m, n) { super(g, m); this.count = n; this.instanceMatrix = { array: new Float32Array(n * 16), setUsage() {} }; } setColorAt() {} setMatrixAt(i, m) { for (let k = 0; k < 16; k++) this.instanceMatrix.array[i * 16 + k] = m.elements[k]; } getMatrixAt(i, m) { m.fromArray(this.instanceMatrix.array, i * 16); } dispose() {} }
  class CatmullRomCurve3 { // (the centripetal one)
    constructor(p, closed, type, ten) { this.points = p || []; this.closed = !!closed; this.type = type || 'centripetal'; this.tension = ten === undefined ? 0.5 : ten; }
    getPoint(t, o) { const P = this.points, n = P.length, u = (n - (this.closed ? 0 : 1)) * t; let i = Math.floor(u), w = u - i; if (this.closed) i += i > 0 ? 0 : (Math.floor(Math.abs(i) / n) + 1) * n; else if (w === 0 && i === n - 1) { i = n - 2; w = 1; }
      const p1 = P[i % n], p2 = P[(i + 1) % n], p0 = this.closed || i > 0 ? P[(i - 1 + n) % n] : new V3().subVectors(P[0], P[1]).add(P[0]), p3 = this.closed || i + 2 < n ? P[(i + 2) % n] : new V3().subVectors(P[n - 1], P[n - 2]).add(P[n - 1]);
      const f = (a, b, c, d, d0, d1, d2) => { let t1 = (b - a) / d0 - (c - a) / (d0 + d1) + (c - b) / d1, t2 = (c - b) / d1 - (d - b) / (d1 + d2) + (d - c) / d2; if (this.type === 'catmullrom') { t1 = this.tension * (c - a); t2 = this.tension * (d - b); } else { t1 *= d1; t2 *= d1; } return b + t1 * w + (-3 * b + 3 * c - 2 * t1 - t2) * w * w + (2 * b - 2 * c + t1 + t2) * w * w * w; };
      const pw = this.type === 'chordal' ? 0.5 : 0.25; let a = p0.distanceToSquared(p1) ** pw, b = p1.distanceToSquared(p2) ** pw, c = p2.distanceToSquared(p3) ** pw; if (b < 1e-4) b = 1; if (a < 1e-4) a = b; if (c < 1e-4) c = b;
      return (o || new V3()).set(f(p0.x, p1.x, p2.x, p3.x, a, b, c), f(p0.y, p1.y, p2.y, p3.y, a, b, c), f(p0.z, p1.z, p2.z, p3.z, a, b, c)); }
    getPointAt(t, o) { return this.getPoint(t, o); } getTangent(t, o) { const a = this.getPoint(Math.max(0, t - 1e-4)), b = this.getPoint(Math.min(1, t + 1e-4)); return (o || new V3()).copy(b).sub(a).normalize(); } getTangentAt(t, o) { return this.getTangent(t, o); }
    // (the frames along it, each turned from the one before by as much as the way bends)
    computeFrenetFrames(n) { const T = [], N = [], B = []; for (let i = 0; i <= n; i++) T.push(this.getTangent(i / n)); const t = T[0], x = Math.abs(t.x), y = Math.abs(t.y), z = Math.abs(t.z), a = x <= y && x <= z ? new V3(1, 0, 0) : y <= z ? new V3(0, 1, 0) : new V3(0, 0, 1), v = new V3().crossVectors(t, a).normalize(); N.push(new V3().crossVectors(t, v)); B.push(new V3().crossVectors(t, N[0]));
      for (let i = 1; i <= n; i++) { const q = N[i - 1].clone(); q.addScaledVector(T[i], -q.dot(T[i])).normalize(); N.push(q); B.push(new V3().crossVectors(T[i], q)); } return { tangents: T, normals: N, binormals: B }; }
    getPoints(n) { const r = []; for (let i = 0; i <= n; i++) r.push(this.getPoint(i / n)); return r; } getSpacedPoints(n) { return this.getPoints(n); } getLength() { let l = 0; const p = this.getPoints(50); for (let i = 1; i < p.length; i++) l += p[i].distanceTo(p[i - 1]); return l; }
  }
  return { Quaternion, Euler, Matrix4, Object3D: Obj, Group: class Group extends Obj {}, Scene: class Scene extends Obj {}, PerspectiveCamera: Camera, OrthographicCamera: Camera, Camera, Mesh, Bone, Skeleton, SkinnedMesh, InstancedMesh, CatmullRomCurve3, Points: Mesh, LineSegments: Mesh, Line: Mesh, Sprite: class Sprite extends Mesh { constructor(m) { super(undefined, m); this.center = { x: 0.5, y: 0.5, set(x, y) { this.x = x; this.y = y; return this; } }; } } };
};
