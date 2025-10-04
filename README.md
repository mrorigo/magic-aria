# Magic ARIA

A Google Chrome extension that uses AI to automatically remediate web accessibility issues.

## Overview

Magic ARIA is an intelligent browser extension that automatically detects and fixes accessibility issues on web pages using advanced AI technology. It provides real-time accessibility improvements to make the web more inclusive for all users.

## Features

- **Automatic Accessibility Detection**: Scans web pages for accessibility issues
- **AI-Powered Remediation**: Uses artificial intelligence to suggest and apply fixes
- **Real-time Updates**: Provides instant feedback and improvements
- **Chrome Extension**: Seamlessly integrates with the Chrome browser

## Development

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Google Chrome

### Setup

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Load extension in Chrome
1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" in the top right
3. Click "Load unpacked" and select the `dist` folder
```

## Project Structure

```
src/          # Source code
public/       # Static assets and manifest
dist/         # Built extension (generated)
docs/         # Documentation
```

## Technology Stack

- **Vite**: Fast build tool and dev server
- **TypeScript**: Type-safe JavaScript
- **Chrome Extension Manifest V3**: Modern extension API

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.