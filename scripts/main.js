/** Defaults for first install; merged with chrome.storage.sync in loadExtensionSettings. */
window.NYT_EXT_DEFAULT_SETTINGS = {
    pipsEnabled: true,
    connectionsEnabled: true,
    connectionsAutoCompleteLast: false,
};

window.NYT_EXT = {
    /**
     * @returns {Promise<{ pipsEnabled: boolean, connectionsEnabled: boolean, connectionsAutoCompleteLast: boolean }>}
     */
    loadExtensionSettings() {
        const defs = window.NYT_EXT_DEFAULT_SETTINGS;
        return new Promise((resolve) => {
            chrome.storage.sync.get(defs, (stored) => {
                resolve({ ...defs, ...stored });
            });
        });
    },

    waitForElement: (selector) => {
        return new Promise(resolve => {
            const el = document.querySelector(selector);
            if (el) return resolve(el);

            const observer = new MutationObserver(() => {
                const el = document.querySelector(selector);
                if (el) {
                    resolve(el);
                    observer.disconnect();
                }
            });

            observer.observe(document.body, { childList: true, subtree: true });
        });
    }
};
