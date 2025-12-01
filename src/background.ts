chrome.runtime.onInstalled.addListener(() => {
  console.log("Extension installed");
  // Set default state: extension enabled by default
  chrome.storage.local.get(
    ["a11yEnabled", "autoTransformEnabled"],
    (result) => {
      if (result.a11yEnabled === undefined) {
        chrome.storage.local.set({ a11yEnabled: true });
      }
      if (result.autoTransformEnabled === undefined) {
        chrome.storage.local.set({ autoTransformEnabled: false });
      }
    }
  );
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id) {
    chrome.tabs.sendMessage(tab.id, { action: "toggle" }, (response) => {
      if (chrome.runtime.lastError) {
        // Content script might not be loaded or page doesn't support it
        console.log(
          "Could not send message to content script:",
          chrome.runtime.lastError.message
        );
        return;
      }
    });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "getData") {
    chrome.storage.local.get(["data"], (result) => {
      sendResponse({ data: result.data });
    });
    return true;
  }

  if (message.action === "setData") {
    chrome.storage.local.set({ data: message.data }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
});
