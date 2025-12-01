export interface AccessibilityIssue {
  type: "semantic" | "aria" | "label" | "role" | "interactive";
  severity: "error" | "warning" | "info";
  message: string;
  suggestion: string;
  fix: ElementFix;
}

export interface ElementFix {
  tagName?: string;
  attributes?: Record<string, string>;
  ariaAttributes?: Record<string, string>;
  textContent?: string;
  removeAttributes?: string[];
}

export interface AccessibilityAnalysis {
  element: HTMLElement;
  issues: AccessibilityIssue[];
  suggestedFix: ElementFix;
  isAccessible: boolean;
}

export interface SuggestionUIProps {
  analysis: AccessibilityAnalysis;
  position: { x: number; y: number };
  onApplyFix: (fix: ElementFix) => void;
  onDismiss: () => void;
}

export interface ColorAdjustment {
  // Simple RGB channel adjustments (0-255, where 255 = 100% intensity)
  red: number; // Red channel intensity (0-255)
  green: number; // Green channel intensity (0-255)
  blue: number; // Blue channel intensity (0-255)
}

export interface ColorCustomizationSettings {
  enabled: boolean;
  adjustments: ColorAdjustment;
  hue: number; // Hue rotation in degrees (-180 to 180)
  contrast: number; // Contrast adjustment (0-200%, where 100% = no change)
}
