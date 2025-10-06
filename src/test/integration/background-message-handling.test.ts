/**
 * Background Script Message Handling Integration Tests
 *
 * Tests message routing, state management, and coordination between
 * popup, content scripts, and background script using the actual
 * background script message listener.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setupChromeMocks, resetChromeMocks, type MockChromeAPI } from '../chrome-mocks'
import * as backgroundScript from '../../background'

describe('Background Script Message Handling Integration Tests', () => {
  let mockChrome: MockChromeAPI

  beforeEach(() => {
    mockChrome = setupChromeMocks()
    document.body.innerHTML = ''
    vi.clearAllMocks()

    // Initialize the background script with our mocks
    backgroundScript as any
  })

  afterEach(() => {
    resetChromeMocks(mockChrome)
    vi.clearAllMocks()
  })

  describe('Message Routing Between Scripts', () => {
    it('routes scan requests from popup to content script correctly', async () => {
      // Setup initial state using correct storage API
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      // Mock content script responses
      mockChrome.tabs.sendMessage.mockImplementation(async (tabId, message) => {
        if (typeof message === 'object' && message !== null && 'type' in message) {
          const msg = message as { type: string }
          if (msg.type === 'SCAN_REQUEST') {
            return {
              type: 'SCAN_RESULT',
              elements: [],
              metadata: {
                scanType: 'full',
                totalElements: 0,
                issuesFound: 0,
                scanTime: 100,
                url: 'https://example.com',
                timestamp: Date.now()
              },
              success: true
            }
          }
        }
        return { success: true }
      })

      // Simulate popup sending scan request through background script
      const scanRequest = {
        type: 'SCAN_REQUEST',
        scanType: 'full',
        tabId: 123,
        timestamp: Date.now()
      }

      // Test background script message handling through runtime.onMessage
      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Get the actual message handler from the background script
      // We'll simulate the chrome.runtime.onMessage listener being called
      const listeners = mockChrome.runtime.onMessage.addListener.mock.calls
      expect(listeners.length).toBeGreaterThan(0)

      const messageHandler = listeners[0][0]

      // Test the message handler
      await messageHandler(scanRequest, { tab: { id: 123 } }, mockSendResponse)

      // Verify message was routed correctly
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(123, scanRequest)
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('SCAN_RESULT')
      expect(responseData.success).toBe(true)
    })

    it('handles content script ready notifications and state synchronization', async () => {
      // Setup initial state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: true, scanDelay: 500, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      const readyMessage = {
        type: 'CONTENT_SCRIPT_READY',
        url: 'https://example.com',
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(readyMessage, { tab: { id: 123 } }, mockSendResponse)

      // Verify state was sent to content script
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('EXTENSION_STATE')
      expect(responseData.isEnabled).toBe(true)
      expect(responseData.settings.autoScan).toBe(true)
      expect(responseData.settings.scanDelay).toBe(500)
    })

    it('handles get state requests from popup', async () => {
      // Setup initial state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] },
        lastScan: 1234567890,
        issuesFound: 5
      })

      const getStateMessage = {
        type: 'GET_STATE',
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(getStateMessage, {}, mockSendResponse)

      // Verify state response
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('EXTENSION_STATE')
      expect(responseData.isEnabled).toBe(true)
      expect(responseData.settings).toBeDefined()
      expect(responseData.lastScan).toBeDefined()
    })

    it('handles settings updates and notifies content scripts', async () => {
      // Setup initial state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      // Mock content scripts for notification
      mockChrome.tabs.query.mockResolvedValue([
        { id: 123, url: 'https://example.com' },
        { id: 124, url: 'https://test.com' }
      ])

      const settingsUpdate = {
        type: 'UPDATE_SETTINGS',
        settings: {
          autoScan: true,
          scanDelay: 500,
          showSuggestions: false
        },
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(settingsUpdate, {}, mockSendResponse)

      // Verify response
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('SUCCESS')
      expect(responseData.data.settings.autoScan).toBe(true)
      expect(responseData.data.settings.scanDelay).toBe(500)
      expect(responseData.data.settings.showSuggestions).toBe(false)

      // Verify storage was updated
      expect(mockChrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({
            autoScan: true,
            scanDelay: 500,
            showSuggestions: false
          })
        })
      )

      // Verify content scripts were notified
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(
        123,
        expect.objectContaining({
          type: 'SETTINGS_UPDATE',
          settings: expect.any(Object),
          timestamp: expect.any(Number)
        })
      )
    })

    it('handles toggle extension requests', async () => {
      // Setup initial state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      // Mock content scripts for notification
      mockChrome.tabs.query.mockResolvedValue([
        { id: 123, url: 'https://example.com' }
      ])

      const toggleRequest = {
        type: 'TOGGLE_EXTENSION',
        enabled: false,
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(toggleRequest, {}, mockSendResponse)

      // Verify response
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('SUCCESS')
      expect(responseData.data.isEnabled).toBe(false)

      // Verify storage was updated
      expect(mockChrome.storage.local.set).toHaveBeenCalledWith({ isEnabled: false })

      // Verify content scripts were notified
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(
        123,
        expect.objectContaining({
          type: 'EXTENSION_STATE',
          isEnabled: false,
          timestamp: expect.any(Number)
        })
      )
    })

    it('handles domain state management', async () => {
      // Setup initial state with domain settings
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] },
        domainSettings: {
          'example.com': { enabled: true, lastModified: Date.now() },
          'test.com': { enabled: false, lastModified: Date.now() }
        }
      })

      // Test getting domain state
      const getDomainRequest = {
        type: 'GET_DOMAIN_STATE',
        domain: 'example.com',
        timestamp: Date.now()
      }

      let getResponse: any = null
      const mockGetSendResponse = (response: any) => {
        getResponse = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(getDomainRequest, {}, mockGetSendResponse)

      expect(getResponse).toBeDefined()
      expect(getResponse.type).toBe('SUCCESS')
      expect(getResponse.data.enabled).toBe(true)

      // Test updating domain state
      const updateDomainRequest = {
        type: 'UPDATE_DOMAIN_STATE',
        domain: 'example.com',
        enabled: false,
        timestamp: Date.now()
      }

      let updateResponse: any = null
      const mockUpdateSendResponse = (response: any) => {
        updateResponse = response
      }

      await messageHandler(updateDomainRequest, {}, mockUpdateSendResponse)

      expect(updateResponse).toBeDefined()
      expect(updateResponse.type).toBe('SUCCESS')
      expect(updateResponse.data.success).toBe(true)

      // Verify domain settings were updated in storage
      expect(mockChrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          domainSettings: expect.objectContaining({
            'example.com': expect.objectContaining({
              enabled: false,
              lastModified: expect.any(Number)
            })
          })
        })
      )
    })

    it('handles AI requests and responses', async () => {
      // Mock AI service response
      mockChrome.runtime.sendMessage.mockResolvedValue({
        success: true,
        data: { text: 'AI generated alt text for image' }
      })

      const aiRequest = {
        type: 'AI_REQUEST',
        action: 'GENERATE_TEXT',
        prompt: 'Generate alt text for an image of a sunset',
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(aiRequest, { tab: { id: 123 } }, mockSendResponse)

      // Verify AI request was processed
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('SUCCESS')
      expect(responseData.data.text).toBe('AI generated alt text for image')
    })

    it('handles unknown message types gracefully', async () => {
      const unknownMessage = {
        type: 'UNKNOWN_MESSAGE_TYPE',
        data: 'some data',
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      messageHandler(unknownMessage, {}, mockSendResponse)

      // Verify unknown message type was handled gracefully
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('ERROR')
      expect(responseData.error).toContain('Unknown message type')
    })
  })

  describe('State Management', () => {
    it('manages extension state correctly across multiple operations', async () => {
      // Setup initial state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      // Test getting state
      const getStateMessage = {
        type: 'GET_STATE',
        timestamp: Date.now()
      }

      let stateResponse: any = null
      const mockStateSendResponse = (response: any) => {
        stateResponse = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(getStateMessage, {}, mockStateSendResponse)

      expect(stateResponse).toBeDefined()
      expect(stateResponse.type).toBe('EXTENSION_STATE')
      expect(stateResponse.isEnabled).toBe(true)
      expect(stateResponse.settings).toBeDefined()

      // Test toggling extension state
      const toggleMessage = {
        type: 'TOGGLE_EXTENSION',
        enabled: false,
        timestamp: Date.now()
      }

      let toggleResponse: any = null
      const mockToggleSendResponse = (response: any) => {
        toggleResponse = response
      }

      await messageHandler(toggleMessage, {}, mockToggleSendResponse)

      expect(toggleResponse).toBeDefined()
      expect(toggleResponse.type).toBe('SUCCESS')
      expect(toggleResponse.data.isEnabled).toBe(false)

      // Verify state was updated in storage
      expect(mockChrome.storage.local.set).toHaveBeenCalledWith({ isEnabled: false })
    })

    it('handles concurrent state updates correctly', async () => {
      // Setup initial state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      // Simulate concurrent settings updates
      const settingsUpdate1 = {
        type: 'UPDATE_SETTINGS',
        settings: { autoScan: true, scanDelay: 500 },
        timestamp: Date.now()
      }

      const settingsUpdate2 = {
        type: 'UPDATE_SETTINGS',
        settings: { highlightIssues: false },
        timestamp: Date.now()
      }

      let response1: any = null
      let response2: any = null

      const mockSendResponse1 = (response: any) => { response1 = response }
      const mockSendResponse2 = (response: any) => { response2 = response }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]

      // Execute concurrent updates
      await Promise.all([
        messageHandler(settingsUpdate1, {}, mockSendResponse1),
        messageHandler(settingsUpdate2, {}, mockSendResponse2)
      ])

      // Verify both responses were successful
      expect(response1).toBeDefined()
      expect(response1.type).toBe('SUCCESS')
      expect(response2).toBeDefined()
      expect(response2.type).toBe('SUCCESS')

      // Verify final merged settings
      expect(mockChrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({
            autoScan: true,
            scanDelay: 500,
            highlightIssues: false
          })
        })
      )
    })
  })

  describe('Error Scenarios', () => {
    it('handles storage operation failures', async () => {
      // Mock storage failure
      mockChrome.storage.local.set.mockRejectedValue(new Error('Storage quota exceeded'))

      const settingsUpdate = {
        type: 'UPDATE_SETTINGS',
        settings: { autoScan: true },
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(settingsUpdate, {}, mockSendResponse)

      // Verify storage error was handled gracefully
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('ERROR')
      expect(responseData.error).toContain('Storage quota exceeded')
    })

    it('handles content script communication errors', async () => {
      // Setup enabled state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      // Mock content script communication failure
      mockChrome.tabs.sendMessage.mockRejectedValue(new Error('Content script not ready'))

      const scanRequest = {
        type: 'SCAN_REQUEST',
        scanType: 'full',
        tabId: 123,
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(scanRequest, { tab: { id: 123 } }, mockSendResponse)

      // Verify error was handled gracefully
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('ERROR')
      expect(responseData.error).toContain('Content script not ready')
    })

    it('handles AI service failures during request processing', async () => {
      // Mock AI service failure
      mockChrome.runtime.sendMessage.mockRejectedValue(new Error('AI service quota exceeded'))

      const aiRequest = {
        type: 'AI_REQUEST',
        action: 'GENERATE_TEXT',
        prompt: 'Generate accessibility improvement suggestion',
        timestamp: Date.now()
      }

      let responseData: any = null
      const mockSendResponse = (response: any) => {
        responseData = response
      }

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]
      await messageHandler(aiRequest, { tab: { id: 123 } }, mockSendResponse)

      // Verify AI error was handled gracefully
      expect(responseData).toBeDefined()
      expect(responseData.type).toBe('ERROR')
      expect(responseData.error).toContain('AI service quota exceeded')
    })
  })

  describe('Coordination Between Script Types', () => {
    it('coordinates complete workflow from popup to content script analysis', async () => {
      // Setup initial state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: true, scanDelay: 500, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      // Mock content script responses
      let scanRequestReceived: any = null
      mockChrome.tabs.sendMessage.mockImplementation(async (tabId, message) => {
        if (typeof message === 'object' && message !== null && 'type' in message) {
          const msg = message as { type: string }
          if (msg.type === 'SCAN_REQUEST') {
            scanRequestReceived = message
            return {
              type: 'SCAN_RESULT',
              elements: [
                {
                  type: 'form-issue',
                  severity: 'medium',
                  element: 'input',
                  description: 'Form input needs label'
                }
              ],
              metadata: {
                scanType: 'full',
                totalElements: 5,
                issuesFound: 1,
                scanTime: 250,
                url: 'https://example.com',
                timestamp: Date.now()
              },
              success: true
            }
          }
        }
        return { success: true }
      })

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]

      // Step 1: Content script becomes ready
      const readyMessage = {
        type: 'CONTENT_SCRIPT_READY',
        url: 'https://example.com',
        timestamp: Date.now()
      }

      let readyResponse: any = null
      const mockReadySendResponse = (response: any) => {
        readyResponse = response
      }

      await messageHandler(readyMessage, { tab: { id: 123 } }, mockReadySendResponse)

      // Verify content script received current state
      expect(readyResponse).toBeDefined()
      expect(readyResponse.type).toBe('EXTENSION_STATE')
      expect(readyResponse.isEnabled).toBe(true)
      expect(readyResponse.settings.autoScan).toBe(true)

      // Step 2: Popup initiates scan
      const scanRequest = {
        type: 'SCAN_REQUEST',
        scanType: 'full',
        tabId: 123,
        timestamp: Date.now()
      }

      let scanResponse: any = null
      const mockScanSendResponse = (response: any) => {
        scanResponse = response
      }

      await messageHandler(scanRequest, { tab: { id: 123 } }, mockScanSendResponse)

      // Verify scan request was forwarded correctly
      expect(scanRequestReceived).toEqual(scanRequest)
      expect(scanResponse).toBeDefined()
      expect(scanResponse.type).toBe('SCAN_RESULT')
      expect(scanResponse.success).toBe(true)
      expect(scanResponse.elements.length).toBe(1)

      // Step 3: Verify scan results were stored
      expect(mockChrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          lastScan: expect.any(Number),
          issuesFound: 1
        })
      )
    })

    it('manages extension lifecycle events and script coordination', async () => {
      // Setup initial state
      await mockChrome.storage.local.set({
        isEnabled: true,
        settings: { autoScan: false, scanDelay: 1000, highlightIssues: true, showSuggestions: true, excludedDomains: [] }
      })

      // Mock content scripts for notification
      mockChrome.tabs.query.mockResolvedValue([
        { id: 123, url: 'https://example.com' },
        { id: 124, url: 'https://test.com' }
      ])

      // Trigger the background script message handler
      const messageHandler = mockChrome.runtime.onMessage.addListener.mock.calls[0][0]

      // Test 1: Extension gets disabled
      const toggleRequest = {
        type: 'TOGGLE_EXTENSION',
        enabled: false,
        timestamp: Date.now()
      }

      let toggleResponse: any = null
      const mockToggleSendResponse = (response: any) => {
        toggleResponse = response
      }

      await messageHandler(toggleRequest, {}, mockToggleSendResponse)

      expect(toggleResponse.data.isEnabled).toBe(false)

      // Verify content scripts were notified of state change
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(
        123,
        expect.objectContaining({
          type: 'EXTENSION_STATE',
          isEnabled: false,
          timestamp: expect.any(Number)
        })
      )

      // Test 2: Settings are updated while extension is disabled
      const settingsUpdate = {
        type: 'UPDATE_SETTINGS',
        settings: { autoScan: true, scanDelay: 2000 },
        timestamp: Date.now()
      }

      let settingsResponse: any = null
      const mockSettingsSendResponse = (response: any) => {
        settingsResponse = response
      }

      await messageHandler(settingsUpdate, {}, mockSettingsSendResponse)

      expect(settingsResponse.type).toBe('SUCCESS')
      expect(settingsResponse.data.settings.autoScan).toBe(true)
      expect(settingsResponse.data.settings.scanDelay).toBe(2000)

      // Verify content scripts were notified of settings change
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(
        123,
        expect.objectContaining({
          type: 'SETTINGS_UPDATE',
          settings: expect.any(Object),
          timestamp: expect.any(Number)
        })
      )

      // Test 3: Extension gets re-enabled
      const reEnableRequest = {
        type: 'TOGGLE_EXTENSION',
        enabled: true,
        timestamp: Date.now()
      }

      let reEnableResponse: any = null
      const mockReEnableSendResponse = (response: any) => {
        reEnableResponse = response
      }

      await messageHandler(reEnableRequest, {}, mockReEnableSendResponse)

      expect(reEnableResponse.data.isEnabled).toBe(true)

      // Verify content scripts were notified of re-enabling
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(
        124,
        expect.objectContaining({
          type: 'EXTENSION_STATE',
          isEnabled: true,
          timestamp: expect.any(Number)
        })
      )
    })
  })
})
