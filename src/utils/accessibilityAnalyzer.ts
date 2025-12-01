import {
  AccessibilityIssue,
  ElementFix,
  AccessibilityAnalysis,
} from "../type/accessibility";

// Semantic HTML elements
const SEMANTIC_ELEMENTS = new Set([
  "button",
  "a",
  "input",
  "select",
  "textarea",
  "nav",
  "main",
  "header",
  "footer",
  "article",
  "section",
  "aside",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "form",
  "label",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "th",
  "td",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "figure",
  "figcaption",
  "time",
  "mark",
  "strong",
  "em",
  "blockquote",
  "cite",
  "address",
  "code",
  "pre",
  "abbr",
  "dfn",
]);

// Interactive elements that should have semantic equivalents
const INTERACTIVE_PATTERNS = {
  click: ["onclick", "click", "pointer"],
  keyboard: ["keydown", "keyup", "keypress", "tabindex"],
  focus: ["tabindex", "focus", "blur"],
};

/**
 * Checks if an element is semantic HTML
 */
function isSemanticElement(tagName: string): boolean {
  return SEMANTIC_ELEMENTS.has(tagName);
}

/**
 * Checks if an element requires keyboard support
 */
function requiresKeyboardSupport(element: HTMLElement): boolean {
  const tagName = element.tagName.toLowerCase();

  // Elements that are naturally keyboard accessible
  const naturallyKeyboardAccessible = [
    "button",
    "a",
    "input",
    "select",
    "textarea",
    "details",
    "summary",
  ];

  if (naturallyKeyboardAccessible.includes(tagName)) {
    return false; // Already has keyboard support
  }

  // Check if element has interactive behavior
  const hasClickHandler =
    element.onclick !== null ||
    element.getAttribute("onclick") !== null ||
    element.style.cursor === "pointer" ||
    element.classList.toString().toLowerCase().includes("click") ||
    element.classList.toString().toLowerCase().includes("button");

  const hasTabIndex = element.hasAttribute("tabindex");
  const tabIndexValue = element.getAttribute("tabindex");
  const isFocusable = hasTabIndex && tabIndexValue !== "-1";

  const hasRole = element.hasAttribute("role");
  const interactiveRoles = [
    "button",
    "link",
    "menuitem",
    "option",
    "tab",
    "checkbox",
    "radio",
    "switch",
  ];
  const role = element.getAttribute("role");
  const hasInteractiveRole = role && interactiveRoles.includes(role);

  return hasClickHandler || isFocusable || hasInteractiveRole || false;
}

/**
 * Checks if an element needs an ARIA role
 */
function needsRole(element: HTMLElement, tagName: string): boolean {
  // Semantic elements don't need explicit roles (unless overriding)
  if (isSemanticElement(tagName)) {
    return false;
  }

  // Non-semantic elements used for interactive purposes need roles
  return requiresKeyboardSupport(element);
}

/**
 * Checks if an element is already fully accessible (semantic HTML with proper ARIA)
 * Returns true if the element doesn't need any transformations
 */
