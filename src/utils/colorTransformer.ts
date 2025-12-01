import { ColorAdjustment } from "../type/accessibility";

/**
 * Applies color transformations to the page by finding and transforming
 * color properties (background-color, border-color, color, etc.)
 * to help color-blind users distinguish colors better
 */
export class ColorTransformer {
  private styleElement: HTMLStyleElement | null = null;
  private adjustments: ColorAdjustment | null = null;
  private hue: number = 0;
  private contrast: number = 100;
  private transformedElements: WeakMap<
    HTMLElement,
    Map<string, { value: string; wasInline: boolean }>
  > = new WeakMap();
  private observer: MutationObserver | null = null;
  private isApplyingChanges: boolean = false; // Flag to prevent recursive processing

  /**
   * Apply color adjustments by finding and transforming color properties
   */
  applyAdjustments(
    adjustments: ColorAdjustment | null,
    hue: number | null = null,
    contrast: number | null = null
  ): void {
    this.adjustments = adjustments;
    if (hue !== null) this.hue = hue;
    if (contrast !== null) this.contrast = contrast;

    // Remove existing style element if it exists
    if (this.styleElement) {
      this.styleElement.remove();
      this.styleElement = null;
    }

    // Stop observer if it exists
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }

    // If no adjustments, restore original colors and return
    if (!adjustments) {
      this.restoreOriginalColors();
      return;
    }

    // Check if it's default values (all channels at 255) and no hue/contrast changes
    // Handle both old 3x3 matrix format and new simple format
    let isIdentity = false;
    if (typeof adjustments.red === "number") {
      // New simple format
      isIdentity =
        Math.abs(adjustments.red - 255) < 0.1 &&
        Math.abs(adjustments.green - 255) < 0.1 &&
        Math.abs(adjustments.blue - 255) < 0.1 &&
        Math.abs(this.hue) < 0.1 &&
        Math.abs(this.contrast - 100) < 0.1;
    } else {
      // Old 3x3 matrix format (for backward compatibility)
      const oldAdj = adjustments as any;
      isIdentity =
        Math.abs(oldAdj.red?.red - 255) < 0.1 &&
        Math.abs(oldAdj.red?.green) < 0.1 &&
        Math.abs(oldAdj.red?.blue) < 0.1 &&
        Math.abs(oldAdj.green?.red) < 0.1 &&
        Math.abs(oldAdj.green?.green - 255) < 0.1 &&
        Math.abs(oldAdj.green?.blue) < 0.1 &&
        Math.abs(oldAdj.blue?.red) < 0.1 &&
        Math.abs(oldAdj.blue?.green) < 0.1 &&
        Math.abs(oldAdj.blue?.blue - 255) < 0.1 &&
        Math.abs(this.hue) < 0.1 &&
        Math.abs(this.contrast - 100) < 0.1;
    }

    if (isIdentity) {
      this.restoreOriginalColors();
      return;
    }

    // Process all elements on the page
    this.processAllElements();

