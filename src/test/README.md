# Chrome Extension API Mocks

This directory contains comprehensive mocking utilities for testing Chrome extension APIs used throughout the Magic ARIA codebase.

## Overview

The mocking system provides complete, type-safe mocks for all Chrome extension APIs used in the project:

- **chrome.storage** - Local, sync, and session storage with event handling
- **chrome.runtime** - Messaging, manifest access, and extension lifecycle
- **chrome.tabs** - Tab management, messaging, and event handling
- **chrome.action** - Badge management and click events
- **chrome.scripting** - Script and CSS injection

## Quick Start

The mocks are automatically set up via `src/test/setup.ts`. In your tests, you can use the Chrome APIs as if they were real:

```typescript
import { describe, it, expect } from 'vitest'

describe('My Extension Feature', () => {
  it('should store settings', async () => {
    const settings = { enabled: true, theme: 'dark' }

    // Use chrome.storage as normal
    await chrome.storage.local.set({ settings })

    // Verify the call was made
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ settings })
  })

  it('should handle runtime messages', async () => {
    // Mock the response
    chrome.runtime.sendMessage.mockResolvedValueOnce({
      success: true,
      data: 'test response'
    })

    const result = await chrome.runtime.sendMessage({ type: 'TEST' })
    expect(result.success).toBe(true)
  })
})
```

## Advanced Usage

### Setting Up Custom Storage Data

```typescript
import { setupChromeMocks } from './chrome-mocks'

describe('My Test', () => {
  let mockChrome: MockChromeAPI

  beforeEach(() => {
    mockChrome = setupChromeMocks()

    // Pre-populate storage with test data
    mockChrome.storage.local.setStorageData({
      settings: { enabled: true },
      domainSettings: {
        'example.com': { enabled: false }
      }
    })
  })

  it('should use existing storage data', async () => {
    const result = await chrome.storage.local.get('settings')
    expect(result.settings.enabled).toBe(true)
  })
})
```

### Testing Tab Operations

```typescript
import { MockChromeAPI } from './chrome-mocks'

describe('Tab Management', () => {
  let mockChrome: MockChromeAPI

  beforeEach(() => {
    mockChrome = setupChromeMocks()
  })

  it('should create new tabs', async () => {
    const newTab = await chrome.tabs.create({
      url: 'https://example.com',
      active: true
    })

    expect(newTab.id).toBeDefined()
    expect(newTab.url).toBe('https://example.com')
    expect(chrome.tabs.create).toHaveBeenCalledWith({
      url: 'https://example.com',
      active: true
    })
  })

  it('should query tabs', async () => {
    // Add a test tab
    const testTab = mockChrome.tabs.addTab({
      url: 'https://example.com',
      title: 'Example Page',
      active: true
    })

    const tabs = await chrome.tabs.query({ active: true })
    expect(tabs).toHaveLength(1)
    expect(tabs[0].id).toBe(testTab.id)
  })
})
```

### Testing Runtime Messaging

```typescript
describe('Message Passing', () => {
  it('should handle extension messages', async () => {
    // Set up message handler
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'GET_DATA') {
        sendResponse({ data: 'test data' })
      }
    })

    // Send a message
    const response = await chrome.runtime.sendMessage({
      type: 'GET_DATA'
    })

    expect(response.data).toBe('test data')
  })
})
```

### Testing Action (Badge) Operations

```typescript
describe('Browser Action', () => {
  it('should set badge text', async () => {
    await chrome.action.setBadgeText({
      text: '5',
      tabId: 123
    })

    expect(chrome.action.setBadgeText).toHaveBeenCalledWith({
      text: '5',
      tabId: 123
    })
    expect(chrome.action.getBadgeText()).toBe('5')
  })

  it('should handle badge clicks', () => {
    const clickHandler = vi.fn()
    chrome.action.onClicked.addListener(clickHandler)

    // Simulate badge click
    chrome.action.triggerClick({ id: 123, url: 'https://example.com' })

    expect(clickHandler).toHaveBeenCalledWith({
      id: 123,
      url: 'https://example.com'
    })
  })
})
```

## API Reference

### MockChromeAPI Interface

```typescript
interface MockChromeAPI {
  storage: {
    local: MockChromeStorageArea
    sync: MockChromeStorageArea
    session: MockChromeStorageArea
  }
  runtime: MockChromeRuntime
  tabs: MockChromeTabs
  action: MockChromeAction
  scripting: MockChromeScripting
}
```

### Storage Mock Features

- **Persistent storage**: Data persists across operations
- **Event simulation**: Storage change events are triggered automatically
- **Default values**: Supports default values in `get()` calls
- **Helper methods**: `getStorageData()`, `setStorageData()` for testing

### Runtime Mock Features

