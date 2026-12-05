// Keyboard and canvas pointer bindings for the DOVETAIL workshop (supports ✦ Brass Shim [1],
// Seam Caliper [2–4 / Tab], full unobstructed A–Z typing, and Live Victory Showcase keys).

import { BOARD_H, BOARD_W, VICTORY_BOARD_H, VICTORY_BOARD_W } from './boardLayout.js';

/** Bind window keyboard and canvas pointer handlers; returns an unbind() cleanup function. */
export function bindWorkshopControls({ canvas, getState, handlers }) {
  const onKeyDown = (event) => {
    handleKeyboardInput(event, getState(), handlers);
  };

  const onClick = (event) => {
    if (!canvas) return;
    const { x, y } = toCanvasCoordinates(canvas, event.clientX, event.clientY, getState());
    handlers.onCanvasClick?.(x, y);
  };

  const onMouseMove = (event) => {
    if (!canvas) return;
    const { x, y } = toCanvasCoordinates(canvas, event.clientX, event.clientY, getState());
    handlers.onCanvasHover?.(x, y);
  };

  const onMouseLeave = () => {
    handlers.onCanvasHover?.(-1, -1);
  };

  window.addEventListener('keydown', onKeyDown);
  if (canvas) {
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseleave', onMouseLeave);
  }

  return function unbind() {
    window.removeEventListener('keydown', onKeyDown);
    if (canvas) {
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mouseleave', onMouseLeave);
    }
  };
}

/** Route keyboard events cleanly while keeping A–Z completely unobstructed during play. */
export function handleKeyboardInput(event, state, handlers) {
  if (!event || !state || !handlers) return false;
  const key = event.key || '';
  const lower = key.toLowerCase();

  if ((event.ctrlKey || event.metaKey) && !event.altKey && lower === 'z') {
    event.preventDefault();
    handlers.onUndo?.();
    return true;
  }

  if (event.metaKey || event.altKey || event.ctrlKey) {
    return false;
  }

  if (key === '?' || (event.shiftKey && key === '/')) {
    event.preventDefault();
    handlers.onToggleRules?.();
    return true;
  }

  if (key === 'Escape') {
    event.preventDefault();
    handlers.onEscape?.();
    return true;
  }

  if (state.modal === 'rules') {
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      handlers.onCloseModal?.();
      return true;
    }
    return false;
  }

  if (state.status !== 'playing') {
    if (key === 'Enter') {
      event.preventDefault();
      handlers.onNextBlueprint?.();
      return true;
    }
    if (key === 'Backspace') {
      event.preventDefault();
      handlers.onUndo?.();
      return true;
    }
    return false;
  }

  if (key === 'Tab') {
    event.preventDefault();
    handlers.onCycleSeam?.();
    return true;
  }
  if (key === 'Enter') {
    event.preventDefault();
    handlers.onCommit?.();
    return true;
  }
  if (key === 'Backspace') {
    event.preventDefault();
    handlers.onBackspace?.();
    return true;
  }
  if (key === ' ') {
    event.preventDefault();
    handlers.onHint?.();
    return true;
  }
  if (key === '1' || key === '*') {
    event.preventDefault();
    handlers.onToggleShim?.();
    return true;
  }
  if (key === '2' || key === '3' || key === '4') {
    event.preventDefault();
    handlers.onSelectSeam?.(Number(key));
    return true;
  }
  if (/^[a-zA-Z]$/.test(key)) {
    event.preventDefault();
    handlers.onTypeLetter?.(key);
    return true;
  }

  return false;
}

/** Convert client pointer coordinates into logical board canvas coordinates. */
export function toCanvasCoordinates(canvas, clientX, clientY, state) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    return { x: -1, y: -1 };
  }
  const endMode = state && state.status !== 'playing';
  const logicalW = endMode ? VICTORY_BOARD_W : BOARD_W;
  const logicalH = endMode ? VICTORY_BOARD_H : BOARD_H;
  return {
    x: ((clientX - rect.left) / rect.width) * logicalW,
    y: ((clientY - rect.top) / rect.height) * logicalH,
  };
}
