# Magic ARIA: Implementation Plan

**Version:** 1.0
**Date:** October 4, 2025
**Status:** Draft

## 1. Introduction

This document outlines the implementation plan for **Magic ARIA**, a Google Chrome extension designed to automatically remediate web accessibility issues using the Prompt API. The plan covers the project from initial setup through MVP launch and post-MVP features, based on the requirements in the [Product Requirements Document (PRD)](./PRD.md).

## 2. Project Goals

- **Product Goal:** Provide screen reader users with a seamless, accessible browsing experience on any website.
- **Technical Goal:** Integrate the Prompt API for intelligent, real-time DOM analysis and transformation with minimal performance impact.
- **Business Goal:** Establish the brand as a leader in digital accessibility and build a dedicated user base.

## 3. Technology Stack & Architecture

### 3.1 Core Technologies

- **Platform:** Google Chrome Extension
- **Core Logic:** JavaScript (ESM)
- **AI Integration:** [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) (for Gemini Nano)
- **Build Tool:** Vite (or similar for modern JS bundling and development)
- **Linting/Formatting:** ESLint, Prettier
- **Testing:** Vitest/Jest for unit tests, Playwright/Selenium for end-to-end testing with screen readers

### 3.2 Technical Architecture

#### Components Overview

1. **Extension Components**
   - **Popup UI** (`popup/`): User interface for configuration and status
   - **Background Service Worker** (`background/`): Handles model initialization and cross-origin communication
   - **Content Scripts** (`content/`): DOM analysis and manipulation
   - **Options Page** (`options/`): Advanced settings and preferences

2. **Core Services**
   - **AIService**: Manages Prompt API sessions and inference
   - **DOMAnalyzer**: Scans and identifies accessibility issues
   - **AccessibilityTransformer**: Applies remediations to the DOM
   - **StorageManager**: Handles user preferences and caching
   - **MetricsCollector**: Tracks performance and usage statistics

#### Data Flow

```
[Webpage DOM] → DOMAnalyzer → AIService → AccessibilityTransformer → [Modified DOM]
                    ↑                              ↓
              StorageManager ←────────────── MetricsCollector
```

### 3.3 Key Technical Decisions

1. **Model Management**
   - Implement smart caching of Prompt API responses
   - Handle model download and initialization during browser idle time
   - Support graceful degradation when model is unavailable

2. **Performance Optimizations**
   - Use IntersectionObserver for lazy analysis of off-screen content
   - Implement priority queue for remediation tasks
   - Batch DOM modifications using DocumentFragment
   - Cache generated ARIA attributes per domain

3. **Security Considerations**
   - Sanitize all AI-generated content before DOM insertion
   - Implement CSP-compliant DOM modifications
   - Secure storage of user preferences
   - Privacy-focused analytics implementation

### 3.4 Dependencies & Requirements

1. **Hardware Requirements**
   - 22 GB free space for Gemini Nano model
   - >4 GB VRAM
   - Supported OS: Windows 10/11, macOS 13+, Linux, ChromeOS (Chromebook Plus)

2. **Browser Requirements**
   - Chrome 138+
   - Origin Trial token for Prompt API
   - Required permissions:
     - `"activeTab"`
     - `"storage"`
     - `"scripting"`

## 4. Development Phases & Timeline

The project will be broken down into four main phases. Assuming two-week sprints, the MVP is targeted for completion in approximately 8 sprints (16 weeks).

---

### **Phase 1: Foundation & Prototyping (Sprints 1-2)**

**Goal:** Set up the project infrastructure and validate the core technical approach.

| Task ID | Task Description | Details | Dependencies |
| :--- | :--- | :--- | :--- |
| **1.1** | **Project Scaffolding** | Initialize Git repository. Set up a Vite-based Chrome Extension project with TypeScript, ESLint, and Prettier. | - |
| **1.2** | **Chrome Extension Boilerplate** | Create `manifest.json` (V3), background service worker, content script, and a basic popup UI (`popup.html`, `popup.js`). | 1.1 |
| **1.3** | **Content Script Injection** | Establish communication between the popup, background worker, and the content script that will run on web pages. | 1.2 |
| **1.4** | **Prompt API Prototype** | Develop a proof-of-concept to integrate the Prompt API. Verify hardware requirements, handle model download, create a session, and send a basic prompt from the content script. This is critical to validate feasibility. | 1.3 |
| **1.5** | **DOM Analysis Module** | Create a module to traverse the page's DOM and identify elements that need remediation (e.g., images without `alt`, inputs without `label`). | 1.3 |

