/**
 * Comprehensive Chrome Extension API Mocks for Testing
 *
 * This module provides complete mocking utilities for Chrome extension APIs
 * used throughout the Magic ARIA codebase. These mocks are designed to be
 * flexible, type-safe, and easy to use in tests.
 */

import { vi, type MockedFunction } from 'vitest'

// ============================================================================
// Types for Chrome APIs
// ============================================================================

export interface MockChromeStorageArea {
  get: MockedFunction<any>
  set: MockedFunction<any>
  remove: MockedFunction<any>
  clear: MockedFunction<any>
  onChanged: {
    addListener: MockedFunction<any>
    removeListener: MockedFunction<any>
    hasListener: MockedFunction<any>
  }
}

export interface MockChromeRuntime {
  sendMessage: MockedFunction<any>
  onMessage: {
    addListener: MockedFunction<any>
    removeListener: MockedFunction<any>
    hasListener: MockedFunction<any>
  }
  onInstalled: {
    addListener: MockedFunction<any>
    removeListener: MockedFunction<any>
    hasListener: MockedFunction<any>
  }
  getManifest: MockedFunction<any>
  getURL: MockedFunction<any>
  lastError?: Error | null
}

export interface MockChromeTabs {
  query: MockedFunction<any>
  sendMessage: MockedFunction<any>
  create: MockedFunction<any>
  update: MockedFunction<any>
  remove: MockedFunction<any>
  onUpdated: {
    addListener: MockedFunction<any>
    removeListener: MockedFunction<any>
    hasListener: MockedFunction<any>
  }
  onRemoved: {
    addListener: MockedFunction<any>
    removeListener: MockedFunction<any>
    hasListener: MockedFunction<any>
  }
}

export interface MockChromeAction {
  setBadgeText: MockedFunction<any>
  setBadgeBackgroundColor: MockedFunction<any>
  setIcon: MockedFunction<any>
  onClicked: {
    addListener: MockedFunction<any>
    removeListener: MockedFunction<any>
    hasListener: MockedFunction<any>
  }
}

export interface MockChromeScripting {
  executeScript: MockedFunction<any>
  insertCSS: MockedFunction<any>
  removeCSS: MockedFunction<any>
}

// Remove interface declarations that conflict with class names

export interface MockChromeAPI {
  storage: {
    local: MockChromeStorageArea
    sync: MockChromeStorageArea
    session: MockChromeStorageArea
  }
  runtime: MockChromeRuntime
  tabs: MockChromeTabs
  action: MockChromeAction
  scripting: MockChromeScripting
  ai?: MockChromeAI
}

// ============================================================================
// Mock Storage Implementation
// ============================================================================

class MockStorageArea implements MockChromeStorageArea {
  private storage = new Map<string, any>()
  private listeners = new Set<(changes: Record<string, any>, areaName: string) => void>()

  get = vi.fn().mockImplementation(async (keys?: string | string[] | Record<string, any>) => {
    if (!keys) {
      return Object.fromEntries(this.storage.entries())
    }

    if (typeof keys === 'string') {
      return { [keys]: this.storage.get(keys) }
    }

    if (Array.isArray(keys)) {
      const result: Record<string, any> = {}
      keys.forEach(key => {
        if (this.storage.has(key)) {
          result[key] = this.storage.get(key)
        }
      })
      return result
    }

    if (typeof keys === 'object') {
      const result: Record<string, any> = {}
      Object.keys(keys).forEach(key => {
        if (this.storage.has(key)) {
          result[key] = this.storage.get(key)
        } else {
          result[key] = keys[key] // Return default value if provided
        }
      })
      return result
    }

    return {}
  })

  set = vi.fn().mockImplementation(async (items: Record<string, any>) => {
    const changes: Record<string, any> = {}

    if (items && typeof items === 'object') {
      Object.entries(items).forEach(([key, value]) => {
        const oldValue = this.storage.get(key)
        this.storage.set(key, value)

        if (oldValue !== value) {
          changes[key] = { oldValue, newValue: value }
        }
      })
    }

    if (Object.keys(changes).length > 0) {
      this.listeners.forEach(listener => {
        try {
          listener(changes, 'local')
        } catch (error) {
          console.error('Error in storage change listener:', error)
        }
      })
    }
  })

