import { analyzeElement, applyFix } from "./accessibilityAnalyzer";
import { ElementFix } from "../type/accessibility";

/**
 * Automatically transforms HTML elements to semantic HTML and adds ARIA attributes
 */
export class HTMLTransformer {
  private observer: MutationObserver | null = null;
  private isTransforming = false;
  private processedElements = new WeakSet<HTMLElement>();
  private altClickEnabled = false;
  private clickHandler: ((e: MouseEvent) => void) | null = null;
  private ariaLiveRegion: HTMLElement | null = null;

  /**
   * Checks if an element is a leaf node (deepest element with no child elements)
   * Only text nodes or no children are allowed
   */
  private isLeafElement(element: HTMLElement): boolean {
    // Check all child nodes
    for (let i = 0; i < element.childNodes.length; i++) {
      const child = element.childNodes[i];
      // If any child is an element node, this is not a leaf
      if (child.nodeType === Node.ELEMENT_NODE) {
        return false;
      }
    }
    // If we get here, all children are text nodes, comments, or there are no children
    return true;
  }

  /**
   * Transform a single element if needed
   * Only processes leaf elements (deepest elements)
   */
  /**
   * Check if element or any ancestor has aria-hidden="true"
   */
  private hasAriaHidden(element: HTMLElement): boolean {
    let current: HTMLElement | null = element;
    while (current) {
      const ariaHidden = current.getAttribute("aria-hidden");
      if (ariaHidden === "true") {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  private transformElement(element: HTMLElement): void {
    // Skip if element is not connected to the DOM
    if (!element.isConnected) {
      return;
    }

    // Skip if already processed or if it's our own UI
    if (
      this.processedElements.has(element) ||
      element.closest("#a11y-suggestion-overlay") ||
      element.closest("#a11y-highlight-overlay")
    ) {
      return;
    }

    // Skip if element or any ancestor has aria-hidden="true"
    if (this.hasAriaHidden(element)) {
      this.processedElements.add(element);
      return;
    }

    // Skip script, style, and other non-content elements
    const tagName = element.tagName.toLowerCase();
    if (
      [
        "script",
        "style",
        "meta",
        "link",
        "title",
        "head",
        "noscript",
        "iframe",
      ].includes(tagName)
    ) {
      // Mark as processed to skip in future
      this.processedElements.add(element);
      return;
    }

    // Only process leaf elements (deepest elements with no child elements)
    if (!this.isLeafElement(element)) {
      return;
    }

    try {
      const analysis = analyzeElement(element);
      const fix = analysis.suggestedFix;

      // Always check if aria-label is missing and add it if needed
      const hasAriaLabel = element.hasAttribute("aria-label");
      const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");
      const hasAriaHidden = element.hasAttribute("aria-hidden");
      // Generate aria-label from available content if missing
      if (!hasAriaLabel && !hasAriaLabelledBy && !hasAriaHidden) {
        const ariaLabel = this.generateAriaLabel(element);
        if (ariaLabel) {
          // Add aria-label to the fix if not already present
          if (!fix.ariaAttributes) {
            fix.ariaAttributes = {};
          }
          if (!fix.ariaAttributes["aria-label"]) {
            fix.ariaAttributes["aria-label"] = ariaLabel;
          }
        }
      }

      // Only apply fixes that have actual changes (skip tag name changes)
      const hasAttributes =
        fix.attributes && Object.keys(fix.attributes).length > 0;
      const hasAriaAttributes =
        fix.ariaAttributes && Object.keys(fix.ariaAttributes).length > 0;
      const hasRemovals =
        fix.removeAttributes && fix.removeAttributes.length > 0;

      if (hasAttributes || hasAriaAttributes || hasRemovals) {
        // Mark as processed before applying fix to avoid infinite loops
        this.processedElements.add(element);

        // Apply the fix (only ARIA attributes, no tag name changes)
        applyFix(element, fix);
      } else {
        // Mark as processed even if no fix was needed
        this.processedElements.add(element);
      }
    } catch (error) {
      console.error("Error transforming element:", error);
      // Mark as processed even on error to avoid infinite retry loops
      this.processedElements.add(element);
    }
  }

  /**
   * Transform all elements in a container
   */
  private transformContainer(container: HTMLElement | Document): void {
    if (this.isTransforming) return;

    this.isTransforming = true;

    try {
      // Get all elements in the container (including the container itself if it's an element)
      const rootElement =
        container instanceof Document ? container.documentElement : container;
      const allElements = rootElement.querySelectorAll(
        "*"
      ) as NodeListOf<HTMLElement>;

      // Process elements in normal order (shallowest to deepest)
      // This ensures parents are processed before children
      // When a parent is replaced, children are moved (not cloned) to preserve transformations
      const elementsArray = Array.from(allElements);

      elementsArray.forEach((element) => {
        // Skip if element is no longer connected (might have been replaced)
        if (element.isConnected && !this.processedElements.has(element)) {
          this.transformElement(element);
        }
      });

      // Also process the root element if it's an HTMLElement (but not body, as it's already processed)
      if (rootElement instanceof HTMLElement && rootElement !== document.body) {
        this.transformElement(rootElement);
      }
    } catch (error) {
      console.error("Error transforming container:", error);
    } finally {
      this.isTransforming = false;
    }
  }

  /**
   * Start automatic transformation
   */
  start(): void {
    if (this.observer) {
      return; // Already started
    }

    // Function to transform the entire page
    const transformEntirePage = () => {
      // Clear processed elements to allow re-processing if needed
      this.processedElements = new WeakSet<HTMLElement>();

      // Transform the entire document
      if (document.documentElement) {
        console.log("Transforming entire page HTML...");
        this.transformContainer(document);
        console.log("Page transformation complete");
      }
    };

    // Transform existing content - wait for page to be ready
    if (
      document.readyState === "complete" ||
      document.readyState === "interactive"
    ) {
      // Page is already loaded, transform immediately
      setTimeout(transformEntirePage, 100);
    } else {
      // Wait for DOM to be ready
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
          setTimeout(transformEntirePage, 100);
        });
      }

      // Also wait for full page load (including images, etc.)
      window.addEventListener("load", () => {
        setTimeout(transformEntirePage, 200);
      });
    }

    // Watch for new elements and changes
    this.observer = new MutationObserver((mutations) => {
      // Debounce to avoid processing too frequently
      if (this.isTransforming) return;

      const newElements: HTMLElement[] = [];

      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const element = node as HTMLElement;

            // Skip our own UI elements
            if (
              element.closest("#a11y-suggestion-overlay") ||
              element.closest("#a11y-highlight-overlay")
            ) {
              return;
            }

            newElements.push(element);

            // Also collect any children
            const children = element.querySelectorAll(
              "*"
            ) as NodeListOf<HTMLElement>;
            children.forEach((child) => {
              if (
                !child.closest("#a11y-suggestion-overlay") &&
                !child.closest("#a11y-highlight-overlay")
              ) {
                newElements.push(child);
              }
            });
          }
        });
      });

      // Process new elements after a short delay to batch changes
      if (newElements.length > 0) {
        setTimeout(() => {
          newElements.forEach((element) => {
            this.transformElement(element);
          });
        }, 50);
      }
    });

    // Start observing the entire document
    this.observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: false, // We don't need to watch attribute changes
    });

    // Enable Alt+Click rewrite when transformer starts
    this.enableAltClickRewrite();

    console.log("HTML transformation started - processing entire page");
  }

  /**
   * Stop automatic transformation
   */
  stop(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }

    // Disable Alt+Click rewrite when transformer stops
    this.disableAltClickRewrite();

    // Clear processed elements cache
    this.processedElements = new WeakSet<HTMLElement>();

    console.log("HTML transformation stopped");
  }

  /**
   * Transform the entire page once (useful for manual triggers)
   */
  transformPage(): void {
    // Clear processed elements to allow re-processing
    this.processedElements = new WeakSet<HTMLElement>();

    if (document.documentElement) {
      console.log("Manually transforming entire page HTML...");
      this.transformContainer(document);
      console.log("Manual page transformation complete");
    }
  }

  /**
   * Enable Alt+Click rewrite functionality
   * When enabled, users can Alt+Click on elements to manually rewrite them
   */
  enableAltClickRewrite(): void {
    if (this.altClickEnabled) {
      return; // Already enabled
    }

    this.altClickEnabled = true;
    this.clickHandler = (e: MouseEvent) => {
      // Only process if Alt key is held
      if (!e.altKey) {
        return;
      }

      // Prevent default behavior
      e.preventDefault();
      e.stopPropagation();

      const target = e.target as HTMLElement;

      // Skip if clicking on our own UI elements
      if (
        target.closest("#a11y-suggestion-overlay") ||
        target.closest("#a11y-highlight-overlay")
      ) {
        return;
      }

      // Skip script, style, and other non-content elements
      const tagName = target.tagName.toLowerCase();
      if (
        [
          "script",
          "style",
          "meta",
          "link",
          "title",
          "head",
          "noscript",
          "iframe",
        ].includes(tagName)
      ) {
        return;
      }

      // Skip if element or any ancestor has aria-hidden="true"
      if (this.hasAriaHidden(target)) {
        this.announceAriaLive(
          "Element is hidden from assistive technologies, skipping ARIA attributes"
        );
        return;
      }

      // Only process leaf elements (deepest elements with no child elements)
      if (!this.isLeafElement(target)) {
        console.log(
          `Alt+Click: Skipping non-leaf element <${tagName}>, only processing deepest elements`
        );
        return;
      }

      // Use the analyzer to determine what ARIA attributes should be added
      try {
        const analysis = analyzeElement(target);
        const fix = analysis.suggestedFix;

        // Only apply ARIA attributes, no tag name changes
        if (fix.ariaAttributes && Object.keys(fix.ariaAttributes).length > 0) {
          // Apply ARIA attributes only
          this.rewriteElement(target, fix);
          this.announceAriaLive(`ARIA attributes added to ${tagName} element`);
          console.log(
            `Alt+Click rewrite: Added ARIA attributes to <${tagName}>`,
            target
          );
        } else {
          this.announceAriaLive(
            `No ARIA attributes needed for ${tagName} element`
          );
          console.log(
            `Alt+Click: No ARIA attributes needed for <${tagName}>`,
            target
          );
        }
      } catch (error) {
        console.error("Error during Alt+Click rewrite:", error);
      }
    };

    // Add event listener with capture to catch events early
    document.addEventListener("click", this.clickHandler, true);
    console.log(
      "Alt+Click rewrite enabled - Hold Alt and click elements to rewrite"
    );
  }

  /**
   * Disable Alt+Click rewrite functionality
   */
  disableAltClickRewrite(): void {
    if (!this.altClickEnabled || !this.clickHandler) {
      return; // Already disabled
    }

    this.altClickEnabled = false;
    document.removeEventListener("click", this.clickHandler, true);
    this.clickHandler = null;
    console.log("Alt+Click rewrite disabled");
  }

  /**
   * Ensure aria-live region exists and announce message
   */
  private announceAriaLive(message: string): void {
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
    this.ariaLiveRegion.textContent = message;
  }

  /**
   * Rewrite a single element based on the suggested fix (ARIA attributes only, no tag changes)
   */
  private rewriteElement(element: HTMLElement, fix: ElementFix): void {
    if (!element.isConnected) {
      return;
    }

    // Skip if element or any ancestor has aria-hidden="true"
    if (this.hasAriaHidden(element)) {
      return;
    }

    // Only apply attributes and ARIA, no tag name changes
    if (fix.attributes) {
      Object.entries(fix.attributes).forEach(([key, value]) => {
        element.setAttribute(key, value);
      });
    }

    if (fix.ariaAttributes) {
      Object.entries(fix.ariaAttributes).forEach(([key, value]) => {
        element.setAttribute(key, value);
      });
    }

    if (fix.removeAttributes) {
      fix.removeAttributes.forEach((attr) => {
        element.removeAttribute(attr);
      });
    }

    // Mark as processed
    this.processedElements.add(element);
  }

  /**
   * Generate an appropriate aria-label for an element based on its content
   */
  private generateAriaLabel(element: HTMLElement): string | null {
    const tagName = element.tagName.toLowerCase();

    // Skip elements that shouldn't have aria-label
    if (
      [
        "script",
        "style",
        "meta",
        "link",
        "title",
        "head",
        "noscript",
        "iframe",
      ].includes(tagName)
    ) {
      return null;
    }

    // Try to get text content first
    const textContent = element.textContent?.trim() || "";
    if (textContent.length > 0) {
      // Use text content, but limit length for aria-label
      return textContent.length > 100
        ? textContent.substring(0, 100).trim() + "..."
        : textContent;
    }

    // Try title attribute
    const title = element.getAttribute("title");
    if (title) {
      return title;
    }

    // Try placeholder for form elements
    if (["input", "textarea"].includes(tagName)) {
      const placeholder = (element as HTMLInputElement | HTMLTextAreaElement)
        .placeholder;
      if (placeholder) {
        return placeholder;
      }
    }

    // Try alt text for images
    if (tagName === "img") {
      const alt = (element as HTMLImageElement).alt;
      if (alt) {
        return alt;
      }
      // If no alt, generate a descriptive label
      const src = (element as HTMLImageElement).src;
      if (src) {
        const filename = src.split("/").pop()?.split("?")[0] || "image";
        return `Image: ${filename}`;
      }
      return "Image";
    }

    // Try to get label from associated label element
    if (["input", "select", "textarea"].includes(tagName)) {
      const id = element.getAttribute("id");
      if (id) {
        const label = document.querySelector(`label[for="${id}"]`);
        if (label) {
          const labelText = label.textContent?.trim();
          if (labelText) {
            return labelText;
          }
        }
      }
      // Check if input is inside a label
      const parentLabel = element.closest("label");
      if (parentLabel) {
        const labelText = parentLabel.textContent?.trim();
        if (labelText) {
          return labelText;
        }
      }
    }

    // Try to get value for input elements
    if (tagName === "input") {
      const input = element as HTMLInputElement;
      const value = input.value;
      if (value) {
        return value;
      }
      const type = input.type;
      if (type) {
        return `${type.charAt(0).toUpperCase() + type.slice(1)} input`;
      }
    }

    // Try to get option text for select elements
    if (tagName === "select") {
      const select = element as HTMLSelectElement;
      const selectedOption = select.options[select.selectedIndex];
      if (selectedOption && selectedOption.text) {
        return selectedOption.text;
      }
      return "Select option";
    }

    // For buttons and links, try to get from data attributes or classes
    if (tagName === "button" || tagName === "a") {
      // Try data-label or data-title
      const dataLabel = element.getAttribute("data-label");
      if (dataLabel) {
        return dataLabel;
      }
      const dataTitle = element.getAttribute("data-title");
      if (dataTitle) {
        return dataTitle;
      }
      // Generate from class names if they're descriptive
      const className = element.className;
      if (className) {
        const classNames = className.split(/\s+/);
        const descriptiveClass = classNames.find(
          (cls) =>
            cls.includes("button") ||
            cls.includes("link") ||
            cls.includes("action") ||
            cls.includes("icon")
        );
        if (descriptiveClass) {
          return descriptiveClass
            .replace(/-/g, " ")
            .replace(/\b\w/g, (l) => l.toUpperCase());
        }
      }
      return tagName === "button" ? "Button" : "Link";
    }

    // For headings, use the heading level
    if (tagName.match(/^h[1-6]$/)) {
      const level = tagName[1];
      return `Heading level ${level}`;
    }

    // For other elements, try to generate from tag name and role
    const role = element.getAttribute("role");
    if (role) {
      return role.charAt(0).toUpperCase() + role.slice(1).replace(/-/g, " ");
    }

    // Default: use tag name
    return tagName.charAt(0).toUpperCase() + tagName.slice(1);
  }
}
