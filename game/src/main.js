// DOVETAIL entrypoint — orchestrates 12 single-responsibility modules in Criterion #5 order:
// joinery -> caliper -> lexicon -> blueprints -> state -> boardLayout -> woodcraft -> boardRenderer -> hud -> input -> sound.

import { evaluateDraftFeedback } from './joinery.js';
import { measureSeamCraftability } from './caliper.js';
import { loadWorkshopLexicon } from './lexicon.js';
import { computeBlueprintHint, createSeededBlueprint, getCuratedBlueprints } from './blueprints.js';
import {
  backspaceDraft,
  clearDraft,
  commitWordMove,
  createWorkshopState,
  cycleSeamLength,
  handleTypedLetter,
  loadBestScores,
  selectSeamLength,
  toggleBrassShim,
  toggleRackTileInDraft,
  undoLastJoint,
} from './state.js';
import { BOARD_W, getJointSparkOrigin, hitTestBoardSeam } from './boardLayout.js';
import { createBoardRenderer, renderJoineryBoard, spawnSeamSparks } from './boardRenderer.js';
import { createWorkshopHud, renderWorkshopHud } from './hud.js';
import { bindWorkshopControls } from './input.js';
import {
  createWorkshopAudio,
  playInvalidKnock,
  playKeystoneLock,
  playSeamSnap,
  playSeamToggle,
  playTileTap,
  playUndoSlide,
} from './sound.js';

/** Boot DOVETAIL offline workshop: decode binary lexicon, mount canvas & HUD, bind controls. */
export async function startDovetailWorkshop() {
  const lexicon = await loadWorkshopLexicon('./assets/lexicon.bin');
  const blueprints = getCuratedBlueprints();
  const canvas = document.getElementById('joinery-canvas');
  const renderer = createBoardRenderer(canvas);
  const audio = createWorkshopAudio();

  const session = {
    lexicon,
    blueprints,
    renderer,
    audio,
    blueprintIndex: 0,
    seedCounter: 104,
    state: createWorkshopState(blueprints[0], lexicon),
    hud: null,
  };
  session.state.modal = 'rules';

  const syncUI = () => syncWorkshopView(session);
  const handlers = createWorkshopHandlers(session, syncUI);
  session.hud = createWorkshopHud(handlers);
  bindWorkshopControls({ canvas, getState: () => session.state, handlers });
  syncUI();

  window.__DOVETAIL_READY__ = {
    lexiconWords: lexicon.stats.totalWords,
    boardWidth: BOARD_W,
    evaluateDraft: () => evaluateDraftFeedback(session.state, lexicon),
    measureCaliper: () => measureSeamCraftability(session.state, lexicon),
  };

  runWorkshopLoop(session);
}

/** Sync DOM HUD panels and canvas board after any state transition. */
export function syncWorkshopView(session) {
  renderWorkshopHud(
    session.hud,
    session.state,
    session.lexicon,
    loadBestScores(),
    session.blueprints.length,
  );
  renderJoineryBoard(session.renderer, session.state, session.lexicon, performance.now());
}

/** Commit the active drafted word, spawn seam sparks, and trigger matching wood/brass audio. */
export function commitAndAnimateMove(session, syncUI) {
  const { state, lexicon, renderer, audio } = session;
  const res = commitWordMove(state, lexicon, performance.now());
  if (!res.ok) {
    playInvalidKnock(audio);
    syncUI();
    return;
  }
  syncUI();
  if (renderer.lastLayout) {
    const pos = getJointSparkOrigin(renderer.lastLayout, state.chain.length - 1, res.entry.colOffset, res.entry.overlapLen);
    spawnSeamSparks(renderer, pos.x, pos.y, res.won ? 42 : 24, true);
  }
  if (res.won) playKeystoneLock(audio);
  else playSeamSnap(audio, res.entry.overlapLen, res.check.gildedCount + (res.check.usesShim ? 1 : 0));
}

