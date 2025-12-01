import "./styles/popup.css";
import {
  ColorAdjustment,
  ColorCustomizationSettings,
} from "./type/accessibility";

/**
 * Check if a page URL is injectable (content scripts can run on it)
 */
function isPageInjectable(url: string): boolean {
  try {
    const urlObj = new URL(url);
    const protocol = urlObj.protocol.toLowerCase();

    // Content scripts cannot run on these protocols
    const blockedProtocols = [
      "chrome:",
      "chrome-extension:",
      "chrome-search:",
      "chrome-devtools:",
      "about:",
    ];

    return !blockedProtocols.includes(protocol);
  } catch (e) {
    // Invalid URL, assume not injectable
    return false;
  }
}

/**
 * Ensure content script is injected on the page
 * Uses programmatic injection as fallback if content script isn't loaded
 */
async function ensureContentScriptInjected(tabId: number): Promise<void> {
  // First, try to ping the content script to see if it's already loaded
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, { action: "getStatus" }, (response) => {
      if (chrome.runtime.lastError) {
        // Content script not loaded, try to inject it programmatically
        chrome.scripting
          .executeScript({
            target: { tabId },
            files: ["content.js"],
          })
          .then(() => {
            // Wait a bit for the script to initialize
            setTimeout(() => resolve(), 100);
          })
          .catch((injectError) => {
            // Injection failed, throw error
            reject(new Error("Could not inject content script"));
          });
      } else {
        // Content script is loaded, we're good
        resolve();
      }
    });
  });
}

// Live update functionality
let liveUpdateInterval: number | null = null;
let currentTabId: number | null = null;

/**
 * Fetch and update live analysis results from content script
 */
async function updateLiveStats(forceRefresh: boolean = false): Promise<void> {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });

  if (!tab?.id || !tab.url || !isPageInjectable(tab.url)) {
    updateLiveStatsUI({
      status: "Not available",
      processed: 0,
      fixed: 0,
      issues: 0,
      timestamp: null,
    });
    return;
  }

  currentTabId = tab.id;

  try {
    await ensureContentScriptInjected(tab.id);
    chrome.tabs.sendMessage(
      tab.id,
      { action: "getAnalysisResults", forceRefresh },
      (response) => {
        if (chrome.runtime.lastError) {
          updateLiveStatsUI({
            status: "Content script not loaded",
            processed: 0,
            fixed: 0,
            issues: 0,
            timestamp: null,
          });
          return;
        }

        if (response && response.success && response.analysis) {
          updateLiveStatsUI({
            status: response.autoTransformEnabled ? "Active" : "Inactive",
            processed: response.analysis.processed,
            fixed: response.analysis.fixed,
            issues: response.analysis.issues,
            timestamp: response.analysis.timestamp,
          });
        } else {
          updateLiveStatsUI({
            status: "No data",
            processed: 0,
            fixed: 0,
            issues: 0,
            timestamp: null,
          });
        }
      }
    );
  } catch (error) {
    console.error("Failed to get analysis results:", error);
    updateLiveStatsUI({
      status: "Error",
      processed: 0,
      fixed: 0,
      issues: 0,
      timestamp: null,
    });
  }
}

/**
 * Update the live stats UI with analysis results
 */
function updateLiveStatsUI(stats: {
  status: string;
  processed: number;
  fixed: number;
  issues: number;
  timestamp: number | null;
}): void {
  const statusEl = document.getElementById("live-stats-status");
  const processedEl = document.getElementById("live-stats-processed");
  const fixedEl = document.getElementById("live-stats-fixed");
  const issuesEl = document.getElementById("live-stats-issues");
  const timestampEl = document.getElementById("live-stats-timestamp");

  if (statusEl) {
    statusEl.textContent = stats.status;
    statusEl.className =
      stats.status === "Active"
        ? "font-medium text-green-600"
        : stats.status === "Not available" || stats.status === "Error"
          ? "font-medium text-red-600"
          : "font-medium text-gray-600";
  }

  if (processedEl) {
    processedEl.textContent = stats.processed.toString();
  }

  if (fixedEl) {
    fixedEl.textContent = stats.fixed.toString();
  }

  if (issuesEl) {
    issuesEl.textContent = stats.issues.toString();
  }

  if (timestampEl && stats.timestamp) {
    const date = new Date(stats.timestamp);
    const timeStr = date.toLocaleTimeString();
    timestampEl.textContent = `Last updated: ${timeStr}`;
  } else if (timestampEl) {
    timestampEl.textContent = "";
  }
}

