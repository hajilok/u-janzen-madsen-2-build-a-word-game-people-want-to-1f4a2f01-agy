// Workshop DOM HUD renderer: top header bar, live feedback strip, carved tile rack,
// integrated rules/controls side rail, illustrated How-to-Play overlay, and Round-End Ledger.

import { evaluateDraftFeedback, findValidSeams, MAX_JOINTS } from './joinery.js';
import { computeEndBreakdown } from './state.js';

/** Bind persistent HUD containers and delegate interactive button/tile clicks cleanly. */
export function createWorkshopHud(handlers) {
  const els = {
    topBar: document.getElementById('top-bar'),
    feedback: document.getElementById('feedback-strip'),
    rack: document.getElementById('tile-rack'),
    guide: document.getElementById('guide-rail'),
    modal: document.getElementById('modal-layer'),
  };

  // Delegated click listener across the entire shell so re-renders stay crisp and leak-free.
  document.getElementById('app').addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    if (action === 'prev-bp') handlers.onSwitchBlueprint(-1);
    else if (action === 'next-bp') handlers.onSwitchBlueprint(1);
    else if (action === 'open-rules') handlers.onOpenRules();
    else if (action === 'close-modal') handlers.onCloseModal();
    else if (action === 'toggle-sound') handlers.onToggleSound();
    else if (action === 'select-seam') handlers.onSelectSeam(Number(target.dataset.seam));
    else if (action === 'tile-click') handlers.onTileClick(target.dataset.tileId);
    else if (action === 'commit') handlers.onCommit();
    else if (action === 'undo') handlers.onUndo();
    else if (action === 'clear') handlers.onClear();
    else if (action === 'hint') handlers.onHint();
    else if (action === 'replay') handlers.onReplay();
    else if (action === 'new-seed') handlers.onNewSeed();
  });

  return { els };
}

/** Update every HUD panel cleanly from the latest workshop state. */
export function renderWorkshopHud(hud, state, lexicon, bestScores, totalBlueprints) {
  renderTopBar(hud.els.topBar, state, bestScores, totalBlueprints);
  renderFeedbackPill(hud.els.feedback, state, lexicon);
  renderTileRack(hud.els.rack, state, lexicon);
  renderGuideRail(hud.els.guide, state);
  renderActiveModal(hud.els.modal, state);
}

/** Render the warm walnut-and-brass workshop header bar. */
export function renderTopBar(container, state, bestScores, totalBlueprints) {
  const bp = state.blueprint;
  const bpTag = bp.number > 0 ? `BLUEPRINT #${bp.number} / ${totalBlueprints}` : `SEED #${bp.seed}`;
  const best = bestScores[bp.id];
  const starsHtml = best ? `<span class="top-stars" title="Best grade">${'★'.repeat(best.stars)}</span>` : '';

  container.innerHTML = `
    <div class="brand-group">
      <span class="brand-emblem" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
          <rect x="2" y="2" width="22" height="22" rx="5" fill="#E6AE44" stroke="#8F5D12" stroke-width="1.6"/>
          <path d="M7 5H19L16.5 13L19 21H7L9.5 13L7 5Z" fill="#362216"/>
          <circle cx="13" cy="13" r="2.2" fill="#FCE09B"/>
        </svg>
      </span>
      <span class="brand-title">DOVETAIL</span>
      <span class="brand-sub">INTERLOCKING WORD JOINERY</span>
    </div>

    <div class="bp-nav">
      <button class="nav-arrow" data-action="prev-bp" aria-label="Previous blueprint" title="Previous blueprint">◀</button>
      <div class="bp-pill">
        <span class="bp-id">${bpTag}</span>
        <span class="bp-sep">·</span>
        <span class="bp-name">${bp.title.toUpperCase()}</span>
        ${starsHtml}
      </div>
      <button class="nav-arrow" data-action="next-bp" aria-label="Next blueprint" title="Next blueprint">▶</button>
    </div>

    <div class="top-metrics">
      <div class="metric-chip">
        <span class="metric-label">JOINTS</span>
        <span class="metric-val">${state.jointsUsed}/${MAX_JOINTS}</span>
      </div>
      <div class="metric-chip score-chip">
        <span class="metric-label">SCORE</span>
        <span class="metric-val">${state.score.toLocaleString('en-US')}</span>
      </div>
      <div class="metric-chip streak-chip">
        <span class="metric-label">MAX SEAM</span>
        <span class="metric-val">${state.bestSeam > 0 ? `×${state.bestSeam}` : '—'}</span>
      </div>
      <button class="top-btn" data-action="open-rules" title="How to Play (?)">? RULES</button>
      <button class="top-btn ${state.soundEnabled ? 'sound-on' : ''}" data-action="toggle-sound" title="Toggle workshop audio">
        ${state.soundEnabled ? 'SFX ON' : 'SFX OFF'}
      </button>
    </div>
  `;
}

