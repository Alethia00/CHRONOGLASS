/**
 * Canonical EventBus events:
 * - 'weapon:fire'         { weaponId, ammo, maxAmmo, origin }
 * - 'weapon:swing'        { weaponId, hitCount }
 * - 'weapon:throw'        { weaponId }
 * - 'weapon:catch'        { weaponId, ammo }
 * - 'weapon:empty'        { weaponId }
 * - 'weapon:changed'      { weaponId, ammo, maxAmmo }
 * - 'bullet:deflect'      { count, origin }
 * - 'bullet:impact'       { position, normal, isDeflected }
 * - 'railgun:beam'        { start, end, color }
 * - 'shatter:spawn'       { position, direction, count, color, speed, scale }
 * - 'enemy:hit'           { archetypeId, position, stunned }
 * - 'enemy:shattered'     { archetypeId, position, direction }
 * - 'enemy:telegraph'     { archetypeId, position }
 * - 'shield:shattered'    { position, direction }
 * - 'player:dash'         { dirX, dirZ }
 * - 'player:slide'        {}
 * - 'player:jump'         {}
 * - 'player:wallrun_start'{ side, normal }
 * - 'player:wallrun_end'  {}
 * - 'player:grapple'      { targetType, position }
 * - 'player:slam_start'   {}
 * - 'player:slam_land'    { position, radius }
 * - 'player:died'         { sourcePos }
 * - 'grenade:detonate'    { position, shardCount }
 * - 'boss:spawn'          { bossId, name, subtitle, maxHp, phases }
 * - 'boss:hit'            { bossId, hp, maxHp, phase }
 * - 'boss:phase_break'    { bossId, phase, maxPhases, position }
 * - 'boss:defeated'       { bossId, position }
 * - 'style:bonus'         { label, points, rank, score }
 * - 'style:rank_changed'  { rank, rankIndex, previousIndex }
 * - 'modifiers:changed'   { katanaOnly, realtimeHardcore, glassCannon }
 * - 'level:loaded'        { mode, index, code, title, subtitle, wave }
 * - 'level:clear'         { index, title, timeReal, kills }
 * - 'roguelite:wave_clear'{ wave, cards }
 * - 'roguelite:card_picked'{ cardId }
 * - 'replay:start'        { duration }
 * - 'replay:stop'         {}
 * - 'hitstop:trigger'     { duration }
 * - 'postfx:pulse'        { type, intensity } // type: 'deflect' | 'dash' | 'kill' | 'death'
 * - 'settings:changed'    { ...settings }
 * - 'ui:action'           { action, payload }
 */
export class EventBus {
  constructor() {
    this._listeners = new Map();
  }

  on(event, fn) {
    let list = this._listeners.get(event);
    if (!list) {
      list = [];
      this._listeners.set(event, list);
    }
    list.push(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    const list = this._listeners.get(event);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx !== -1) {
      list[idx] = list[list.length - 1];
      list.pop();
    }
  }

  emit(event, payload) {
    const list = this._listeners.get(event);
    if (!list || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      list[i](payload);
    }
  }

  clear() {
    this._listeners.clear();
  }
}

export const bus = new EventBus();
