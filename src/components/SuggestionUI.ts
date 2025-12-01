import { AccessibilityAnalysis, ElementFix } from "../type/accessibility";

export class SuggestionUI {
  private overlay: HTMLElement | null = null;
  private currentElement: HTMLElement | null = null;
  private ariaLiveRegion: HTMLElement | null = null;

  show(
    analysis: AccessibilityAnalysis,
    position?: { x: number; y: number }
  ): void {
    this.hide();
    this.currentElement = analysis.element;

    // Ensure aria-live region exists
    this.ensureAriaLiveRegion();

    // Highlight the element first
    this.highlightElement(analysis.element);

    // Get element position for tooltip placement
    const rect = analysis.element.getBoundingClientRect();
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;

    // Position tooltip above the element, centered horizontally
    const tooltipWidth = 320; // Fixed width for consistent positioning
    const tooltipX = rect.left + scrollX + rect.width / 2 - tooltipWidth / 2;
    const tooltipY = rect.top + scrollY - 10; // 10px above the element

    const overlay = document.createElement("div");
    overlay.id = "a11y-suggestion-overlay";
    overlay.style.cssText = `
      position: absolute;
      top: ${tooltipY}px;
      left: ${tooltipX}px;
      width: ${tooltipWidth}px;
      background: white;
      border: 2px solid #3b82f6;
      border-radius: 8px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1), 0 10px 15px rgba(0, 0, 0, 0.1);
      padding: 12px;
      z-index: 1000000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      transform: translateY(-100%);
      margin-top: -8px;
    `;

    // Add tooltip arrow pointing down (will be added after content)
    const arrow = document.createElement("div");
    arrow.style.cssText = `
      position: absolute;
      bottom: -8px;
      left: 50%;
      transform: translateX(-50%);
      width: 0;
      height: 0;
      border-left: 8px solid transparent;
      border-right: 8px solid transparent;
      border-top: 8px solid #3b82f6;
      pointer-events: none;
    `;

    // Status indicator
    const statusDiv = document.createElement("div");
    statusDiv.style.cssText = `
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 10px;
      padding: 6px 8px;
      border-radius: 4px;
      background: ${analysis.isAccessible ? "#d1fae5" : "#fee2e2"};
    `;

    const statusIcon = document.createElement("span");
    statusIcon.textContent = analysis.isAccessible ? "✓" : "⚠";
    statusIcon.style.cssText = `
      font-size: 16px;
      color: ${analysis.isAccessible ? "#059669" : "#dc2626"};
      line-height: 1;
    `;

    const statusText = document.createElement("span");
    statusText.textContent = analysis.isAccessible
      ? "Accessible"
      : `${analysis.issues.length} issue${analysis.issues.length !== 1 ? "s" : ""}`;
    statusText.style.cssText = `
      font-weight: 600;
      font-size: 12px;
      color: ${analysis.isAccessible ? "#059669" : "#dc2626"};
    `;

    statusDiv.appendChild(statusIcon);
    statusDiv.appendChild(statusText);
    overlay.appendChild(statusDiv);

    // Issues list
    if (analysis.issues.length > 0) {
      const issuesDiv = document.createElement("div");
      issuesDiv.style.cssText =
        "margin-bottom: 10px; max-height: 200px; overflow-y: auto;";

      analysis.issues.forEach((issue, index) => {
        const issueDiv = document.createElement("div");
        issueDiv.style.cssText = `
          padding: 6px 8px;
          margin-bottom: 6px;
          border-left: 3px solid ${
            issue.severity === "error"
              ? "#dc2626"
              : issue.severity === "warning"
                ? "#f59e0b"
                : "#3b82f6"
          };
          background: #f9fafb;
        `;

        const severityBadge = document.createElement("span");
        severityBadge.textContent = issue.severity.toUpperCase();
        severityBadge.style.cssText = `
          display: inline-block;
          padding: 2px 4px;
          margin-right: 6px;
          font-size: 9px;
          font-weight: 600;
          text-transform: uppercase;
          border-radius: 2px;
          background: ${
            issue.severity === "error"
              ? "#fee2e2"
              : issue.severity === "warning"
                ? "#fef3c7"
                : "#dbeafe"
          };
          color: ${
            issue.severity === "error"
              ? "#991b1b"
              : issue.severity === "warning"
                ? "#92400e"
                : "#1e40af"
          };
        `;

        const messageDiv = document.createElement("div");
        messageDiv.style.cssText =
          "margin: 2px 0; font-weight: 500; font-size: 12px;";
        messageDiv.textContent = issue.message;

        const suggestionDiv = document.createElement("div");
        suggestionDiv.style.cssText =
          "margin-top: 2px; color: #6b7280; font-size: 11px;";
        suggestionDiv.textContent = `💡 ${issue.suggestion}`;

        issueDiv.appendChild(severityBadge);
        issueDiv.appendChild(messageDiv);
        issueDiv.appendChild(suggestionDiv);
        issuesDiv.appendChild(issueDiv);
      });

      overlay.appendChild(issuesDiv);
    }

    // Action buttons
    const actionsDiv = document.createElement("div");
    actionsDiv.style.cssText = `
      display: flex;
      gap: 6px;
      margin-top: 10px;
    `;

    if (
      analysis.issues.length > 0 &&
      Object.keys(analysis.suggestedFix).length > 0
    ) {
      const applyButton = document.createElement("button");
      applyButton.textContent = "Apply Fix";
      applyButton.style.cssText = `
        flex: 1;
        padding: 6px 12px;
        background: #3b82f6;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-weight: 500;
        font-size: 12px;
        transition: background 0.2s;
      `;
      applyButton.onmouseover = () => {
        applyButton.style.background = "#2563eb";
      };
      applyButton.onmouseout = () => {
        applyButton.style.background = "#3b82f6";
      };
      applyButton.onclick = () => {
        this.applyFix(analysis.suggestedFix);
        if (this.ariaLiveRegion) {
          this.ariaLiveRegion.textContent =
            "Accessibility fix applied successfully";
        }
        this.hide();
      };
      actionsDiv.appendChild(applyButton);
    }

    const dismissButton = document.createElement("button");
    dismissButton.textContent = "Dismiss";
    dismissButton.style.cssText = `
      flex: 1;
      padding: 6px 12px;
      background: #e5e7eb;
      color: #374151;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-weight: 500;
      font-size: 12px;
      transition: background 0.2s;
    `;
    dismissButton.onmouseover = () => {
      dismissButton.style.background = "#d1d5db";
    };
    dismissButton.onmouseout = () => {
      dismissButton.style.background = "#e5e7eb";
    };
    dismissButton.onclick = () => {
      if (this.ariaLiveRegion) {
        this.ariaLiveRegion.textContent = "Suggestion dismissed";
      }
      this.hide();
    };
    actionsDiv.appendChild(dismissButton);

    overlay.appendChild(actionsDiv);
    overlay.appendChild(arrow); // Add arrow at the end

    document.body.appendChild(overlay);

    // Position adjustment to keep within viewport
    // Now we can get accurate measurements after appending
    const overlayRect = overlay.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const elementCenterX = rect.left + scrollX + rect.width / 2;
    let arrowOffset = tooltipWidth / 2; // Default: center of tooltip

    // Adjust horizontal position if tooltip goes off-screen
    if (overlayRect.left < 10) {
      const newLeft = scrollX + 10;
      overlay.style.left = `${newLeft}px`;
      overlay.style.transform = `translateY(-100%)`;
      // Calculate arrow position relative to overlay to point at element center
      arrowOffset = elementCenterX - newLeft;
      arrow.style.left = `${arrowOffset}px`;
      arrow.style.transform = "translateX(-50%)";
    } else if (overlayRect.right > viewportWidth - 10) {
      const newLeft = scrollX + viewportWidth - overlayRect.width - 10;
      overlay.style.left = `${newLeft}px`;
      overlay.style.transform = `translateY(-100%)`;
      // Calculate arrow position relative to overlay to point at element center
      arrowOffset = elementCenterX - newLeft;
      arrow.style.left = `${arrowOffset}px`;
      arrow.style.transform = "translateX(-50%)";
    }

    // Adjust vertical position if tooltip goes above viewport
    if (overlayRect.top < 10) {
      // Position below element instead
      overlay.style.top = `${rect.bottom + scrollY + 10}px`;
      overlay.style.transform = `translateY(0)`;
      // Flip arrow to point up
      arrow.style.bottom = "auto";
      arrow.style.top = "-8px";
      arrow.style.borderTop = "none";
      arrow.style.borderBottom = "8px solid #3b82f6";
      // Recalculate arrow horizontal position
      const newOverlayLeft = parseFloat(overlay.style.left) || tooltipX;
      arrowOffset = elementCenterX - newOverlayLeft;
      arrow.style.left = `${arrowOffset}px`;
      arrow.style.transform = "translateX(-50%)";
    }

    this.overlay = overlay;
  }