function isAlreadyAccessible(element: HTMLElement, tagName: string): boolean {
  // Check if it's a semantic element
  if (!isSemanticElement(tagName)) {
    return false; // Non-semantic elements need transformation
  }

  // For buttons, check if they have accessible name
  if (tagName === "button") {
    const hasAriaLabel = element.hasAttribute("aria-label");
    const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");
    const hasTextContent = (element.textContent?.trim() || "").length > 0;
    const hasTitle = element.hasAttribute("title");

    // Button is accessible if it has any accessible name
    if (hasAriaLabel || hasAriaLabelledBy || hasTextContent || hasTitle) {
      return true; // Already accessible, no need to modify
    }
  }

  // For links, check if they have accessible name
  if (tagName === "a") {
    const hasAriaLabel = element.hasAttribute("aria-label");
    const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");
    const hasTextContent = (element.textContent?.trim() || "").length > 0;
    const hasTitle = element.hasAttribute("title");
    const hasHref = element.hasAttribute("href");

    // Link is accessible if it has accessible name and href
    if (
      hasHref &&
      (hasAriaLabel || hasAriaLabelledBy || hasTextContent || hasTitle)
    ) {
      return true;
    }
  }

  // For form elements, check if they have labels
  if (["input", "select", "textarea"].includes(tagName)) {
    const hasAriaLabel = element.hasAttribute("aria-label");
    const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");
    const inputId = element.getAttribute("id");
    const hasLabel = inputId
      ? document.querySelector(`label[for="${inputId}"]`) !== null
      : false;

    if (hasAriaLabel || hasAriaLabelledBy || hasLabel) {
      return true; // Already has accessible label
    }
  }

  // For images, check if they have alt text
  if (tagName === "img") {
    const hasAlt = element.hasAttribute("alt");
    const hasAriaLabel = element.hasAttribute("aria-label");

    if (hasAlt || hasAriaLabel) {
      return true; // Already has accessible name
    }
  }

  // For headings, they're already accessible if they have text content or aria-label
  if (tagName.match(/^h[1-6]$/)) {
    const hasTextContent = (element.textContent?.trim() || "").length > 0;
    const hasAriaLabel = element.hasAttribute("aria-label");
    const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");

    if (hasTextContent || hasAriaLabel || hasAriaLabelledBy) {
      return true; // Already accessible, explicit role/aria-level is optional
    }
  }

  // For other semantic elements, if they have content or aria-label, they're accessible
  const hasTextContent = (element.textContent?.trim() || "").length > 0;
  const hasAriaLabel = element.hasAttribute("aria-label");
  const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");

  // If it's semantic and has content or label, it's accessible
  if (hasTextContent || hasAriaLabel || hasAriaLabelledBy) {
    return true;
  }

  return false; // Needs transformation
}

/**
 * Checks if an element needs aria-label or aria-labelledby
 */
function needsAriaLabel(
  element: HTMLElement,
  tagName: string
): { needsLabel: boolean; reason: string } {
  const textContent = element.textContent?.trim() || "";
  const hasAriaLabel = element.hasAttribute("aria-label");
  const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");
  const hasVisibleText = textContent.length > 0;

  // Form elements always need labels
  if (["input", "select", "textarea"].includes(tagName)) {
    const inputId = element.getAttribute("id");
    const hasLabel = document.querySelector(`label[for="${inputId}"]`);

    if (!hasAriaLabel && !hasAriaLabelledBy && !hasLabel) {
      return {
        needsLabel: true,
        reason: "Form element requires accessible label",
      };
    }
    return { needsLabel: false, reason: "" };
  }

  // Images need alt text (handled separately)
  if (tagName === "img") {
    return { needsLabel: false, reason: "" };
  }

  // Interactive elements need accessible names
  if (requiresKeyboardSupport(element)) {
    if (!hasAriaLabel && !hasAriaLabelledBy && !hasVisibleText) {
      return {
        needsLabel: true,
        reason: "Interactive element without visible text needs aria-label",
      };
    }
    // Even with text, if it's very long or unclear, aria-label might help
    if (hasVisibleText && textContent.length > 50) {
      return {
        needsLabel: true,
        reason:
          "Interactive element with long text should have concise aria-label",
      };
    }
  }

  return { needsLabel: false, reason: "" };
}

/**
 * Check if element or any ancestor has aria-hidden="true"
 */