/** Build the unified action handlers shared by keyboard, rack clicks, Brass Shim, and canvas pointers. */
export function createWorkshopHandlers(session, syncUI) {
  const loadBlueprint = (blueprint) => {
    const soundOn = session.state.soundEnabled;
    session.state = createWorkshopState(blueprint, session.lexicon);
    session.state.soundEnabled = soundOn;
    session.renderer.particles.length = 0;
    syncUI();
  };

  return {
    onTypeLetter: (ch) => {
      const res = handleTypedLetter(session.state, ch, session.lexicon);
      if (res.changed) {
        if (res.action === 'missing') playInvalidKnock(session.audio);
        else playTileTap(session.audio, Boolean(res.tile?.gilded || res.action === 'shim-stamp'));
        syncUI();
      }
    },
    onTileClick: (tileId) => {
      const res = toggleRackTileInDraft(session.state, tileId);
      if (res.changed) {
        playTileTap(session.audio, Boolean(res.tile?.gilded));
        syncUI();
      }
    },
    onToggleShim: () => {
      const res = toggleBrassShim(session.state);
      if (res.changed) {
        playTileTap(session.audio, true);
        syncUI();
      }
    },
    onSelectSeam: (seamLen) => {
      if (selectSeamLength(session.state, seamLen, session.lexicon)) {
        playSeamToggle(session.audio);
        syncUI();
      }
    },
    onCycleSeam: () => {
      if (cycleSeamLength(session.state, session.lexicon)) {
        playSeamToggle(session.audio);
        syncUI();
      }
    },
    onBackspace: () => {
      const res = backspaceDraft(session.state, session.lexicon);
      if (res.changed) {
        if (res.action === 'undo') playUndoSlide(session.audio);
        else playTileTap(session.audio, false);
        syncUI();
      }
    },
    onClear: () => {
      clearDraft(session.state);
      playTileTap(session.audio, false);
      syncUI();
    },
    onUndo: () => {
      const res = undoLastJoint(session.state, session.lexicon);
      if (res.changed) {
        playUndoSlide(session.audio);
        syncUI();
      }
    },
    onCommit: () => commitAndAnimateMove(session, syncUI),
    onHint: () => {
      const hint = computeBlueprintHint(session.state, session.lexicon);
      if (!hint) {
        session.state.lastError = 'NO VALID ROUTE LEFT — PRESS UNDO OR RESET BLUEPRINT';
        playInvalidKnock(session.audio);
        syncUI();
        return;
      }
      clearDraft(session.state);
      selectSeamLength(session.state, hint.overlapLen, session.lexicon);
      for (const ch of hint.suffix) {
        const step = handleTypedLetter(session.state, ch, session.lexicon);
        if (step.action === 'missing' && !session.state.shimSpent) {
          toggleBrassShim(session.state);
        }
      }
      session.state.hintBanner = hint;
      playSeamToggle(session.audio);
      syncUI();
    },
    onSwitchBlueprint: (delta) => {
      const count = session.blueprints.length;
      session.blueprintIndex = (session.blueprintIndex + delta + count) % count;
      loadBlueprint(session.blueprints[session.blueprintIndex]);
      playSeamToggle(session.audio);
    },
    onReplay: () => {
      loadBlueprint(session.state.blueprint);
      playUndoSlide(session.audio);
    },
    onNewSeed: () => {
      session.seedCounter += 1;
      loadBlueprint(createSeededBlueprint(session.lexicon, session.seedCounter));
      playSeamToggle(session.audio);
    },
    onOpenRules: () => {
      session.state.modal = 'rules';
      syncUI();
    },
    onToggleRules: () => {
      session.state.modal = session.state.modal === 'rules' ? null : 'rules';
      syncUI();
    },
    onCloseModal: () => {
      session.state.modal = null;
      syncUI();
    },
    onEscape: () => {
      if (session.state.modal) session.state.modal = null;
      else clearDraft(session.state);
      syncUI();
    },
    onToggleSound: () => {
      session.state.soundEnabled = !session.state.soundEnabled;
      session.audio.setEnabled(session.state.soundEnabled);
      if (session.state.soundEnabled) playSeamToggle(session.audio);
      syncUI();
    },
    onNextBlueprint: () => {
      session.blueprintIndex = (session.blueprintIndex + 1) % session.blueprints.length;
      loadBlueprint(session.blueprints[session.blueprintIndex]);
      playSeamToggle(session.audio);
    },
    onCanvasClick: (x, y) => {
      if (session.state.modal || session.state.status !== 'playing') return;
      const seamLen = hitTestBoardSeam(session.renderer.seamHitBoxes, x, y);
      if (seamLen !== null && selectSeamLength(session.state, seamLen, session.lexicon)) {
        playSeamToggle(session.audio);
        syncUI();
      }
    },
    onCanvasHover: (x, y) => {
      if (session.state.modal || session.state.status !== 'playing') return;
      const seamLen = x >= 0 ? hitTestBoardSeam(session.renderer.seamHitBoxes, x, y) : null;
      if (seamLen !== session.renderer.hoveredSeamLen) {
        session.renderer.hoveredSeamLen = seamLen;
        session.renderer.canvas.style.cursor = seamLen !== null ? 'pointer' : 'default';
      }
    },
  };
}

/** Drive smooth 60 FPS board animations, cursor blink, and sawdust/brass spark particles. */
export function runWorkshopLoop(session) {
  const tick = (now) => {
    renderJoineryBoard(session.renderer, session.state, session.lexicon, now);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

startDovetailWorkshop().catch((err) => {
  console.error('DOVETAIL boot failed:', err);
});