/** Render the real-time diagnostic feedback strip and clickable seam selector tabs. */
export function renderFeedbackPill(container, state, lexicon) {
  const fb = evaluateDraftFeedback(state, lexicon);
  const topWord = state.chain[state.chain.length - 1].word;
  const seams = state.status === 'playing' ? findValidSeams(topWord, lexicon) : [];

  const seamButtons = seams
    .map((s) => {
      const active = s.len === state.draft.seamLen ? 'active' : '';
      return `<button class="seam-tab ${active}" data-action="select-seam" data-seam="${s.len}" title="Overlap ${s.len} free letters (${s.text.toUpperCase()})">
        ${s.text.toUpperCase()} <strong>×${s.len}</strong>
      </button>`;
    })
    .join('');

  const bannerText = state.hintBanner ? `★ HINT: TRY "${state.hintBanner.word.toUpperCase()}" (${state.hintBanner.overlapLen}-TILE SEAM)` : fb.text;
  const pillClass = state.hintBanner ? 'hint' : fb.kind;

  container.innerHTML = `
    <div class="feedback-pill ${pillClass}">
      <span class="feedback-text">${bannerText}</span>
    </div>
    <div class="seam-selector" aria-label="Overlap seam length">
      <span class="seam-sel-label">SEAM:</span>
      ${seamButtons}
    </div>
  `;
}

/** Render the 16-tile carved walnut workbench rack and primary action controls. */
export function renderTileRack(container, state, lexicon) {
  const draftSet = new Set(state.draft.tileIds);
  const fb = evaluateDraftFeedback(state, lexicon);
  const canForge = Boolean(fb.preview && fb.preview.ok);
  const remaining = state.rack.filter((t) => !t.spent && !draftSet.has(t.id)).length;

  const tilesHtml = state.rack
    .map((tile) => {
      const inDraft = draftSet.has(tile.id);
      const cls = [
        'rack-tile',
        tile.gilded ? 'gilded' : '',
        tile.spent ? 'spent' : '',
        inDraft ? 'in-draft' : '',
      ].filter(Boolean).join(' ');
      const star = tile.gilded ? '<span class="tile-star" aria-label="Gilded bonus +75">★</span>' : '';
      return `<button class="${cls}" data-action="tile-click" data-tile-id="${tile.id}" ${tile.spent ? 'disabled' : ''}>
        <span class="tile-letter">${tile.letter.toUpperCase()}</span>
        ${star}
      </button>`;
    })
    .join('');

  container.innerHTML = `
    <div class="rack-tiles-row">${tilesHtml}</div>
    <div class="rack-actions-row">
      <div class="rack-left-actions">
        <button class="action-btn primary ${canForge ? 'ready' : ''}" data-action="commit" ${canForge ? '' : 'disabled'}>
          FORGE WORD ↵
        </button>
        <button class="action-btn" data-action="undo" ${state.chain.length <= 1 && state.draft.tileIds.length === 0 ? 'disabled' : ''}>
          UNDO ⌫
        </button>
        <button class="action-btn" data-action="clear" ${state.draft.tileIds.length === 0 && state.draft.missingChars.length === 0 ? 'disabled' : ''}>
          CLEAR
        </button>
        <button class="action-btn hint-btn" data-action="hint">
          HINT [SPACE]
        </button>
      </div>
      <div class="rack-right-meta">
        <span class="rack-counter"><strong>${remaining}</strong> / 16 TILES LEFT</span>
        <button class="action-btn subtle" data-action="replay" title="Restart current blueprint">RESET</button>
        <button class="action-btn subtle" data-action="new-seed" title="Generate a fresh seeded blueprint">NEW SEED</button>
      </div>
    </div>
  `;
}