  remove = vi.fn().mockImplementation(async (keys: string | string[]) => {
    const keysToRemove = Array.isArray(keys) ? keys : [keys]
    const changes: Record<string, any> = {}

    keysToRemove.forEach(key => {
      if (this.storage.has(key)) {
        const oldValue = this.storage.get(key)
        this.storage.delete(key)
        changes[key] = { oldValue, newValue: undefined }
      }
    })

    if (Object.keys(changes).length > 0) {
      this.listeners.forEach(listener => {
        try {
          listener(changes, 'local')
        } catch (error) {
          console.error('Error in storage change listener:', error)
        }
      })
    }
  })

  clear = vi.fn().mockImplementation(async () => {
    const changes: Record<string, any> = {}

    this.storage.forEach((value, key) => {
      changes[key] = { oldValue: value, newValue: undefined }
    })

    this.storage.clear()

    if (Object.keys(changes).length > 0) {
      this.listeners.forEach(listener => {
        try {
          listener(changes, 'local')
        } catch (error) {
          console.error('Error in storage change listener:', error)
        }
      })
    }
  })

  onChanged = {
    addListener: vi.fn().mockImplementation((callback: (changes: Record<string, any>, areaName: string) => void) => {
      this.listeners.add(callback)
    }),

    removeListener: vi.fn().mockImplementation((callback: (changes: Record<string, any>, areaName: string) => void) => {
      this.listeners.delete(callback)
    }),

    hasListener: vi.fn().mockImplementation((callback: (changes: Record<string, any>, areaName: string) => void) => {
      return this.listeners.has(callback)
    })
  }

  // Helper methods for testing
  getStorageData() {
    return Object.fromEntries(this.storage.entries())
  }

  setStorageData(data: Record<string, any>) {
    this.storage.clear()
    Object.entries(data).forEach(([key, value]) => {
      this.storage.set(key, value)
    })
  }
}

// ============================================================================
// Mock Runtime Implementation
// ============================================================================

class MockRuntime implements MockChromeRuntime {
  private messageListeners = new Set<(message: any, sender: any, sendResponse: (response: any) => void) => void>()
  private installedListeners = new Set<(details: { reason: string; previousVersion?: string }) => void>()
  private manifest = {
    name: 'Magic ARIA Test Extension',
    version: '1.0.0',
    manifest_version: 3
  }

  sendMessage = vi.fn().mockImplementation((_message: any, callback?: (response: any) => void) => {
    // Simulate async response
    if (callback) {
      Promise.resolve().then(() => {
        try {
          callback({ success: true, data: 'mock response' })
        } catch (error) {
          console.error('Error in sendMessage callback:', error)
        }
      })
    }
  })

  onMessage = {
    addListener: vi.fn().mockImplementation((callback: (message: any, sender: any, sendResponse: (response: any) => void) => void) => {
      this.messageListeners.add(callback)
    }),

    removeListener: vi.fn().mockImplementation((callback: (message: any, sender: any, sendResponse: (response: any) => void) => void) => {
      this.messageListeners.delete(callback)
    }),

    hasListener: vi.fn().mockImplementation((callback: (message: any, sender: any, sendResponse: (response: any) => void) => void) => {
      return this.messageListeners.has(callback)
    })
  }

  onInstalled = {
    addListener: vi.fn().mockImplementation((callback: (details: { reason: string; previousVersion?: string }) => void) => {
      this.installedListeners.add(callback)
    }),

    removeListener: vi.fn().mockImplementation((callback: (details: { reason: string; previousVersion?: string }) => void) => {
      this.installedListeners.delete(callback)
    }),

    hasListener: vi.fn().mockImplementation((callback: (details: { reason: string; previousVersion?: string }) => void) => {
      return this.installedListeners.has(callback)
    })
  }

  getManifest = vi.fn().mockImplementation(() => {
    return { ...this.manifest }
  })

  getURL = vi.fn().mockImplementation((path: string) => {
    return `chrome-extension://test-extension-id/${path}`
  })

  lastError = null

  // Helper methods for testing
  triggerMessage(message: any, sender?: any) {
    this.messageListeners.forEach(listener => {
      try {
        listener(message, sender || { id: 'test-sender' }, (_response: any) => {
          // Mock sendResponse function
        })
      } catch (error) {
        console.error('Error in message listener:', error)
      }
    })
  }

  triggerInstalled(reason: string = 'install', previousVersion?: string) {
    this.installedListeners.forEach(listener => {
      try {
        listener({ reason, previousVersion })
      } catch (error) {
        console.error('Error in installed listener:', error)
      }
    })
  }
}

// ============================================================================
// Mock Tabs Implementation
// ============================================================================

