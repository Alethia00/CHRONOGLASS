/**
 * Static AABB world collision, capsule movement with stair step-up,
 * slab raycasts, segment-vs-sphere/capsule sweeps, and particle bounce.
 * Zero per-call heap allocations in hot paths.
 */
export class Physics {
  constructor() {
    this.colliders = [];
    this._moveResult = {
      grounded: false,
      hitWall: false,
      wallNormalX: 0,
      wallNormalZ: 0,
      ceilingHit: false,
    };
    this._rayHit = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };
    this._losDir = { x: 0, y: 0, z: 0 };
    this._losHit = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };
  }

  clear() {
    this.colliders.length = 0;
  }

  addBox(cx, cy, cz, sx, sy, sz, tag = 'wall') {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const box = {
      minX: cx - hx,
      maxX: cx + hx,
      minY: cy - hy,
      maxY: cy + hy,
      minZ: cz - hz,
      maxZ: cz + hz,
      tag,
    };
    this.colliders.push(box);
    return box;
  }

  _resolveHorizontal(pos, radius, height, outResult) {
    const eps = 0.001;
    const footY = pos.y + eps;
    const headY = pos.y + height - eps;
    let hit = false;

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.colliders.length; i++) {
        const b = this.colliders[i];
        if (headY <= b.minY || footY >= b.maxY) continue;

        const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          hit = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const nz = dz / dist;
            const push = radius - dist;
            pos.x += nx * push;
            pos.z += nz * push;
            outResult.wallNormalX = nx;
            outResult.wallNormalZ = nz;
          } else {
            // Center inside AABB: push along shallowest axis
            const penLeft = pos.x - b.minX;
            const penRight = b.maxX - pos.x;
            const penBack = pos.z - b.minZ;
            const penFront = b.maxZ - pos.z;
            const minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) {
              pos.x = b.minX - radius;
              outResult.wallNormalX = -1;
              outResult.wallNormalZ = 0;
            } else if (minPen === penRight) {
              pos.x = b.maxX + radius;
              outResult.wallNormalX = 1;
              outResult.wallNormalZ = 0;
            } else if (minPen === penBack) {
              pos.z = b.minZ - radius;
              outResult.wallNormalX = 0;
              outResult.wallNormalZ = -1;
            } else {
              pos.z = b.maxZ + radius;
              outResult.wallNormalX = 0;
              outResult.wallNormalZ = 1;
            }
          }
        }
      }
    }
    return hit;
  }

  _hasSpaceAt(x, y, z, radius, height) {
    const eps = 0.002;
    const footY = y + eps;
    const headY = y + height - eps;
    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      if (headY <= b.minY || footY >= b.maxY) continue;
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < (radius - eps) * (radius - eps)) {
        return false;
      }
    }
    return true;
  }

  moveCapsule(pos, vel, radius, height, dt, stepHeight = 0.48) {
    const res = this._moveResult;
    res.grounded = false;
    res.hitWall = false;
    res.wallNormalX = 0;
    res.wallNormalZ = 0;
    res.ceilingHit = false;

    const prevX = pos.x;
    const prevY = pos.y;
    const prevZ = pos.z;

    // 1. Horizontal step
    pos.x += vel.x * dt;
    pos.z += vel.z * dt;
    const hitHoriz = this._resolveHorizontal(pos, radius, height, res);

    // 2. Stair / low-ledge step-up if blocked horizontally while near ground
    if (hitHoriz && stepHeight > 0 && vel.y <= 2.0) {
      const targetX = prevX + vel.x * dt;
      const targetZ = prevZ + vel.z * dt;
      let highestTop = -Infinity;
      for (let i = 0; i < this.colliders.length; i++) {
        const b = this.colliders[i];
        if (b.maxY <= prevY + 0.01 || b.maxY > prevY + stepHeight) continue;
        const cx = Math.max(b.minX, Math.min(targetX, b.maxX));
        const cz = Math.max(b.minZ, Math.min(targetZ, b.maxZ));
        const dx = targetX - cx;
        const dz = targetZ - cz;
        if (dx * dx + dz * dz < radius * radius && b.maxY > highestTop) {
          highestTop = b.maxY;
        }
      }
      if (highestTop > prevY && this._hasSpaceAt(targetX, highestTop, targetZ, radius, height)) {
        pos.x = targetX;
        pos.y = highestTop;
        pos.z = targetZ;
        res.hitWall = false;
        res.grounded = true;
      } else {
        res.hitWall = true;
      }
    }

    // 3. Vertical step
    pos.y += vel.y * dt;

    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      if (dx * dx + dz * dz >= (radius - 0.002) * (radius - 0.002)) continue;

      if (vel.y <= 0 && prevY >= b.maxY - 0.08 && pos.y <= b.maxY) {
        pos.y = b.maxY;
        vel.y = 0;
        res.grounded = true;
      } else if (vel.y > 0 && prevY + height <= b.minY + 0.08 && pos.y + height >= b.minY) {
        pos.y = b.minY - height;
        vel.y = 0;
        res.ceilingHit = true;
      }
    }

    // Floor safety clamp
    if (pos.y < 0) {
      pos.y = 0;
      if (vel.y < 0) vel.y = 0;
      res.grounded = true;
    }

    return res;
  }

  raycastWorld(origin, dir, maxDist, outHit = null) {
    const result = outHit || this._rayHit;
    result.hit = false;
    result.distance = maxDist;
    result.collider = null;

    let dx = dir.x;
    let dy = dir.y;
    let dz = dir.z;
    const lenSq = dx * dx + dy * dy + dz * dz;
    if (lenSq < 1e-10) return result;
    if (Math.abs(lenSq - 1) > 1e-4) {
      const inv = 1 / Math.sqrt(lenSq);
      dx *= inv;
      dy *= inv;
      dz *= inv;
    }

    let bestT = maxDist;
    let bestNx = 0;
    let bestNy = 0;
    let bestNz = 0;
    let bestCollider = null;

    const invDx = Math.abs(dx) > 1e-8 ? 1 / dx : (dx >= 0 ? 1e8 : -1e8);
    const invDy = Math.abs(dy) > 1e-8 ? 1 / dy : (dy >= 0 ? 1e8 : -1e8);
    const invDz = Math.abs(dz) > 1e-8 ? 1 / dz : (dz >= 0 ? 1e8 : -1e8);

    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];

      let tx1 = (b.minX - origin.x) * invDx;
      let tx2 = (b.maxX - origin.x) * invDx;
      let tmin = Math.min(tx1, tx2);
      let tmax = Math.max(tx1, tx2);
      let nx = tx1 < tx2 ? -1 : 1;
      let ny = 0;
      let nz = 0;

      let ty1 = (b.minY - origin.y) * invDy;
      let ty2 = (b.maxY - origin.y) * invDy;
      const tyMin = Math.min(ty1, ty2);
      const tyMax = Math.max(ty1, ty2);
      if (tyMin > tmin) {
        tmin = tyMin;
        nx = 0;
        ny = ty1 < ty2 ? -1 : 1;
        nz = 0;
      }
      tmax = Math.min(tmax, tyMax);

      let tz1 = (b.minZ - origin.z) * invDz;
      let tz2 = (b.maxZ - origin.z) * invDz;
      const tzMin = Math.min(tz1, tz2);
      const tzMax = Math.max(tz1, tz2);
      if (tzMin > tmin) {
        tmin = tzMin;
        nx = 0;
        ny = 0;
        nz = tz1 < tz2 ? -1 : 1;
      }
      tmax = Math.min(tmax, tzMax);

      if (tmax >= Math.max(0, tmin) && tmin >= 0 && tmin < bestT) {
        bestT = tmin;
        bestNx = nx;
        bestNy = ny;
        bestNz = nz;
        bestCollider = b;
      }
    }

    if (bestCollider) {
      result.hit = true;
      result.distance = bestT;
      result.point.x = origin.x + dx * bestT;
      result.point.y = origin.y + dy * bestT;
      result.point.z = origin.z + dz * bestT;
      result.normal.x = bestNx;
      result.normal.y = bestNy;
      result.normal.z = bestNz;
      result.collider = bestCollider;
    }

    return result;
  }

  hasLineOfSight(posA, posB) {
    const dx = posB.x - posA.x;
    const dy = posB.y - posA.y;
    const dz = posB.z - posA.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 1e-4) return true;
    const inv = 1 / dist;
    this._losDir.x = dx * inv;
    this._losDir.y = dy * inv;
    this._losDir.z = dz * inv;
    const hit = this.raycastWorld(posA, this._losDir, dist - 0.05, this._losHit);
    return !hit.hit;
  }

  sweepSegmentVsSphere(p0, p1, center, radius, outPoint = null) {
    const vx = p1.x - p0.x;
    const vy = p1.y - p0.y;
    const vz = p1.z - p0.z;
    const wx = center.x - p0.x;
    const wy = center.y - p0.y;
    const wz = center.z - p0.z;
    const vLenSq = vx * vx + vy * vy + vz * vz;
    let t = 0;
    if (vLenSq > 1e-8) {
      t = Math.max(0, Math.min(1, (wx * vx + wy * vy + wz * vz) / vLenSq));
    }
    const cx = p0.x + vx * t;
    const cy = p0.y + vy * t;
    const cz = p0.z + vz * t;
    const dx = cx - center.x;
    const dy = cy - center.y;
    const dz = cz - center.z;
    if (dx * dx + dy * dy + dz * dz <= radius * radius) {
      if (outPoint) {
        outPoint.x = cx;
        outPoint.y = cy;
        outPoint.z = cz;
      }
      return true;
    }
    return false;
  }

  sweepSegmentVsCapsule(p0, p1, basePos, height, radius, outPoint = null) {
    const ax = basePos.x;
    const ay = basePos.y + radius;
    const az = basePos.z;
    const bx = basePos.x;
    const by = basePos.y + Math.max(radius, height - radius);
    const bz = basePos.z;

    // Closest distance between segment [p0, p1] and vertical segment [A, B]
    const ux = p1.x - p0.x;
    const uy = p1.y - p0.y;
    const uz = p1.z - p0.z;
    const vy = by - ay; // vx = 0, vz = 0
    const wx = p0.x - ax;
    const wy = p0.y - ay;
    const wz = p0.z - az;

    const a = ux * ux + uy * uy + uz * uz;
    const b = uy * vy;
    const c = vy * vy;
    const d = ux * wx + uy * wy + uz * wz;
    const e = wy * vy;
    const D = a * c - b * b;

    let sc, sN, sD = D;
    let tc, tN, tD = D;

    if (D < 1e-7) {
      sN = 0;
      sD = 1;
      tN = e;
      tD = c;
    } else {
      sN = b * e - c * d;
      tN = a * e - b * d;
      if (sN < 0) {
        sN = 0;
        tN = e;
        tD = c;
      } else if (sN > sD) {
        sN = sD;
        tN = e + b;
        tD = c;
      }
    }

    if (tN < 0) {
      tN = 0;
      if (-d < 0) sN = 0;
      else if (-d > a) sN = sD;
      else {
        sN = -d;
        sD = a;
      }
    } else if (tN > tD) {
      tN = tD;
      if ((-d + b) < 0) sN = 0;
      else if ((-d + b) > a) sN = sD;
      else {
        sN = -d + b;
        sD = a;
      }
    }

    sc = Math.abs(sN) < 1e-7 ? 0 : sN / sD;
    tc = Math.abs(tN) < 1e-7 ? 0 : tN / tD;

    const px = p0.x + sc * ux;
    const py = p0.y + sc * uy;
    const pz = p0.z + sc * uz;
    const qy = ay + tc * vy;

    const dx = px - ax;
    const dy = py - qy;
    const dz = pz - az;
    if (dx * dx + dy * dy + dz * dz <= radius * radius) {
      if (outPoint) {
        outPoint.x = px;
        outPoint.y = py;
        outPoint.z = pz;
      }
      return true;
    }
    return false;
  }

  bounceParticle(pos, vel, radius, dt, gravity = 24.0, restitution = 0.42, floorFriction = 0.80) {
    vel.y -= gravity * dt;
    pos.x += vel.x * dt;
    pos.y += vel.y * dt;
    pos.z += vel.z * dt;

    let bounced = false;
    if (pos.y < radius) {
      pos.y = radius;
      if (vel.y < -0.5) {
        vel.y = -vel.y * restitution;
        bounced = true;
      } else {
        vel.y = 0;
      }
      vel.x *= floorFriction;
      vel.z *= floorFriction;
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      if (
        pos.x + radius < b.minX || pos.x - radius > b.maxX ||
        pos.y + radius < b.minY || pos.y - radius > b.maxY ||
        pos.z + radius < b.minZ || pos.z - radius > b.maxZ
      ) {
        continue;
      }

      const penLeft = (pos.x + radius) - b.minX;
      const penRight = b.maxX - (pos.x - radius);
      const penBot = (pos.y + radius) - b.minY;
      const penTop = b.maxY - (pos.y - radius);
      const penBack = (pos.z + radius) - b.minZ;
      const penFront = b.maxZ - (pos.z - radius);

      const minPen = Math.min(penLeft, penRight, penBot, penTop, penBack, penFront);
      bounced = true;

      if (minPen === penTop) {
        pos.y = b.maxY + radius;
        if (vel.y < 0) vel.y = Math.abs(vel.y) < 0.5 ? 0 : -vel.y * restitution;
        vel.x *= floorFriction;
        vel.z *= floorFriction;
      } else if (minPen === penBot) {
        pos.y = b.minY - radius;
        if (vel.y > 0) vel.y = -vel.y * restitution;
      } else if (minPen === penLeft) {
        pos.x = b.minX - radius;
        if (vel.x > 0) vel.x = -vel.x * restitution;
      } else if (minPen === penRight) {
        pos.x = b.maxX + radius;
        if (vel.x < 0) vel.x = -vel.x * restitution;
      } else if (minPen === penBack) {
        pos.z = b.minZ - radius;
        if (vel.z > 0) vel.z = -vel.z * restitution;
      } else {
        pos.z = b.maxZ + radius;
        if (vel.z < 0) vel.z = -vel.z * restitution;
      }
    }

    return bounced;
  }
}
