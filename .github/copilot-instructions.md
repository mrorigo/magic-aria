# 🤖 Magic ARIA AI Agent Instructions

## Project Overview

Magic ARIA is a Chrome extension that uses AI to automatically remediate web accessibility issues in real-time. The project leverages Chrome's Prompt API for AI capabilities and follows a modular architecture pattern.

## 🏗️ Architecture & Data Flow

### Core Components
- `ai-service.ts`: Central AI service managing Chrome Prompt API integration
- `background.ts`: Extension background script handling messaging and state
- `content.ts`: Content script for DOM analysis and remediation
- Specialized agents for different accessibility concerns:
  - `image-alt-text-generator/` (modular structure)
  - `form-label-generator.ts`
  - `link-button-aria-label-generator.ts`
  - `heading-analyzer.ts`

### Key Data Flows
1. Content script analyzes DOM for accessibility issues
2. Messages sent to background script for AI processing
3. AI Service processes requests through Chrome Prompt API
4. Remediations applied back to DOM via content script

## 🚀 Development Workflow

### Setup & Build
```bash
# Initial setup
npm install

# Development with hot reload
npm run dev-chrome  # Watch mode for Chrome extension

# Production build
npm run build      # Build extension
npm run package    # Create distribution zip
```

### Code Standards
- TypeScript for type safety
- ESLint + Prettier for formatting (`npm run format`)
- Modular architecture with clear separation of concerns
- Comprehensive error handling in AI operations

## 🔑 Key Patterns & Conventions

### AI Service Integration
- Use `AIService` class for all AI operations
- Always provide confidence scores for AI-generated content
- Implement proper error handling with fallbacks
```typescript
const aiService = new AIService({
  maxRetries: 3,
  sessionTimeout: 30000
});
```

### Accessibility Remediation
- Each specialized agent handles one type of accessibility issue
- Confidence scoring guides remediation application
- Cache AI responses for performance optimization
- Use MutationObserver for SPA support

### Extension Architecture
- Message passing between content/background scripts
- Domain-specific settings in persistent storage
- Rate limiting for API calls
- Batch processing for performance

## ⚠️ Common Pitfalls

1. Don't bypass the central `AIService` for AI operations
2. Always handle both initial page load and dynamic content changes
3. Remember to clear caches when domain settings change
4. Implement proper cleanup for observers and listeners
5. Handle rate limits and API quotas gracefully

## 📚 Reference Examples

### AI Integration Pattern
```typescript
// Example from form-label-generator.ts
const labelSuggestion = await this.aiService.generateLabel({
  inputElement: element,
  surroundingContext: context,
  confidenceThreshold: 0.7
});
```

### DOM Observation Pattern
```typescript
// Example from content.ts
const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    this.analyzeAddedNodes(mutation.addedNodes);
  }
});
```

### Extension Messaging Pattern
```typescript
// Example from background.ts
chrome.runtime.onMessage.addListener(
  async (message, sender, sendResponse) => {
    if (message.type === 'ANALYZE_ELEMENT') {
      // Handle element analysis request
    }
  }
);
```