(function () {
    const DEF = window.NYT_EXT_DEFAULT_SETTINGS;

    const elPips = document.getElementById('opt-pips');
    const elConnections = document.getElementById('opt-connections');
    const elAutoLast = document.getElementById('opt-auto-last');
    const labelAutoLast = document.getElementById('label-auto-last');

    function syncAutoLastDisabledState() {
        const connOn = elConnections.checked;
        elAutoLast.disabled = !connOn;
        if (!connOn) elAutoLast.checked = false;
        labelAutoLast.classList.toggle('dimmed', !connOn);
    }

    function load() {
        chrome.storage.sync.get(DEF, (stored) => {
            const s = { ...DEF, ...stored };
            elPips.checked = !!s.pipsEnabled;
            elConnections.checked = !!s.connectionsEnabled;
            elAutoLast.checked = !!(s.connectionsEnabled && s.connectionsAutoCompleteLast);
            syncAutoLastDisabledState();
        });
    }

    function save() {
        const conn = elConnections.checked;
        chrome.storage.sync.set({
            pipsEnabled: elPips.checked,
            connectionsEnabled: conn,
            connectionsAutoCompleteLast: conn && elAutoLast.checked,
        });
    }

    elConnections.addEventListener('change', () => {
        syncAutoLastDisabledState();
        save();
    });

    elPips.addEventListener('change', save);
    elAutoLast.addEventListener('change', save);

    load();
})();
