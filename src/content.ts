import { analyzeAndApplyAriaToPage } from "./utils/accessibilityAnalyzer";
import { HTMLTransformer } from "./utils/htmlTransformer";
import { ColorTransformer } from "./utils/colorTransformer";
import { ColorAdjustment } from "./type/accessibility";

console.log("A11y Chrome Extension content script loaded");

let autoTransformEnabled = false;
let htmlTransformer: HTMLTransformer | null = null;
let colorTransformer: ColorTransformer | null = null;
let lastAnalysisResult: {
  processed: number;
  fixed: number;
  issues: number;
  timestamp: number;
} | null = null;

// Process entire page for ARIA attributes on initial load
const processPageOnLoad = () => {
  const runAnalysis = () => {
    const result = analyzeAndApplyAriaToPage();
    // Store latest analysis result for live updates
    lastAnalysisResult = {
      processed: result.processed,
      fixed: result.fixed,
      issues: result.issues.length,
      timestamp: Date.now(),
    };
  };

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    setTimeout(() => {
      console.log(
        "Initial page load: Analyzing entire HTML for ARIA attributes..."
      );
      runAnalysis();
    }, 1000); // Wait a bit for page to fully render
  } else {
    window.addEventListener("load", () => {
      setTimeout(() => {
        console.log(
          "Page loaded: Analyzing entire HTML for ARIA attributes..."
        );
        runAnalysis();
      }, 1000);
    });
  }
};

processPageOnLoad();

// Sync with storage (asynchronous, won't block initialization)
chrome.storage.local.get(
  ["autoTransformEnabled", "colorCustomization"],
  (result) => {
    autoTransformEnabled = result.autoTransformEnabled === true;
    if (autoTransformEnabled) {
      initAutoTransform();
    }

    // Initialize color transformer
    initColorTransformer();

    // Note: Color customization is not auto-applied on page load
    // It only applies when explicitly enabled for this tab via the popup
  }
);

// Listen for storage changes (e.g., when settings are updated in popup)
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local") {
    // Note: Color customization changes are handled via direct messages
    // to ensure they only apply to the tab where the popup is open

    // Handle auto transform changes
    if (changes.autoTransformEnabled) {
      autoTransformEnabled = changes.autoTransformEnabled.newValue === true;
      if (autoTransformEnabled) {
        initAutoTransform();
      } else {
        cleanupAutoTransform();
      }
    }
  }
});

// Listen for enable/disable messages
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "toggleAutoTransform") {
    autoTransformEnabled = !autoTransformEnabled;
    chrome.storage.local.set({ autoTransformEnabled: autoTransformEnabled });

    if (autoTransformEnabled) {
      initAutoTransform();
    } else {
      cleanupAutoTransform();
    }

    sendResponse({ success: true, autoTransformEnabled: autoTransformEnabled });
  } else if (message.action === "getStatus") {
    sendResponse({
      autoTransformEnabled: autoTransformEnabled,
    });
  } else if (message.action === "getAnalysisResults") {
    // Run fresh analysis if requested or if no cached results exist
    if (message.forceRefresh || !lastAnalysisResult) {
      const result = analyzeAndApplyAriaToPage();
      lastAnalysisResult = {
        processed: result.processed,
        fixed: result.fixed,
        issues: result.issues.length,
        timestamp: Date.now(),
      };
    }
    sendResponse({
      success: true,
      analysis: lastAnalysisResult,
      autoTransformEnabled: autoTransformEnabled,
    });
  } else if (message.action === "updateColorAdjustments") {
    if (message.adjustments) {
      applyColorAdjustments(
        message.adjustments,
        message.hue ?? null,
        message.contrast ?? null
      );
    } else {
      removeColorAdjustments();
    }
    sendResponse({ success: true });
  }
  return true;
});

function initAutoTransform(): void {
  if (htmlTransformer) {
    return; // Already initialized
  }

  htmlTransformer = new HTMLTransformer();

  // Start transformation - this will process the entire page
  htmlTransformer.start();

  // Function to analyze and apply ARIA to entire page
  const processEntirePage = () => {
    console.log("Analyzing entire page HTML for ARIA attributes...");
    const result = analyzeAndApplyAriaToPage();
    console.log(
      `Page ARIA analysis complete: ${result.processed} elements processed, ${result.fixed} elements fixed`
    );
    // Store latest analysis result for live updates
    lastAnalysisResult = {
      processed: result.processed,
      fixed: result.fixed,
      issues: result.issues.length,
      timestamp: Date.now(),
    };
  };

  // Process the entire page when ready
  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    // Wait a bit for dynamic content to load
    setTimeout(() => {
      processEntirePage();
      htmlTransformer?.transformPage();
    }, 500);
  } else {
    // Wait for DOM to be ready
    document.addEventListener("DOMContentLoaded", () => {
      setTimeout(processEntirePage, 100);
    });

    // Also wait for full page load (including images, etc.)
    window.addEventListener("load", () => {
      setTimeout(processEntirePage, 200);
    });
  }

  console.log("Auto HTML transformation enabled - processing entire page");
}

function cleanupAutoTransform(): void {
  if (htmlTransformer) {
    htmlTransformer.stop();
    htmlTransformer = null;
  }
  console.log("Auto HTML transformation disabled");
}

// Initialize color transformer
function initColorTransformer(): void {
  if (!colorTransformer) {
    colorTransformer = new ColorTransformer();
  }
}

// Apply color adjustments
function applyColorAdjustments(
  adjustments: ColorAdjustment,
  hue: number | null = null,
  contrast: number | null = null
): void {
  if (!colorTransformer) {
    initColorTransformer();
  }
  if (colorTransformer) {
    colorTransformer.applyAdjustments(adjustments, hue, contrast);
  }
}

// Remove color adjustments
function removeColorAdjustments(): void {
  if (colorTransformer) {
    colorTransformer.removeAdjustments();
  }
}

// Watch for DOM changes and update analysis results
let observer: MutationObserver | null = null;

function startDOMObserver(): void {
  if (observer || !document.body) {
    return;
  }

  observer = new MutationObserver(() => {
    // Debounce analysis updates to avoid excessive processing
    // Update analysis on DOM changes regardless of auto transform state
    // so that live stats can reflect current page state
    if (
      !lastAnalysisResult ||
      Date.now() - lastAnalysisResult.timestamp > 2000
    ) {
      setTimeout(() => {
        const result = analyzeAndApplyAriaToPage();
        lastAnalysisResult = {
          processed: result.processed,
          fixed: result.fixed,
          issues: result.issues.length,
          timestamp: Date.now(),
        };
      }, 1000);
    }
  });

  // Start observing DOM changes
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: false,
  });
}

// Start observer when DOM is ready
if (document.body) {
  startDOMObserver();
} else {
  const checkBody = setInterval(() => {
    if (document.body) {
      startDOMObserver();
      clearInterval(checkBody);
    }
  }, 100);
}

// Cleanup on page unload
window.addEventListener("beforeunload", () => {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  cleanupAutoTransform();
  removeColorAdjustments();
});