/** Render the right-hand Workshop Guide rail showing rules, twist, multipliers, and controls. */
export function renderGuideRail(container, state) {
  const keyPrefix = state.blueprint.keystone.slice(0, 2).toUpperCase();
  container.innerHTML = `
    <section class="guide-card">
      <div class="guide-header">
        <span class="guide-kicker">THE WORDPLAY TWIST</span>
        <h2>HOW TO PLAY</h2>
      </div>

      <ol class="guide-rules">
        <li>
          <span class="rule-num">1</span>
          <div>
            <span class="rule-heading">OVERLAP 2–4 LETTERS FREE</span>
            <p>Start each word with the previous tail. Overlapped gold letters cost zero rack tiles.</p>
          </div>
        </li>
        <li>
          <span class="rule-num">2</span>
          <div>
            <span class="rule-heading">SPEND ONLY NEW LETTERS</span>
            <p>Deeper seams conserve your 16-tile rack and multiply points. Gilded <strong>★</strong> tiles add +75.</p>
          </div>
        </li>
        <li>
          <span class="rule-num">3</span>
          <div>
            <span class="rule-heading">LOCK THE KEYSTONE</span>
            <p>End any word with the goal's opening 2–4 letters (<strong>${keyPrefix}+</strong>) in ≤ 5 joints to win.</p>
          </div>
        </li>
      </ol>

      <div class="guide-divider"></div>

      <div class="guide-section-title">SEAM SCORING LEDGER</div>
      <div class="mult-ledger">
        <div class="ledger-row"><span>2-Tile Seam Overlap</span><span class="ledger-dots"></span><strong>×2</strong></div>
        <div class="ledger-row accent"><span>3-Tile Seam Overlap</span><span class="ledger-dots"></span><strong>×3</strong></div>
        <div class="ledger-row accent"><span>4-Tile Master Seam</span><span class="ledger-dots"></span><strong>×4</strong></div>
        <div class="ledger-row gilded"><span>Gilded ★ Rack Tile</span><span class="ledger-dots"></span><strong>+75</strong></div>
      </div>

      <div class="guide-divider"></div>

      <div class="guide-section-title">CONTROLS</div>
      <div class="controls-list">
        <div class="ctrl-row"><kbd>A–Z</kbd> or <kbd>Click</kbd><span>Build next word</span></div>
        <div class="ctrl-row"><kbd>Tab</kbd> / <kbd>2–4</kbd><span>Switch overlap seam</span></div>
        <div class="ctrl-row"><kbd>Enter</kbd><span>Forge word onto chain</span></div>
        <div class="ctrl-row"><kbd>⌫</kbd> / <kbd>Space</kbd><span>Undo · Smart Hint</span></div>
        <div class="ctrl-row"><kbd>?</kbd><span>Full illustrated rules</span></div>
      </div>
    </section>
  `;
}

/** Render either the oversized-type Rules Modal or the Round-End Completion Ledger. */
export function renderActiveModal(layer, state) {
  if (!state.modal) {
    layer.classList.add('hidden');
    layer.innerHTML = '';
    return;
  }
  layer.classList.remove('hidden');
  if (state.modal === 'rules') {
    layer.innerHTML = renderRulesOverlayHtml(state);
  } else if (state.modal === 'recap') {
    layer.innerHTML = renderRecapOverlayHtml(state);
  }
}

/** Illustrated How-to-Play overlay engineered for razor-sharp legibility even at 380×237! */
export function renderRulesOverlayHtml(state) {
  const bpNum = state.blueprint.number > 0 ? `#${state.blueprint.number}` : `SEED`;
  return `
    <div class="modal-card rules-modal">
      <div class="rules-hero">
        <div class="rules-brand-row">
          <span class="rules-kicker">ORIGINAL WORD JOINERY PUZZLE</span>
          <h1>DOVETAIL</h1>
          <div class="rules-breadth-strip">8 HANDCRAFTED BLUEPRINTS · INFINITE SEEDED MODE · 35,959-WORD OFFLINE LEXICON</div>
        </div>
        <div class="rules-diagram" aria-label="Visual dovetail overlap example">
          <div class="diag-word">
            <span class="dt dark">C</span><span class="dt dark">H</span><span class="dt gold">A</span><span class="dt gold">R</span><span class="dt gold">M</span>
          </div>
          <div class="diag-arrow">
            <span class="diag-seam-pill">ARM · ×3 FREE!</span>
            <span class="diag-connector">═══▶</span>
          </div>
          <div class="diag-word">
            <span class="dt gold">A</span><span class="dt gold">R</span><span class="dt gold">M</span><span class="dt green">O</span><span class="dt green">R</span>
          </div>
        </div>
        <p class="diag-caption">OVERLAP 2–4 TAIL LETTERS FREE · SPEND ONLY <strong>[O][R]</strong> FROM YOUR RACK!</p>
      </div>

      <div class="rules-three-col">
        <div class="rule-box">
          <div class="rule-box-title">1. DOVETAIL SEAMS</div>
          <p>Start with <strong>2–4 tail letters FREE</strong>. Deeper seams score <strong>×2 / ×3 / ×4</strong>.</p>
        </div>
        <div class="rule-box">
          <div class="rule-box-title">2. CARVED RACK</div>
          <p>Spend only new letters from <strong>16 tiles</strong>. Gilded <strong>★</strong> tiles add <strong>+75</strong>.</p>
        </div>
        <div class="rule-box">
          <div class="rule-box-title">3. LOCK KEYSTONE</div>
          <p>Match the goal's <strong>first 2–4 letters</strong> in <strong>≤ 5 joints</strong> to win!</p>
        </div>
      </div>

      <div class="rules-controls-bar">
        <span><kbd>A–Z</kbd> or <kbd>CLICK TILES</kbd> Spell</span>
        <span><kbd>TAB</kbd> Seam</span>
        <span><kbd>ENTER</kbd> Forge</span>
        <span><kbd>⌫</kbd> Undo</span>
        <span><kbd>SPACE</kbd> Hint</span>
      </div>

      <div class="modal-cta-row">
        <button class="modal-cta primary" data-action="close-modal">▶ PLAY BLUEPRINT ${bpNum}</button>
      </div>
    </div>
  `;
}