    // Watch for new elements and style changes
    this.observer = new MutationObserver((mutations) => {
      // Skip processing if we're currently applying our own changes
      if (this.isApplyingChanges) {
        return;
      }

      // Use requestAnimationFrame to debounce and batch mutations
      requestAnimationFrame(() => {
        // Double-check flag after animation frame
        if (this.isApplyingChanges) {
          return;
        }

        mutations.forEach((mutation) => {
          if (mutation.type === "childList") {
            mutation.addedNodes.forEach((node) => {
              if (node.nodeType === Node.ELEMENT_NODE) {
                this.processElement(node as HTMLElement);
                // Also process children
                const children = (node as HTMLElement).querySelectorAll("*");
                children.forEach((child) =>
                  this.processElement(child as HTMLElement)
                );
              }
            });
          } else if (
            mutation.type === "attributes" &&
            mutation.target.nodeType === Node.ELEMENT_NODE
          ) {
            const target = mutation.target as HTMLElement;
            // Only process style changes for elements we haven't already transformed
            // This prevents processing our own style modifications
            if (
              mutation.attributeName === "style" &&
              !this.transformedElements.has(target)
            ) {
              // Only process if element is not already being tracked by us
              // This helps avoid processing our own style modifications
              this.processElement(target);
            }
            // For other attribute changes (class, etc.), only process if not already tracked
            else if (
              (mutation.attributeName?.includes("color") ||
                mutation.attributeName?.includes("palett")) &&
              !this.transformedElements.has(target)
            ) {
              this.processElement(target);
            }
          }
        });
      });
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class"],
    });
  }

  /**
   * Process all elements on the page
   */
  private processAllElements(): void {
    // Set flag to prevent observer from processing during batch operation
    this.isApplyingChanges = true;

    try {
      // Temporarily disconnect observer to avoid recursive triggers
      if (this.observer) {
        this.observer.disconnect();
      }

      const allElements = document.querySelectorAll(
        "*"
      ) as NodeListOf<HTMLElement>;
      allElements.forEach((element) => {
        // Skip our own UI elements
        if (
          element.closest("#a11y-suggestion-overlay") ||
          element.closest("#a11y-highlight-overlay") ||
          element.id === "a11y-color-transform" ||
          element.hasAttribute("data-a11y-extension")
        ) {
          return;
        }
        this.processElement(element);
      });
    } finally {
      // Re-enable observer after batch processing
      this.isApplyingChanges = false;

      // Reconnect observer if it was disconnected
      if (this.observer && document.body) {
        this.observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["style", "class"],
        });
      }
    }
  }

  /**
   * Process a single element to find and transform color properties
   */
  private processElement(element: HTMLElement): void {
    try {
      if (!this.adjustments || !element || !element.isConnected) {
        return;
      }

      // Skip our own UI elements
      if (
        element.closest("#a11y-suggestion-overlay") ||
        element.closest("#a11y-highlight-overlay") ||
        element.id === "a11y-color-transform" ||
        element.hasAttribute("data-a11y-extension")
      ) {
        return;
      }

      // Get all CSS properties that might contain colors
      const colorProperties = this.findColorProperties(element);

      if (!colorProperties || colorProperties.size === 0) {
        return;
      }

      // Store original values if not already stored
      if (!this.transformedElements.has(element)) {
        this.transformedElements.set(element, new Map());
      }

      const originalValues = this.transformedElements.get(element);
      if (!originalValues) {
        return;
      }

      // Transform each color property
      colorProperties.forEach((colorData, property) => {
        try {
          if (!colorData || typeof colorData.value !== "string") {
            return;
          }

          const { value: colorValue, wasInline } = colorData;

          // Store original if not already stored
          if (!originalValues.has(property)) {
            originalValues.set(property, { value: colorValue, wasInline });
          }

          // Transform the color
          const transformedColor = this.transformColor(colorValue);
          if (transformedColor && transformedColor !== colorValue) {
            this.applyColorToElement(element, property, transformedColor);
          }
        } catch (error) {
          console.error(
            "Error processing color property:",
            error,
            property,
            colorData
          );
        }
      });
    } catch (error) {
      console.error("Error processing element:", error, element);
    }
  }

  /**
   * Find all color-related CSS properties on an element
   * Returns a map of property name to { value, wasInline }
   */
  private findColorProperties(
    element: HTMLElement
  ): Map<string, { value: string; wasInline: boolean }> {
    const colorProperties = new Map<
      string,
      { value: string; wasInline: boolean }
    >();
    const computedStyle = window.getComputedStyle(element);

    // List of CSS properties that contain colors
    const colorPropertyNames = [
      "color",
      "background-color",
      "border-color",
      "border-top-color",
      "border-right-color",
      "border-bottom-color",
      "border-left-color",
      "border-block-start-color",
      "border-block-end-color",
      "border-inline-start-color",
      "border-inline-end-color",
      "outline-color",
      "text-decoration-color",
      "text-emphasis-color",
      "caret-color",
      "accent-color",
      "column-rule-color",
    ];

    // First check inline styles (these take priority)
    if (element.style) {
      for (let i = 0; i < element.style.length; i++) {
        const prop = element.style[i];
        if (
          (prop.includes("-color") || prop.includes("-palett")) &&
          this.isColorValue(element.style.getPropertyValue(prop))
        ) {
          const value = element.style.getPropertyValue(prop);
          colorProperties.set(prop, { value: value.trim(), wasInline: true });
        }
      }
    }

    // Then check computed styles for properties not already found in inline styles
    colorPropertyNames.forEach((prop) => {
      if (!colorProperties.has(prop)) {
        const value = computedStyle.getPropertyValue(prop);
        if (value && this.isColorValue(value)) {
          colorProperties.set(prop, { value: value.trim(), wasInline: false });
        }
      }
    });

    // Check CSS custom properties (variables) that might contain colors
    const allStyles = element.getAttribute("style") || "";
    const cssVarRegex = /--[\w-]*(?:color|palett)[\w-]*:\s*([^;]+)/gi;
    let match;
    while ((match = cssVarRegex.exec(allStyles)) !== null) {
      const varName = match[0].split(":")[0].trim();
      const varValue = match[1].trim();
      if (this.isColorValue(varValue)) {
        colorProperties.set(varName, { value: varValue, wasInline: true });
      }
    }

    // Check computed CSS variables (only if not already in inline styles)
    const cssVars = this.getCSSVariables(element);
    cssVars.forEach((value, varName) => {
      if (
        !colorProperties.has(varName) &&
        (varName.includes("color") || varName.includes("palett")) &&
        this.isColorValue(value)
      ) {
        colorProperties.set(varName, { value, wasInline: false });
      }
    });

    return colorProperties;
  }

  /**
   * Get CSS custom properties (variables) from an element
   */
  private getCSSVariables(element: HTMLElement): Map<string, string> {
    const variables = new Map<string, string>();
    const computedStyle = window.getComputedStyle(element);

    // Get all CSS variables from computed style
    // Note: This is a simplified approach - we'll check common patterns
    const style = element.getAttribute("style") || "";
    const varRegex = /--([\w-]+):\s*([^;]+)/g;
    let match;
    while ((match = varRegex.exec(style)) !== null) {
      const varName = `--${match[1]}`;
      const varValue = match[2].trim();
      variables.set(varName, varValue);
    }

    return variables;
  }

  /**
   * Check if a value is a valid color
   */
  private isColorValue(value: string): boolean {
    if (
      !value ||
      value === "none" ||
      value === "transparent" ||
      value === "inherit" ||
      value === "initial" ||
      value === "unset"
    ) {
      return false;
    }

    // Check for common color formats
    const colorPatterns = [
      /^#[0-9a-f]{3,8}$/i, // Hex colors
      /^rgb\(/i, // RGB
      /^rgba\(/i, // RGBA
      /^hsl\(/i, // HSL
      /^hsla\(/i, // HSLA
      /^hwb\(/i, // HWB
      /^lab\(/i, // LAB
      /^lch\(/i, // LCH
      /^oklab\(/i, // OKLAB
      /^oklch\(/i, // OKLCH
      /^var\(/i, // CSS variables (might contain colors)
    ];

    return colorPatterns.some((pattern) => pattern.test(value.trim()));
  }

  /**
   * Transform a color value using the RGB matrix
   */
  private transformColor(colorValue: string): string | null {
    if (!this.adjustments || !colorValue) {
      return null;
    }

    try {
      // Parse color to RGB
      const rgb = this.parseColorToRGB(colorValue);
      if (!rgb || !Array.isArray(rgb) || rgb.length !== 3) {
        return null;
      }

      // Don't transform pure black (0, 0, 0) or pure white (255, 255, 255)
      const [r, g, b] = rgb;
      const isBlack = r === 0 && g === 0 && b === 0;
      const isWhite = r === 255 && g === 255 && b === 255;
      if (isBlack || isWhite) {
        return colorValue; // Return original color unchanged
      }

      // Apply matrix transformation
      const transformed = this.applyMatrix(rgb);
      if (
        !transformed ||
        !Array.isArray(transformed) ||
        transformed.length !== 3
      ) {
        return null;
      }

      // Apply hue rotation if needed
      let finalRGB = transformed;
      if (Math.abs(this.hue) > 0.1) {
        const hueRotated = this.applyHueRotation(finalRGB, this.hue);
        if (
          hueRotated &&
          Array.isArray(hueRotated) &&
          hueRotated.length === 3
        ) {
          finalRGB = hueRotated;
        }
      }

      // Apply contrast if needed
      if (Math.abs(this.contrast - 100) > 0.1) {
        const contrasted = this.applyContrast(finalRGB, this.contrast);
        if (
          contrasted &&
          Array.isArray(contrasted) &&
          contrasted.length === 3
        ) {
          finalRGB = contrasted;
        }
      }

      // Convert back to original format
      return this.rgbToColorString(finalRGB, colorValue);
    } catch (error) {
      console.error("Error transforming color:", error, colorValue);
      return null;
    }
  }

  /**
   * Parse a color string to RGB values [r, g, b] (0-255)
   */
  private parseColorToRGB(colorValue: string): [number, number, number] | null {
    try {
      if (!colorValue || typeof colorValue !== "string") {
        return null;
      }

      const trimmed = colorValue.trim();
      if (!trimmed) {
        return null;
      }

      // Handle hex colors
      if (trimmed.startsWith("#")) {
        return this.parseHexColor(trimmed);
      }

      // Handle rgb/rgba
      const rgbMatch = trimmed.match(/rgba?\(([^)]+)\)/i);
      if (rgbMatch && rgbMatch[1]) {
        const values = rgbMatch[1]
          .split(",")
          .map((v) => {
            const parsed = parseFloat(v.trim());
            return isNaN(parsed) ? 0 : parsed;
          })
          .filter((v) => !isNaN(v));
        if (values.length >= 3) {
          return [
            Math.max(0, Math.min(255, Math.round(values[0]))),
            Math.max(0, Math.min(255, Math.round(values[1]))),
            Math.max(0, Math.min(255, Math.round(values[2]))),
          ];
        }
      }

      // Handle hsl/hsla
      const hslMatch = trimmed.match(/hsla?\(([^)]+)\)/i);
      if (hslMatch && hslMatch[1]) {
        const values = hslMatch[1]
          .split(",")
          .map((v) => {
            const parsed = parseFloat(v.trim());
            return isNaN(parsed) ? 0 : parsed;
          })
          .filter((v) => !isNaN(v));
        if (values.length >= 3) {
          return this.hslToRgb(values[0], values[1], values[2]);
        }
      }

      // Handle CSS variables - try to resolve
      if (trimmed.startsWith("var(")) {
        // For now, skip CSS variables as they're complex to resolve
        return null;
      }

      // Handle named colors
      const namedColor = this.namedColorToRGB(trimmed);
      if (namedColor) {
        return namedColor;
      }

      return null;
    } catch (error) {
      console.error("Error parsing color to RGB:", error, colorValue);
      return null;
    }
  }

  /**
   * Parse hex color to RGB
   */
  private parseHexColor(hex: string): [number, number, number] | null {
    try {
      if (!hex || typeof hex !== "string" || !hex.startsWith("#")) {
        return null;
      }

      let hexValue = hex.slice(1);
      if (hexValue.length === 3) {
        hexValue = hexValue
          .split("")
          .map((c) => c + c)
          .join("");
      }
      if (hexValue.length === 6) {
        const r = parseInt(hexValue.slice(0, 2), 16);
        const g = parseInt(hexValue.slice(2, 4), 16);
        const b = parseInt(hexValue.slice(4, 6), 16);
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
          return [
            Math.max(0, Math.min(255, r)),
            Math.max(0, Math.min(255, g)),
            Math.max(0, Math.min(255, b)),
          ];
        }
      }
      return null;
    } catch (error) {
      console.error("Error parsing hex color:", error, hex);
      return null;
    }
  }

  /**
   * Convert HSL to RGB
   */
  private hslToRgb(h: number, s: number, l: number): [number, number, number] {
    s /= 100;
    l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0,
      g = 0,
      b = 0;

    if (0 <= h && h < 60) {
      r = c;
      g = x;
      b = 0;
    } else if (60 <= h && h < 120) {
      r = x;
      g = c;
      b = 0;
    } else if (120 <= h && h < 180) {
      r = 0;
      g = c;
      b = x;
    } else if (180 <= h && h < 240) {
      r = 0;
      g = x;
      b = c;
    } else if (240 <= h && h < 300) {
      r = x;
      g = 0;
      b = c;
    } else if (300 <= h && h < 360) {
      r = c;
      g = 0;
      b = x;
    }

    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  /**
   * Convert named color to RGB
   */
  private namedColorToRGB(name: string): [number, number, number] | null {
    const namedColors: Record<string, [number, number, number]> = {
      black: [0, 0, 0],
      white: [255, 255, 255],
      red: [255, 0, 0],
      green: [0, 128, 0],
      blue: [0, 0, 255],
      yellow: [255, 255, 0],
      cyan: [0, 255, 255],
      magenta: [255, 0, 255],
      gray: [128, 128, 128],
      grey: [128, 128, 128],
    };

    return namedColors[name.toLowerCase()] || null;
  }

  /**
   * Apply RGB matrix transformation
   * Supports both old 3x3 matrix format and new simple RGB channel format
   */
  private applyMatrix(rgb: [number, number, number]): [number, number, number] {
    if (!this.adjustments) {
      return rgb;
    }

    const [r, g, b] = rgb;

    // Normalize to 0-1 range
    const rNorm = r / 255;
    const gNorm = g / 255;
    const bNorm = b / 255;

    let newR: number, newG: number, newB: number;

    // Check if it's new simple format (numbers) or old matrix format (objects)
    if (typeof this.adjustments.red === "number") {
      // New simple format: each channel only affects itself (diagonal matrix)
      const redMultiplier = this.adjustments.red / 255;
      const greenMultiplier = this.adjustments.green / 255;
      const blueMultiplier = this.adjustments.blue / 255;

      newR = rNorm * redMultiplier;
      newG = gNorm * greenMultiplier;
      newB = bNorm * blueMultiplier;
    } else {
      // Old 3x3 matrix format (for backward compatibility)
      const oldAdj = this.adjustments as any;
      const matrix = [
        [
          oldAdj.red?.red / 255 || 0,
          oldAdj.red?.green / 255 || 0,
          oldAdj.red?.blue / 255 || 0,
        ],
        [
          oldAdj.green?.red / 255 || 0,
          oldAdj.green?.green / 255 || 0,
          oldAdj.green?.blue / 255 || 0,
        ],
        [
          oldAdj.blue?.red / 255 || 0,
          oldAdj.blue?.green / 255 || 0,
          oldAdj.blue?.blue / 255 || 0,
        ],
      ];

      newR = matrix[0][0] * rNorm + matrix[0][1] * gNorm + matrix[0][2] * bNorm;
      newG = matrix[1][0] * rNorm + matrix[1][1] * gNorm + matrix[1][2] * bNorm;
      newB = matrix[2][0] * rNorm + matrix[2][1] * gNorm + matrix[2][2] * bNorm;
    }

    // Clamp and convert back to 0-255
    return [
      Math.max(0, Math.min(255, Math.round(newR * 255))),
      Math.max(0, Math.min(255, Math.round(newG * 255))),
      Math.max(0, Math.min(255, Math.round(newB * 255))),
    ];
  }

  /**
   * Apply hue rotation
   */
  private applyHueRotation(
    rgb: [number, number, number],
    hueDegrees: number
  ): [number, number, number] {
    // Convert RGB to HSL
    const [r, g, b] = rgb.map((v) => v / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;

    let h = 0;
    if (delta !== 0) {
      if (max === r) {
        h = ((g - b) / delta) % 6;
      } else if (max === g) {
        h = (b - r) / delta + 2;
      } else {
        h = (r - g) / delta + 4;
      }
    }
    h = h * 60;

    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

    // Apply hue rotation
    h = (h + hueDegrees + 360) % 360;

    // Convert back to RGB
    return this.hslToRgb(h, s * 100, l * 100);
  }

  /**
   * Apply contrast adjustment
   */
  private applyContrast(
    rgb: [number, number, number],
    contrastPercent: number
  ): [number, number, number] | null {
    if (!rgb || !Array.isArray(rgb) || rgb.length !== 3) {
      return null;
    }

    try {
      const factor =
        typeof contrastPercent === "number" && !isNaN(contrastPercent)
          ? contrastPercent / 100
          : 1;
      const [r, g, b] = rgb.map((v) => {
        const num = typeof v === "number" && !isNaN(v) ? v : 0;
        return Math.max(0, Math.min(255, num));
      });

      // Apply contrast: new = (old - 128) * factor + 128
      return [
        Math.max(0, Math.min(255, Math.round((r - 128) * factor + 128))),
        Math.max(0, Math.min(255, Math.round((g - 128) * factor + 128))),
        Math.max(0, Math.min(255, Math.round((b - 128) * factor + 128))),
      ];
    } catch (error) {
      console.error("Error applying contrast:", error);
      return null;
    }
  }

  /**
   * Convert RGB back to color string, preserving original format
   */
  private rgbToColorString(
    rgb: [number, number, number] | null | undefined,
    originalColor: string
  ): string | null {
    if (!rgb || !Array.isArray(rgb) || rgb.length !== 3) {
      return null;
    }

    const [r, g, b] = rgb;

    // Validate RGB values
    if (
      typeof r !== "number" ||
      typeof g !== "number" ||
      typeof b !== "number" ||
      isNaN(r) ||
      isNaN(g) ||
      isNaN(b)
    ) {
      return null;
    }

    // Clamp values to valid range
    const clampedR = Math.max(0, Math.min(255, Math.round(r)));
    const clampedG = Math.max(0, Math.min(255, Math.round(g)));
    const clampedB = Math.max(0, Math.min(255, Math.round(b)));

    // Try to preserve original format
    if (originalColor && originalColor.trim().startsWith("#")) {
      return `#${clampedR.toString(16).padStart(2, "0")}${clampedG.toString(16).padStart(2, "0")}${clampedB.toString(16).padStart(2, "0")}`;
    }

    if (originalColor && originalColor.match(/rgba?\(/i)) {
      const alphaMatch = originalColor.match(/rgba?\([^)]+\)/i);
      if (alphaMatch && alphaMatch[0].includes(",")) {
        const alpha = alphaMatch[0].split(",")[3]?.trim() || "1";
        return `rgba(${clampedR}, ${clampedG}, ${clampedB}, ${alpha})`;
      }
      return `rgb(${clampedR}, ${clampedG}, ${clampedB})`;
    }

    if (originalColor && originalColor.match(/hsla?\(/i)) {
      // Convert RGB back to HSL
      const hsl = this.rgbToHsl([clampedR, clampedG, clampedB]);
      if (!hsl) {
        return `rgb(${clampedR}, ${clampedG}, ${clampedB})`;
      }
      const [h, s, l] = hsl;
      const alphaMatch = originalColor.match(/hsla?\([^)]+\)/i);
      if (
        alphaMatch &&
        alphaMatch[0].includes(",") &&
        alphaMatch[0].split(",").length === 4
      ) {
        const alpha = alphaMatch[0].split(",")[3]?.trim() || "1";
        return `hsla(${h}, ${s}%, ${l}%, ${alpha})`;
      }
      return `hsl(${h}, ${s}%, ${l}%)`;
    }

    // Default to rgb
    return `rgb(${clampedR}, ${clampedG}, ${clampedB})`;
  }

  /**
   * Convert RGB to HSL
   */
  private rgbToHsl(
    rgb: [number, number, number]
  ): [number, number, number] | null {
    if (!rgb || !Array.isArray(rgb) || rgb.length !== 3) {
      return null;
    }

    const [r, g, b] = rgb.map((v) => {
      const num = typeof v === "number" && !isNaN(v) ? v : 0;
      return Math.max(0, Math.min(255, num)) / 255;
    });

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;

    let h = 0;
    if (delta !== 0) {
      if (max === r) {
        h = ((g - b) / delta) % 6;
      } else if (max === g) {
        h = (b - r) / delta + 2;
      } else {
        h = (r - g) / delta + 4;
      }
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;

    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

    return [h, Math.round(s * 100), Math.round(l * 100)];
  }

  /**
   * Apply transformed color to element
   */
  private applyColorToElement(
    element: HTMLElement,
    property: string,
    colorValue: string
  ): void {
    // Safety check: only apply to connected elements
    if (
      !element ||
      !element.isConnected ||
      element.ownerDocument !== document
    ) {
      return;
    }

    try {
      // Mark that we're applying our own changes to prevent observer recursion
      this.isApplyingChanges = true;

      if (property.startsWith("--")) {
        // CSS variable
        element.style.setProperty(property, colorValue);
      } else {
        // Standard CSS property
        element.style.setProperty(property, colorValue, "important");
      }

      // Reset flag after style is applied (use setTimeout to ensure it happens after mutation)
      setTimeout(() => {
        this.isApplyingChanges = false;
      }, 0);
    } catch (error) {
      // Silently handle errors (element might be removed during processing)
      console.warn("Error applying color to element:", error);
      this.isApplyingChanges = false;
    }
  }

  /**
   * Restore original colors
   */
  private restoreOriginalColors(): void {
    try {
      // Check if document.body exists and is connected
      if (!document.body || !document.body.isConnected) {
        // If body is not available, just clear the WeakMap
        // WeakMap will automatically clean up when elements are garbage collected
        this.transformedElements = new WeakMap();
        return;
      }

      const allElements = document.querySelectorAll(
        "*"
      ) as NodeListOf<HTMLElement>;

      allElements.forEach((element) => {
        try {
          // Only process elements that are still connected to the DOM
          // and in the same document context
          if (!element.isConnected || element.ownerDocument !== document) {
            return;
          }

          if (this.transformedElements.has(element)) {
            const originalValues = this.transformedElements.get(element)!;
            originalValues.forEach((originalData, property) => {
              try {
                const { value: originalValue, wasInline } = originalData;

                // Double-check element is still connected before modifying
                if (!element.isConnected) {
                  return;
                }

                if (property.startsWith("--")) {
                  // CSS variable - restore or remove
                  if (wasInline) {
                    element.style.setProperty(property, originalValue);
                  } else {
                    element.style.removeProperty(property);
                  }
                } else {
                  // Standard CSS property
                  if (wasInline) {
                    // Restore original inline value
                    element.style.setProperty(property, originalValue);
                  } else {
                    // Remove the property we added (let computed style take over)
                    element.style.removeProperty(property);
                  }
                }
              } catch (error) {
                // Silently handle errors for individual properties
                console.warn(
                  "Error restoring color property:",
                  property,
                  error
                );
              }
            });
            this.transformedElements.delete(element);
          }
        } catch (error) {
          // Silently handle errors for individual elements
          console.warn("Error restoring colors for element:", error);
        }
      });
    } catch (error) {
      // If restoration fails completely, clear the WeakMap to prevent memory leaks
      console.error("Error restoring original colors:", error);
      this.transformedElements = new WeakMap();
    }
  }

  /**
   * Remove color adjustments
   */
  removeAdjustments(): void {
    try {
      if (this.styleElement) {
        try {
          this.styleElement.remove();
        } catch (error) {
          // Style element might already be removed
          console.warn("Error removing style element:", error);
        }
        this.styleElement = null;
      }

      if (this.observer) {
        try {
          this.observer.disconnect();
        } catch (error) {
          // Observer might already be disconnected
          console.warn("Error disconnecting observer:", error);
        }
        this.observer = null;
      }

      this.restoreOriginalColors();
      this.adjustments = null;
    } catch (error) {
      // If removal fails, at least clear the adjustments state
      console.error("Error removing color adjustments:", error);
      this.adjustments = null;
      this.styleElement = null;
      this.observer = null;
    }
  }

  /**
   * Get current adjustments
   */
  getAdjustments(): ColorAdjustment | null {
    return this.adjustments;
  }

  /**
   * Check if adjustments are currently applied
   */
  isActive(): boolean {
    return this.styleElement !== null && this.adjustments !== null;
  }
}