---

### **Phase 2: MVP Feature Implementation (Sprints 3-6)**

**Goal:** Implement the core remediation features defined in the PRD (F-01 to F-06).

#### Technical Implementation Details

1. **Prompt Engineering**
   - Design specialized prompts for each remediation type
   - Example image description prompt:
     ```
     You are an expert at writing concise, meaningful alt text for images.
     Describe this image in a way that's helpful for screen reader users.
     Focus on the main subject and any text content.
     Keep descriptions under 125 characters.
     ```

2. **DOM Analysis Patterns**
   - XPath and CSS selector patterns for identifying issues:
     ```javascript
     // Images without alt text
     'img:not([alt]), img[alt=\"\"]'
     
     // Unlabeled form controls
     'input:not([type=\"hidden\"]):not([aria-label]):not([aria-labelledby])'
     
     // Generic link text
     'a:matches-text(/^(click|learn|read|more|here|this|link)$/i)'
     ```

3. **Performance Optimization Techniques**
   - Implement DOM change batching:
     ```javascript
     const batch = new DocumentFragment();
     changes.forEach(change => batch.append(change));
     document.body.append(batch);
     ```
   - Use WeakMap for element caching
   - Implement rate limiting for API calls

| Task ID | User Story | Task Description | Details | Dependencies |
| :--- | :--- | :--- | :--- | :--- |
| **2.1** | **F-01** | **Default Activation** | Implement the logic for the extension to be "on by default" upon installation and page load. | 1.3 |
| **2.2** | **F-06** | **On/Off Toggle UI** | Build the popup UI allowing users to toggle the extension on/off for the current domain. Store user preferences in `chrome.storage`. | 2.1 |
| **2.3** | **F-02** | **AI Alt Text Generation** | For `<img>` tags missing `alt` text, send the image (or its context) to the Prompt API and apply the generated description to the `alt` attribute. | 1.4, 1.5 |
| **2.4** | **F-03** | **AI Form Label Generation** | Identify `<input>` elements without a corresponding `<label>`. Use the Prompt API to analyze surrounding text, placeholders, and attributes to generate and associate a label. | 1.4, 1.5 |
| **2.5** | **F-04** | **Descriptive Links & Buttons** | Identify `<a>` and `<button>` elements with generic text ("Click Here"). Use the Prompt API to analyze context or `href` to create a descriptive `aria-label`. | 1.4, 1.5 |
| **2.6** | **F-05** | **Logical Heading Structure** | Analyze the DOM for visual heading indicators (font size, weight). Create a logical heading structure (H1-H6) by changing tags or adding `role="heading"` and `aria-level` attributes. | 1.5 |

---

### **Phase 3: Testing, Optimization, & Launch Prep (Sprints 7-8)**

**Goal:** Ensure the extension is performant, bug-free, and ready for the Chrome Web Store.

| Task ID | Requirement | Task Description | Details |
| :--- | :--- | :--- | :--- |
| **3.1** | **NF-01** | **Performance Optimization** | Profile the extension's impact on page load time and interactivity. Ensure transformations complete within the 500ms target. Optimize DOM manipulation and API calls. |
| **3.2** | **NF-02** | **End-to-End (E2E) Testing** | Test the extension on a benchmark set of inaccessible websites. Manually verify functionality using JAWS, NVDA, and VoiceOver. |
| **3.3** | **NF-03, NF-04** | **Security & Privacy Review** | Audit all data handling practices. Ensure API calls are secure (HTTPS) and no PII or browsing history is stored, per the privacy policy. |
| **3.4** | **-** | **Error Handling & Resilience** | Implement robust error handling for API failures, network issues, or unexpected DOM structures. |
| **3.5** | **-** | **Chrome Web Store Submission** | Prepare all required assets for the Chrome Web Store: promotional text, icons, screenshots, and privacy policy. |
| **3.6** | **-** | **Beta Launch** | Deploy to a limited group of beta testers from the target audience for initial feedback. |

---

### **Phase 4: Post-MVP Enhancements (Ongoing)**

**Goal:** Expand the extension's capabilities based on user feedback and the product roadmap.