- **Message passing**: Supports both sending and receiving messages
- **Async responses**: Simulates real Chrome API async behavior
- **Event handling**: `onMessage`, `onInstalled` event support
- **Helper methods**: `triggerMessage()`, `triggerInstalled()` for testing

### Tabs Mock Features

- **Tab lifecycle**: Create, update, remove tabs
- **Query support**: Filter tabs by various criteria
- **Event simulation**: `onUpdated`, `onRemoved` events
- **Helper methods**: `addTab()`, `getTab()`, `getAllTabs()` for testing

### Action Mock Features

- **Badge management**: Set text, background color, and icons
- **Click events**: Simulate user clicks on the extension icon
- **Helper methods**: `triggerClick()`, `getBadgeText()`, `getBadgeColor()`

## Best Practices

### 1. Use Setup Functions

```typescript
// ✅ Good - Use the setup function
let mockChrome: MockChromeAPI
beforeEach(() => {
  mockChrome = setupChromeMocks()
})

// ❌ Avoid - Manual setup
beforeEach(() => {
  Object.defineProperty(global, 'chrome', {
    value: { /* manual mock setup */ },
    writable: true
  })
})
```

### 2. Leverage Helper Methods

```typescript
// ✅ Good - Use helper methods for complex scenarios
it('should handle multiple tabs', () => {
  const tab1 = mockChrome.tabs.addTab({ url: 'https://example.com' })
  const tab2 = mockChrome.tabs.addTab({ url: 'https://test.com' })

  const allTabs = mockChrome.tabs.getAllTabs()
  expect(allTabs).toHaveLength(2)
})

// ❌ Avoid - Manual tab ID management
it('should handle multiple tabs', () => {
  // Manual tab creation and ID tracking...
})
```

### 3. Test Event Handlers

```typescript
// ✅ Good - Test event-driven behavior
it('should respond to storage changes', () => {
  const changeHandler = vi.fn()
  chrome.storage.local.onChanged.addListener(changeHandler)

  // Trigger storage change
  chrome.storage.local.set({ key: 'value' })

  expect(changeHandler).toHaveBeenCalledWith(
    { key: { oldValue: undefined, newValue: 'value' } },
    'local'
  )
})
```

### 4. Use Type-Safe Assertions

```typescript
import { expectStorageSet, expectMessageSent } from './chrome-mocks'

// ✅ Good - Use type-safe assertion helpers
it('should save settings', async () => {
  await myFunction()
  expectStorageSet(mockChrome, { settings: expectedSettings })
})

// ❌ Avoid - Manual assertion writing
it('should save settings', async () => {
  await myFunction()
  expect(chrome.storage.local.set).toHaveBeenCalledWith({ settings: expectedSettings })
})
```

## Common Testing Patterns

### Testing Async Operations

```typescript
it('should handle async storage operations', async () => {
  const promise = chrome.storage.local.get('key')

  // Storage operations return promises
  const result = await promise
  expect(result).toBeDefined()
})
```

### Testing Error Conditions

```typescript
it('should handle storage errors gracefully', async () => {
  // Mock an error condition
  chrome.storage.local.get.mockRejectedValueOnce(new Error('Storage error'))

  await expect(myFunction()).rejects.toThrow('Storage error')
})
```

### Testing Event-Driven Features

```typescript
it('should respond to tab updates', () => {
  const updateHandler = vi.fn()
  chrome.tabs.onUpdated.addListener(updateHandler)

  // Simulate tab update
  const tab = mockChrome.tabs.addTab({ url: 'https://example.com' })
  chrome.tabs.update(tab.id, { title: 'New Title' })

  expect(updateHandler).toHaveBeenCalledWith(
    tab.id,
    { title: 'New Title' },
    expect.objectContaining({ id: tab.id, title: 'New Title' })
  )
})
```

## Integration with Existing Tests

The new mocks are backward compatible with existing tests. If you're updating existing tests:

1. **Remove manual chrome mocks** - No need to manually define chrome APIs
2. **Use the typed mocks** - Access `chrome` APIs with full type safety
3. **Leverage helper methods** - Use the new helper methods for complex scenarios

## Troubleshooting

### Common Issues

**"chrome is not defined"**
- Ensure `src/test/setup.ts` is properly configured
- Check that your test file imports from the correct setup

**"Mock functions not called as expected"**
- Use `expectStorageSet()`, `expectMessageSent()`, etc. for common assertions
- Check that you're awaiting async operations

**"Event handlers not working"**
- Use the helper methods like `triggerMessage()`, `triggerClick()`
- Ensure you're adding listeners before triggering events

### Debug Mode

For debugging, you can access the underlying mock data:

```typescript
// Access storage data directly
const storageData = mockChrome.storage.local.getStorageData()

// Check all tabs
const allTabs = mockChrome.tabs.getAllTabs()

// Verify badge state
const badgeText = mockChrome.action.getBadgeText()