class MockTabs implements MockChromeTabs {
  private tabs = new Map<number, any>()
  private nextTabId = 1
  private updateListeners = new Set<(tabId: number, changeInfo: any, tab: any) => void>()
  private removeListeners = new Set<(tabId: number, removeInfo: any) => void>()

  query = vi.fn().mockImplementation(async (queryInfo: any) => {
    const allTabs = Array.from(this.tabs.values())

    if (!queryInfo) {
      return allTabs
    }

    return allTabs.filter(tab => {
      if (queryInfo.active !== undefined && tab.active !== queryInfo.active) return false
      if (queryInfo.currentWindow !== undefined && tab.currentWindow !== queryInfo.currentWindow) return false
      if (queryInfo.url && !tab.url?.includes(queryInfo.url)) return false
      return true
    })
  })

  sendMessage = vi.fn().mockImplementation(async (_tabId: number, _message: any, callback?: (response: any) => void) => {
    if (callback) {
      Promise.resolve().then(() => {
        try {
          callback({ success: true, data: 'mock tab response' })
        } catch (error) {
          console.error('Error in sendMessage callback:', error)
        }
      })
    }
  })

  create = vi.fn().mockImplementation(async (createProperties: any) => {
    const props = createProperties || {}
    const tab = {
      id: this.nextTabId++,
      url: props.url || 'https://example.com',
      title: props.title || 'New Tab',
      active: true,
      ...props
    }

    this.tabs.set(tab.id, tab)
    return tab
  })

  update = vi.fn().mockImplementation(async (tabId: number, updateProperties: any) => {
    const tab = this.tabs.get(tabId)
    void tab // Mark as intentionally unused but needed for error checking
    if (!tab) {
      throw new Error(`Tab with id ${tabId} not found`)
    }

    // const oldTab = { ...tab } // Not currently used
    const updatedTab = { ...tab, ...updateProperties }
    this.tabs.set(tabId, updatedTab)

    // Trigger update listeners
    this.updateListeners.forEach(listener => {
      try {
        listener(tabId, updateProperties, updatedTab)
      } catch (error) {
        console.error('Error in tab update listener:', error)
      }
    })

    return updatedTab
  })

  remove = vi.fn().mockImplementation(async (tabIds: number | number[]) => {
    const idsToRemove = Array.isArray(tabIds) ? tabIds : [tabIds]

    idsToRemove.forEach(tabId => {
      // @ts-ignore - tab variable is used for error checking but not in the return value
      const tab = this.tabs.get(tabId)
      this.tabs.delete(tabId)

      // Trigger remove listeners
      this.removeListeners.forEach(listener => {
        try {
          listener(tabId, { isWindowClosing: false })
        } catch (error) {
          console.error('Error in tab remove listener:', error)
        }
      })
    })
  })

  onUpdated = {
    addListener: vi.fn().mockImplementation((callback: (tabId: number, changeInfo: any, tab: any) => void) => {
      this.updateListeners.add(callback)
    }),

    removeListener: vi.fn().mockImplementation((callback: (tabId: number, changeInfo: any, tab: any) => void) => {
      this.updateListeners.delete(callback)
    }),

    hasListener: vi.fn().mockImplementation((callback: (tabId: number, changeInfo: any, tab: any) => void) => {
      return this.updateListeners.has(callback)
    })
  }

  onRemoved = {
    addListener: vi.fn().mockImplementation((callback: (tabId: number, removeInfo: any) => void) => {
      this.removeListeners.add(callback)
    }),

    removeListener: vi.fn().mockImplementation((callback: (tabId: number, removeInfo: any) => void) => {
      this.removeListeners.delete(callback)
    }),

    hasListener: vi.fn().mockImplementation((callback: (tabId: number, removeInfo: any) => void) => {
      return this.removeListeners.has(callback)
    })
  }

  // Helper methods for testing
  addTab(tab: any) {
    const tabWithId = { ...tab, id: this.nextTabId++ }
    this.tabs.set(tabWithId.id, tabWithId)
    return tabWithId
  }

  getTab(tabId: number) {
    return this.tabs.get(tabId)
  }

  getAllTabs() {
    return Array.from(this.tabs.values())
  }
}

// ============================================================================
// Mock Action Implementation
// ============================================================================

class MockAction implements MockChromeAction {
  private badgeText = ''
  private badgeColor = [0, 0, 0, 255]
  // @ts-ignore - iconPath is used in setIcon method
  private iconPath = ''
  private clickListeners = new Set<(tab: any) => void>()

  setBadgeText = vi.fn().mockImplementation(async (details: { text: string; tabId?: number }) => {
    this.badgeText = details.text
  })

