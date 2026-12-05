// Workshop DOM HUD renderer: top bar, live Rack-Aware Seam Caliper, carved rack with ✦ Brass Shim
// holster, cohesive atelier guide rail, stepped Workshop Folio rules, and Live Split Victory Certificate.

import { measureSeamCraftability } from './caliper.js';
import { evaluateDraftFeedback, MAX_JOINTS } from './joinery.js';
import { computeEndBreakdown } from './state.js';

/** Bind persistent HUD containers and delegate interactive button/tile clicks cleanly. */
export function createWorkshopHud(handlers) {
  const els = {
    app: document.getElementById('app'),
    topBar: document.getElementById('top-bar'),
    feedback: document.getElementById('feedback-strip'),
    rack: document.getElementById('tile-rack'),
    guide: document.getElementById('guide-rail'),
    victoryDrawer: document.getElementById('victory-drawer'),
    modal: document.getElementById('modal-layer'),
  };

  els.app.addEventListener('click', (event) => {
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
    else if (action === 'toggle-shim') handlers.onToggleShim();
    else if (action === 'commit') handlers.onCommit();
    else if (action === 'undo') handlers.onUndo();
    else if (action === 'clear') handlers.onClear();
    else if (action === 'hint') handlers.onHint();
    else if (action === 'replay') handlers.onReplay();
    else if (action === 'new-seed') handlers.onNewSeed();
  });

  return { els };
}