  hide(): void {
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
    if (this.currentElement) {
      this.unhighlightElement(this.currentElement);
      this.currentElement = null;
    }
  }

  private ensureAriaLiveRegion(): void {
    if (!this.ariaLiveRegion) {
      this.ariaLiveRegion = document.createElement("div");
      this.ariaLiveRegion.setAttribute("aria-live", "polite");
      this.ariaLiveRegion.setAttribute("aria-atomic", "true");
      this.ariaLiveRegion.className = "sr-only";
      this.ariaLiveRegion.style.cssText = `
        position: absolute;
        left: -10000px;
        width: 1px;
        height: 1px;
        overflow: hidden;
      `;
      document.body.appendChild(this.ariaLiveRegion);
    }
  }

  private highlightElement(element: HTMLElement): void {
    // Store original styles
    const originalOutline = element.style.outline;
    const originalOutlineOffset = element.style.outlineOffset;
    const originalBoxShadow = element.style.boxShadow;
    const originalPosition = element.style.position;
    const originalZIndex = element.style.zIndex;

    // Add outline
    element.style.outline = "3px solid #3b82f6";
    element.style.outlineOffset = "2px";
    element.style.boxShadow = "0 0 0 2px rgba(59, 130, 246, 0.3)";

    // Ensure element is above other content
    if (getComputedStyle(element).position === "static") {
      element.style.position = "relative";
    }
    element.style.zIndex = "999999";

    // Store original values for restoration
    element.dataset.a11yOriginalOutline = originalOutline;
    element.dataset.a11yOriginalOutlineOffset = originalOutlineOffset;
    element.dataset.a11yOriginalBoxShadow = originalBoxShadow;
    element.dataset.a11yOriginalPosition = originalPosition;
    element.dataset.a11yOriginalZIndex = originalZIndex;

    // Create overlay highlight
    const rect = element.getBoundingClientRect();
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;

    const highlightOverlay = document.createElement("div");
    highlightOverlay.id = "a11y-highlight-overlay";
    highlightOverlay.style.cssText = `
      position: absolute;
      top: ${rect.top + scrollY}px;
      left: ${rect.left + scrollX}px;
      width: ${rect.width}px;
      height: ${rect.height}px;
      background: rgba(59, 130, 246, 0.1);
      pointer-events: none;
      z-index: 999998;
    `;
    document.body.appendChild(highlightOverlay);
    element.dataset.a11yHighlightOverlay = "true";
  }

