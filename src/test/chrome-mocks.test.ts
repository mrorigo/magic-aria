import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  createMockChromeAPI,
  setupChromeMocks,
  resetChromeMocks,
  expectStorageSet,
  expectStorageGet,
  expectMessageSent,
  expectTabQuery,
  expectTabMessage
} from './chrome-mocks'

describe('Chrome Mocks Utilities', () => {
  let mockChrome: ReturnType<typeof createMockChromeAPI>

  beforeEach(() => {
    mockChrome = createMockChromeAPI()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('createMockChromeAPI', () => {
    it('should create a complete Chrome API mock structure', () => {
      expect(mockChrome).toBeDefined()
      expect(mockChrome.storage).toBeDefined()
      expect(mockChrome.runtime).toBeDefined()
      expect(mockChrome.tabs).toBeDefined()
      expect(mockChrome.action).toBeDefined()
      expect(mockChrome.scripting).toBeDefined()
    })

    it('should have properly structured storage areas', () => {
      expect(mockChrome.storage.local).toBeDefined()
      expect(mockChrome.storage.sync).toBeDefined()
      expect(mockChrome.storage.session).toBeDefined()

      // Each storage area should have the required methods
      const storageMethods = ['get', 'set', 'remove', 'clear', 'onChanged']
      storageMethods.forEach(method => {
        expect(mockChrome.storage.local[method as keyof typeof mockChrome.storage.local]).toBeDefined()
      })
    })

    it('should have properly structured runtime API', () => {
      const runtimeMethods = ['sendMessage', 'onMessage', 'onInstalled', 'getManifest', 'getURL']
      runtimeMethods.forEach(method => {
        expect(mockChrome.runtime[method as keyof typeof mockChrome.runtime]).toBeDefined()
      })
    })

    it('should have properly structured tabs API', () => {
      const tabsMethods = ['query', 'sendMessage', 'create', 'update', 'remove', 'onUpdated', 'onRemoved']
      tabsMethods.forEach(method => {
        expect(mockChrome.tabs[method as keyof typeof mockChrome.tabs]).toBeDefined()
      })
    })

    it('should have properly structured action API', () => {
      const actionMethods = ['setBadgeText', 'setBadgeBackgroundColor', 'setIcon', 'onClicked']
      actionMethods.forEach(method => {
        expect(mockChrome.action[method as keyof typeof mockChrome.action]).toBeDefined()
      })
    })

    it('should have properly structured scripting API', () => {
      const scriptingMethods = ['executeScript', 'insertCSS', 'removeCSS']
      scriptingMethods.forEach(method => {
        expect(mockChrome.scripting[method as keyof typeof mockChrome.scripting]).toBeDefined()
      })
    })
  })

  describe('Storage Mock Functionality', () => {
    describe('local storage', () => {
      it('should store and retrieve data correctly', async () => {
        const testData = { key1: 'value1', key2: { nested: 'object' } }

        await mockChrome.storage.local.set(testData)
        const result = await mockChrome.storage.local.get(['key1', 'key2'])

        expect(result).toEqual(testData)
      })

      it('should handle string key retrieval', async () => {
        await mockChrome.storage.local.set({ testKey: 'testValue' })
        const result = await mockChrome.storage.local.get('testKey')

        expect(result).toEqual({ testKey: 'testValue' })
      })

      it('should handle array key retrieval', async () => {
        await mockChrome.storage.local.set({
          key1: 'value1',
          key2: 'value2',
          key3: 'value3'
        })

        const result = await mockChrome.storage.local.get(['key1', 'key3'])
        expect(result).toEqual({ key1: 'value1', key3: 'value3' })
      })

      it('should handle object key retrieval with defaults', async () => {
        await mockChrome.storage.local.set({ existingKey: 'existingValue' })

        const result = await mockChrome.storage.local.get({
          existingKey: 'default1',
          nonExistingKey: 'default2'
        })

        expect(result).toEqual({
          existingKey: 'existingValue',
          nonExistingKey: 'default2'
        })
      })

      it('should retrieve all data when no keys provided', async () => {
        const testData = { key1: 'value1', key2: 'value2' }
        await mockChrome.storage.local.set(testData)

        const result = await mockChrome.storage.local.get()
        expect(result).toEqual(testData)
      })

      it('should remove specific keys', async () => {
        await mockChrome.storage.local.set({
          key1: 'value1',
          key2: 'value2',
          key3: 'value3'
        })

        await mockChrome.storage.local.remove(['key1', 'key3'])

        const result = await mockChrome.storage.local.get(['key1', 'key2', 'key3'])
        expect(result).toEqual({ key2: 'value2' })
      })

      it('should remove single key with string parameter', async () => {
        await mockChrome.storage.local.set({ key1: 'value1' })
        await mockChrome.storage.local.remove('key1')

        const result = await mockChrome.storage.local.get('key1')
        expect(result).toEqual({})
      })

      it('should clear all data', async () => {
        await mockChrome.storage.local.set({
          key1: 'value1',
          key2: 'value2'
        })

        await mockChrome.storage.local.clear()

        const result = await mockChrome.storage.local.get()
        expect(result).toEqual({})
      })

      it('should trigger change listeners on set', async () => {
        const listener = vi.fn()
        mockChrome.storage.local.onChanged.addListener(listener)

        await mockChrome.storage.local.set({ key1: 'newValue' })

        expect(listener).toHaveBeenCalledWith(
          { key1: { oldValue: undefined, newValue: 'newValue' } },
          'local'
        )
      })

      it('should trigger change listeners on remove', async () => {
        const listener = vi.fn()
        await mockChrome.storage.local.set({ key1: 'value1' })
        mockChrome.storage.local.onChanged.addListener(listener)

        await mockChrome.storage.local.remove('key1')

        expect(listener).toHaveBeenCalledWith(
          { key1: { oldValue: 'value1', newValue: undefined } },
          'local'
        )
      })

      it('should trigger change listeners on clear', async () => {
        const listener = vi.fn()
        await mockChrome.storage.local.set({
          key1: 'value1',
          key2: 'value2'
        })
        mockChrome.storage.local.onChanged.addListener(listener)

        await mockChrome.storage.local.clear()

        expect(listener).toHaveBeenCalledWith(
          {
            key1: { oldValue: 'value1', newValue: undefined },
            key2: { oldValue: 'value2', newValue: undefined }
          },
          'local'
        )
      })

      it('should handle listener errors gracefully', async () => {
        const errorListener = vi.fn().mockImplementation(() => {
          throw new Error('Listener error')
        })
        const normalListener = vi.fn()

        mockChrome.storage.local.onChanged.addListener(errorListener)
        mockChrome.storage.local.onChanged.addListener(normalListener)

        // Should not throw despite listener error
        await expect(mockChrome.storage.local.set({ key1: 'value1' })).resolves.not.toThrow()

        // Normal listener should still be called
        expect(normalListener).toHaveBeenCalled()
      })
    })

    describe('sync and session storage', () => {
      it('should work independently of local storage', async () => {
        await mockChrome.storage.local.set({ localKey: 'localValue' })
        await mockChrome.storage.sync.set({ syncKey: 'syncValue' })
        await mockChrome.storage.session.set({ sessionKey: 'sessionValue' })

        const localResult = await mockChrome.storage.local.get()
        const syncResult = await mockChrome.storage.sync.get()
        const sessionResult = await mockChrome.storage.session.get()

        expect(localResult).toEqual({ localKey: 'localValue' })
        expect(syncResult).toEqual({ syncKey: 'syncValue' })
        expect(sessionResult).toEqual({ sessionKey: 'sessionValue' })
      })
    })
  })

  describe('Runtime Mock Functionality', () => {
    it('should send messages and trigger callbacks', async () => {
      const callback = vi.fn()
      await mockChrome.runtime.sendMessage({ type: 'test' }, callback)

      expect(callback).toHaveBeenCalledWith({ success: true, data: 'mock response' })
    })

    it('should handle message listeners', () => {
      const listener = vi.fn()
      mockChrome.runtime.onMessage.addListener(listener)

      // Trigger message through helper method
      ;(mockChrome.runtime as any).triggerMessage({ type: 'test-message' })

      expect(listener).toHaveBeenCalledWith(
        { type: 'test-message' },
        { id: 'test-sender' },
        expect.any(Function)
      )
    })

    it('should handle installed listeners', () => {
      const listener = vi.fn()
      mockChrome.runtime.onInstalled.addListener(listener)

      // Trigger install through helper method
      ;(mockChrome.runtime as any).triggerInstalled('install', '1.0.0')

      expect(listener).toHaveBeenCalledWith({
        reason: 'install',
        previousVersion: '1.0.0'
      })
    })

    it('should return manifest data', () => {
      const manifest = mockChrome.runtime.getManifest()
      expect(manifest).toEqual({
        name: 'Magic ARIA Test Extension',
        version: '1.0.0',
        manifest_version: 3
      })
    })

    it('should generate extension URLs', () => {
      const url = mockChrome.runtime.getURL('popup.html')
      expect(url).toBe('chrome-extension://test-extension-id/popup.html')
    })
  })

  describe('Tabs Mock Functionality', () => {
    it('should query tabs with filters', async () => {
      // Add test tabs
      ;(mockChrome.tabs as any).addTab({ url: 'https://example.com', active: true })
      ;(mockChrome.tabs as any).addTab({ url: 'https://google.com', active: false })

      const allTabs = await mockChrome.tabs.query({})
      expect(allTabs).toHaveLength(2)

      const activeTabs = await mockChrome.tabs.query({ active: true })
      expect(activeTabs).toHaveLength(1)
      expect(activeTabs[0].active).toBe(true)
    })

    it('should send messages to tabs', async () => {
      const callback = vi.fn()
      await mockChrome.tabs.sendMessage(1, { type: 'test' }, callback)

      expect(callback).toHaveBeenCalledWith({ success: true, data: 'mock tab response' })
    })

    it('should create new tabs', async () => {
      const newTab = await mockChrome.tabs.create({
        url: 'https://example.com',
        active: true
      })

      expect(newTab).toBeDefined()
      expect(newTab.url).toBe('https://example.com')
      expect(newTab.active).toBe(true)
      expect(newTab.id).toBeDefined()
    })

    it('should update existing tabs', async () => {
      // Create a tab first
      const createdTab = await mockChrome.tabs.create({ url: 'https://example.com' })
      const tabId = createdTab.id

      // Update the tab
      const updatedTab = await mockChrome.tabs.update(tabId, { title: 'Updated Title' })

      expect(updatedTab.title).toBe('Updated Title')
    })

    it('should throw error for non-existent tab updates', async () => {
      await expect(mockChrome.tabs.update(999, { title: 'Test' })).rejects.toThrow('Tab with id 999 not found')
    })

    it('should remove tabs', async () => {
      const tab = await mockChrome.tabs.create({ url: 'https://example.com' })
      const tabId = tab.id

      await mockChrome.tabs.remove(tabId)

      // Verify tab is removed
      const allTabs = await mockChrome.tabs.query({})
      expect(allTabs.some((t: any) => t.id === tabId)).toBe(false)
    })

    it('should handle tab update listeners', () => {
      const listener = vi.fn()
      mockChrome.tabs.onUpdated.addListener(listener)

      // Trigger update through helper method
      ;(mockChrome.tabs as any).updateListeners.forEach((listener: any) => {
        listener(1, { title: 'New Title' }, { id: 1, title: 'New Title' })
      })

      expect(listener).toHaveBeenCalledWith(
        1,
        { title: 'New Title' },
        { id: 1, title: 'New Title' }
      )
    })

    it('should handle tab remove listeners', () => {
      const listener = vi.fn()
      mockChrome.tabs.onRemoved.addListener(listener)

      // Trigger remove through helper method
      ;(mockChrome.tabs as any).removeListeners.forEach((listener: any) => {
        listener(1, { isWindowClosing: false })
      })

      expect(listener).toHaveBeenCalledWith(1, { isWindowClosing: false })
    })
  })

  describe('Action Mock Functionality', () => {
    it('should set badge text', async () => {
      await mockChrome.action.setBadgeText({ text: '123' })
      expect((mockChrome.action as any).getBadgeText()).toBe('123')
    })

    it('should set badge background color with array', async () => {
      await mockChrome.action.setBadgeBackgroundColor({ color: [255, 0, 0, 255] })
      expect((mockChrome.action as any).getBadgeColor()).toEqual([255, 0, 0, 255])
    })

    it('should set badge background color with hex string', async () => {
      await mockChrome.action.setBadgeBackgroundColor({ color: '#00FF00' })
      expect((mockChrome.action as any).getBadgeColor()).toEqual([0, 255, 0, 255])
    })

    it('should set icon path', async () => {
      await mockChrome.action.setIcon({ path: 'icon.png' })
      // Icon path is private, but setIcon should not throw
    })

    it('should handle click listeners', () => {
      const listener = vi.fn()
      mockChrome.action.onClicked.addListener(listener)

      // Trigger click through helper method
      ;(mockChrome.action as any).triggerClick({ id: 1, url: 'https://example.com' })

      expect(listener).toHaveBeenCalledWith({ id: 1, url: 'https://example.com' })
    })
  })

  describe('Scripting Mock Functionality', () => {
    it('should execute scripts', async () => {
      const result = await mockChrome.scripting.executeScript({
        target: { tabId: 1 },
        func: () => 'test'
      })

      expect(result).toEqual([{ result: 'mock execution result' }])
    })

    it('should insert CSS', async () => {
      await expect(mockChrome.scripting.insertCSS({
        target: { tabId: 1 },
        css: 'body { background: red; }'
      })).resolves.not.toThrow()
    })

    it('should remove CSS', async () => {
      await expect(mockChrome.scripting.removeCSS({
        target: { tabId: 1 }
      })).resolves.not.toThrow()
    })
  })

  describe('setupChromeMocks', () => {
    it('should setup Chrome mocks globally', () => {
      const globalChrome = setupChromeMocks()

      expect(globalChrome).toBeDefined()
      expect((global as any).chrome).toBe(globalChrome)
      expect((global as any).chrome.storage).toBeDefined()
    })

    it('should return the mock Chrome API', () => {
      const mockChrome = setupChromeMocks()
      expect(mockChrome).toBe((global as any).chrome)
    })
  })

  describe('resetChromeMocks', () => {
    it('should reset all mock functions', async () => {
      // Use the mocks
      await mockChrome.storage.local.set({ key: 'value' })
      await mockChrome.runtime.sendMessage({ type: 'test' })
      await mockChrome.tabs.query({})

      // Verify mocks were called before reset
      expect(mockChrome.storage.local.set).toHaveBeenCalled()
      expect(mockChrome.runtime.sendMessage).toHaveBeenCalled()
      expect(mockChrome.tabs.query).toHaveBeenCalled()

      // Reset mocks
      resetChromeMocks(mockChrome)

      // Clear the call history but verify functions still exist and work
      expect(typeof mockChrome.storage.local.set).toBe('function')
      expect(typeof mockChrome.runtime.sendMessage).toBe('function')
      expect(typeof mockChrome.tabs.query).toBe('function')

      // Should still work after reset
      await expect(mockChrome.storage.local.get('key')).resolves.toEqual({})
    })
  })

  describe('Assertion Helpers', () => {
    beforeEach(() => {
      resetChromeMocks(mockChrome)
    })

    describe('expectStorageSet', () => {
      it('should assert storage set calls correctly', async () => {
        const testData = { key1: 'value1' }

        await mockChrome.storage.local.set(testData)

        expect(() => {
          expectStorageSet(mockChrome, testData)
        }).not.toThrow()
      })

      it('should fail when expected data does not match', async () => {
        await mockChrome.storage.local.set({ key1: 'value1' })

        expect(() => {
          expectStorageSet(mockChrome, { key1: 'differentValue' })
        }).toThrow()
      })
    })

    describe('expectStorageGet', () => {
      it('should assert storage get calls correctly', async () => {
        await mockChrome.storage.local.get(['key1', 'key2'])

        expect(() => {
          expectStorageGet(mockChrome, ['key1', 'key2'])
        }).not.toThrow()
      })

      it('should fail when expected keys do not match', async () => {
        await mockChrome.storage.local.get(['key1'])

        expect(() => {
          expectStorageGet(mockChrome, ['key2'])
        }).toThrow()
      })
    })

    describe('expectMessageSent', () => {
      it('should assert runtime message sending correctly', async () => {
        await mockChrome.runtime.sendMessage({ type: 'test' })

        expect(() => {
          expectMessageSent(mockChrome, { type: 'test' })
        }).not.toThrow()
      })

      it('should fail when expected message does not match', async () => {
        await mockChrome.runtime.sendMessage({ type: 'test' })

        expect(() => {
          expectMessageSent(mockChrome, { type: 'different' })
        }).toThrow()
      })
    })

    describe('expectTabQuery', () => {
      it('should assert tab query calls correctly', async () => {
        await mockChrome.tabs.query({ active: true })

        expect(() => {
          expectTabQuery(mockChrome, { active: true })
        }).not.toThrow()
      })

      it('should fail when expected query does not match', async () => {
        await mockChrome.tabs.query({ active: true })

        expect(() => {
          expectTabQuery(mockChrome, { active: false })
        }).toThrow()
      })
    })

    describe('expectTabMessage', () => {
      it('should assert tab message sending correctly', async () => {
        await mockChrome.tabs.sendMessage(1, { type: 'test' })

        expect(() => {
          expectTabMessage(mockChrome, 1, { type: 'test' })
        }).not.toThrow()
      })

      it('should fail when expected tab ID does not match', async () => {
        await mockChrome.tabs.sendMessage(1, { type: 'test' })

        expect(() => {
          expectTabMessage(mockChrome, 2, { type: 'test' })
        }).toThrow()
      })

      it('should fail when expected message does not match', async () => {
        await mockChrome.tabs.sendMessage(1, { type: 'test' })

        expect(() => {
          expectTabMessage(mockChrome, 1, { type: 'different' })
        }).toThrow()
      })
    })
  })

  describe('Error Handling', () => {
    it('should handle storage errors gracefully', async () => {
      // Storage operations should not throw errors for normal usage
      expect(() => mockChrome.storage.local.set(null)).not.toThrow()
      expect(() => mockChrome.storage.local.set(undefined)).not.toThrow()
      expect(() => mockChrome.storage.local.get(null)).not.toThrow()
    })

    it('should handle runtime errors gracefully', async () => {
      // Runtime operations should not throw errors for normal usage
      expect(() => mockChrome.runtime.sendMessage(null)).not.toThrow()
      expect(mockChrome.runtime.getManifest()).toBeDefined()
      expect(mockChrome.runtime.getURL('test')).toBeDefined()
    })

    it('should handle tabs errors gracefully', async () => {
      // Tab operations should not throw errors for normal usage
      expect(() => mockChrome.tabs.sendMessage(1, null)).not.toThrow()
      expect(() => mockChrome.tabs.create(null)).not.toThrow()
      expect(() => mockChrome.tabs.update(1, null)).not.toThrow()
    })

    it('should handle action errors gracefully', async () => {
      // Action operations should not throw errors for normal usage
      await expect(mockChrome.action.setBadgeText({ text: null })).resolves.not.toThrow()
      await expect(mockChrome.action.setBadgeBackgroundColor({ color: null })).resolves.not.toThrow()
      await expect(mockChrome.action.setIcon({ path: null })).resolves.not.toThrow()
    })

    it('should handle scripting errors gracefully', async () => {
      // Scripting operations should not throw errors for normal usage
      await expect(mockChrome.scripting.executeScript(null)).resolves.not.toThrow()
      await expect(mockChrome.scripting.insertCSS(null)).resolves.not.toThrow()
      await expect(mockChrome.scripting.removeCSS(null)).resolves.not.toThrow()
    })
  })

  describe('Mock State Management', () => {
    it('should maintain separate state for different storage areas', async () => {
      await mockChrome.storage.local.set({ local: 'data' })
      await mockChrome.storage.sync.set({ sync: 'data' })
      await mockChrome.storage.session.set({ session: 'data' })

      const localData = await mockChrome.storage.local.get()
      const syncData = await mockChrome.storage.sync.get()
      const sessionData = await mockChrome.storage.session.get()

      expect(localData).toEqual({ local: 'data' })
      expect(syncData).toEqual({ sync: 'data' })
      expect(sessionData).toEqual({ session: 'data' })
    })

    it('should maintain separate tab state', async () => {
      const tab1 = await mockChrome.tabs.create({ url: 'https://example1.com' })
      const tab2 = await mockChrome.tabs.create({ url: 'https://example2.com' })

      const allTabs = await mockChrome.tabs.query({})
      expect(allTabs).toHaveLength(2)
      expect(allTabs.some((tab: any) => tab.url === 'https://example1.com')).toBe(true)
      expect(allTabs.some((tab: any) => tab.url === 'https://example2.com')).toBe(true)
    })

    it('should maintain listener state correctly', () => {
      const listener1 = vi.fn()
      const listener2 = vi.fn()

      mockChrome.storage.local.onChanged.addListener(listener1)
      mockChrome.storage.local.onChanged.addListener(listener2)

      expect(mockChrome.storage.local.onChanged.hasListener(listener1)).toBe(true)
      expect(mockChrome.storage.local.onChanged.hasListener(listener2)).toBe(true)

      mockChrome.storage.local.onChanged.removeListener(listener1)
      expect(mockChrome.storage.local.onChanged.hasListener(listener1)).toBe(false)
      expect(mockChrome.storage.local.onChanged.hasListener(listener2)).toBe(true)
    })
  })

  describe('Advanced Scenarios', () => {
    it('should handle complex storage operations', async () => {
      const complexData = {
        user: { id: 1, name: 'John', preferences: { theme: 'dark', notifications: true } },
        settings: { autoScan: true, scanDelay: 1000 },
        cache: { images: [], forms: [] }
      }

      // Set complex nested data
      await mockChrome.storage.local.set(complexData)

      // Retrieve and verify
      const retrieved = await mockChrome.storage.local.get()
      expect(retrieved).toEqual(complexData)

      // Update nested data
      await mockChrome.storage.local.set({
        user: { ...complexData.user, name: 'Jane' }
      })

      const updated = await mockChrome.storage.local.get('user')
      expect(updated.user.name).toBe('Jane')
      expect(updated.user.id).toBe(1) // Other fields should remain
    })

    it('should handle multiple concurrent operations', async () => {
      const promises = []

      // Create multiple concurrent operations
      for (let i = 0; i < 10; i++) {
        promises.push(
          mockChrome.storage.local.set({ [`key${i}`]: `value${i}` })
        )
      }

      await Promise.all(promises)

      // Verify all data was stored
      const allData = await mockChrome.storage.local.get()
      expect(Object.keys(allData)).toHaveLength(10)

      for (let i = 0; i < 10; i++) {
        expect(allData[`key${i}`]).toBe(`value${i}`)
      }
    })

    it('should handle listener management correctly', () => {
      const listeners = []

      // Add multiple listeners
      for (let i = 0; i < 5; i++) {
        const listener = vi.fn()
        listeners.push(listener)
        mockChrome.storage.local.onChanged.addListener(listener)
      }

      // Trigger a change
      mockChrome.storage.local.set({ test: 'value' })

      // All listeners should be called
      listeners.forEach(listener => {
        expect(listener).toHaveBeenCalled()
      })

      // Remove some listeners
      mockChrome.storage.local.onChanged.removeListener(listeners[0])
      mockChrome.storage.local.onChanged.removeListener(listeners[2])

      // Reset call counts
      listeners.forEach(listener => listener.mockClear())

      // Trigger another change
      mockChrome.storage.local.set({ test2: 'value2' })

      // Only remaining listeners should be called
      expect(listeners[0]).not.toHaveBeenCalled()
      expect(listeners[1]).toHaveBeenCalled()
      expect(listeners[2]).not.toHaveBeenCalled()
      expect(listeners[3]).toHaveBeenCalled()
      expect(listeners[4]).toHaveBeenCalled()
    })
  })
})