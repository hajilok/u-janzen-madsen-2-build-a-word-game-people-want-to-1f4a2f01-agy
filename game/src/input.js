// Keyboard and canvas pointer bindings for the DOVETAIL workshop (keeps A–Z unobstructed).

import { BOARD_H, BOARD_W } from './boardLayout.js';

/** Bind window keyboard and canvas pointer handlers; returns an unbind() cleanup function. */
export function bindWorkshopControls({ canvas, getState, handlers }) {
  const onKeyDown = (event) => {
    handleKeyboardInput(event, getState(), handlers);
  };

  const onClick = (event) => {
    if (!canvas) return;
    const { x, y } = toCanvasCoordinates(canvas, event.clientX, event.clientY);
    handlers.onCanvasClick?.(x, y);
  };

  const onMouseMove = (event) => {
    if (!canvas) return;
    const { x, y } = toCanvasCoordinates(canvas, event.clientX, event.clientY);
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

/** Route keyboard events based on active modal state while keeping A–Z unobstructed in play. */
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

  if (state.modal === 'recap') {
    if (key === 'Enter') {
      event.preventDefault();
      handlers.onNextBlueprint?.();
      return true;
    }
    return false;
  }

  if (state.modal === null) {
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
  }

  return false;
}

/** Convert client pointer coordinates into logical 900×516 board canvas coordinates. */
export function toCanvasCoordinates(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    return { x: -1, y: -1 };
  }
  return {
    x: ((clientX - rect.left) / rect.width) * BOARD_W,
    y: ((clientY - rect.top) / rect.height) * BOARD_H,
  };
}
