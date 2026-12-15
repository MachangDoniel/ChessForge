import type { ExtensionMessage } from './types';

void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.runtime.onMessage.addListener((raw, sender) => {
  const msg = raw as ExtensionMessage;
  if (msg.type === 'OVERLAY_UPDATE') {
    void chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
      const tabId = tabs[0]?.id;
      if (tabId !== undefined) {
        void chrome.tabs.sendMessage(tabId, msg).catch(() => {});
      }
    });
  } else if (msg.type === 'REQUEST_BOARD_STATE' && !sender.tab) {
    void chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
      const tabId = tabs[0]?.id;
      if (tabId !== undefined) {
        void chrome.tabs.sendMessage(tabId, msg).catch(() => {});
      }
    });
  }
});
