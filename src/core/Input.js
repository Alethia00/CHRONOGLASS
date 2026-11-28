export class Input {
  constructor(domElement) {
    this.domElement = domElement;
    this.sensitivity = 1.0;

    this.keys = new Set();
    this.moveX = 0;
    this.moveZ = 0;

    this.jumpPressed = false;
    this.jumpHeld = false;
    this.dashPressed = false;
    this.slidePressed = false;
    this.slideHeld = false;
    this.grapplePressed = false;

    this.firePressed = false;
    this.fireHeld = false;
    this.throwCatchPressed = false;
    this.restartPressed = false;
    this.pausePressed = false;
    this.confirmPressed = false;
    this.digitPressed = 0; // 1, 2, 3 or 0

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    this.isLocked = false;
    this.justUnlocked = false;
    this._wasLocked = false;
    this.gameplayActive = false;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);
    this._onPointerLockChange = this._handlePointerLockChange.bind(this);
    this._onContextMenu = (e) => e.preventDefault();
    this._onBlur = () => this.resetAll();

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    domElement.addEventListener('contextmenu', this._onContextMenu);
  }

  setSensitivity(sens) {
    this.sensitivity = Math.max(0.1, Math.min(4.0, Number(sens) || 1.0));
  }

  requestLock() {
    if (document.pointerLockElement === this.domElement) return;
    try {
      const res = this.domElement.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Headless or browser restriction; gracefully ignore
    }
  }

  setGameplayActive(active) {
    this.gameplayActive = Boolean(active);
    if (!this.gameplayActive) {
      this.justUnlocked = false;
    }
  }

  exitLock() {
    this._wasLocked = false;
    this.isLocked = false;
    this.justUnlocked = false;
    this.fireHeld = false;
    this.jumpHeld = false;
    this.slideHeld = false;
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  _handlePointerLockChange() {
    const locked = document.pointerLockElement === this.domElement;
    if (this.gameplayActive && this._wasLocked && !locked) {
      this.justUnlocked = true;
    } else if (!this.gameplayActive) {
      this.justUnlocked = false;
    }
    this._wasLocked = locked;
    this.isLocked = locked;
    if (!locked) {
      this.fireHeld = false;
      this.jumpHeld = false;
      this.slideHeld = false;
    }
  }

  _handleKeyDown(e) {
    const code = e.code;
    const isRepeat = e.repeat;
    this.keys.add(code);

    if (code === 'Space') {
      if (!isRepeat) {
        this.jumpPressed = true;
        this.confirmPressed = true;
      }
      this.jumpHeld = true;
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (!isRepeat) this.dashPressed = true;
    } else if (code === 'KeyC' || code === 'ControlLeft') {
      if (!isRepeat) this.slidePressed = true;
      this.slideHeld = true;
    } else if (code === 'KeyF') {
      if (!isRepeat) this.throwCatchPressed = true;
    } else if (code === 'KeyE') {
      if (!isRepeat) this.grapplePressed = true;
    } else if (code === 'KeyR') {
      if (!isRepeat) this.restartPressed = true;
    } else if (code === 'KeyP' || code === 'Escape') {
      if (!isRepeat) this.pausePressed = true;
    } else if (code === 'Digit1' || code === 'Numpad1') {
      if (!isRepeat) this.digitPressed = 1;
    } else if (code === 'Digit2' || code === 'Numpad2') {
      if (!isRepeat) this.digitPressed = 2;
    } else if (code === 'Digit3' || code === 'Numpad3') {
      if (!isRepeat) this.digitPressed = 3;
    }

    this._recomputeAxes();
  }

  _handleKeyUp(e) {
    const code = e.code;
    this.keys.delete(code);

    if (code === 'Space') {
      this.jumpHeld = false;
    } else if (code === 'KeyC' || code === 'ControlLeft') {
      this.slideHeld = false;
    }
    this._recomputeAxes();
  }

  _recomputeAxes() {
    const right = (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ? 1 : 0;
    const left = (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ? 1 : 0;
    const fwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ? 1 : 0;
    const back = (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ? 1 : 0;
    this.moveX = right - left;
    this.moveZ = fwd - back;
  }

  _handleMouseMove(e) {
    if (!this.isLocked) return;
    // Clamp extreme pointer spikes on lock transitions
    const dx = Math.max(-220, Math.min(220, e.movementX || 0));
    const dy = Math.max(-220, Math.min(220, e.movementY || 0));
    this.lookDeltaX += dx * 0.0022 * this.sensitivity;
    this.lookDeltaY += dy * 0.0022 * this.sensitivity;
  }

  _handleMouseDown(e) {
    if (!this.isLocked) return;
    if (e.button === 0) {
      this.firePressed = true;
      this.fireHeld = true;
    } else if (e.button === 2) {
      this.throwCatchPressed = true;
    }
  }

  _handleMouseUp(e) {
    if (e.button === 0) {
      this.fireHeld = false;
    }
  }

  endFrame() {
    this.jumpPressed = false;
    this.dashPressed = false;
    this.slidePressed = false;
    this.grapplePressed = false;
    this.firePressed = false;
    this.throwCatchPressed = false;
    this.restartPressed = false;
    this.pausePressed = false;
    this.confirmPressed = false;
    this.digitPressed = 0;
    this.justUnlocked = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
  }

  resetAll() {
    this.keys.clear();
    this.moveX = 0;
    this.moveZ = 0;
    this.jumpHeld = false;
    this.slideHeld = false;
    this.fireHeld = false;
    this.endFrame();
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    this.domElement.removeEventListener('contextmenu', this._onContextMenu);
  }
}