| Task ID | User Story | Task Description |
| :--- | :--- | :--- |
| **4.1** | **F-07** | **Complex ARIA Implementation** | Develop logic to identify common non-semantic UI patterns (custom-built tabs, accordions, modals) and apply the appropriate ARIA roles and states. |
| **4.2** | **F-10** | **Dynamic Content Handling** | Use `MutationObserver` to watch for DOM changes (e.g., content loaded via AJAX) and apply remediations to new content as it appears. |
| **4.3** | **F-08** | **User Feedback Mechanism** | Add a feature in the UI for users to report incorrect AI-generated content. This data will be crucial for fine-tuning prompts and models. |
| **4.4** | **F-09** | **Summary of Changes** | Enhance the popup UI to display a summary of remediations applied to the current page (e.g., "5 images described, 3 forms labeled"). |

## 5. Risks and Mitigation

| Risk | Probability | Impact | Mitigation Strategy |
| :--- | :--- | :--- | :--- |
| **Prompt API Performance/Accuracy** | Medium | High | **Mitigation:** Heavily prototype API calls in Phase 1. Design prompts carefully to be efficient and accurate. Implement smart caching where possible. Have fallback mechanisms for when the API fails or returns poor results. |
| **Performance Lag** | High | High | **Mitigation:** Defer non-critical operations until after the page is idle. Use efficient DOM selectors and manipulation techniques. Benchmark performance continuously during development (Task 3.1). |
| **Incorrect AI Remediations** | Medium | Medium | **Mitigation:** Start with conservative prompts that are less likely to make mistakes. Implement the user feedback loop (Task 4.3) early to gather data on incorrect outputs. Allow users to easily disable the extension per-site (Task 2.2). |
| **Handling Complex/Dynamic Sites** | High | Medium | **Mitigation:** Focus on static content for MVP. Address dynamic content specifically in Post-MVP (Task 4.2) using `MutationObserver` and targeted rescans. |
| **Prompt API Availability/Changes** | Low | High | **Mitigation:** The API is in Origin Trial. Stay updated with Chrome developer documentation. Abstract the API calls into a dedicated service module to make it easier to adapt to changes. |

## 6. Monitoring & Metrics

### 6.1 Performance Metrics

1. **Page Load Impact**
   - Time to First Contentful Paint (with/without extension)
   - DOM Ready timing delta
   - Time to Interactive impact
   - Memory usage tracking

2. **Remediation Metrics**
   - Average time per remediation type
   - API response latency
   - Cache hit rates
   - Number of elements processed per page

3. **Resource Usage**
   - CPU utilization
   - Memory consumption
   - Network requests per page
   - Storage usage (cache size)

### 6.2 Quality Metrics

1. **Accuracy Metrics**
   - Alt text relevance score
   - Form label accuracy
   - Heading structure correctness
   - ARIA attribute validity

2. **User Experience Metrics**
   - User-reported issues
   - Extension toggle frequency
   - Site blacklist additions
   - Feature usage patterns

### 6.3 Business Metrics

1. **Adoption Metrics**
   - Daily/Weekly active users
   - Installation retention rate
   - Geographic distribution
   - Browser version distribution

2. **Usage Metrics**
   - Pages processed per user
   - Most common remediation types
   - Average session duration
   - Feature engagement rates

## 7. Testing Strategy

### 7.1 Unit Testing

1. **Core Components**
   - DOM analysis functions
   - ARIA transformation logic
   - Storage management
   - API integration

2. **Test Cases**
   - Common HTML patterns
   - Edge cases and malformed HTML
   - Various content types
   - Error conditions

### 7.2 Integration Testing

1. **Component Integration**
   - Content script ↔ Background worker
   - Storage ↔ UI updates
   - API ↔ DOM modifications

2. **Cross-browser Testing**
   - Chrome versions
   - OS compatibility
   - Hardware variations

### 7.3 Accessibility Testing

1. **Screen Reader Testing**
   - NVDA test suite
   - JAWS compatibility
   - VoiceOver validation

2. **WCAG Compliance**
   - Automated checks
   - Manual verification
   - User testing sessions

### 7.4 Performance Testing

1. **Load Testing**
   - Large DOM structures
   - Complex dynamic content
   - Heavy JavaScript pages

2. **Resource Usage**
   - CPU profiling
   - Memory leaks
   - Network bandwidth

## 8. Documentation Requirements

1. **User Documentation**
   - Installation guide
   - Configuration options
   - Troubleshooting guide
   - Privacy policy

2. **Developer Documentation**
   - Architecture overview
   - API documentation
   - Contributing guidelines
   - Build instructions

3. **Maintenance Documentation**
   - Deployment procedures
   - Monitoring guidelines
   - Issue resolution steps
   - Update procedures