/** Update every HUD panel cleanly and toggle Live Split Victory Showcase mode on round end. */
export function renderWorkshopHud(hud, state, lexicon, bestScores, totalBlueprints) {
  const isEndMode = state.status !== 'playing';
  hud.els.app.classList.toggle('end-mode', isEndMode);

  renderTopBar(hud.els.topBar, state, bestScores, totalBlueprints);
  if (isEndMode) {
    hud.els.victoryDrawer.classList.remove('hidden');
    renderVictoryCertificate(hud.els.victoryDrawer, state);
  } else {
    hud.els.victoryDrawer.classList.add('hidden');
    hud.els.victoryDrawer.innerHTML = '';
    renderFeedbackPill(hud.els.feedback, state, lexicon);
    renderTileRack(hud.els.rack, state, lexicon);
    renderGuideRail(hud.els.guide, state);
  }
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

/** Render live diagnostic feedback strip and Rack-Aware Seam Caliper tabs (shows exact craftable counts!). */
export function renderFeedbackPill(container, state, lexicon) {
  const fb = evaluateDraftFeedback(state, lexicon);
  const caliper = measureSeamCraftability(state, lexicon);

  const seamButtons = caliper
    .map((s) => {
      const active = s.len === state.draft.seamLen ? 'active' : '';
      const master = s.len >= 4 ? 'master' : '';
      const dry = s.totalCraftable === 0 ? 'dry' : '';
      const countBadge = s.directCount > 0
        ? `<span class="caliper-cnt">${s.directCount}</span>`
        : s.shimOnlyCount > 0
          ? `<span class="caliper-cnt shim-only">✦</span>`
          : `<span class="caliper-cnt zero">0</span>`;
      const title = `${s.len}-letter seam "${s.text.toUpperCase()}": ${s.directCount} craftable word${s.directCount === 1 ? '' : 's'} from rack`
        + (s.shimOnlyCount > 0 ? ` (+${s.shimOnlyCount} with ✦ Shim)` : '');
      return `<button class="seam-tab ${active} ${master} ${dry}" data-action="select-seam" data-seam="${s.len}" title="${title}">
        ${s.text.toUpperCase()} <strong>×${s.len}</strong>${countBadge}
      </button>`;
    })
    .join('');

  const bannerText = state.hintBanner
    ? `★ HINT: TRY "${state.hintBanner.word.toUpperCase()}" (${state.hintBanner.overlapLen}-TILE SEAM${state.hintBanner.usesShim ? ' + ✦ SHIM' : ''})`
    : fb.text;
  const pillClass = state.hintBanner ? 'hint' : fb.kind;

  container.innerHTML = `
    <div class="feedback-pill ${pillClass}">
      <span class="feedback-text">${bannerText}</span>
    </div>
    <div class="seam-selector" aria-label="Rack-aware seam caliper">
      <span class="seam-sel-label">CALIPER:</span>
      ${seamButtons}
    </div>
  `;
}

/** Render the 16-tile carved walnut rack + dedicated ✦ Brass Shim wild-tenon holster. */
export function renderTileRack(container, state, lexicon) {
  const draftTileIds = new Set(state.draft.slots.filter((s) => !s.isShim).map((s) => s.tileId));
  const shimInDraft = state.draft.slots.some((s) => s.isShim);
  const fb = evaluateDraftFeedback(state, lexicon);
  const canForge = Boolean(fb.preview && fb.preview.ok);
  const remaining = state.rack.filter((t) => !t.spent && !draftTileIds.has(t.id)).length;

  const tilesHtml = state.rack
    .map((tile) => {
      const inDraft = draftTileIds.has(tile.id);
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

  const shimCls = [
    'shim-holster',
    state.shimSpent ? 'spent' : '',
    state.draft.shimArmed ? 'armed' : '',
    shimInDraft ? 'in-draft' : '',
  ].filter(Boolean).join(' ');
  const shimSub = state.shimSpent
    ? 'USED'
    : state.draft.shimArmed
      ? 'TYPE A–Z'
      : shimInDraft
        ? 'STAGED'
        : 'SPARE +100';

  container.innerHTML = `
    <div class="rack-tiles-row">
      ${tilesHtml}
      <button class="${shimCls}" data-action="toggle-shim" ${state.shimSpent ? 'disabled' : ''} title="1-use Brass Shim wild letter [1] — keep unused for +100 Pure Wood bonus">
        <span class="shim-top">✦ SHIM</span>
        <span class="shim-sub">${shimSub}</span>
      </button>
    </div>
    <div class="rack-actions-row">
      <div class="rack-left-actions">
        <button class="action-btn primary ${canForge ? 'ready' : ''}" data-action="commit" ${canForge ? '' : 'disabled'}>
          FORGE WORD ↵
        </button>
        <button class="action-btn" data-action="undo" ${state.chain.length <= 1 && state.draft.slots.length === 0 ? 'disabled' : ''}>
          UNDO ⌫
        </button>
        <button class="action-btn" data-action="clear" ${state.draft.slots.length === 0 && state.draft.missingChars.length === 0 && !state.draft.shimArmed ? 'disabled' : ''}>
          CLEAR
        </button>
        <button class="action-btn hint-btn" data-action="hint">
          HINT [SPACE]
        </button>
      </div>
      <div class="rack-right-meta">
        <span class="rack-counter"><strong>${remaining}</strong> / 16 WOOD LEFT</span>
        <button class="action-btn subtle" data-action="replay" title="Restart current blueprint">RESET</button>
        <button class="action-btn subtle" data-action="new-seed" title="Generate a fresh seeded blueprint">NEW SEED</button>
      </div>
    </div>
  `;
}

/** Render the cohesive walnut-headed vellum Workshop Specification Card on the right rail. */
export function renderGuideRail(container, state) {
  const keyPrefix = state.blueprint.keystone.slice(0, 2).toUpperCase();
  container.innerHTML = `
    <section class="guide-card">
      <div class="guide-banner">
        <span class="guide-kicker">THE WORDPLAY TWIST</span>
        <h2>HOW TO PLAY</h2>
      </div>

      <div class="guide-body">
        <ol class="guide-rules">
          <li>
            <span class="rule-num">1</span>
            <div>
              <span class="rule-heading">OVERLAP 2–4 LETTERS FREE</span>
              <p>Start each word with the previous tail. Overlapped gold letters spend zero rack tiles.</p>
            </div>
          </li>
          <li>
            <span class="rule-num">2</span>
            <div>
              <span class="rule-heading">RACK TILES &amp; ✦ BRASS SHIM</span>
              <p>Pay only new letters. Use your 1× <strong>✦ Shim</strong> for any wild letter, or spare it for <strong>+100</strong>.</p>
            </div>
          </li>
          <li>
            <span class="rule-num">3</span>
            <div>
              <span class="rule-heading">LOCK THE KEYSTONE (≤ 5)</span>
              <p>End any word with the goal's opening 2–4 letters (<strong>${keyPrefix}+</strong>) to lock and score.</p>
            </div>
          </li>
        </ol>

        <div class="guide-divider"></div>

        <div class="guide-section-title">SEAM SCORING LEDGER</div>
        <div class="mult-ledger">
          <div class="ledger-row"><span>2-Tile Seam Overlap</span><span class="ledger-dots"></span><strong>×2</strong></div>
          <div class="ledger-row accent"><span>3-Tile Seam Overlap</span><span class="ledger-dots"></span><strong>×3</strong></div>
          <div class="ledger-row master"><span>4-Tile Master Seam</span><span class="ledger-dots"></span><strong>×4</strong></div>
          <div class="ledger-row gilded"><span>Gilded ★ Rack Tile</span><span class="ledger-dots"></span><strong>+75</strong></div>
          <div class="ledger-row shim-row"><span>Unused ✦ Pure Wood</span><span class="ledger-dots"></span><strong>+100</strong></div>
        </div>

        <div class="guide-divider"></div>

        <div class="guide-section-title">CONTROLS</div>
        <div class="controls-list">
          <div class="ctrl-row"><kbd>A–Z</kbd> / <kbd>Click</kbd><span>Build next word</span></div>
          <div class="ctrl-row"><kbd>Tab</kbd> / <kbd>2–4</kbd><span>Switch seam caliper</span></div>
          <div class="ctrl-row"><kbd>1</kbd><span>Arm ✦ Brass Shim wild</span></div>
          <div class="ctrl-row"><kbd>Enter</kbd><span>Forge word onto chain</span></div>
          <div class="ctrl-row"><kbd>⌫</kbd> / <kbd>Space</kbd><span>Undo · Smart Hint</span></div>
        </div>
      </div>
    </section>
  `;
}

/** Render the unblurred Live Split Victory Certificate docked cleanly below the completed board! */
export function renderVictoryCertificate(container, state) {
  const b = computeEndBreakdown(state);
  const won = state.status === 'won';
  const starsText = won ? '★'.repeat(b.grade.stars) + '☆'.repeat(3 - b.grade.stars) : '☆☆☆';
  const sealText = won ? `${starsText} ${b.grade.title}` : 'OUT OF JOINTS';
  const titleText = won
    ? `${state.blueprint.title.toUpperCase()} — BLUEPRINT COMPLETE`
    : `${state.blueprint.title.toUpperCase()} — WORKSHOP INCOMPLETE`;

  const shimMetricVal = state.shimSpent ? 'USED' : '✦ +100';
  const shimMetricLbl = state.shimSpent ? 'BRASS SHIM' : 'PURE WOOD';

  container.innerHTML = `
    <div class="cert-card ${won ? 'won' : 'lost'}">
      <div class="cert-banner">
        <div class="cert-title">${titleText}</div>
        <div class="cert-seal">${sealText}</div>
      </div>

      <div class="cert-main">
        <div class="cert-score-plaque">
          <span class="cert-big-num">${b.total.toLocaleString('en-US')}</span>
          <span class="cert-big-unit">PTS</span>
        </div>

        <div class="cert-stats">
          <div class="cstat"><strong>${state.jointsUsed}/${MAX_JOINTS}</strong><span>JOINTS</span></div>
          <div class="cstat master"><strong>×${Math.max(2, state.bestSeam)}</strong><span>MAX SEAM</span></div>
          <div class="cstat"><strong>${b.sparedTilesCount}</strong><span>SPARED</span></div>
          <div class="cstat ${state.shimSpent ? '' : 'pure'}"><strong>${shimMetricVal}</strong><span>${shimMetricLbl}</span></div>
        </div>

        <div class="cert-actions">
          <button class="cert-btn primary" data-action="next-bp">NEXT BLUEPRINT ↵</button>
          <div class="cert-sub-actions">
            <button class="cert-btn secondary" data-action="replay">REPLAY</button>
            ${!won ? '<button class="cert-btn secondary" data-action="undo">UNDO ⌫</button>' : '<button class="cert-btn secondary" data-action="new-seed">NEW SEED</button>'}
          </div>
        </div>
      </div>

      <div class="cert-ledger">
        <span>WORDS <strong>${b.seamWords.toLocaleString('en-US')}</strong></span>
        <span>GILDED ★ <strong>+${b.gilded}</strong></span>
        <span>KEYSTONE <strong>+${b.keystone}</strong></span>
        <span>TILES (${b.sparedTilesCount}) <strong>+${b.sparedTilesBonus}</strong></span>
        <span>PAR <strong>+${b.sparedJointsBonus}</strong></span>
        <span>PURE ✦ <strong>+${b.pureWoodBonus}</strong></span>
      </div>
    </div>
  `;
}

/** Render the Master Joiner's Illustrated Workshop Folio modal (`2-rules.jpg`). */
export function renderActiveModal(layer, state) {
  if (state.modal !== 'rules') {
    layer.classList.add('hidden');
    layer.innerHTML = '';
    return;
  }
  layer.classList.remove('hidden');
  layer.innerHTML = renderRulesOverlayHtml(state);
}

/** Stepped Walnut-and-Brass Workshop Folio engineered for razor-sharp legibility at 380×238! */
export function renderRulesOverlayHtml(state) {
  const bpNum = state.blueprint.number > 0 ? `#${state.blueprint.number}` : 'SEED';
  return `
    <div class="folio-modal">
      <div class="folio-header">
        <div class="folio-title-block">
          <span class="folio-kicker">MASTER JOINER'S MANUAL</span>
          <h1>DOVETAIL</h1>
        </div>
        <div class="folio-meta-pills">
          <span>8 BLUEPRINTS</span>
          <span>INFINITE SEEDS</span>
          <span>35,959-WORD LEXICON</span>
        </div>
      </div>

      <div class="folio-content">
        <div class="stepped-showcase" aria-label="Stepped vertical dovetail joinery diagram">
          <div class="stepped-label">INTERLOCKING SEAM EXAMPLE</div>

          <div class="srow srow-0">
            <span class="st dark">C</span><span class="st dark">H</span><span class="st gold-rim">A</span><span class="st gold-rim">R</span><span class="st gold-rim">M</span>
            <span class="sbadge anchor">ANCHOR</span>
          </div>

          <div class="spin-row spin-1">
            <span class="spin-pill">ARM · ×3 FREE!</span>
            <span class="spin-tenons"><span><i></i></span><span><i></i></span><span><i></i></span></span>
          </div>

          <div class="srow srow-1">
            <span class="st gold">A</span><span class="st gold">R</span><span class="st gold">M</span><span class="st mint-gold">O<sup>★</sup></span><span class="st mint">R</span>
            <span class="sbadge spent">SPENDS [O★][R]</span>
          </div>

          <div class="spin-row spin-2">
            <span class="spin-pill lock">OR · LOCKS KEYSTONE!</span>
            <span class="spin-tenons lock"><span><i></i></span><span><i></i></span></span>
          </div>

          <div class="srow srow-2">
            <span class="sbadge key left-badge">KEYSTONE</span>
            <span class="st key-gold">O</span><span class="st key-gold">R</span><span class="st key">B</span><span class="st key">I</span><span class="st key">T</span>
          </div>
        </div>

        <div class="folio-rules-col">
          <div class="frule">
            <span class="fnum">1</span>
            <div>
              <h3>FREE DOVETAIL SEAMS (×2 · ×3 · ×4)</h3>
              <p>Start each word with <strong>2–4 tail letters FREE</strong>. Deeper overlaps conserve tiles &amp; multiply points.</p>
            </div>
          </div>

          <div class="frule">
            <span class="fnum">2</span>
            <div>
              <h3>16 WOOD TILES + 1× ✦ BRASS SHIM</h3>
              <p>Spend only new letters. Stamp any wild letter with <strong>✦ Shim</strong>, or spare it for <strong>+100 Pure Wood</strong>.</p>
            </div>
          </div>

          <div class="frule">
            <span class="fnum">3</span>
            <div>
              <h3>LOCK THE KEYSTONE IN ≤ 5 JOINTS</h3>
              <p>End a word with the Keystone's <strong>first 2–4 letters</strong>. Watch the live <strong>Seam Caliper</strong> for valid paths!</p>
            </div>
          </div>
        </div>
      </div>

      <div class="folio-footer">
        <div class="folio-controls">
          <span><kbd>A–Z</kbd> / <kbd>CLICK</kbd> Spell</span>
          <span><kbd>TAB</kbd>/<kbd>2–4</kbd> Seam</span>
          <span><kbd>1</kbd> ✦ Shim</span>
          <span><kbd>ENTER</kbd> Forge</span>
          <span><kbd>⌫</kbd> Undo</span>
          <span><kbd>SPACE</kbd> Hint</span>
        </div>
        <button class="folio-cta" data-action="close-modal">▶ PLAY BLUEPRINT ${bpNum}</button>
      </div>
    </div>
  `;
}