  private unhighlightElement(element: HTMLElement): void {
    // Restore original styles
    const originalOutline = element.dataset.a11yOriginalOutline || "";
    const originalOutlineOffset =
      element.dataset.a11yOriginalOutlineOffset || "";
    const originalBoxShadow = element.dataset.a11yOriginalBoxShadow || "";
    const originalPosition = element.dataset.a11yOriginalPosition || "";
    const originalZIndex = element.dataset.a11yOriginalZIndex || "";

    element.style.outline = originalOutline;
    element.style.outlineOffset = originalOutlineOffset;
    element.style.boxShadow = originalBoxShadow;
    element.style.position = originalPosition;
    element.style.zIndex = originalZIndex;

    // Remove stored data attributes
    delete element.dataset.a11yOriginalOutline;
    delete element.dataset.a11yOriginalOutlineOffset;
    delete element.dataset.a11yOriginalBoxShadow;
    delete element.dataset.a11yOriginalPosition;
    delete element.dataset.a11yOriginalZIndex;
    delete element.dataset.a11yHighlightOverlay;

    // Remove highlight overlay
    const highlightOverlay = document.getElementById("a11y-highlight-overlay");
    if (highlightOverlay) {
      highlightOverlay.remove();
    }
  }

  private applyFix(fix: ElementFix): void {
    if (!this.currentElement) return;

    // Import and use the applyFix function
    import("../utils/accessibilityAnalyzer").then(({ applyFix }) => {
      applyFix(this.currentElement!, fix);
    });
  }
}
