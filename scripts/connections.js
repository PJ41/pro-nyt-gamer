(function initConnectionsPlanner() {
    const SEL = {
        BOARD: '[data-testid="connections-board"]',
        CARD_LABEL: '[data-testid="card-label"]',
        CARD_INPUT: '[data-testid="card-input"]',
        DESELECT: '[data-testid="deselect-btn"]',
        SUBMIT: '[data-testid="submit-btn"]',
    };
    /** Only the 4xN **play** area — not solved rows, which can reuse the same `card-label` name. */
    const CARDS_MODULE = '[class*="Cards-module_cardsContainer__"]';
    const ROW_ID = 'nyt-ext-connections-flex-row';
    const PANEL_ID = 'nyt-ext-connections-planner';
    const PANEL_STYLE_ID = 'nyt-ext-connections-planner-style-v6';
    /** Fixed column width: label + key + count. */
    const PANEL_WIDTH_PX = 200;
    /** Filled in injectPlannerStyles — soft active row tint by palette index. */
    const SWATCH_ACTIVE = [
        { fill: 'rgba(249, 223, 109, 0.4)', fillHover: 'rgba(249, 223, 109, 0.52)', edge: '#b89820' },
        { fill: 'rgba(160, 195, 90, 0.38)', fillHover: 'rgba(160, 195, 90, 0.5)', edge: '#5a7a32' },
        { fill: 'rgba(176, 196, 239, 0.45)', fillHover: 'rgba(176, 196, 239, 0.58)', edge: '#4a5a9a' },
        { fill: 'rgba(186, 129, 197, 0.38)', fillHover: 'rgba(186, 129, 197, 0.5)', edge: '#7a4588' },
    ];
    const PALETTE = [
        { name: 'Yellow', fill: '#f9df6d', edge: '#c9a826' },
        { name: 'Green', fill: '#a0c35a', edge: '#6f8f3a' },
        { name: 'Blue', fill: '#b0c4ef', edge: '#5c6caf' },
        { name: 'Purple', fill: '#ba81c5', edge: '#8a4f96' },
    ];

    const UNASSIGNED_FILL = '#e6e6e8';
    const TEXT = '#121213';

    const assignment = new Map();
    const colorQueues = [[], [], [], []];
    /** After a **correct** submit, that planner slot is locked. */
    const depleted = new Set();
    let activeColorIndex = 0;
    let submitting = false;

    const delay = (ms) => new Promise((r) => setTimeout(r, ms));

    function normWord(w) {
        return (w || '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');
    }

    async function simulateRealClick(element) {
        if (!element) return;
        const opts = { bubbles: true, cancelable: true, view: window };
        element.dispatchEvent(new PointerEvent('pointerdown', opts));
        element.dispatchEvent(new PointerEvent('pointerup', opts));
        element.click();
    }

    function getWordFromLabel(label) {
        const input = label.querySelector(SEL.CARD_INPUT);
        const v = input && (input.value || input.getAttribute('aria-label') || '');
        return (v || '').trim();
    }

    function removeWordFromAllQueues(word) {
        for (const q of colorQueues) {
            const i = q.indexOf(word);
            if (i >= 0) q.splice(i, 1);
        }
    }

    function countForColor(ci) {
        return colorQueues[ci].length;
    }

    function firstAvailableColorIndex() {
        for (let i = 0; i < 4; i++) {
            if (!depleted.has(i)) return i;
        }
        return 0;
    }

    function bumpActiveIfDepleted() {
        if (!depleted.has(activeColorIndex)) return;
        for (let i = 0; i < 4; i++) {
            if (!depleted.has(i)) {
                activeColorIndex = i;
                return;
            }
        }
    }

    function setAssignment(word, colorIndex) {
        if (depleted.has(colorIndex)) return;
        removeWordFromAllQueues(word);
        assignment.delete(word);
        const q = colorQueues[colorIndex];
        if (q.length >= 4) {
            const drop = q.shift();
            if (drop) assignment.delete(drop);
        }
        q.push(word);
        assignment.set(word, colorIndex);
    }

    function syncStateFromPlannerClick(word) {
        if (depleted.has(activeColorIndex)) {
            return;
        }
        const cur = assignment.get(word);
        if (cur === activeColorIndex) {
            removeWordFromAllQueues(word);
            assignment.delete(word);
            return;
        }
        setAssignment(word, activeColorIndex);
    }

    function pruneGoneWords() {
        const onBoard = new Set(
            Array.from(document.querySelectorAll(SEL.CARD_LABEL)).map((l) => getWordFromLabel(l))
        );
        for (const w of [...assignment.keys()]) {
            if (!onBoard.has(w)) {
                removeWordFromAllQueues(w);
                assignment.delete(w);
            }
        }
    }

    function enforceReadableLabelText(label) {
        label.style.setProperty('color', TEXT, 'important');
        label.style.setProperty('-webkit-text-fill-color', TEXT, 'important');
        label.querySelectorAll('*').forEach((el) => {
            if (el.matches(SEL.CARD_INPUT) || el.type === 'checkbox') return;
            const cl = (el.getAttribute('class') || '') + (el.className || '');
            if (cl.includes('visually')) return;
            el.style.setProperty('color', TEXT, 'important');
            el.style.setProperty('-webkit-text-fill-color', TEXT, 'important');
        });
    }

    function paintTile(label) {
        const word = getWordFromLabel(label);
        const assigned = word ? assignment.get(word) : undefined;
        const baseFill =
            assigned !== undefined && !depleted.has(assigned) ? PALETTE[assigned].fill : UNASSIGNED_FILL;

        label.style.transition = 'background-color 0.12s ease, color 0.12s ease';
        label.style.backgroundColor = baseFill;

        if (!submitting) {
            enforceReadableLabelText(label);
        } else {
            const input = label.querySelector(SEL.CARD_INPUT);
            if (input) {
                if (input.checked) {
                    label.style.setProperty('outline', '3px solid #121213', 'important');
                    label.style.setProperty('outline-offset', '-3px', 'important');
                } else {
                    label.style.outline = 'none';
                }
            }
        }
    }

    function paintAllTiles() {
        document.querySelectorAll(SEL.CARD_LABEL).forEach(paintTile);
    }

    /** Extra pixels below the intro line (viewport coords are in CSS px). */
    const PANEL_BELOW_INTRO_GAP_PX = 6;
    /** Nudge the planner a bit further down (aligns closer to the first row of tiles). */
    const PANEL_NUDGE_DOWN_PX = 20;
    const PANEL_TOP_OFFSET_MAX_PX = 320;
    /** Horizontal space between the game board and the planner. */
    const ROW_PLANNER_COLUMN_GAP_PX = 28;

    /**
     * The instruction line (e.g. "Create four groups of four!") — below this is the real puzzle
     * (solved rows + play grid). Used so the planner top lines up with the game band, not the title.
     */
    function findCreateGroupsLineEl(board) {
        if (!board) return null;
        const okText = (el) => {
            const t = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
            if (t.length < 4 || t.length > 200) return false;
            if (!/four|4/.test(t) || !/group|groups/.test(t)) return false;
            if (el.querySelector(SEL.CARD_LABEL) || el.querySelector(SEL.CARD_INPUT)) return false;
            if (el.closest(`#${PANEL_ID}`)) return false;
            return true;
        };
        for (const tag of ['p', 'h1', 'h2', 'h3', 'h4']) {
            for (const el of board.getElementsByTagName(tag)) {
                if (okText(el)) {
                    const r = el.getBoundingClientRect();
                    if (r.width > 4 && r.height > 1) return el;
                }
            }
        }
        for (const el of board.querySelectorAll('div, span, li, label, section, article')) {
            if (el.closest(`#${PANEL_ID}`) || el.querySelector(SEL.CARD_LABEL) || el.querySelector(SEL.CARD_INPUT)) continue;
            if (!okText(el)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 4 || r.height < 2 || r.height > 200) continue;
            return el;
        }
        return null;
    }

    /**
     * Nudge the planner so its top matches the start of the puzzle (below the intro), not the top
     * of the board. Uses the **instruction** as anchor — stable when rows are solved (unlike
     * centering on the shrinking unsolved grid).
     */
    function syncPlannerTopToGameBand(board, panel) {
        if (!board || !panel || !board.isConnected || !panel.isConnected) return;
        if (!panel.parentElement || panel.parentElement.id !== ROW_ID) return;
        const intro = findCreateGroupsLineEl(board);
        const b = board.getBoundingClientRect();
        if (b.width < 8) return;
        if (!intro) {
            panel.style.removeProperty('margin-top');
            return;
        }
        const bottom = intro.getBoundingClientRect().bottom;
        let offset = Math.round(
            bottom - b.top + PANEL_BELOW_INTRO_GAP_PX + PANEL_NUDGE_DOWN_PX
        );
        offset = Math.max(0, Math.min(PANEL_TOP_OFFSET_MAX_PX, offset));
        panel.style.setProperty('margin-top', `${offset}px`, 'important');
    }

    /**
     * One in-flow row: [connections-board] + planner, `max-content` + horizontal `margin: auto` on
     * the **row** only (restores normal, centered word grid). Do not set `align-self` on the row.
     * Never re-parent inner cards — only this wrapper + aside.
     */
    function ensureBoardAndPlannerRow(board, panel) {
        if (!board || !board.isConnected || !board.parentNode || !panel) return;
        if (!board.matches(SEL.BOARD)) {
            return;
        }

        let row = document.getElementById(ROW_ID);
        if (row && !row.contains(board)) {
            if (panel.isConnected && row.contains(panel)) {
                panel.remove();
            }
            row.remove();
            row = null;
        }
        if (!row) {
            row = document.createElement('div');
            row.id = ROW_ID;
        }
        if (board.parentNode !== row) {
            // Parent must be read right before insert — captured earlier it can be stale
            // (e.g. React/SPA reorders) and cause NotFoundError on insertBefore.
            const parent = board.parentNode;
            if (!parent) return;
            try {
                parent.insertBefore(row, board);
            } catch {
                return;
            }
            row.appendChild(board);
        }
        if (panel.parentNode === board) {
            row.appendChild(panel);
        }
        if (panel.parentNode !== row) {
            row.appendChild(panel);
        }
        if (row.firstElementChild === panel) {
            row.insertBefore(board, panel);
        }

        Object.assign(row.style, {
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'flex-start',
            alignContent: 'flex-start',
            justifyContent: 'flex-start',
            flexWrap: 'nowrap',
            columnGap: `${ROW_PLANNER_COLUMN_GAP_PX}px`,
            width: 'max-content',
            maxWidth: '100%',
            boxSizing: 'border-box',
            padding: '0',
            minHeight: '0',
            marginTop: '0',
            marginBottom: 'auto',
            marginLeft: 'auto',
            marginRight: 'auto',
        });
        row.style.removeProperty('align-self');
        row.style.setProperty('overflow-x', 'auto', 'important');

        board.style.setProperty('width', 'max-content', 'important');
        board.style.setProperty('max-width', '100%', 'important');
        board.style.setProperty('overflow', 'visible', 'important');
        board.style.removeProperty('margin-top');
        board.style.removeProperty('margin-left');
        board.style.removeProperty('margin-right');
        board.style.removeProperty('position');
        Object.assign(board.style, {
            flex: '0 0 auto',
            minWidth: '0',
            boxSizing: 'border-box',
        });

        Object.assign(panel.style, {
            position: 'relative',
            zIndex: '4',
            top: 'auto',
            left: 'auto',
            right: 'auto',
            width: `${PANEL_WIDTH_PX}px`,
            flex: `0 0 ${PANEL_WIDTH_PX}px`,
            minWidth: `${PANEL_WIDTH_PX}px`,
            maxWidth: `${PANEL_WIDTH_PX}px`,
            maxHeight: 'none',
            alignSelf: 'flex-start',
            padding: '13px 12px 12px',
            background: 'linear-gradient(180deg, #f9f9fa 0%, #f0f0f2 100%)',
            border: '1px solid rgba(0,0,0,0.08)',
            borderRadius: '14px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.07), 0 1px 0 rgba(255,255,255,0.6) inset',
        });
        panel.style.removeProperty('margin-left');
        syncPlannerTopToGameBand(board, panel);
        requestAnimationFrame(() => syncPlannerTopToGameBand(board, panel));
    }

    function textStripped(s) {
        return (s || '')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');
    }

    function elementHasSolvedWords(el, wordsNorm) {
        const t = textStripped(el.textContent || '');
        return wordsNorm.every((n) => t.includes(n));
    }

    /** Solved row — pick the strip that has all four words but is not part of the play grid. */
    function tintSolvedGroupFor(colorIndex, words) {
        const board = document.querySelector(SEL.BOARD);
        if (!board) return;
        const NW = words.map((w) => normWord(w)).filter(Boolean);
        if (NW.length !== 4) return;
        const fill = PALETTE[colorIndex].fill;
        const edge = PALETTE[colorIndex].edge;
        const hash = words.join('\u0001');

        const cands = board.querySelectorAll('div, section, article, li, header, p, h2, h3, h4, span');
        let best = null;
        let bestScore = -1;
        for (const el of cands) {
            if (el.getAttribute('data-nyt-ext-solved-words') === hash) return;
            if (el.getAttribute('data-nyt-ext-solved-tinted')) continue;
            if (el.querySelector(SEL.CARD_INPUT)) continue;
            if (el.querySelector(SEL.CARD_LABEL)) continue;
            if (!elementHasSolvedWords(el, NW)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 80) continue;
            if (r.height < 4 || r.height > 240) continue;
            const a = r.width * r.height;
            const inReasonableStrip = r.height >= 20 && r.height < 200;
            const score = a + (inReasonableStrip ? 5000 : 0);
            if (score > bestScore) {
                bestScore = score;
                best = el;
            }
        }
        if (!best) {
            let minA = Infinity;
            for (const el of cands) {
                if (el.getAttribute('data-nyt-ext-solved-words') === hash) return;
                if (el.querySelector(SEL.CARD_INPUT) || el.querySelector(SEL.CARD_LABEL)) continue;
                if (!elementHasSolvedWords(el, NW)) continue;
                if (el.getAttribute('data-nyt-ext-solved-tinted')) continue;
                const r = el.getBoundingClientRect();
                const a = r.width * r.height;
                if (a < 200) continue;
                if (a < minA) {
                    minA = a;
                    best = el;
                }
            }
        }
        if (!best) return;

        let node = best;
        for (let i = 0; i < 5; i++) {
            const p = node.parentElement;
            if (!p || !board.contains(p)) break;
            if (p.querySelector(SEL.CARD_INPUT)) break;
            const r = p.getBoundingClientRect();
            if (r.width >= node.getBoundingClientRect().width * 0.95 && r.height <= 220) {
                if (!p.querySelector(SEL.CARD_LABEL) && !p.querySelector(SEL.CARD_INPUT)) {
                    node = p;
                }
            }
        }

        node.setAttribute('data-nyt-ext-solved-words', hash);
        node.setAttribute('data-nyt-ext-solved-tinted', String(colorIndex));
        const paintBlock = (el) => {
            if (!el) return;
            el.style.setProperty('background', fill, 'important');
            el.style.setProperty('background-color', fill, 'important');
            el.style.setProperty('color', TEXT, 'important');
            el.style.setProperty('border-color', edge, 'important');
            el.querySelectorAll('*').forEach((c) => {
                if (c.matches(SEL.CARD_INPUT) || c.type === 'checkbox') return;
                c.style.setProperty('background', 'transparent', 'important');
                c.style.setProperty('background-color', 'transparent', 'important');
                c.style.setProperty('color', TEXT, 'important');
            });
        };
        paintBlock(node);
    }

    function getUnsolvedCardsRoot() {
        const a = document.querySelector(CARDS_MODULE);
        if (a) return a;
        const board = document.querySelector(SEL.BOARD);
        if (board) {
            return (
                board.querySelector('fieldset [class*="cardsContainer"]') || board.querySelector('[class*="cardsContainer"]') || null
            );
        }
        return null;
    }

    /**
     * After a **correct** guess, words can still exist in **solved** areas — only the unsolved
     * `Cards-module_cardsContainer` matters.
     */
    function wordsStillInPlay(words) {
        const root = getUnsolvedCardsRoot();
        if (!root) {
            for (const w of words) {
                const n = normWord(w);
                for (const lab of document.querySelectorAll(SEL.CARD_LABEL)) {
                    if (!lab.closest('fieldset [class*="cardsContainer"]') && !lab.closest('[class*="cardsContainer"]')) {
                        continue;
                    }
                    if (normWord(getWordFromLabel(lab)) === n) return true;
                }
            }
            return false;
        }
        for (const w of words) {
            const n = normWord(w);
            for (const lab of root.querySelectorAll(SEL.CARD_LABEL)) {
                if (normWord(getWordFromLabel(lab)) === n) return true;
            }
        }
        return false;
    }

    function injectPlannerStyles() {
        if (document.getElementById(PANEL_STYLE_ID)) return;
        document.getElementById('nyt-ext-connections-planner-style-v4')?.remove();
        document.getElementById('nyt-ext-connections-planner-style-v5')?.remove();
        const st = document.createElement('style');
        st.id = PANEL_STYLE_ID;
        const activeBlocks = SWATCH_ACTIVE.map(
            (t, i) => `
#${PANEL_ID} [data-swatch="${i}"][data-depleted="0"][data-active="1"] {
  background: ${t.fill};
  border-color: ${t.edge};
  box-shadow: 0 0 0 1px ${t.edge}, 0 3px 10px rgba(0,0,0,0.08);
}
#${PANEL_ID} [data-swatch="${i}"][data-depleted="0"][data-active="1"]:hover {
  background: ${t.fillHover};
  box-shadow: 0 0 0 1px ${t.edge}, 0 4px 12px rgba(0,0,0,0.1);
}`.replace(/\n\s+/g, '\n')
        ).join('');

        st.textContent = `
#${ROW_ID} {
  box-sizing: border-box;
  /* Do NOT use margin: 0 — it zeros margin-left/right and breaks horizontal centering. */
  margin-top: 0 !important;
  margin-bottom: auto !important;
  margin-left: auto !important;
  margin-right: auto !important;
  padding: 0 !important;
  min-height: 0 !important;
  flex: 0 0 auto;
  /* Shorter planner must not vertically center next to the tall board */
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: flex-start !important;
  align-content: flex-start !important;
  justify-content: flex-start !important;
}
#${PANEL_ID} {
  letter-spacing: 0.01em;
  align-self: flex-start !important;
  /* margin-top: set in JS to sit below the intro, not the board top */
}
#${PANEL_ID} [data-swatch] {
  display: flex;
  align-items: center;
  width: 100%;
  text-align: left;
  font: inherit;
  margin: 0;
  appearance: none;
  -webkit-appearance: none;
  -webkit-tap-highlight-color: transparent;
  box-sizing: border-box;
  gap: 8px;
  padding: 10px 12px;
  min-height: 40px;
  border-radius: 9px;
  border: 1px solid rgba(0,0,0,0.08);
  background: #fff;
  box-shadow: 0 1px 0 rgba(255,255,255,0.9) inset, 0 1px 2px rgba(0,0,0,0.04);
  transition: background 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, transform 0.1s ease;
  cursor: pointer;
}
#${PANEL_ID} [data-swatch][data-depleted="0"]:hover {
  background: #fafafa;
  border-color: rgba(0,0,0,0.12);
  box-shadow: 0 1px 0 rgba(255,255,255,0.95) inset, 0 2px 8px rgba(0,0,0,0.07);
  transform: translateY(-0.5px);
}
#${PANEL_ID} [data-swatch][data-depleted="0"]:not([data-active="1"]):active {
  transform: translateY(0);
  background: #f2f2f3;
}
#${PANEL_ID} [data-swatch]:focus-visible {
  outline: 2px solid #3b6fb6;
  outline-offset: 2px;
  z-index: 1;
}
#${PANEL_ID} [data-swatch] .planner-ct { padding-left: 2px; flex-shrink: 0; }
#${PANEL_ID} kbd.planner-kb {
  pointer-events: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.35rem;
  height: 1.3rem;
  padding: 0 0.22rem;
  font-size: 9px;
  font-weight: 800;
  font-family: ui-monospace, "SFMono-Regular", Menlo, "Roboto Mono", Consolas, monospace;
  line-height: 1;
  color: #141418;
  background: linear-gradient(180deg, #f7f7f8 0%, #e1e1e4 100%);
  border: 1px solid #8f8f9a;
  border-bottom-color: #6a6a74;
  border-radius: 4px;
  box-shadow: 0 1px 0 rgba(255,255,255,0.65) inset, 0 1px 0 rgba(0,0,0,0.06);
  flex-shrink: 0;
}
#${PANEL_ID} kbd.planner-kb-sm { min-width: 1.15rem; height: 1.2rem; font-size: 8.5px; }
#${PANEL_ID} .planner-hint-box p { margin: 0; }
#${PANEL_ID} .planner-legend-aux { font-size: 6.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8a8a90; }
#${PANEL_ID} .planner-row:last-of-type { margin-bottom: 0 !important; }
#${PANEL_ID} [data-swatch][data-depleted="1"] {
  background: rgba(0,0,0,0.03) !important;
  border: 1px solid rgba(0,0,0,0.05) !important;
  box-shadow: none !important;
  transform: none !important;
  cursor: not-allowed !important;
  opacity: 0.4 !important;
  pointer-events: none !important;
  padding: 10px 12px !important;
  min-height: 40px !important;
}
${activeBlocks}`.replace(/\n\s+\n/g, '\n');
        (document.head || document.documentElement).appendChild(st);
    }

    function reapplySolvedTints() {
        document
            .querySelectorAll(`[data-nyt-ext-solved-words][data-nyt-ext-solved-tinted]`)
            .forEach((el) => {
                const i = parseInt(el.getAttribute('data-nyt-ext-solved-tinted') || '', 10);
                if (Number.isNaN(i) || !PALETTE[i]) return;
                const { fill, edge } = PALETTE[i];
                el.style.setProperty('background', fill, 'important');
                el.style.setProperty('background-color', fill, 'important');
                el.style.setProperty('color', TEXT, 'important');
                el.style.setProperty('border-color', edge, 'important');
            });
    }

    function ensurePanel(board) {
        let panel = document.getElementById(PANEL_ID);
        if (!board || !board.isConnected || !board.parentNode) return null;
        injectPlannerStyles();
        if (!panel) {
            panel = document.createElement('aside');
            panel.id = PANEL_ID;
            panel.setAttribute('role', 'complementary');
            panel.setAttribute('aria-label', 'Group color planner');
            panel.style.cssText = [
                'box-sizing:border-box',
                `width:${PANEL_WIDTH_PX}px`,
                `min-width:${PANEL_WIDTH_PX}px`,
                'padding:13px 12px 12px',
                'background:linear-gradient(180deg,#f9f9fa 0%,#f0f0f2 100%)',
                'border:1px solid rgba(0,0,0,0.08)',
                'border-radius:14px',
                'box-shadow:0 4px 20px rgba(0,0,0,0.07),0 1px 0 rgba(255,255,255,0.6) inset',
                'z-index:4',
                'font-family:"nyt-franklin",Helvetica Neue,Helvetica,sans-serif',
            ].join(';');
            panel.innerHTML = `
                <div class="planner-header" style="font-weight:800;font-size:10px;color:#5c5c62;letter-spacing:0.45px;margin:0 0 10px 0;padding:0 2px;line-height:1.2;text-transform:uppercase;">Planner</div>
                ${PALETTE.map(
                    (p, i) => {
                        const kn = i + 1;
                        return `
                    <div class="planner-row" style="margin:0 0 8px 0;" data-idx="${i}">
                        <button type="button" class="planner-swatch" data-swatch="${i}" data-depleted="0" data-active="0" aria-pressed="false" title="Set active color: ${p.name} (press ${kn} on the keyboard)">
                            <span class="planner-dot" style="width:13px;height:13px;flex-shrink:0;border-radius:3px;border:1px solid rgba(0,0,0,0.1);"></span>
                            <span class="planner-name" style="flex:1;min-width:0;text-align:left;font-weight:600;font-size:12.5px;line-height:1.2;">${p.name}</span>
                            <kbd class="planner-kb planner-kb-sm" aria-hidden="true">${kn}</kbd>
                            <span data-count="${i}" class="planner-ct" style="font-size:10px;font-weight:700;font-variant-numeric:tabular-nums;opacity:0.85;">0/4</span>
                        </button>
                    </div>`;
                    }
                ).join('')}
                <div class="planner-hint-box" style="margin-top:9px;padding:8px 7px 8px 8px;border-radius:8px;background:rgba(0,0,0,0.04);border:1px solid rgba(0,0,0,0.07);">
                    <p style="font-size:7.5px;line-height:1.5;color:#5f5f66;">
                        <span class="planner-legend-aux" style="font-size:6.5px;margin-right:2px;vertical-align:middle;">Press</span>
                        ${[1, 2, 3, 4]
                            .map(
                                (n) => `<kbd class="planner-kb planner-kb-sm" style="margin:0 1px;vertical-align:middle;">${n}</kbd>`
                            )
                            .join(
                                '<span style="color:#b0b0b4;font-size:6px;vertical-align:1px;user-select:none;">&nbsp;·&nbsp;</span>'
                            )} to switch the active color.
                    </p>
                </div>
            `;
            const dots = panel.querySelectorAll('.planner-dot');
            dots.forEach((d, i) => {
                d.style.background = PALETTE[i].fill;
            });
            const names = panel.querySelectorAll('.planner-name');
            names.forEach((n, i) => {
                n.style.setProperty('color', TEXT, 'important');
            });
            panel.addEventListener('click', (e) => {
                const swatch = e.target.closest('[data-swatch]');
                if (!swatch || submitting) return;
                if (swatch.getAttribute('data-depleted') === '1') return;
                const i = parseInt(swatch.dataset.swatch, 10);
                if (i >= 0 && i < 4 && !depleted.has(i)) {
                    activeColorIndex = i;
                    updatePanelUI();
                    paintAllTiles();
                }
            });
        }
        ensureBoardAndPlannerRow(board, panel);
        return panel;
    }

    function getPeerActionButtonHeightPx() {
        const peer =
            document.querySelector(SEL.BOARD)?.querySelector('[data-testid="deselect-btn"]') ||
            document.querySelector('[data-testid="deselect-btn"]') ||
            document.querySelector('[data-testid="shuffle-btn"]');
        if (peer) {
            const h = Math.round(peer.getBoundingClientRect().height);
            if (h > 0) {
                return h;
            }
        }
        return 40;
    }

    function styleGameSubmitButton(btn, { enabled, label }) {
        if (!btn) return;
        btn.setAttribute('data-nyt-ext-styled', '1');
        btn.textContent = label;
        const h = getPeerActionButtonHeightPx();
        const base = [
            'box-sizing:border-box',
            'display:inline-flex',
            'align-items:center',
            'justify-content:center',
            `min-height:${h}px`,
            `height:${h}px`,
            'padding:0 1.1rem',
            'font-family:nyt-franklin,helvetica,arial,sans-serif',
            'font-size:14px',
            'font-weight:600',
            'line-height:1',
            'letter-spacing:0.01em',
            'border-radius:9999px',
            'min-width:8rem',
            'vertical-align:middle',
            'transition:background .15s ease,color .15s ease,box-shadow .15s ease,opacity .15s',
            'outline:none',
        ];
        if (enabled) {
            btn.style.cssText = `${base.join(
                ';'
            )};color:#fff;background:linear-gradient(180deg,#2d2d30 0%,#1a1a1c 55%,#121213 100%);border:1px solid #0a0a0a;box-shadow:0 1px 0 rgba(255,255,255,0.1) inset,0 2px 5px rgba(0,0,0,0.22);cursor:pointer;`;
        } else {
            btn.style.cssText = `${base.join(
                ';'
            )};color:#6e6e6e;background:#e8e8e9;border:1px solid #cacaca;box-shadow:none;cursor:not-allowed;opacity:0.95;`;
        }
    }

    function updatePanelUI() {
        bumpActiveIfDepleted();
        const panel = document.getElementById(PANEL_ID);
        if (!panel) return;

        PALETTE.forEach((_, i) => {
            const swatch = panel.querySelector(`[data-swatch="${i}"]`);
            const cnt = panel.querySelector(`[data-count="${i}"]`);
            const isDep = depleted.has(i);
            if (swatch) {
                if (isDep) {
                    swatch.setAttribute('data-depleted', '1');
                    swatch.setAttribute('data-active', '0');
                    swatch.setAttribute('disabled', 'true');
                    swatch.setAttribute('aria-disabled', 'true');
                    swatch.removeAttribute('aria-pressed');
                    swatch.style.removeProperty('background');
                    swatch.style.removeProperty('border-color');
                } else {
                    swatch.setAttribute('data-depleted', '0');
                    const on = i === activeColorIndex;
                    swatch.setAttribute('data-active', on ? '1' : '0');
                    swatch.setAttribute('aria-pressed', on ? 'true' : 'false');
                    swatch.removeAttribute('disabled');
                    swatch.setAttribute('aria-disabled', 'false');
                    swatch.style.removeProperty('background');
                    swatch.style.removeProperty('border-color');
                }
            }
            if (cnt) {
                if (isDep) {
                    cnt.textContent = '—';
                    cnt.style.setProperty('color', '#9a9a9a', 'important');
                } else {
                    cnt.textContent = `${countForColor(i)}/4`;
                    cnt.style.setProperty('color', '#4a4a4a', 'important');
                }
            }
        });

        const gameSubmit = document.querySelector(SEL.SUBMIT);
        if (gameSubmit) {
            const canSubmit =
                !depleted.has(activeColorIndex) && countForColor(activeColorIndex) === 4;
            if (!submitting) {
                if (canSubmit) {
                    const name = PALETTE[activeColorIndex].name;
                    gameSubmit.disabled = false;
                    styleGameSubmitButton(gameSubmit, {
                        enabled: true,
                        label: `Submit ${name}`,
                    });
                } else if (depleted.size >= 4) {
                    gameSubmit.disabled = true;
                    styleGameSubmitButton(gameSubmit, {
                        enabled: false,
                        label: 'Puzzle',
                    });
                } else {
                    const short = ['Ylw', 'Grn', 'Blu', 'Pur'][activeColorIndex] || 'Grp';
                    const dep = depleted.has(activeColorIndex);
                    gameSubmit.disabled = true;
                    styleGameSubmitButton(gameSubmit, {
                        enabled: false,
                        label: dep ? 'Pick a color' : `Submit (need 4: ${short})`,
                    });
                }
            }
        }
        const gameDeselect = document.querySelector(SEL.DESELECT);
        if (gameDeselect) {
            gameDeselect.removeAttribute('disabled');
            gameDeselect.style.opacity = '1';
        }
    }

    function interceptInput(e) {
        if (submitting) return;
        if (depleted.has(activeColorIndex)) return;
        const label = e.target.closest(SEL.CARD_LABEL);
        if (!label) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.type === 'pointerdown' || e.type === 'mousedown') {
            const word = getWordFromLabel(label);
            if (!word) return;
            syncStateFromPlannerClick(word);
            paintAllTiles();
            updatePanelUI();
        }
    }

    async function submitCurrentActiveColor() {
        if (submitting) return;
        const colorIndex = activeColorIndex;
        if (depleted.has(colorIndex)) return;
        if (countForColor(colorIndex) !== 4) return;
        const words = colorQueues[colorIndex].slice();
        const deselectBtn = document.querySelector(SEL.DESELECT);
        const submitBtn = document.querySelector(SEL.SUBMIT);
        if (!submitBtn) return;
        submitting = true;
        paintAllTiles();
        updatePanelUI();
        try {
            if (deselectBtn) await simulateRealClick(deselectBtn);
            await delay(100);
            const labels = Array.from(document.querySelectorAll(SEL.CARD_LABEL));
            for (const w of words) {
                const target = labels.find((l) => getWordFromLabel(l) === w);
                if (target) {
                    const input = target.querySelector(SEL.CARD_INPUT);
                    if (input && !input.checked) await simulateRealClick(target);
                    await delay(80);
                }
            }
            let tries = 0;
            while (submitBtn.disabled && tries++ < 50) await delay(40);
            if (!submitBtn.disabled) {
                await simulateRealClick(submitBtn);
            }
            await delay(500);
            let wasCorrect = false;
            for (let pass = 0; pass < 24; pass++) {
                if (!wordsStillInPlay(words)) {
                    wasCorrect = true;
                    tintSolvedGroupFor(colorIndex, words);
                    setTimeout(() => tintSolvedGroupFor(colorIndex, words), 400);
                    setTimeout(() => tintSolvedGroupFor(colorIndex, words), 900);
                    setTimeout(() => reapplySolvedTints(), 200);
                    break;
                }
                await delay(100);
            }
            if (wasCorrect) {
                depleted.add(colorIndex);
                colorQueues[colorIndex].length = 0;
                for (const [k, v] of [...assignment.entries()]) {
                    if (v === colorIndex) assignment.delete(k);
                }
                bumpActiveIfDepleted();
            }
        } finally {
            submitting = false;
            pruneGoneWords();
            paintAllTiles();
            updatePanelUI();
        }
    }

    function onGameDeselectClick() {
        if (submitting) return;
        assignment.clear();
        for (const q of colorQueues) q.length = 0;
        queueMicrotask(() => {
            paintAllTiles();
            updatePanelUI();
        });
    }

    function tick() {
        const board = document.querySelector(SEL.BOARD);
        const gameSubmit = document.querySelector(SEL.SUBMIT);
        if (!board || !gameSubmit) return;
        if (!board.isConnected) return;
        ensurePanel(board);
        const gameDeselect = document.querySelector(SEL.DESELECT);
        if (!board.dataset.plannerBound) {
            ['mousedown', 'pointerdown', 'click'].forEach((evt) => {
                board.addEventListener(evt, interceptInput, true);
            });
            window.addEventListener('keydown', (e) => {
                const keyMap = { '1': 0, '2': 1, '3': 2, '4': 3 };
                if (keyMap[e.key] !== undefined && !e.ctrlKey && !e.metaKey && !submitting) {
                    const i = keyMap[e.key];
                    if (!depleted.has(i)) {
                        activeColorIndex = i;
                    } else {
                        activeColorIndex = firstAvailableColorIndex();
                    }
                    updatePanelUI();
                    paintAllTiles();
                }
            });
            gameSubmit.addEventListener(
                'click',
                (e) => {
                    if (submitting) return;
                    if (depleted.has(activeColorIndex)) return;
                    if (countForColor(activeColorIndex) === 4) {
                        e.preventDefault();
                        e.stopImmediatePropagation();
                        e.stopPropagation();
                        void submitCurrentActiveColor();
                    }
                },
                true
            );
            if (gameDeselect) {
                gameDeselect.addEventListener('click', onGameDeselectClick, false);
            }
            board.dataset.plannerBound = 'true';
        }
        pruneGoneWords();
        if (!submitting) {
            paintAllTiles();
        }
        ensureBoardAndPlannerRow(board, document.getElementById(PANEL_ID));
        reapplySolvedTints();
        updatePanelUI();
    }
    setInterval(tick, 500);
    let resizeSyncT;
    window.addEventListener(
        'resize',
        () => {
            clearTimeout(resizeSyncT);
            resizeSyncT = setTimeout(() => {
                const b = document.querySelector(SEL.BOARD);
                const p = document.getElementById(PANEL_ID);
                if (b && p) {
                    ensureBoardAndPlannerRow(b, p);
                }
            }, 120);
        },
        { passive: true }
    );
})();