function hasAriaHidden(element: HTMLElement): boolean {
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

export function analyzeElement(element: HTMLElement): AccessibilityAnalysis {
  const issues: AccessibilityIssue[] = [];
  const suggestedFix: ElementFix = {
    attributes: {},
    ariaAttributes: {},
    removeAttributes: [],
  };

  // Skip if element or any ancestor has aria-hidden="true"
  if (hasAriaHidden(element)) {
    return {
      element,
      issues: [],
      suggestedFix: {},
      isAccessible: true,
    };
  }

  const tagName = element.tagName.toLowerCase();

  // Early return if element is already fully accessible
  if (isAlreadyAccessible(element, tagName)) {
    return {
      element,
      issues: [],
      suggestedFix: {},
      isAccessible: true,
    };
  }

  const isNonSemantic = !isSemanticElement(tagName);

  // Explicitly flag non-semantic elements (div, span, etc.)
  const isDivOrSpan = tagName === "div" || tagName === "span";

  // Check for interactive behavior
  const hasClickHandler =
    element.onclick !== null ||
    element.getAttribute("onclick") !== null ||
    element.style.cursor === "pointer" ||
    element.classList.toString().toLowerCase().includes("click") ||
    element.classList.toString().toLowerCase().includes("button");

  const hasTabIndex = element.hasAttribute("tabindex");
  const tabIndexValue = element.getAttribute("tabindex");
  const isFocusable = hasTabIndex && tabIndexValue !== "-1";

  // Check for missing ARIA attributes
  const hasRole = element.hasAttribute("role");
  const hasAriaLabel = element.hasAttribute("aria-label");
  const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");

  // 1. Check if element is semantic - flag non-semantic elements
  if (isDivOrSpan) {
    issues.push({
      type: "semantic",
      severity: "info",
      message: `Non-semantic <${tagName}> element detected`,
      suggestion: `Consider using semantic HTML elements like <button>, <nav>, <header>, <main>, <section>, <article>, or <footer>`,
      fix: {},
    });
  }

  // 2. Check ARIA completeness - Does it need role?
  if (needsRole(element, tagName) && !hasRole) {
    const hasHref = element.getAttribute("href") !== null;
    const isAnchor = tagName === "a";

    issues.push({
      type: "role",
      severity: "error",
      message: `Non-semantic <${tagName}> element used for interactive purposes needs ARIA role`,
      suggestion: `Add role="button" or appropriate ARIA role`,
      fix: {
        ariaAttributes: { role: "button" },
      },
    });

    if (!suggestedFix.ariaAttributes) suggestedFix.ariaAttributes = {};
    suggestedFix.ariaAttributes.role = "button";
  }

  // Non-semantic element used for interactive purposes - only check ARIA, don't suggest tag changes
  if (isNonSemantic && (hasClickHandler || isFocusable)) {
    // Only flag as issue but don't suggest tag name change
    issues.push({
      type: "semantic",
      severity: "info",
      message: `Non-semantic <${tagName}> element is being used for interactive purposes`,
      suggestion: `Ensure proper ARIA attributes are present for accessibility`,
      fix: {
        ariaAttributes: {},
      },
    });
  }

  // 3. Check ARIA completeness - Does it need aria-label or aria-labelledby?
  const labelCheck = needsAriaLabel(element, tagName);
  if (labelCheck.needsLabel) {
    const textContent = element.textContent?.trim() || "";

    issues.push({
      type: "aria",
      severity: labelCheck.reason.includes("Form element")
        ? "error"
        : "warning",
      message: labelCheck.reason,
      suggestion: `Add aria-label or aria-labelledby attribute`,
      fix: {
        ariaAttributes: {
          "aria-label": textContent || "Interactive element",
        },
      },
    });

    if (!suggestedFix.ariaAttributes) suggestedFix.ariaAttributes = {};
    suggestedFix.ariaAttributes["aria-label"] =
      textContent || "Interactive element";
  }

  // 4. Check keyboard support requirements
  if (requiresKeyboardSupport(element)) {
    const hasKeyboardHandlers =
      element.onkeydown !== null ||
      element.onkeyup !== null ||
      element.onkeypress !== null ||
      element.getAttribute("onkeydown") !== null ||
      element.getAttribute("onkeyup") !== null ||
      element.getAttribute("onkeypress") !== null;

    // Check if Enter/Space key handlers are present for button-like elements
    const role = element.getAttribute("role");
    const isButtonLike = role === "button" || tagName === "button";

    if (isButtonLike && !hasKeyboardHandlers && !isSemanticElement(tagName)) {
      issues.push({
        type: "interactive",
        severity: "warning",
        message: `Interactive element may require keyboard event handlers (Enter/Space keys)`,
        suggestion: `Add keyboard event handlers for full accessibility support`,
        fix: {},
      });
    }
  }

  // Form elements label check (handled by needsAriaLabel, but add specific fix)
  if (["input", "select", "textarea"].includes(tagName)) {
    const inputElement = element as
      | HTMLInputElement
      | HTMLSelectElement
      | HTMLTextAreaElement;
    const inputId = inputElement.id;
    const hasLabel = document.querySelector(`label[for="${inputId}"]`);

    if (!hasAriaLabel && !hasAriaLabelledBy && !hasLabel && !inputId) {
      if (!suggestedFix.attributes) suggestedFix.attributes = {};
      suggestedFix.attributes.id = `input-${Date.now()}`;
      if (!suggestedFix.ariaAttributes) suggestedFix.ariaAttributes = {};
      const placeholder =
        inputElement instanceof HTMLInputElement ||
        inputElement instanceof HTMLTextAreaElement
          ? inputElement.placeholder
          : null;
      suggestedFix.ariaAttributes["aria-label"] = placeholder || "Form input";
    }
  }

  // Check for images without alt text
  if (tagName === "img") {
    const imgElement = element as HTMLImageElement;
    const alt = imgElement.alt;
    const ariaLabel = imgElement.getAttribute("aria-label");

    if (!alt && !ariaLabel) {
      issues.push({
        type: "label",
        severity: "error",
        message: `Image missing alt text`,
        suggestion: `Add alt attribute describing the image`,
        fix: {
          attributes: { alt: "Image description" },
        },
      });

      if (!suggestedFix.attributes) suggestedFix.attributes = {};
      suggestedFix.attributes.alt = "Image description";
    }
  }

  // Check for heading hierarchy issues and accessible names
  if (tagName.match(/^h[1-6]$/)) {
    const level = parseInt(tagName[1]);
    const previousHeading = findPreviousHeading(element);
    if (previousHeading) {
      const prevLevel = parseInt(previousHeading.tagName[1]);
      if (level > prevLevel + 1) {
        issues.push({
          type: "semantic",
          severity: "warning",
          message: `Heading level jumps from h${prevLevel} to h${level}`,
          suggestion: `Consider using h${prevLevel + 1} to maintain proper heading hierarchy`,
          fix: {},
        });
      }
    }

    // Check if heading has accessible name
    const textContent = element.textContent?.trim() || "";
    const hasAriaLabel = element.hasAttribute("aria-label");
    const hasAriaLabelledBy = element.hasAttribute("aria-labelledby");
    const hasVisibleText = textContent.length > 0;

    // Headings should have accessible names (text content or aria-label)
    if (!hasVisibleText && !hasAriaLabel && !hasAriaLabelledBy) {
      issues.push({
        type: "aria",
        severity: "error",
        message: `Heading element <${tagName}> missing accessible name`,
        suggestion: `Add text content or aria-label attribute to provide accessible name`,
        fix: {
          ariaAttributes: {
            "aria-label": "Heading",
          },
        },
      });

      if (!suggestedFix.ariaAttributes) suggestedFix.ariaAttributes = {};
      suggestedFix.ariaAttributes["aria-label"] = "Heading";
    }

    // Check if heading has explicit ARIA role and level (optional but recommended for clarity)
    const hasExplicitRole = element.hasAttribute("role");
    const hasAriaLevel = element.hasAttribute("aria-level");
    const implicitLevel = level;

    // Don't suggest explicit role/aria-level for headings - they're already semantic
    // Explicit ARIA is optional and can be redundant for semantic elements
    // Only suggest if there's a real accessibility issue
  }

  // Add ARIA grid/table attributes for table cells and grid cells
  if (
    tagName === "td" ||
    tagName === "th" ||
    element.getAttribute("role") === "gridcell" ||
    element.getAttribute("role") === "columnheader" ||
    element.getAttribute("role") === "rowheader"
  ) {
    const gridAttributes = calculateGridAttributes(element);
    if (gridAttributes && Object.keys(gridAttributes).length > 0) {
      if (!suggestedFix.ariaAttributes) suggestedFix.ariaAttributes = {};
      Object.assign(suggestedFix.ariaAttributes, gridAttributes);
    }
  }

  // Check for list items not in list containers
  if (
    tagName === "li" &&
    !["ul", "ol", "menu"].includes(
      element.parentElement?.tagName.toLowerCase() || ""
    )
  ) {
    issues.push({
      type: "semantic",
      severity: "error",
      message: `<li> element must be inside <ul>, <ol>, or <menu>`,
      suggestion: `Wrap in appropriate list container`,
      fix: {},
    });
  }

  const isAccessible =
    issues.filter((i) => i.severity === "error").length === 0;

  return {
    element,
    issues,
    suggestedFix,
    isAccessible,
  };
}

/**
 * Detect sort state for column headers
 * Returns "ascending", "descending", "none", or null if not applicable
 */
function detectSortState(element: HTMLElement): string | null {
  const tagName = element.tagName.toLowerCase();
  const role = element.getAttribute("role");

  // Only apply to column headers
  const isColumnHeader = tagName === "th" || role === "columnheader";
  if (!isColumnHeader) {
    return null;
  }

  // Check if aria-sort already exists
  const existingSort = element.getAttribute("aria-sort");
  if (existingSort) {
    return null; // Already has aria-sort, don't override
  }

  // Check for common sort indicators in class names
  const classList = element.classList.toString().toLowerCase();
  const hasSortClass =
    classList.includes("sort") ||
    classList.includes("sorted") ||
    classList.includes("sortable");

  // Check for data attributes
  const dataSort = element.getAttribute("data-sort");
  const dataSorted = element.getAttribute("data-sorted");

  // Check for click handlers (indicating sortable)
  const hasClickHandler =
    element.onclick !== null ||
    element.getAttribute("onclick") !== null ||
    element.getAttribute("tabindex") !== null;

  // Check text content for sort indicators
  const textContent = element.textContent?.toLowerCase() || "";
  const hasAscIndicator =
    textContent.includes("↑") ||
    textContent.includes("▲") ||
    classList.includes("asc") ||
    classList.includes("ascending") ||
    dataSort === "asc" ||
    dataSort === "ascending" ||
    dataSorted === "asc" ||
    dataSorted === "ascending";
  const hasDescIndicator =
    textContent.includes("↓") ||
    textContent.includes("▼") ||
    classList.includes("desc") ||
    classList.includes("descending") ||
    dataSort === "desc" ||
    dataSort === "descending" ||
    dataSorted === "desc" ||
    dataSorted === "descending";

  // Determine sort state
  if (hasAscIndicator) {
    return "ascending";
  } else if (hasDescIndicator) {
    return "descending";
  } else if (hasSortClass || hasClickHandler || dataSort || dataSorted) {
    // Has sort functionality but direction not clear
    return "none";
  }

  return null; // Not sortable or no indicators found
}

/**
 * Calculate ARIA grid/table attributes for table cells
 * Returns attributes: aria-col, aria-colcount, aria-row, aria-rowcount, aria-index, aria-rowindex, aria-rowspan, aria-rowindextext, aria-sort
 */
function calculateGridAttributes(
  element: HTMLElement
): Record<string, string> | null {
  const attributes: Record<string, string> = {};
  const tagName = element.tagName.toLowerCase();
  const role = element.getAttribute("role");

  // Check if element is a table cell or grid cell
  const isTableCell = tagName === "td" || tagName === "th";
  const isGridCell =
    role === "gridcell" || role === "columnheader" || role === "rowheader";

  if (!isTableCell && !isGridCell) {
    return null;
  }

  // Find the table/grid container
  let container: HTMLElement | null = element.parentElement;
  let tableElement: HTMLElement | null = null;

  while (container) {
    const containerTag = container.tagName.toLowerCase();
    const containerRole = container.getAttribute("role");
    if (
      containerTag === "table" ||
      containerRole === "table" ||
      containerRole === "grid"
    ) {
      tableElement = container;
      break;
    }
    container = container.parentElement;
  }

  if (!tableElement) {
    return null;
  }

  // Find the row (tr or row role)
  let rowElement: HTMLElement | null = element.parentElement;
  while (rowElement) {
    const rowTag = rowElement.tagName.toLowerCase();
    const rowRole = rowElement.getAttribute("role");
    if (rowTag === "tr" || rowRole === "row") {
      break;
    }
    rowElement = rowElement.parentElement;
  }

  if (!rowElement) {
    return null;
  }

  // Calculate column position
  // Get all cells in the row (direct children only, in order)
  const rowCells: HTMLElement[] = [];
  let child: Element | null = rowElement.firstElementChild;
  while (child) {
    const childTag = child.tagName.toLowerCase();
    const childRole = (child as HTMLElement).getAttribute("role");
    if (
      childTag === "td" ||
      childTag === "th" ||
      childRole === "gridcell" ||
      childRole === "columnheader" ||
      childRole === "rowheader"
    ) {
      rowCells.push(child as HTMLElement);
    }
    child = child.nextElementSibling;
  }

  let colIndex = 1;
  for (let i = 0; i < rowCells.length; i++) {
    if (rowCells[i] === element) {
      // Calculate column index by summing colspan of previous cells
      for (let j = 0; j < i; j++) {
        const colspan = parseInt(rowCells[j].getAttribute("colspan") || "1");
        colIndex += colspan;
      }
      break;
    }
  }

  // Get all rows in the table (including tbody, thead, tfoot)
  const allRows = Array.from(
    tableElement.querySelectorAll("tr, [role='row']")
  ) as HTMLElement[];

  // Calculate row position (1-indexed)
  let rowIndex = 1;
  for (let i = 0; i < allRows.length; i++) {
    if (allRows[i] === rowElement) {
      rowIndex = i + 1;
      break;
    }
  }

  // Count total columns in the table
  // Use direct children only for consistency
  let maxCols = 0;
  allRows.forEach((row) => {
    let colCount = 0;
    let cell: Element | null = row.firstElementChild;
    while (cell) {
      const cellTag = cell.tagName.toLowerCase();
      const cellRole = (cell as HTMLElement).getAttribute("role");
      if (
        cellTag === "td" ||
        cellTag === "th" ||
        cellRole === "gridcell" ||
        cellRole === "columnheader" ||
        cellRole === "rowheader"
      ) {
        const colspan = parseInt(
          (cell as HTMLElement).getAttribute("colspan") || "1"
        );
        colCount += colspan;
      }
      cell = cell.nextElementSibling;
    }
    maxCols = Math.max(maxCols, colCount);
  });

  // Count total rows
  const totalRows = allRows.length;

  // Get rowspan
  const rowspan = parseInt(element.getAttribute("rowspan") || "1");

  // Calculate index (1-based position in grid: (row - 1) * colCount + col)
  const index = (rowIndex - 1) * maxCols + colIndex;

  // Generate row index text (human-readable)
  const rowIndexText = `Row ${rowIndex}`;

  // Only add attributes if they're not already present
  if (!element.hasAttribute("aria-col")) {
    attributes["aria-col"] = colIndex.toString();
  }
  if (!element.hasAttribute("aria-colcount")) {
    attributes["aria-colcount"] = maxCols.toString();
  }
  if (!element.hasAttribute("aria-row")) {
    attributes["aria-row"] = rowIndex.toString();
  }
  if (!element.hasAttribute("aria-rowcount")) {
    attributes["aria-rowcount"] = totalRows.toString();
  }
  if (!element.hasAttribute("aria-index")) {
    attributes["aria-index"] = index.toString();
  }
  if (!element.hasAttribute("aria-rowindex")) {
    attributes["aria-rowindex"] = rowIndex.toString();
  }
  if (rowspan > 1 && !element.hasAttribute("aria-rowspan")) {
    attributes["aria-rowspan"] = rowspan.toString();
  }
  if (!element.hasAttribute("aria-rowindextext")) {
    attributes["aria-rowindextext"] = rowIndexText;
  }

  // Add aria-sort for sortable column headers
  const sortState = detectSortState(element);
  if (sortState && !element.hasAttribute("aria-sort")) {
    attributes["aria-sort"] = sortState;
  }

  return Object.keys(attributes).length > 0 ? attributes : null;
}

function findPreviousHeading(element: HTMLElement): HTMLElement | null {
  let current: HTMLElement | null =
    element.previousElementSibling as HTMLElement;
  while (current) {
    if (current.tagName.match(/^H[1-6]$/)) {
      return current;
    }
    current = current.previousElementSibling as HTMLElement;
  }

  // Check parent siblings
  const parent = element.parentElement;
  if (parent) {
    const parentIndex = Array.from(parent.children).indexOf(element);
    for (let i = parentIndex - 1; i >= 0; i--) {
      const sibling = parent.children[i] as HTMLElement;
      if (sibling.tagName.match(/^H[1-6]$/)) {
        return sibling;
      }
    }
  }

  return null;
}

/**
 * Ensure aria-live region exists for announcements
 */
function ensureAriaLiveRegion(): HTMLElement {
  let ariaLiveRegion = document.getElementById("a11y-aria-live-region");
  if (!ariaLiveRegion) {
    ariaLiveRegion = document.createElement("div");
    ariaLiveRegion.id = "a11y-aria-live-region";
    ariaLiveRegion.setAttribute("aria-live", "polite");
    ariaLiveRegion.setAttribute("aria-atomic", "true");
    ariaLiveRegion.className = "sr-only";
    ariaLiveRegion.style.cssText = `
      position: absolute;
      left: -10000px;
      width: 1px;
      height: 1px;
      overflow: hidden;
    `;
    document.body.appendChild(ariaLiveRegion);
  }
  return ariaLiveRegion;
}

export function applyFix(element: HTMLElement, fix: ElementFix): void {
  // Don't apply tag name changes - only check and apply ARIA attributes
  // Tag name changes are disabled per user requirement

  // Skip if element or any ancestor has aria-hidden="true"
  if (hasAriaHidden(element)) {
    return;
  }

  const hasChanges =
    (fix.attributes && Object.keys(fix.attributes).length > 0) ||
    (fix.ariaAttributes && Object.keys(fix.ariaAttributes).length > 0) ||
    (fix.removeAttributes && fix.removeAttributes.length > 0) ||
    fix.textContent !== undefined;

  // Apply attributes
  if (fix.attributes) {
    Object.entries(fix.attributes).forEach(([key, value]) => {
      element.setAttribute(key, value);
    });
  }

  // Apply ARIA attributes
  if (fix.ariaAttributes) {
    Object.entries(fix.ariaAttributes).forEach(([key, value]) => {
      element.setAttribute(key, value);
    });
  }

  // Remove specified attributes
  if (fix.removeAttributes) {
    fix.removeAttributes.forEach((attr) => {
      element.removeAttribute(attr);
    });
  }

  // Update text content if specified
  if (fix.textContent !== undefined) {
    element.textContent = fix.textContent;
  }

  // Announce changes via aria-live
  if (hasChanges) {
    const ariaLiveRegion = ensureAriaLiveRegion();
    const tagName = element.tagName.toLowerCase();
    const ariaCount = fix.ariaAttributes
      ? Object.keys(fix.ariaAttributes).length
      : 0;
    const message =
      ariaCount > 0
        ? `Accessibility fix applied: ${ariaCount} ARIA attribute${ariaCount !== 1 ? "s" : ""} added to ${tagName} element`
        : `Accessibility fix applied to ${tagName} element`;
    ariaLiveRegion.textContent = message;
  }
}

/**
 * Checks if an element is a leaf node (deepest element with no child elements)
 * Only text nodes or no children are allowed
 */
function isLeafElement(element: HTMLElement): boolean {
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
 * Analyzes the entire HTML page and applies ARIA attributes where needed
 * This function processes only the deepest elements (leaf nodes) in the document
 */
export function analyzeAndApplyAriaToPage(): {
  processed: number;
  fixed: number;
  issues: AccessibilityIssue[];
} {
  const processedElements = new WeakSet<HTMLElement>();
  const allIssues: AccessibilityIssue[] = [];
  let processedCount = 0;
  let fixedCount = 0;

  // Get all elements in the document
  const allElements = document.querySelectorAll("*") as NodeListOf<HTMLElement>;

  // Process each element - only process leaf nodes (deepest elements)
  allElements.forEach((element) => {
    // Skip if already processed
    if (processedElements.has(element)) {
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
      processedElements.add(element);
      return;
    }

    // Skip our own UI elements
    if (
      element.closest("#a11y-suggestion-overlay") ||
      element.closest("#a11y-highlight-overlay")
    ) {
      processedElements.add(element);
      return;
    }

    // Skip if element is not connected to the DOM
    if (!element.isConnected) {
      return;
    }

    // Skip if element or any ancestor has aria-hidden="true"
    if (hasAriaHidden(element)) {
      processedElements.add(element);
      return;
    }

    // Only process leaf elements (deepest elements with no child elements)
    if (!isLeafElement(element)) {
      return;
    }

    try {
      // Analyze the element
      const analysis = analyzeElement(element);
      processedCount++;

      // Collect issues
      if (analysis.issues.length > 0) {
        allIssues.push(...analysis.issues);
      }

      // Apply fixes if available
      const fix = analysis.suggestedFix;
      const hasAttributes =
        fix.attributes && Object.keys(fix.attributes).length > 0;
      const hasAriaAttributes =
        fix.ariaAttributes && Object.keys(fix.ariaAttributes).length > 0;
      const hasRemovals =
        fix.removeAttributes && fix.removeAttributes.length > 0;

      if (hasAttributes || hasAriaAttributes || hasRemovals) {
        // Apply the fix
        applyFix(element, fix);
        fixedCount++;
      }

      // Mark as processed
      processedElements.add(element);
    } catch (error) {
      console.error("Error processing element:", error, element);
      // Mark as processed even on error to avoid infinite retry loops
      processedElements.add(element);
    }
  });

  console.log(
    `ARIA Analysis Complete: Processed ${processedCount} leaf elements, Applied fixes to ${fixedCount} elements, Found ${allIssues.length} issues`
  );

  return {
    processed: processedCount,
    fixed: fixedCount,
    issues: allIssues,
  };
}
