# A11y Chrome Extension

A Chrome extension that automatically improves web accessibility by analyzing HTML pages, adding ARIA attributes, and providing color customization options for better accessibility compliance.

## Features

### 🔍 Accessibility Analysis
- **Automatic ARIA Attribute Injection**: Analyzes web pages and automatically adds appropriate ARIA attributes to improve accessibility
- **Semantic HTML Detection**: Identifies and suggests fixes for non-semantic HTML elements
- **Interactive Element Analysis**: Detects buttons, links, and form elements that need accessibility improvements
- **Real-time Suggestions**: Provides contextual suggestions for fixing accessibility issues

### 🎨 Color Customization
- **Color Transformations**: Adjust colors on web pages to improve contrast and visibility
- **Hue Rotation**: Rotate color hues for better color vision accessibility
- **Contrast Adjustment**: Enhance contrast ratios to meet WCAG guidelines
- **RGB Channel Adjustments**: Fine-tune individual color channels for personalized accessibility needs

### 🛠️ Developer Tools
- **Live Analysis Results**: View real-time accessibility analysis statistics
- **Auto-Transform Mode**: Automatically apply fixes as you browse
- **Manual Fix Application**: Review and apply suggested fixes individually
- **Page Status Monitoring**: Track accessibility improvements across page loads

## Installation

### From Source

1. Clone the repository:
```bash
git clone <repository-url>
cd A11yChrome
```

2. Install dependencies:
```bash
npm install
```

3. Build the extension:
```bash
npm run build
```

4. Load the extension in Chrome:
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable "Developer mode" (toggle in the top right)
   - Click "Load unpacked"
   - Select the `dist` folder from this project

## Development

### Prerequisites
- Node.js (v20 or higher)
- npm or yarn
- Chrome browser

### Available Scripts

- `npm run build` - Build the extension for production
- `npm run dev` - Build the extension in development mode with watch mode enabled
- `npm run clean` - Remove the dist folder

### Development Workflow

1. Start the development build with watch mode:
```bash
npm run dev
```

2. Load the extension in Chrome (as described in Installation)

3. Make changes to the source files in `src/`

4. The extension will automatically rebuild when files change

5. Reload the extension in Chrome to see your changes:
   - Go to `chrome://extensions/`
   - Click the refresh icon on the extension card

## Project Structure

```
A11yChrome/
├── src/
│   ├── background.ts          # Service worker for extension background tasks
│   ├── content.ts             # Content script injected into web pages
│   ├── popup.ts               # Popup UI logic and event handlers
│   ├── popup.html             # Popup UI markup
│   ├── manifest.json          # Chrome extension manifest
│   ├── components/
│   │   └── SuggestionUI.ts    # UI component for accessibility suggestions
│   ├── type/
│   │   └── accessibility.ts   # TypeScript type definitions
│   ├── utils/
│   │   ├── accessibilityAnalyzer.ts  # Core accessibility analysis logic
│   │   ├── htmlTransformer.ts        # HTML transformation utilities
│   │   └── colorTransformer.ts       # Color transformation utilities
│   └── styles/
│       └── popup.css          # Popup styles (Tailwind CSS)
├── dist/                      # Built extension files (generated)
├── webpack.config.js          # Webpack configuration
├── tsconfig.json              # TypeScript configuration
├── tailwind.config.js         # Tailwind CSS configuration
└── package.json               # Project dependencies and scripts
```

## Usage

### Basic Usage

1. **Enable the Extension**: Click the extension icon in Chrome's toolbar
2. **Analyze Current Page**: The extension automatically analyzes the current page on load
3. **View Results**: Open the popup to see accessibility analysis statistics
4. **Apply Fixes**: Use the popup interface to apply suggested accessibility fixes

### Color Customization

1. Open the extension popup
2. Navigate to the color customization section
3. Adjust settings:
   - Enable/disable color transformations
   - Adjust RGB channels (0-255)
   - Set hue rotation (-180° to 180°)
   - Adjust contrast (0-200%)
4. Changes apply immediately to the current page

### Auto-Transform Mode

Enable auto-transform mode to automatically apply accessibility fixes as you browse:
1. Open the extension popup
2. Toggle "Auto-Transform" mode
3. The extension will automatically fix accessibility issues on page loads

## Technologies

- **TypeScript** - Type-safe JavaScript
- **Webpack** - Module bundler
- **Tailwind CSS** - Utility-first CSS framework
- **Chrome Extension Manifest V3** - Latest Chrome extension API

## Permissions

The extension requires the following permissions:
- `activeTab` - Access to the currently active tab
- `scripting` - Inject content scripts into web pages
- `storage` - Store user preferences and settings
- `host_permissions` - Access to specified websites (currently configured for Google domains)

## Browser Compatibility

- Chrome (Manifest V3 compatible)
- Edge (Chromium-based)

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