  setBadgeBackgroundColor = vi.fn().mockImplementation(async (details: { color: string | number[] | object; tabId?: number }) => {
    if (Array.isArray(details.color)) {
      this.badgeColor = details.color as number[]
    } else if (typeof details.color === 'string') {
      // Convert hex color to RGB array
      const hex = details.color.replace('#', '')
      this.badgeColor = [
        parseInt(hex.substr(0, 2), 16),
        parseInt(hex.substr(2, 2), 16),
        parseInt(hex.substr(4, 2), 16),
        255
      ]
    }
  })

  setIcon = vi.fn().mockImplementation(async (details: { path?: string | object; imageData?: object; tabId?: number }) => {
    if (details.path) {
      this.iconPath = typeof details.path === 'string' ? details.path : JSON.stringify(details.path)
    }
  })

  onClicked = {
    addListener: vi.fn().mockImplementation((callback: (tab: any) => void) => {
      this.clickListeners.add(callback)
    }),

    removeListener: vi.fn().mockImplementation((callback: (tab: any) => void) => {
      this.clickListeners.delete(callback)
    }),

    hasListener: vi.fn().mockImplementation((callback: (tab: any) => void) => {
      return this.clickListeners.has(callback)
    })
  }

  // Helper methods for testing
  triggerClick(tab?: any) {
    this.clickListeners.forEach(listener => {
      try {
        listener(tab || { id: 1, url: 'https://example.com' })
      } catch (error) {
        console.error('Error in action click listener:', error)
      }
    })
  }

  getBadgeText() {
    return this.badgeText
  }

  getBadgeColor() {
    return this.badgeColor
  }
}

// ============================================================================
// Mock Scripting Implementation
// ============================================================================

class MockScripting implements MockChromeScripting {
  executeScript = vi.fn().mockImplementation(async (_injection: any) => {
    return [{ result: 'mock execution result' }]
  })

  insertCSS = vi.fn().mockImplementation(async (_injection: any) => {
    // Mock successful CSS insertion
  })

  removeCSS = vi.fn().mockImplementation(async (_injection: any) => {
    // Mock successful CSS removal
  })
}

// ============================================================================
// Mock LanguageModel Implementation
// ============================================================================

class MockLanguageModelSession {
  inputUsage = 0
  inputQuota = 10000
  private promptListeners = new Set<(chunk: string) => void>()
  private mockData: { responses?: string[], streaming?: boolean }

  constructor(mockData: { responses?: string[], streaming?: boolean }) {
    this.mockData = mockData || {}
  }

  prompt = vi.fn().mockImplementation(async (input: string | any[], options?: any) => {
    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 10))

    if (this.mockData.responses && this.mockData.responses.length > 0) {
      const response = this.mockData.responses.shift() || 'Mock AI response'
      this.inputUsage += input.toString().length
      return response
    }

    return 'Mock AI response'
  })

  promptStreaming = vi.fn().mockImplementation(async function* (input: string | any[], options?: any) {
    const response = 'Mock streaming AI response'

    if (response.length > 0) {
      for (let i = 0; i < response.length; i += 10) {
        yield response.slice(i, i + 10)
        await new Promise(resolve => setTimeout(resolve, 5))
      }
    }
  })

  clone = vi.fn().mockImplementation(async (options?: any) => {
    return new MockLanguageModelSession(this.mockData)
  })

  destroy = vi.fn().mockImplementation(async () => {
    // Mock cleanup
  })

  measureInputUsage = vi.fn().mockImplementation((schema?: any) => {
    return 100
  })
}

class MockLanguageModel implements MockLanguageModel {
  private sessions = new Map<string, MockLanguageModelSession>()
  private availabilityStatus: 'available' | 'downloadable' | 'downloading' | 'unavailable' = 'available'
  private downloading = false
  private downloadProgress = 0

  availability = vi.fn().mockImplementation(async () => {
    return this.availabilityStatus
  })

  params = vi.fn().mockImplementation(async () => {
    return {
      defaultTopK: 40,
      maxTopK: 100,
      defaultTemperature: 0.8,
      maxTemperature: 2.0
    }
  })

  create = vi.fn().mockImplementation(async (options?: any) => {
    const session = new MockLanguageModelSession(options?.mockData)

    if (options?.monitor) {
      const mockMonitor = {
        addEventListener: (event: string, callback: (e: any) => void) => {
          if (event === 'downloadprogress' && this.availabilityStatus === 'downloading') {
            const progressInterval = setInterval(() => {
              this.downloadProgress += 10
              if (this.downloadProgress >= 100) {
                clearInterval(progressInterval)
                this.availabilityStatus = 'available'
                this.downloading = false
              }
              callback({ loaded: this.downloadProgress / 100 })
            }, 100)
          }
        }
      }
      options.monitor(mockMonitor)
    }

    return session
  })

