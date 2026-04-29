(async function initPips() {
    const settings = await window.NYT_EXT.loadExtensionSettings();
    if (!settings.pipsEnabled) {
        return;
    }

    const TRAY_CONTAINER = '[class*="Tray-module_trayContainer__"]';
    const TRAY_INNER = '[class*="Tray-module_tray__"]';
    const HALF_SELECTOR = '[class*="Domino-module_halfDomino__"]';
    const DOT_SELECTOR = '[class*="Domino-module_dot__"]';

    let lastDominoCount = -1;
    let lastTrayElement = null;
    let gameActive = true;

    function getVisuals(count) {
        if (count === 0) return { pill: 'transparent', text: '#dcdcdc' };
        if (count === 1) return { pill: '#e74c3c', text: 'white' };
        if (count >= 3) return { pill: '#27ae60', text: 'white' };
        return { pill: '#121213', text: 'white' };
    }

    function isEndGameUIVisible() {
        const resultsSelectors = [
            '[class*="results"]',
            '[class*="Results"]',
            '[class*="resultsButton"]',
            '[data-testid*="results"]',
            '[data-testid*="Results"]',
        ];
        for (const sel of resultsSelectors) {
            if (document.querySelector(sel)) return true;
        }

        // Complete puzzle shows a "View Results" CTA before/without a results class name
        const ctaRoots = document.querySelectorAll(
            'button, a[href], [role="button"]'
        );
        for (const el of ctaRoots) {
            const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
            if (/^view results\b/i.test(text)) return true;
        }

        return false;
    }

    // --- GAME STATE DETECTION (ROBUST) ---
    function computeGameState() {
        const tray = document.querySelector(TRAY_INNER);
        if (!tray) return false;

        if (isEndGameUIVisible()) return false;

        // Do not treat an empty tray as game over: domino halves can be
        // absent from the tray while pieces are still being placed or the
        // DOM briefly repaints.

        const computed = window.getComputedStyle(tray);
        if (computed.pointerEvents === "none") return false;

        return true;
    }

    // --- WATCH DOM CHANGES INSTEAD OF POLLING ONLY ---
    const observer = new MutationObserver(() => {
        gameActive = computeGameState();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    /** Keep the chart as the immediate next sibling of the domino tray so flex order stays correct across modes (row vs row-reverse, new mounts). */
    function placeInventoryAfterTray(trayContainer, box) {
        const tray = document.querySelector(TRAY_INNER);
        if (tray && tray.parentNode) {
            if (tray.nextSibling !== box) {
                tray.parentNode.insertBefore(box, tray.nextSibling);
            }
            return;
        }
        if (trayContainer && !trayContainer.contains(box)) {
            trayContainer.appendChild(box);
        }
    }

    function createInventoryBox(parent) {
        let box = document.getElementById('pips-inventory-box');

        parent.style.setProperty('display', 'flex', 'important');
        parent.style.setProperty('flex-direction', 'row', 'important');
        parent.style.setProperty('align-items', 'center', 'important');
        parent.style.setProperty('overflow', 'visible', 'important');

        if (!box) {
            box = document.createElement('div');
            box.id = 'pips-inventory-box';

            box.style.cssText = `
            flex-direction: column;
            width: 88px;

            background: #fafafa;
            border: 1px solid rgba(0,0,0,0.06);
            border-radius: 6px;

            padding: 6px;
            box-sizing: border-box;

            font-family: "nyt-franklin", system-ui, sans-serif;
            pointer-events: none;

            flex-shrink: 0;

            box-shadow: 1px 0 3px rgba(0,0,0,0.05);

            transition: transform 0.2s ease;
            transform: translateX(4px);

            display: none;
        `;

            box.innerHTML = `<div id="pips-inventory-content"></div>`;
            placeInventoryAfterTray(parent, box);
            lastDominoCount = -1;
        } else if (!parent.contains(box)) {
            // Mode switch replaced the tray container; the old node may be detached.
            placeInventoryAfterTray(parent, box);
            lastDominoCount = -1;
            lastTrayElement = null;
        }
    }

    function refreshInventory() {
        const box = document.getElementById('pips-inventory-box');
        const display = document.getElementById('pips-inventory-content');
        const tray = document.querySelector(TRAY_INNER);
        const trayContainer = document.querySelector(TRAY_CONTAINER);

        if (!box || !display) return;

        // Hide when inactive first: when the inner tray is gone (post-game), !tray
        // used to make us return before this and left the box stuck visible.
        if (!gameActive) {
            box.style.display = 'none';
            return;
        }

        if (!tray || !trayContainer) return;

        if (tray !== lastTrayElement) {
            lastTrayElement = tray;
            lastDominoCount = -1;
        }

        box.style.display = 'flex';

        const halves = tray.querySelectorAll(HALF_SELECTOR);
        if (halves.length === lastDominoCount) return;
        lastDominoCount = halves.length;

        const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

        halves.forEach(half => {
            const dots = half.querySelectorAll(DOT_SELECTOR);
            if (dots.length <= 6) counts[dots.length]++;
        });

        let html = `<div style="display:flex;flex-direction:column;gap:1px;">`;

        for (let i = 0; i <= 6; i++) {
            const count = counts[i];
            const theme = getVisuals(count);
            const bg = i % 2 ? 'rgba(0,0,0,0.025)' : 'transparent';

            html += `
                <div style="
                    display:flex;
                    justify-content:space-between;
                    align-items:center;
                    padding:4px 6px;
                    background:${bg};
                    border-radius:4px;
                ">
                    <span style="
                        font-size:13px;
                        font-weight:700;
                        color:${count > 0 ? '#2a2a2a' : '#d0d0d0'};
                    ">
                        ${i}●
                    </span>

                    <span style="
                        font-size:11px;
                        font-weight:800;
                        background:${theme.pill};
                        color:${theme.text};
                        padding:1px 6px;
                        border-radius:999px;
                    ">
                        ${count}
                    </span>
                </div>`;
        }

        display.innerHTML = html;
    }

    gameActive = computeGameState();

    setInterval(() => {
        const trayContainer = document.querySelector(TRAY_CONTAINER);
        if (!trayContainer) return;

        // Must run even when Tray-module_tray__ is gone (finished puzzle); otherwise
        // gameActive never updates and the inventory stays visible forever.
        gameActive = computeGameState();

        createInventoryBox(trayContainer);
        const box = document.getElementById('pips-inventory-box');
        if (box) placeInventoryAfterTray(trayContainer, box);
        refreshInventory();
    }, 500);

})();