/**
 * Start live updates polling
 */
function startLiveUpdates(): void {
  // Clear any existing interval
  if (liveUpdateInterval !== null) {
    clearInterval(liveUpdateInterval);
  }

  // Initial update
  updateLiveStats(true);

  // Set up periodic updates every 3 seconds
  liveUpdateInterval = window.setInterval(() => {
    updateLiveStats(false);
  }, 3000);
}

/**
 * Stop live updates polling
 */
function stopLiveUpdates(): void {
  if (liveUpdateInterval !== null) {
    clearInterval(liveUpdateInterval);
    liveUpdateInterval = null;
  }
}

// Listen for tab updates to refresh analysis
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // Only update if it's the current tab and the page has finished loading
  if (
    tabId === currentTabId &&
    changeInfo.status === "complete" &&
    tab.url &&
    isPageInjectable(tab.url)
  ) {
    // Refresh analysis when page finishes loading
    setTimeout(() => {
      updateLiveStats(true);
    }, 2000);
  }
});

document.addEventListener("DOMContentLoaded", () => {
  // Detect and apply dark mode based on system preference for color customization
  function applyDarkModeForColorCustomization() {
    // Check system preference
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  // Apply dark mode on load
  applyDarkModeForColorCustomization();

  // Listen for system theme changes
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyDarkModeForColorCustomization);
  }

  // Start live updates
  startLiveUpdates();

  // Listen for storage changes to update live stats
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes.autoTransformEnabled) {
      // Refresh live stats when auto transform is toggled
      setTimeout(() => {
        updateLiveStats(true);
      }, 500);
    }
  });

  const autoTransformButton = document.getElementById(
    "auto-transform-button"
  ) as HTMLButtonElement | null;
  const autoTransformStatus = document.getElementById(
    "auto-transform-status"
  ) as HTMLDivElement | null;
  const autoTransformStatusText = document.getElementById(
    "auto-transform-status-text"
  ) as HTMLSpanElement | null;

  // Load current status and check if page is injectable
  chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
    const tab = tabs[0];

    // Check if page is injectable
    if (!tab?.url || !isPageInjectable(tab.url)) {
      if (autoTransformStatusText) {
        autoTransformStatusText.textContent =
          "Extension not available on this page";
        autoTransformStatus?.classList.remove(
          "text-green-600",
          "text-gray-600"
        );
        autoTransformStatus?.classList.add("text-red-600");
        autoTransformStatus?.setAttribute(
          "aria-label",
          "Status: Extension not available on this page"
        );
      }
      if (autoTransformButton) autoTransformButton.disabled = true;
      return;
    }

    // Try to ensure content script is injected
    if (tab.id) {
      try {
        await ensureContentScriptInjected(tab.id);
      } catch (error) {
        // If injection fails, show error but don't block UI
        console.error("Failed to inject content script:", error);
      }
    }

    // Load status from storage
    chrome.storage.local.get(["autoTransformEnabled"], (result) => {
      const autoTransformEnabled = result.autoTransformEnabled === true; // Default to disabled
      updateAutoTransformUI(autoTransformEnabled);
    });
  });

  if (autoTransformButton && autoTransformStatus && autoTransformStatusText) {
    autoTransformButton.addEventListener("click", async () => {
      // Update button state for accessibility
      autoTransformButton.setAttribute("aria-busy", "true");
      autoTransformButton.setAttribute("aria-disabled", "true");
      autoTransformButton.disabled = true;

      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });

      if (!tab.id || !tab.url) {
        // Reset button state if no tab found
        autoTransformButton.setAttribute("aria-busy", "false");
        autoTransformButton.setAttribute("aria-disabled", "false");
        autoTransformButton.disabled = false;
        autoTransformStatusText.textContent = "No active tab found";
        autoTransformStatus.className = "mt-2.5 text-xs text-red-600";
        autoTransformStatus.setAttribute(
          "aria-label",
          "Status: No active tab found"
        );
        return;
      }

      // Check if page is injectable
      if (!isPageInjectable(tab.url)) {
        autoTransformButton.setAttribute("aria-busy", "false");
        autoTransformButton.setAttribute("aria-disabled", "false");
        autoTransformButton.disabled = false;
        autoTransformStatusText.textContent =
          "Extension not available on this page";
        autoTransformStatus.className = "mt-2.5 text-xs text-red-600";
        autoTransformStatus.setAttribute(
          "aria-label",
          "Status: Extension not available on this page"
        );
        return;
      }

      // Get current status
      chrome.storage.local.get(["autoTransformEnabled"], async (result) => {
        const currentStatus = result.autoTransformEnabled === true;
        const newStatus = !currentStatus;

        // Update storage
        chrome.storage.local.set({ autoTransformEnabled: newStatus });

        // Store tab.id in a const to ensure TypeScript knows it's defined
        const tabId = tab.id;
        if (!tabId) {
          // Reset button state if no tab ID
          autoTransformButton.setAttribute("aria-busy", "false");
          autoTransformButton.setAttribute("aria-disabled", "false");
          autoTransformButton.disabled = false;
          autoTransformStatusText.textContent = "No active tab found";
          autoTransformStatus.className = "mt-2.5 text-xs text-red-600";
          autoTransformStatus.setAttribute(
            "aria-label",
            "Status: No active tab found"
          );
          // Revert storage change
          chrome.storage.local.set({
            autoTransformEnabled: currentStatus,
          });
          return;
        }

        // Try to inject content script if needed, then send message
        try {
          await ensureContentScriptInjected(tabId);

          // Send message to content script
          chrome.tabs.sendMessage(
            tabId,
            { action: "toggleAutoTransform" },
            (response) => {
              // Reset button state
              autoTransformButton.setAttribute("aria-busy", "false");
              autoTransformButton.setAttribute("aria-disabled", "false");
              autoTransformButton.disabled = false;

              // Check for runtime errors
              if (chrome.runtime.lastError) {
                autoTransformStatusText.textContent =
                  "Extension not available on this page";
                autoTransformStatus.className = "mt-2.5 text-xs text-red-600";
                autoTransformStatus.setAttribute(
                  "aria-label",
                  "Status: Extension not available on this page"
                );
                // Revert storage change
                chrome.storage.local.set({
                  autoTransformEnabled: currentStatus,
                });
                return;
              }

              if (response && response.success) {
                updateAutoTransformUI(newStatus);
                // Refresh live stats after toggling
                updateLiveStats(true);
              } else {
                autoTransformStatusText.textContent =
                  "Error toggling auto transformation";
                autoTransformStatus.className = "mt-2.5 text-xs text-red-600";
                autoTransformStatus.setAttribute(
                  "aria-label",
                  "Status: Error toggling auto transformation"
                );
              }
            }
          );
        } catch (error) {
          // Reset button state on error
          autoTransformButton.setAttribute("aria-busy", "false");
          autoTransformButton.setAttribute("aria-disabled", "false");
          autoTransformButton.disabled = false;
          autoTransformStatusText.textContent =
            "Extension not available on this page";
          autoTransformStatus.className = "mt-2.5 text-xs text-red-600";
          autoTransformStatus.setAttribute(
            "aria-label",
            "Status: Extension not available on this page"
          );
          // Revert storage change
          chrome.storage.local.set({
            autoTransformEnabled: currentStatus,
          });
        }
      });
    });
  }

  function updateAutoTransformUI(isEnabled: boolean): void {
    if (
      !autoTransformButton ||
      !autoTransformStatus ||
      !autoTransformStatusText
    )
      return;

    if (isEnabled) {
      autoTransformButton.textContent = "Disable Auto Transform";
      autoTransformButton.className =
        "w-full py-2.5 px-2.5 bg-red-500 text-white border-none rounded cursor-pointer text-sm font-medium hover:bg-red-600 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2";
      autoTransformStatusText.textContent =
        "Auto transformation is enabled. ARIA attributes are automatically added to HTML elements for improved accessibility.";
      autoTransformStatus.className = "mt-2.5 text-xs text-green-600";
      autoTransformStatus.setAttribute(
        "aria-label",
        "Status: Auto transformation is enabled"
      );
    } else {
      autoTransformButton.textContent = "Enable Auto Transform";
      autoTransformButton.className =
        "w-full py-2.5 px-2.5 bg-blue-500 text-white border-none rounded cursor-pointer text-sm font-medium hover:bg-blue-600 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2";
      autoTransformStatusText.textContent =
        "Auto transformation is disabled. Click to automatically convert HTML to semantic HTML and add ARIA attributes.";
      autoTransformStatus.className = "mt-2.5 text-xs text-gray-600";
      autoTransformStatus.setAttribute(
        "aria-label",
        "Status: Auto transformation is disabled"
      );
    }
  }

  // Color customization functionality - simple RGB channel adjustments
  const colorEnabledButton = document.getElementById(
    "color-enabled"
  ) as HTMLButtonElement | null;
  const resetColorButton = document.getElementById(
    "reset-color-button"
  ) as HTMLButtonElement | null;
  const colorControls = document.getElementById(
    "color-controls"
  ) as HTMLDivElement | null;

  // Get default adjustments (full intensity for all channels)
  function getDefaultAdjustments(): ColorAdjustment {
    return {
      red: 255,
      green: 255,
      blue: 255,
    };
  }

  // Convert RGB value (0-255) to hex code for a specific channel
  function rgbToHexChannel(
    value: number,
    channel: "red" | "green" | "blue"
  ): string {
    const clamped = Math.max(0, Math.min(255, Math.round(value)));
    const hex = clamped.toString(16).padStart(2, "0").toUpperCase();

    if (channel === "red") {
      return `#${hex}0000`;
    } else if (channel === "green") {
      return `#00${hex}00`;
    } else {
      return `#0000${hex}`;
    }
  }

  // Extract channel value (0-255) from hex code
  function hexToRgbChannel(
    hex: string,
    channel: "red" | "green" | "blue"
  ): number {
    // Remove # if present
    const cleanHex = hex.replace("#", "").toUpperCase();

    // Validate hex format (6 characters)
    if (!/^[0-9A-F]{6}$/.test(cleanHex)) {
      return 255; // Default to full intensity if invalid
    }

    let value: number;
    if (channel === "red") {
      value = parseInt(cleanHex.substring(0, 2), 16);
    } else if (channel === "green") {
      value = parseInt(cleanHex.substring(2, 4), 16);
    } else {
      value = parseInt(cleanHex.substring(4, 6), 16);
    }

    return Math.max(0, Math.min(255, value));
  }

  // Validate hex color code format
  function isValidHexColor(hex: string): boolean {
    const cleanHex = hex.replace("#", "");
    return /^[0-9A-Fa-f]{6}$/.test(cleanHex);
  }

  // Normalize settings to ensure all properties exist
  function normalizeSettings(
    settings: Partial<ColorCustomizationSettings> | null | undefined
  ): ColorCustomizationSettings {
    const defaultAdjustments = getDefaultAdjustments();

    if (!settings) {
      return {
        enabled: false,
        adjustments: defaultAdjustments,
        hue: 0,
        contrast: 100,
      };
    }

    // Handle migration from old 3x3 matrix format to new simple format
    let adjustments: ColorAdjustment;
    if (settings.adjustments) {
      // Check if it's old format (nested object) or new format (simple numbers)
      if (typeof settings.adjustments.red === "object") {
        // Old format - convert to new format (use diagonal values)
        const oldAdj = settings.adjustments as any;
        adjustments = {
          red: oldAdj.red?.red ?? defaultAdjustments.red,
          green: oldAdj.green?.green ?? defaultAdjustments.green,
          blue: oldAdj.blue?.blue ?? defaultAdjustments.blue,
        };
      } else {
        // New format
        adjustments = {
          red: settings.adjustments.red ?? defaultAdjustments.red,
          green: settings.adjustments.green ?? defaultAdjustments.green,
          blue: settings.adjustments.blue ?? defaultAdjustments.blue,
        };
      }
    } else {
      adjustments = defaultAdjustments;
    }

    return {
      enabled: settings.enabled ?? false,
      adjustments,
      hue: settings.hue ?? 0,
      contrast: settings.contrast ?? 100,
    };
  }

  // Function to update color enabled button UI
  function updateColorEnabledButtonUI(isEnabled: boolean): void {
    if (!colorEnabledButton) return;

    if (isEnabled) {
      colorEnabledButton.textContent = "Disable Color Customization";
      colorEnabledButton.className =
        "w-full py-2.5 px-2.5 bg-red-500 dark:bg-red-600 text-white border-none rounded cursor-pointer text-sm font-medium hover:bg-red-600 dark:hover:bg-red-700 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 dark:focus:ring-red-400 focus:ring-offset-2 dark:focus:ring-offset-gray-900";
    } else {
      colorEnabledButton.textContent = "Enable Color Customization";
      colorEnabledButton.className =
        "w-full py-2.5 px-2.5 bg-blue-500 dark:bg-blue-600 text-white border-none rounded cursor-pointer text-sm font-medium hover:bg-blue-600 dark:hover:bg-blue-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 focus:ring-offset-2 dark:focus:ring-offset-gray-900";
    }
  }

  // Explicitly enable channel inputs on initial load (they should always be editable)
  const redChannelInput = document.getElementById(
    "red-channel-input"
  ) as HTMLInputElement | null;
  const greenChannelInput = document.getElementById(
    "green-channel-input"
  ) as HTMLInputElement | null;
  const blueChannelInput = document.getElementById(
    "blue-channel-input"
  ) as HTMLInputElement | null;

  if (redChannelInput) {
    redChannelInput.disabled = false;
  }
  if (greenChannelInput) {
    greenChannelInput.disabled = false;
  }
  if (blueChannelInput) {
    blueChannelInput.disabled = false;
  }

  // Load color customization settings
  chrome.storage.local.get(["colorCustomization"], (result) => {
    const settings = normalizeSettings(result.colorCustomization);

    updateColorEnabledButtonUI(settings.enabled ?? false);
    updateColorInputs(settings);
    updateColorControlsState(settings.enabled ?? false);
  });

  // Update input values and display
  function updateColorInputs(settings: ColorCustomizationSettings): void {
    // Normalize settings to ensure all properties exist
    const normalizedSettings = normalizeSettings(settings);
    const adjustments = normalizedSettings.adjustments;

    // Update hue and contrast
    const hueInput = document.getElementById(
      "hue-input"
    ) as HTMLInputElement | null;
    const contrastInput = document.getElementById(
      "contrast-input"
    ) as HTMLInputElement | null;

    if (hueInput) {
      hueInput.value = (normalizedSettings.hue ?? 0).toString();
    }
    if (contrastInput) {
      contrastInput.value = (normalizedSettings.contrast ?? 100).toString();
    }

    // Update RGB channel inputs and value displays (using hex codes)
    const channels = ["red", "green", "blue"] as const;
    channels.forEach((channel) => {
      const input = document.getElementById(
        `${channel}-channel-input`
      ) as HTMLInputElement | null;
      const valueDisplay = document.getElementById(
        `${channel}-channel-value`
      ) as HTMLElement | null;

      const value = adjustments[channel];
      const hexCode = rgbToHexChannel(value, channel);

      if (input) {
        input.value = hexCode;
      }
      if (valueDisplay) {
        valueDisplay.textContent = hexCode;
      }
    });
  }

  // Update color controls enabled/disabled state
  // Note: Hex code inputs (red, green, blue channels) remain enabled so users can edit them
  // even when color customization is disabled
  function updateColorControlsState(enabled: boolean): void {
    // Only disable hue and contrast inputs, not the hex code inputs
    const hueInput = document.getElementById(
      "hue-input"
    ) as HTMLInputElement | null;
    const contrastInput = document.getElementById(
      "contrast-input"
    ) as HTMLInputElement | null;

    if (hueInput) {
      hueInput.disabled = !enabled;
    }
    if (contrastInput) {
      contrastInput.disabled = !enabled;
    }

    // Reset button should be disabled when color customization is off
    if (resetColorButton) {
      resetColorButton.disabled = !enabled;
    }

    // Hex code inputs (red-channel-input, green-channel-input, blue-channel-input)
    // remain enabled at all times so users can edit them before enabling
    const redChannelInput = document.getElementById(
      "red-channel-input"
    ) as HTMLInputElement | null;
    const greenChannelInput = document.getElementById(
      "green-channel-input"
    ) as HTMLInputElement | null;
    const blueChannelInput = document.getElementById(
      "blue-channel-input"
    ) as HTMLInputElement | null;

    if (redChannelInput) {
      redChannelInput.disabled = false;
    }
    if (greenChannelInput) {
      greenChannelInput.disabled = false;
    }
    if (blueChannelInput) {
      blueChannelInput.disabled = false;
    }
  }

  // Save color settings and notify content script (only for current active tab)
  function saveColorSettings(settings: ColorCustomizationSettings): void {
    chrome.storage.local.set({ colorCustomization: settings }, () => {
      // Only notify the current active tab, not all tabs
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        const tab = tabs[0];
        if (tab?.id && tab.url && isPageInjectable(tab.url)) {
          try {
            await ensureContentScriptInjected(tab.id);
            chrome.tabs.sendMessage(
              tab.id,
              {
                action: "updateColorAdjustments",
                adjustments: settings.enabled ? settings.adjustments : null,
                hue: settings.enabled ? settings.hue : null,
                contrast: settings.enabled ? settings.contrast : null,
              },
              () => {
                // Ignore errors (tab might not have content script loaded)
                if (chrome.runtime.lastError) {
                  // Silently fail - content script will load settings on next load
                }
              }
            );
          } catch (error) {
            // Silently fail if injection fails
            console.warn(
              "Failed to inject content script for color customization:",
              error
            );
          }
        }
      });
    });
  }

  // Handle color enabled button
  if (colorEnabledButton) {
    colorEnabledButton.addEventListener("click", () => {
      chrome.storage.local.get(["colorCustomization"], (result) => {
        const currentSettings = normalizeSettings(result.colorCustomization);
        const currentEnabled = currentSettings.enabled ?? false;
        const newEnabled = !currentEnabled;

        const newSettings: ColorCustomizationSettings = {
          ...currentSettings,
          enabled: newEnabled,
        };

        updateColorEnabledButtonUI(newEnabled);
        updateColorControlsState(newEnabled);
        saveColorSettings(newSettings);
      });
    });
  }

  // Handle RGB channel input updates (using hex codes)
  function setupChannelInput(channel: "red" | "green" | "blue"): void {
    const inputId = `${channel}-channel-input`;
    const valueDisplayId = `${channel}-channel-value`;

    const input = document.getElementById(inputId) as HTMLInputElement | null;
    const valueDisplay = document.getElementById(
      valueDisplayId
    ) as HTMLElement | null;

    if (!input) return;

    // Function to update channel value from hex code
    const updateChannelValue = (hexValue: string) => {
      // Ensure hex code has # prefix and is uppercase
      let cleanHex = hexValue.trim().toUpperCase();
      if (!cleanHex.startsWith("#")) {
        cleanHex = "#" + cleanHex;
      }

      // Validate hex format
      if (!isValidHexColor(cleanHex)) {
        // If invalid, restore to current value
        chrome.storage.local.get(["colorCustomization"], (result) => {
          const currentSettings = normalizeSettings(result.colorCustomization);
          const currentValue = currentSettings.adjustments[channel];
          const validHex = rgbToHexChannel(currentValue, channel);
          input.value = validHex;
          if (valueDisplay) {
            valueDisplay.textContent = validHex;
          }
        });
        return;
      }

      // Extract channel value from hex
      const channelValue = hexToRgbChannel(cleanHex, channel);

      // Update display
      input.value = cleanHex;
      if (valueDisplay) {
        valueDisplay.textContent = cleanHex;
      }

      // Save settings
      chrome.storage.local.get(["colorCustomization"], (result) => {
        const currentSettings = normalizeSettings(result.colorCustomization);

        const newSettings: ColorCustomizationSettings = {
          ...currentSettings,
          adjustments: {
            ...currentSettings.adjustments,
            [channel]: channelValue,
          },
        };

        saveColorSettings(newSettings);
      });
    };

    // Handle input field changes
    input.addEventListener("input", () => {
      updateChannelValue(input.value);
    });

    // Handle blur event to validate and format hex code
    input.addEventListener("blur", () => {
      let hexValue = input.value.trim().toUpperCase();

      // Add # if missing
      if (!hexValue.startsWith("#")) {
        hexValue = "#" + hexValue;
      }

      // Validate and update
      if (isValidHexColor(hexValue)) {
        input.value = hexValue;
        if (valueDisplay) {
          valueDisplay.textContent = hexValue;
        }
        updateChannelValue(hexValue);
      } else {
        // Restore to current valid value
        chrome.storage.local.get(["colorCustomization"], (result) => {
          const currentSettings = normalizeSettings(result.colorCustomization);
          const currentValue = currentSettings.adjustments[channel];
          const validHex = rgbToHexChannel(currentValue, channel);
          input.value = validHex;
          if (valueDisplay) {
            valueDisplay.textContent = validHex;
          }
        });
      }
    });
  }

  // Handle hue input
  const hueInput = document.getElementById(
    "hue-input"
  ) as HTMLInputElement | null;
  if (hueInput) {
    hueInput.addEventListener("input", () => {
      const value = parseInt(hueInput.value, 10) || 0;
      const clampedValue = Math.max(-180, Math.min(180, value));
      if (clampedValue !== value) {
        hueInput.value = clampedValue.toString();
      }

      chrome.storage.local.get(["colorCustomization"], (result) => {
        const currentSettings = normalizeSettings(result.colorCustomization);

        const newSettings: ColorCustomizationSettings = {
          ...currentSettings,
          hue: clampedValue,
        };

        saveColorSettings(newSettings);
      });
    });

    hueInput.addEventListener("blur", () => {
      const value = parseInt(hueInput.value, 10) || 0;
      const clampedValue = Math.max(-180, Math.min(180, value));
      hueInput.value = clampedValue.toString();
    });
  }

  // Handle contrast input
  const contrastInput = document.getElementById(
    "contrast-input"
  ) as HTMLInputElement | null;
  if (contrastInput) {
    contrastInput.addEventListener("input", () => {
      const value = parseInt(contrastInput.value, 10) || 100;
      const clampedValue = Math.max(0, Math.min(200, value));
      if (clampedValue !== value) {
        contrastInput.value = clampedValue.toString();
      }

      chrome.storage.local.get(["colorCustomization"], (result) => {
        const currentSettings = normalizeSettings(result.colorCustomization);

        const newSettings: ColorCustomizationSettings = {
          ...currentSettings,
          contrast: clampedValue,
        };

        saveColorSettings(newSettings);
      });
    });

    contrastInput.addEventListener("blur", () => {
      const value = parseInt(contrastInput.value, 10) || 100;
      const clampedValue = Math.max(0, Math.min(200, value));
      contrastInput.value = clampedValue.toString();
    });
  }

  // Setup RGB channel inputs
  setupChannelInput("red");
  setupChannelInput("green");
  setupChannelInput("blue");

  // Handle reset button
  if (resetColorButton) {
    resetColorButton.addEventListener("click", () => {
      const defaultAdjustments = getDefaultAdjustments();
      const defaultSettings: ColorCustomizationSettings = {
        enabled: false,
        adjustments: defaultAdjustments,
        hue: 0,
        contrast: 100,
      };

      updateColorInputs(defaultSettings);

      chrome.storage.local.get(["colorCustomization"], (result) => {
        const currentSettings = normalizeSettings(result.colorCustomization);

        const newSettings: ColorCustomizationSettings = {
          ...currentSettings,
          adjustments: defaultAdjustments,
          hue: 0,
          contrast: 100,
        };

        saveColorSettings(newSettings);
      });
    });
  }

  // Cleanup live updates when popup closes
  window.addEventListener("beforeunload", () => {
    stopLiveUpdates();
  });
});