  // Helper methods for testing
  setAvailability(status: 'available' | 'downloadable' | 'downloading' | 'unavailable') {
    this.availabilityStatus = status
    this.downloading = status === 'downloading'
  }

  simulateDownloadProgress(progress: number) {
    this.downloadProgress = Math.max(0, Math.min(100, progress))
  }

  getActiveSessions() {
    return Array.from(this.sessions.values())
  }
}

// ============================================================================
// Mock Chrome AI Implementation
// ============================================================================

export interface MockChromeAI {
  languageModel: MockLanguageModel
  reset(): void
  setModelAvailable(available: boolean): void
  setModelDownloading(): void
}

class MockChromeAI implements MockChromeAI {
  languageModel = new MockLanguageModel()

  // Helper methods for testing
  reset() {
    this.languageModel.setAvailability('available')
    this.languageModel.simulateDownloadProgress(0)
  }

  setModelAvailable(available: boolean) {
    this.languageModel.setAvailability(available ? 'available' : 'unavailable')
  }

  setModelDownloading() {
    this.languageModel.setAvailability('downloading')
  }
}

// ============================================================================
// Factory Functions and Utilities
// ============================================================================

export function createMockChromeAPI(): MockChromeAPI {
  return {
    storage: {
      local: new MockStorageArea(),
      sync: new MockStorageArea(),
      session: new MockStorageArea()
    },
    runtime: new MockRuntime(),
    tabs: new MockTabs(),
    action: new MockAction(),
    scripting: new MockScripting(),
    ai: new MockChromeAI()
  }
}

export function setupChromeMocks() {
  const mockChrome = createMockChromeAPI()

  Object.defineProperty(global, 'chrome', {
    value: mockChrome,
    writable: true
  })

  return mockChrome
}

export function resetChromeMocks(mockChrome: MockChromeAPI) {
  // Reset all mock functions
  Object.values(mockChrome.storage).forEach(area => {
    area.get.mockClear()
    area.set.mockClear()
    area.remove.mockClear()
    area.clear.mockClear()
    // Clear the underlying storage data
    ;(area as any).storage.clear()
    ;(area as any).listeners.clear()
  })

  mockChrome.runtime.sendMessage.mockClear()
  ;(mockChrome.runtime as any).messageListeners.clear()
  ;(mockChrome.runtime as any).installedListeners.clear()

  mockChrome.tabs.query.mockClear()
  mockChrome.tabs.sendMessage.mockClear()
  mockChrome.tabs.create.mockClear()
  mockChrome.tabs.update.mockClear()
  mockChrome.tabs.remove.mockClear()
  ;(mockChrome.tabs as any).tabs.clear()
  ;(mockChrome.tabs as any).updateListeners.clear()
  ;(mockChrome.tabs as any).removeListeners.clear()

  mockChrome.action.setBadgeText.mockClear()
  mockChrome.action.setBadgeBackgroundColor.mockClear()
  mockChrome.action.setIcon.mockClear()
  ;(mockChrome.action as any).clickListeners.clear()

  mockChrome.scripting.executeScript.mockClear()
  mockChrome.scripting.insertCSS.mockClear()
  mockChrome.scripting.removeCSS.mockClear()
}

// ============================================================================
// Assertion Helpers
// ============================================================================

import { expect } from 'vitest'

export function expectStorageSet(mockChrome: MockChromeAPI, expectedData: Record<string, any>) {
  expect(mockChrome.storage.local.set).toHaveBeenCalledWith(expectedData)
}

export function expectStorageGet(mockChrome: MockChromeAPI, expectedKeys: string | string[] | Record<string, any>) {
  expect(mockChrome.storage.local.get).toHaveBeenCalledWith(expectedKeys)
}

export function expectMessageSent(mockChrome: MockChromeAPI, expectedMessage: any) {
  expect(mockChrome.runtime.sendMessage).toHaveBeenCalledWith(expectedMessage)
}

export function expectTabQuery(mockChrome: MockChromeAPI, expectedQuery: any) {
  expect(mockChrome.tabs.query).toHaveBeenCalledWith(expectedQuery)
}

export function expectTabMessage(mockChrome: MockChromeAPI, expectedTabId: number, expectedMessage: any) {
  expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(expectedTabId, expectedMessage)
}