/** Round-End Workshop Completion Ledger engineered for razor-sharp legibility even at 380×237! */
export function renderRecapOverlayHtml(state) {
  const b = computeEndBreakdown(state);
  const won = state.status === 'won';
  const starsText = won ? '★'.repeat(b.grade.stars) + '☆'.repeat(3 - b.grade.stars) : '☆☆☆';
  const badgeText = won ? `${starsText} ${b.grade.title}` : 'OUT OF JOINTS';
  const headerText = won ? 'BLUEPRINT COMPLETE' : 'WORKSHOP INCOMPLETE';

  const chainRibbon = [
    ...state.chain.map((entry, idx) => {
      const upper = entry.word.toUpperCase();
      if (idx === 0) {
        return `<span class="chain-chip anchor">${upper}</span>`;
      }
      const ov = entry.overlapLen || 0;
      return `<span class="chain-chip joint"><mark class="chip-seam">${upper.slice(0, ov)}</mark>${upper.slice(ov)}</span>`;
    }),
    (() => {
      const kUpper = state.blueprint.keystone.toUpperCase();
      const kOv = state.status === 'won' ? state.keystoneLockLen : 2;
      return `<span class="chain-chip keystone"><mark class="chip-kseam">${kUpper.slice(0, kOv)}</mark>${kUpper.slice(kOv)}</span>`;
    })(),
  ].join('<span class="chain-sep">▸</span>');

  const parHint = !won
    ? `<div class="recap-par-note">PAR ROUTE: ${state.blueprint.parChain.map((w) => w.toUpperCase()).join(' ▸ ')}</div>`
    : '';

  return `
    <div class="modal-card recap-modal ${won ? 'won' : 'lost'}">
      <div class="recap-header">
        <div>
          <span class="recap-kicker">${state.blueprint.title.toUpperCase()}</span>
          <h1>${headerText}</h1>
        </div>
        <div class="recap-seal">${badgeText}</div>
      </div>

      <div class="recap-score-row">
        <div class="recap-big-score">
          <span class="big-num">${b.total.toLocaleString('en-US')}</span>
          <span class="big-unit">PTS</span>
        </div>
        <div class="recap-stats-grid">
          <div class="rstat"><strong>${state.jointsUsed}/${MAX_JOINTS}</strong><span>JOINTS</span></div>
          <div class="rstat"><strong>×${Math.max(2, state.bestSeam)}</strong><span>MAX SEAM</span></div>
          <div class="rstat"><strong>${b.sparedTilesCount}</strong><span>TILES SPARED</span></div>
        </div>
      </div>

      <div class="recap-chain-box">
        <div class="recap-chain-ribbon">${chainRibbon}</div>
        ${parHint}
      </div>

      <div class="recap-breakdown">
        <span>WORDS <strong>${b.seamWords}</strong></span>
        <span>GILDED ★ <strong>+${b.gilded}</strong></span>
        <span>KEYSTONE <strong>+${b.keystone}</strong></span>
        <span>TILES (${b.sparedTilesCount}) <strong>+${b.sparedTilesBonus}</strong></span>
        <span>PAR <strong>+${b.sparedJointsBonus}</strong></span>
      </div>

      <div class="modal-cta-row">
        <button class="modal-cta primary" data-action="next-bp">NEXT BLUEPRINT ↵</button>
        <button class="modal-cta secondary" data-action="replay">REPLAY</button>
        <button class="modal-cta secondary" data-action="new-seed">NEW SEED</button>
      </div>
    </div>
  `;
}
