/**
 * Background script for Magic ARIA Chrome extension
 * Handles communication between popup, content scripts, and extension lifecycle
 */

import type {
     ExtensionMessage,
     AccessibilityScanRequest,
     ScanResult,
     ToggleRequest,
     ExtensionState,
     UpdateSettingsRequest,
     ErrorResponse,
     SuccessResponse,
     ContentScriptReady,
     DOMAnalysisRequest,
     ExtensionSettings,
     AIRequest,
     DomainSettings,
     GetDomainStateRequest,
     UpdateDomainStateRequest,
     FetchImageRequest,
     FetchImageResponse,
     ImageFetchOptions
   } from './types.js'

import { aiService } from './ai-service.js'
import { PersistentCacheServer } from './background-cache-server.js'

// Background script startup logging
console.log('🚀 ════════════════════════════════════════════════════════════════')
console.log('🚀 MAGIC ARIA BACKGROUND SCRIPT LOADING')
console.log('🚀 ════════════════════════════════════════════════════════════════')
console.log('🚀 📅 Timestamp:', new Date().toISOString())
console.log('🚀 🌐 Extension context:', chrome.runtime.getURL(''))
console.log('🚀 📋 Manifest version:', chrome.runtime.getManifest().version)
console.log('🚀 ✅ Background script loaded and ready')

// Default extension settings
const DEFAULT_SETTINGS: ExtensionSettings = {
  autoScan: false,
  scanDelay: 1000,
  highlightIssues: true,
  showSuggestions: true,
  excludedDomains: []
}

// Persistent cache server instance
let persistentCacheServer: PersistentCacheServer | null = null

// Initialize background services
async function initializeBackgroundServices() {
  console.log('🚀 ════════════════════════════════════════════════════════════════')
  console.log('🚀 MAGIC ARIA BACKGROUND SCRIPT LOADING')
  console.log('🚀 ════════════════════════════════════════════════════════════════')
  console.log('🚀 📅 Timestamp:', new Date().toISOString())
  console.log('🚀 🌐 Extension context:', chrome.runtime.getURL(''))
  console.log('🚀 📋 Manifest version:', chrome.runtime.getManifest().version)
  console.log('🚀 ✅ Background script loaded and ready')

  // Initialize extension state with default settings
  const initialState = {
    isEnabled: true,
    settings: DEFAULT_SETTINGS,
    lastScan: null,
    issuesFound: 0,
    version: chrome.runtime.getManifest().version
  }

  await chrome.storage.local.set(initialState)

  // Initialize AI service
  try {
    console.log('Initializing AI service...')
    const initialized = await aiService.initialize()
    console.log('AI service initialized:', initialized)

    // Check model status periodically
    setInterval(async () => {
      try {
        await aiService.validateModel()
      } catch (error) {
        console.debug('Model validation check failed:', error)
      }
    }, 60000) // Check every minute
  } catch (error) {
    console.error('Failed to initialize AI service:', error)
  }

  // Initialize persistent cache server
  try {
    console.log('Initializing persistent cache server...')
    persistentCacheServer = new PersistentCacheServer()
    await persistentCacheServer.initialize()
    console.log('Persistent cache server initialized successfully')
  } catch (error) {
    console.error('Failed to initialize persistent cache server:', error)
  }

  // Notify all active content scripts that background is ready
  notifyContentScripts({
    type: 'BACKGROUND_READY' as any,
    version: initialState.version,
    timestamp: Date.now()
  } as any)

  console.log('🚀 ════════════════════════════════════════════════════════════════')
}

// Handle extension installation and updates
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('Magic ARIA extension installed/updated:', details.reason)

  await initializeBackgroundServices()
})

// Initialize on startup (for when extension is already installed)
initializeBackgroundServices().catch(error => {
  console.error('Failed to initialize background services on startup:', error)
})

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender, sendResponse) => {
   console.log('🔔 ════════════════════════════════════════════════════════════════')
   console.log('🔔 🚨 BACKGROUND RECEIVED MESSAGE')
   console.log('🔔 ════════════════════════════════════════════════════════════════')
   console.log('🔔 📨 Message type:', message.type)
   console.log('🔔 👤 Sender ID:', sender.id)
   console.log('🔔 🏷️ Sender tab ID:', sender.tab?.id)
   console.log('🔔 📋 Full message:', JSON.stringify(message, null, 2))

  try {
    // Route message based on type
    switch (message.type) {
      case 'SCAN_REQUEST':
        handleScanRequest(message as AccessibilityScanRequest, sender, sendResponse)
        break

      case 'SCAN_RESULT':
        handleScanResult(message as ScanResult, sender, sendResponse)
        break

      case 'GET_STATE':
        console.log('🔄 ════════════════════════════════════════════════════════════════')
        console.log('🔄 PROCESSING GET_STATE REQUEST')
        console.log('🔄 ════════════════════════════════════════════════════════════════')
        handleGetState(sendResponse)
        break

      case 'TOGGLE_EXTENSION':
        handleToggleExtension(message as ToggleRequest, sendResponse)
        break

      case 'UPDATE_SETTINGS':
        handleUpdateSettings(message as UpdateSettingsRequest, sendResponse)
        break

      case 'CONTENT_SCRIPT_READY':
        handleContentScriptReady(message as ContentScriptReady, sender, sendResponse)
        break

      case 'DOM_ANALYSIS_REQUEST':
        handleDOMAnalysisRequest(message as DOMAnalysisRequest, sender, sendResponse)
        break

      case 'AI_REQUEST':
        handleAIRequest(message as AIRequest, sender, sendResponse)
        break

      case 'GET_DOMAIN_STATE':
        handleGetDomainState(message as GetDomainStateRequest, sendResponse)
        break

      case 'UPDATE_DOMAIN_STATE':
        handleUpdateDomainState(message as UpdateDomainStateRequest, sendResponse)
        break

      case 'GENERATE_ALT_TEXT':
        handleGenerateAltTextRequest(message, sender, sendResponse)
        break

      case 'GET_ALT_TEXT_STATS':
        handleGetAltTextStats(sender, sendResponse)
        break

      case 'FETCH_IMAGE':
        handleImageFetch(message as FetchImageRequest, sender, sendResponse)
        break

      case 'MULTIMODAL_REQUEST':
        handleMultimodalRequest(message, sender, sendResponse)
        break

      case 'TEXT_ONLY_REQUEST':
        handleTextOnlyRequest(message, sender, sendResponse)
        break

      case 'CACHE_OPERATION':
        handleCacheOperation(message, sender, sendResponse)
        break

      default:
        handleUnknownMessage(message, sendResponse)
    }
  } catch (error) {
    console.error('💥 ════════════════════════════════════════════════════════════════')
    console.error('💥 BACKGROUND MESSAGE HANDLER ERROR')
    console.error('💥 ════════════════════════════════════════════════════════════════')
    console.error('💥 Error details:', error)
    console.error('💥 Message type was:', message.type)
    sendErrorResponse(sendResponse, 'MESSAGE_HANDLER_ERROR', (error as Error).message)
  }

  console.log('✅ ════════════════════════════════════════════════════════════════')
  return true // Keep the message channel open for async response
})

// Handle accessibility scan requests
async function handleScanRequest(
  message: AccessibilityScanRequest,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    const tabId = message.tabId || _sender.tab?.id

    if (!tabId) {
      sendErrorResponse(sendResponse, 'NO_TAB_ID', 'Cannot identify target tab for scanning')
      return
    }

    // Check if content script is ready
    const isContentScriptReady = await checkContentScriptReady(tabId)

    if (!isContentScriptReady) {
      sendErrorResponse(sendResponse, 'CONTENT_SCRIPT_NOT_READY', 'Content script is not ready for scanning')
      return
    }

    // Get extension state to check if scanning is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    // Forward scan request to content script
    const response = await chrome.tabs.sendMessage(tabId, message)

    if (response?.type === 'SCAN_RESULT') {
      // Store scan results in extension state
      await updateScanResults(response)
      sendResponse(response)
    } else {
      sendErrorResponse(sendResponse, 'INVALID_SCAN_RESPONSE', 'Invalid response from content script')
    }
  } catch (error) {
    console.error('Error handling scan request:', error)
    sendErrorResponse(sendResponse, 'SCAN_REQUEST_ERROR', (error as Error).message)
  }
}

// Handle scan results from content script
async function handleScanResult(
  message: ScanResult,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    // Update extension state with scan results
    await updateScanResults(message)

    // Notify popup about new scan results
    notifyPopup(message)

    sendSuccessResponse(sendResponse, { processed: true, issuesCount: message.elements.length })
  } catch (error) {
    console.error('Error handling scan result:', error)
    sendErrorResponse(sendResponse, 'SCAN_RESULT_ERROR', (error as Error).message)
  }
}

// Handle get state requests
async function handleGetState(sendResponse: (response: any) => void): Promise<void> {
  try {
    console.log('Background: Processing GET_STATE request')
    const state = await getExtensionState()
    console.log('Background: Retrieved extension state:', {
      type: state.type,
      isEnabled: state.isEnabled,
      hasSettings: !!state.settings,
      settingsAutoScan: state.settings?.autoScan
    })
    // Send state response directly (it already has correct type structure)
    sendResponse(state)
    console.log('Background: Sent state response to popup')
  } catch (error) {
    console.error('Background: Error getting extension state:', error)
    sendErrorResponse(sendResponse, 'GET_STATE_ERROR', (error as Error).message)
  }
}

// Handle toggle extension requests
async function handleToggleExtension(
  message: ToggleRequest,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    const newState = message.enabled

    // Update storage
    await chrome.storage.local.set({ isEnabled: newState })

    // Notify all content scripts about state change
    notifyContentScripts({
      type: 'EXTENSION_STATE' as any,
      isEnabled: newState,
      timestamp: Date.now()
    } as any)

    sendSuccessResponse(sendResponse, { isEnabled: newState })
  } catch (error) {
    console.error('Error toggling extension:', error)
    sendErrorResponse(sendResponse, 'TOGGLE_ERROR', (error as Error).message)
  }
}

// Handle settings update requests
async function handleUpdateSettings(
  message: UpdateSettingsRequest,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    const currentState = await getExtensionState()
    const updatedSettings = { ...currentState.settings, ...message.settings }

    await chrome.storage.local.set({ settings: updatedSettings })

    // Notify content scripts about settings change
    notifyContentScripts({
      type: 'SETTINGS_UPDATE' as any,
      settings: updatedSettings,
      timestamp: Date.now()
    } as any)

    sendSuccessResponse(sendResponse, { settings: updatedSettings })
  } catch (error) {
    console.error('Error updating settings:', error)
    sendErrorResponse(sendResponse, 'UPDATE_SETTINGS_ERROR', (error as Error).message)
  }
}

// Handle content script ready notifications
async function handleContentScriptReady(
  _message: ContentScriptReady,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    const state = await getExtensionState()

    // Send current state to content script
    sendSuccessResponse(sendResponse, {
      type: 'EXTENSION_STATE',
      isEnabled: state.isEnabled,
      settings: state.settings,
      timestamp: Date.now()
    })
  } catch (error) {
    console.error('Error handling content script ready:', error)
    sendErrorResponse(sendResponse, 'CONTENT_SCRIPT_READY_ERROR', (error as Error).message)
  }
}

// Handle DOM analysis requests
async function handleDOMAnalysisRequest(
  message: DOMAnalysisRequest,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    const tabId = _sender.tab?.id

    if (!tabId) {
      sendErrorResponse(sendResponse, 'NO_TAB_ID', 'Cannot identify target tab for DOM analysis')
      return
    }

    // Forward DOM analysis request to content script
    const response = await chrome.tabs.sendMessage(tabId, message)

    if (response?.type === 'DOM_ANALYSIS_RESULT') {
      sendResponse(response)
    } else {
      sendErrorResponse(sendResponse, 'INVALID_DOM_ANALYSIS_RESPONSE', 'Invalid response from content script')
    }
  } catch (error) {
    console.error('Error handling DOM analysis request:', error)
    sendErrorResponse(sendResponse, 'DOM_ANALYSIS_ERROR', (error as Error).message)
  }
}

// Handle AI requests
async function handleAIRequest(
  message: AIRequest,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  const requestStartTime = performance.now()
  try {
    console.log('🧠 ════════════════════════════════════════════════════════════════')
    console.log('🧠 🚀 BACKGROUND AI REQUEST RECEIVED')
    console.log('🧠 ════════════════════════════════════════════════════════════════')
    console.log('🧠 🎯 Action:', message.action)
    console.log('🧠 📝 Prompt length:', message.prompt?.length)
    console.log('🧠 👤 Sender tab ID:', _sender.tab?.id)
    console.log('🧠 ⏰ Request timestamp:', message.timestamp ? new Date(message.timestamp).toISOString() : 'Not provided')
    console.log('🧠 📋 Full request object:', JSON.stringify(message, null, 2))

    switch (message.action) {
      case 'GENERATE_TEXT':
        console.log('🧠 📝 ════════════════════════════════════════════════════════════════')
        console.log('🧠 📝 PROCESSING GENERATE_TEXT REQUEST')
        console.log('🧠 📝 ════════════════════════════════════════════════════════════════')

        if (!message.prompt) {
          console.error('🧠 ❌ NO PROMPT PROVIDED IN GENERATE_TEXT REQUEST')
          sendErrorResponse(sendResponse, 'MISSING_PROMPT', 'No prompt provided')
          return
        }

        console.log('🧠 🤖 ════════════════════════════════════════════════════════════════')
        console.log('🧠 🤖 CALLING AI SERVICE')
        console.log('🧠 🤖 ════════════════════════════════════════════════════════════════')
        console.log('🧠 📝 PROMPT BEING SENT TO AI SERVICE:')
        console.log('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log(message.prompt)
        console.log('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

        console.log('🧠 🤖 Calling aiService.generateText()...')
        const textResult = await aiService.generateText(message.prompt)

        console.log('🧠 ✅ ════════════════════════════════════════════════════════════════')
        console.log('🧠 ✅ AI SERVICE RESPONSE RECEIVED')
        console.log('🧠 ✅ ════════════════════════════════════════════════════════════════')
        console.log('🧠 📏 Response length:', textResult.length, 'characters')
        console.log('🧠 👀 RESPONSE CONTENT:')
        console.log('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log(textResult)
        console.log('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        console.log('🧠 ⏱️  Processing time:', Math.round(performance.now() - requestStartTime), 'ms')

        sendSuccessResponse(sendResponse, { text: textResult })
        console.log('🧠 📤 Success response sent back to content script')
        break

      case 'VALIDATE_MODEL':
        console.log('🧠 🔍 Validating AI model...')
        const modelStatus = await aiService.validateModel()
        const serviceStatus = aiService.getStatus()
        console.log('🧠 ✅ Model validation completed:', modelStatus)
        console.log('🧠 📊 Service status:', serviceStatus)
        sendSuccessResponse(sendResponse, { modelStatus, serviceStatus })
        break

      case 'CREATE_SESSION':
        console.log('🧠 🔧 Creating AI session...')
        const session = await aiService.createSession(message.options as any)
        console.log('🧠 ✅ Session created:', session.id)
        sendSuccessResponse(sendResponse, { sessionId: session.id })
        break

      default:
        console.error('🧠 ❌ UNKNOWN AI ACTION:', message.action)
        sendErrorResponse(sendResponse, 'UNKNOWN_AI_ACTION', `Unknown AI action: ${message.action}`)
    }
  } catch (error) {
    console.error('🧠 💥 ════════════════════════════════════════════════════════════════')
    console.error('🧠 💥 CRITICAL ERROR IN AI REQUEST HANDLER')
    console.error('🧠 💥 ════════════════════════════════════════════════════════════════')
    console.error('🧠 🎯 Action:', message.action)
    console.error('🧠 💥 Error details:', error)
    console.error('🧠 📝 Prompt was:', message.prompt?.substring(0, 200) + (message.prompt && message.prompt.length > 200 ? '...' : ''))
    console.error('🧠 ⏱️  Failed after:', Math.round(performance.now() - requestStartTime), 'ms')

    // Enhanced error logging for specific error types
    if (error instanceof Error) {
      if (error.name === 'QuotaExceededError') {
        console.error('🧠 🚫 QUOTA EXCEEDED: AI service quota limit reached')
      } else if (error.message.includes('network')) {
        console.error('🧠 🌐 NETWORK ERROR: Cannot connect to AI service')
      } else if (error.message.includes('timeout')) {
        console.error('🧠 ⏰ TIMEOUT ERROR: AI service request timed out')
      }
    }

    sendErrorResponse(sendResponse, 'AI_REQUEST_ERROR', (error as Error).message)
  }
  console.log('🧠 🏁 ════════════════════════════════════════════════════════════════')
}

// Handle get domain state requests
async function handleGetDomainState(
  message: GetDomainStateRequest,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    const domainSettings = await getDomainSettings(message.domain)
    sendSuccessResponse(sendResponse, domainSettings)
  } catch (error) {
    console.error('Error getting domain state:', error)
    sendErrorResponse(sendResponse, 'GET_DOMAIN_STATE_ERROR', (error as Error).message)
  }
}

// Handle update domain state requests
async function handleUpdateDomainState(
  message: UpdateDomainStateRequest,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    await updateDomainSettings(message.domain, message.enabled)

    // Notify content scripts about the state change
    notifyContentScripts({
      type: 'DOMAIN_STATE_UPDATE',
      domain: message.domain,
      enabled: message.enabled,
      timestamp: Date.now()
    } as any)

    sendSuccessResponse(sendResponse, { success: true })
  } catch (error) {
    console.error('Error updating domain state:', error)
    sendErrorResponse(sendResponse, 'UPDATE_DOMAIN_STATE_ERROR', (error as Error).message)
  }
}

// Handle alt text generation requests
async function handleGenerateAltTextRequest(
  message: any,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    const tabId = sender.tab?.id

    if (!tabId) {
      sendErrorResponse(sendResponse, 'NO_TAB_ID', 'Cannot identify target tab for alt text generation')
      return
    }

    // Check if content script is ready
    const isContentScriptReady = await checkContentScriptReady(tabId)

    if (!isContentScriptReady) {
      sendErrorResponse(sendResponse, 'CONTENT_SCRIPT_NOT_READY', 'Content script is not ready for alt text generation')
      return
    }

    // Get extension state to check if alt text generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    // Forward alt text generation request to content script
    const response = await chrome.tabs.sendMessage(tabId, message)

    if (response?.type === 'ALT_TEXT_GENERATION_RESULT') {
      sendResponse(response)
    } else {
      sendErrorResponse(sendResponse, 'INVALID_ALT_TEXT_RESPONSE', 'Invalid response from content script')
    }
  } catch (error) {
    console.error('Error handling alt text generation request:', error)
    sendErrorResponse(sendResponse, 'ALT_TEXT_GENERATION_ERROR', (error as Error).message)
  }
}

// Handle get alt text stats requests
async function handleGetAltTextStats(
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    const tabId = sender.tab?.id

    if (!tabId) {
      sendErrorResponse(sendResponse, 'NO_TAB_ID', 'Cannot identify target tab for alt text stats')
      return
    }

    // Forward stats request to content script
    const response = await chrome.tabs.sendMessage(tabId, { type: 'GET_ALT_TEXT_STATS' })

    if (response?.type === 'ALT_TEXT_STATS') {
      sendResponse(response)
    } else {
      sendErrorResponse(sendResponse, 'INVALID_ALT_TEXT_STATS_RESPONSE', 'Invalid response from content script')
    }
  } catch (error) {
    console.error('Error getting alt text stats:', error)
    sendErrorResponse(sendResponse, 'ALT_TEXT_STATS_ERROR', (error as Error).message)
  }
}

// Handle unknown message types
function handleUnknownMessage(message: ExtensionMessage, sendResponse: (response: any) => void): void {
  sendErrorResponse(sendResponse, 'UNKNOWN_MESSAGE_TYPE', `Unknown message type: ${message.type}`)
}

// Helper functions
async function getExtensionState(domain?: string): Promise<ExtensionState & { settings: ExtensionSettings }> {
  console.log('🔍 ════════════════════════════════════════════════════════════════')
  console.log('🔍 GETTING EXTENSION STATE')
  console.log('🔍 ════════════════════════════════════════════════════════════════')
  console.log('🔍 📍 Domain requested:', domain || 'global')
  return new Promise((resolve) => {
    chrome.storage.local.get(['isEnabled', 'settings', 'lastScan', 'issuesFound', 'domainSettings'], (result) => {
      const globalEnabled = result.isEnabled ?? true
      const settings = result.settings ?? DEFAULT_SETTINGS
      let isEnabled = globalEnabled

      // If domain is specified, check domain-specific settings
      if (domain) {
        const domainSettings: DomainSettings = result.domainSettings || {}
        if (domainSettings[domain]) {
          isEnabled = domainSettings[domain].enabled
        }
      }

      const stateResult: ExtensionState & { settings: ExtensionSettings } = {
        type: 'EXTENSION_STATE',
        isEnabled,
        settings,
        lastScan: result.lastScan ? {
          timestamp: result.lastScan,
          issuesFound: result.issuesFound ?? 0,
          url: '' // Would need to be populated from scan results
        } : undefined,
        timestamp: Date.now()
      }

      console.log('🔍 📊 State result:', {
        type: stateResult.type,
        isEnabled: stateResult.isEnabled,
        hasSettings: !!stateResult.settings,
        settingsAutoScan: stateResult.settings?.autoScan,
        hasLastScan: !!stateResult.lastScan,
        timestamp: stateResult.timestamp
      })

      resolve(stateResult)
    })
  })
}

async function updateScanResults(scanResult: ScanResult): Promise<void> {
  const metadata = scanResult.metadata
  await chrome.storage.local.set({
    lastScan: metadata.timestamp,
    issuesFound: metadata.issuesFound
  })
}

async function checkContentScriptReady(tabId: number): Promise<boolean> {
  try {
    // Send a ping message to check if content script is ready
    await chrome.tabs.sendMessage(tabId, { type: 'PING' })
    return true
  } catch {
    return false
  }
}

function notifyContentScripts(message: ExtensionMessage): void {
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach(tab => {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, message).catch(error => {
          // Ignore errors for tabs that don't have content scripts
          console.debug(`Could not notify tab ${tab.id}:`, error.message)
        })
      }
    })
  })
}

function notifyPopup(message: ScanResult): void {
  // Send message to popup if it's open
  chrome.runtime.sendMessage(message).catch(error => {
    // Ignore errors if popup is not open
    console.debug('Could not notify popup:', error.message)
  })
}

function sendErrorResponse(
  sendResponse: (response: any) => void,
  code: string,
  message: string,
  details?: any
): void {
  const errorResponse: ErrorResponse = {
    type: 'ERROR',
    error: message,
    code,
    details,
    timestamp: Date.now()
  }
  sendResponse(errorResponse)
}

// Helper functions for domain settings management
async function getDomainSettings(domain: string): Promise<{ enabled: boolean; lastModified: number }> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['domainSettings'], (result) => {
      const allSettings: DomainSettings = result.domainSettings || {}

      if (allSettings[domain]) {
        resolve({
          enabled: allSettings[domain].enabled,
          lastModified: allSettings[domain].lastModified
        })
      } else {
        // Default to enabled if no setting exists
        resolve({
          enabled: true,
          lastModified: Date.now()
        })
      }
    })
  })
}

async function updateDomainSettings(domain: string, enabled: boolean): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['domainSettings'], (result) => {
      const allSettings: DomainSettings = result.domainSettings || {}

      allSettings[domain] = {
        enabled,
        lastModified: Date.now()
      }

      chrome.storage.local.set({ domainSettings: allSettings }, () => {
        resolve()
      })
    })
  })
}

function sendSuccessResponse(sendResponse: (response: any) => void, data?: any): void {
  const successResponse: SuccessResponse = {
    type: 'SUCCESS',
    data,
    timestamp: Date.now()
  }
  sendResponse(successResponse)
}

// ===== IMAGE FETCHING IMPLEMENTATION =====

/**
 * Handle image fetch requests from content scripts
 * Provides secure, CORS-bypassing image fetching with comprehensive validation
 */
async function handleImageFetch(
  message: FetchImageRequest,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  const startTime = performance.now()

  try {
    console.log('🖼️ ════════════════════════════════════════════════════════════════')
    console.log('🖼️ 📸 BACKGROUND IMAGE FETCH REQUEST')
    console.log('🖼️ ════════════════════════════════════════════════════════════════')
    console.log('🖼️ 🔗 Image URL:', message.imageUrl)
    console.log('🖼️ 🆔 Request ID:', message.requestId || 'Not provided')
    console.log('🖼️ ⚙️ Options:', message.options)
    console.log('🖼️ ⏰ Request timestamp:', new Date().toISOString())

    // Step 1: Validate the request
    const validationResult = await validateImageRequest(message.imageUrl, message.options)
    if (!validationResult.isValid) {
      console.error('🖼️ ❌ IMAGE REQUEST VALIDATION FAILED')
      console.error('🖼️ 🚫 Error:', validationResult.error)
      sendErrorResponse(sendResponse, 'VALIDATION_ERROR', validationResult.error || 'Invalid image request')
      return
    }

    console.log('🖼️ ✅ Image request validation passed')

    // Step 2: Fetch the image with security measures
    const fetchResult = await fetchImageSecurely(message.imageUrl, message.options)

    console.log('🖼️ ✅ ════════════════════════════════════════════════════════════════')
    console.log('🖼️ ✅ IMAGE FETCH COMPLETED SUCCESSFULLY')
    console.log('🖼️ ✅ ════════════════════════════════════════════════════════════════')
    console.log('🖼️ 📏 Content type:', fetchResult.contentType)
    console.log('🖼️ 📊 Size:', fetchResult.size, 'bytes')
    console.log('🖼️ ⏱️  Fetch time:', Math.round(performance.now() - startTime), 'ms')

    // Step 3: Send success response
    const response: FetchImageResponse = {
      type: 'FETCH_IMAGE_RESPONSE',
      requestId: message.requestId,
      success: true,
      blob: fetchResult.blob,
      contentType: fetchResult.contentType,
      size: fetchResult.size,
      timestamp: Date.now()
    }

    sendResponse(response)
    console.log('🖼️ 📤 Success response sent to content script')

  } catch (error) {
    console.error('🖼️ 💥 ════════════════════════════════════════════════════════════════')
    console.error('🖼️ 💥 CRITICAL ERROR IN IMAGE FETCH HANDLER')
    console.error('🖼️ 💥 ════════════════════════════════════════════════════════════════')
    console.error('🖼️ 🔗 URL:', message.imageUrl)
    console.error('🖼️ 💥 Error details:', error)
    console.error('🖼️ ⏱️  Failed after:', Math.round(performance.now() - startTime), 'ms')

    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    sendErrorResponse(sendResponse, 'FETCH_ERROR', errorMessage)
  }

  console.log('🖼️ 🏁 ════════════════════════════════════════════════════════════════')
}

/**
 * Handle cache operation messages from content scripts
 * Routes cache operations to the persistent cache server
 */
async function handleCacheOperation(
  message: ExtensionMessage,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    // Check if cache server is initialized
    if (!persistentCacheServer) {
      sendErrorResponse(sendResponse, 'CACHE_SERVER_NOT_INITIALIZED', 'Persistent cache server is not initialized')
      return
    }

    // Validate message structure
    if (!message || typeof message !== 'object') {
      sendErrorResponse(sendResponse, 'INVALID_MESSAGE', 'Invalid cache operation message')
      return
    }

    const { action, data } = message as { action?: string; data?: any }

    if (!action || !data) {
      sendErrorResponse(sendResponse, 'MISSING_FIELDS', 'Missing action or data in cache operation message')
      return
    }

    if (!data.url) {
      sendErrorResponse(sendResponse, 'MISSING_URL', 'Missing URL in cache operation data')
      return
    }

    console.log('💾 ════════════════════════════════════════════════════════════════')
    console.log('💾 CACHE OPERATION REQUEST')
    console.log('💾 ════════════════════════════════════════════════════════════════')
    console.log('💾 🎯 Action:', action)
    console.log('💾 🌐 URL:', data.url)
    console.log('💾 🔑 Key:', data.key || 'Not provided')
    console.log('💾 📦 Data:', data.entry ? 'Present' : 'Not provided')

    // Route to appropriate handler based on action
    switch (action) {
      case 'GET':
        await handleCacheGet(data, sendResponse)
        break

      case 'SET':
        await handleCacheSet(data, sendResponse)
        break

      case 'CLEAR':
        await handleCacheClear(data, sendResponse)
        break

      case 'CLEANUP':
        await handleCacheCleanup(data, sendResponse)
        break

      case 'STATS':
        await handleCacheStats(data, sendResponse)
        break

      default:
        sendErrorResponse(sendResponse, 'UNKNOWN_ACTION', `Unknown cache action: ${action}`)
    }

  } catch (error) {
    console.error('💥 ════════════════════════════════════════════════════════════════')
    console.error('💥 CRITICAL ERROR IN CACHE OPERATION HANDLER')
    console.error('💥 ════════════════════════════════════════════════════════════════')
    console.error('💥 Error details:', error)
    sendErrorResponse(sendResponse, 'CACHE_OPERATION_ERROR', (error as Error).message)
  }

  console.log('💾 🏁 ════════════════════════════════════════════════════════════════')
}

/**
 * Handle cache GET operation
 */
async function handleCacheGet(data: { url: string; key: string }, sendResponse: (response: any) => void): Promise<void> {
  try {
    if (!data.key) {
      sendErrorResponse(sendResponse, 'MISSING_KEY', 'Missing key for GET operation')
      return
    }

    const result = await persistentCacheServer!.handleGet(data.url, data.key)

    const response = {
      success: true,
      data: result,
      timestamp: Date.now()
    }
    sendResponse(response)
    console.log('💾 ✅ GET operation successful')
  } catch (error) {
    console.error('💾 ❌ GET operation failed:', error)
    sendErrorResponse(sendResponse, 'CACHE_GET_ERROR', (error as Error).message)
  }
}

/**
 * Handle cache SET operation
 */
async function handleCacheSet(data: { url: string; key: string; entry: any; analyzerType?: string }, sendResponse: (response: any) => void): Promise<void> {
  try {
    if (!data.key) {
      sendErrorResponse(sendResponse, 'MISSING_KEY', 'Missing key for SET operation')
      return
    }

    if (!data.entry) {
      sendErrorResponse(sendResponse, 'MISSING_ENTRY', 'Missing entry data for SET operation')
      return
    }

    if (!data.analyzerType) {
      sendErrorResponse(sendResponse, 'MISSING_ANALYZER_TYPE', 'Missing analyzerType for SET operation')
      return
    }

    await persistentCacheServer!.handleSet(data.url, data.key, data.entry, data.analyzerType)

    const response = {
      success: true,
      timestamp: Date.now()
    }
    sendResponse(response)
    console.log('💾 ✅ SET operation successful')
  } catch (error) {
    console.error('💾 ❌ SET operation failed:', error)
    sendErrorResponse(sendResponse, 'CACHE_SET_ERROR', (error as Error).message)
  }
}

/**
 * Handle cache CLEAR operation
 */
async function handleCacheClear(data: { url: string }, sendResponse: (response: any) => void): Promise<void> {
  try {
    await persistentCacheServer!.handleClear(data.url)

    const response = {
      success: true,
      timestamp: Date.now()
    }
    sendResponse(response)
    console.log('💾 ✅ CLEAR operation successful')
  } catch (error) {
    console.error('💾 ❌ CLEAR operation failed:', error)
    sendErrorResponse(sendResponse, 'CACHE_CLEAR_ERROR', (error as Error).message)
  }
}

/**
 * Handle cache CLEANUP operation
 */
async function handleCacheCleanup(data: { url?: string }, sendResponse: (response: any) => void): Promise<void> {
  try {
    await persistentCacheServer!.handleCleanup(data.url)

    const response = {
      success: true,
      timestamp: Date.now()
    }
    sendResponse(response)
    console.log('💾 ✅ CLEANUP operation successful')
  } catch (error) {
    console.error('💾 ❌ CLEANUP operation failed:', error)
    sendErrorResponse(sendResponse, 'CACHE_CLEANUP_ERROR', (error as Error).message)
  }
}

/**
 * Handle cache STATS operation
 */
async function handleCacheStats(data: { url?: string }, sendResponse: (response: any) => void): Promise<void> {
  try {
    const stats = await persistentCacheServer!.getStats(data.url)

    const response = {
      success: true,
      data: stats,
      timestamp: Date.now()
    }
    sendResponse(response)
    console.log('💾 ✅ STATS operation successful')
  } catch (error) {
    console.error('💾 ❌ STATS operation failed:', error)
    sendErrorResponse(sendResponse, 'CACHE_STATS_ERROR', (error as Error).message)
  }
}

/**
 * Validate image request for security and safety
 */
async function validateImageRequest(
  imageUrl: string,
  options?: ImageFetchOptions
): Promise<{ isValid: boolean; error?: string; warnings?: string[] }> {
  const warnings: string[] = []

  try {
    // Step 1: Basic URL validation
    if (!imageUrl || typeof imageUrl !== 'string') {
      return { isValid: false, error: 'Invalid or missing image URL' }
    }

    // Step 2: URL format validation
    let url: URL
    try {
      url = new URL(imageUrl)
    } catch {
      return { isValid: false, error: 'Invalid URL format' }
    }

    // Step 3: Protocol validation (only allow http/https)
    if (!['http:', 'https:'].includes(url.protocol)) {
      return { isValid: false, error: 'Only HTTP and HTTPS protocols are allowed' }
    }

    // Step 4: Domain validation (prevent localhost/private IPs)
    const hostname = url.hostname.toLowerCase()
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0') {
      return { isValid: false, error: 'Localhost URLs are not allowed for security reasons' }
    }

    // Check for private IP ranges
    const privateIPRegex = /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/
    if (privateIPRegex.test(hostname)) {
      return { isValid: false, error: 'Private IP addresses are not allowed' }
    }

    // Step 5: Path validation (prevent directory traversal)
    if (url.pathname.includes('../') || url.pathname.includes('..\\')) {
      return { isValid: false, error: 'Directory traversal patterns are not allowed' }
    }

    // Step 6: Extension validation (basic check)
    const imageExtensions = /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico|avif|heic|heif|tiff|raw)(\?.*)?$/i
    if (!imageExtensions.test(url.pathname)) {
      warnings.push('URL does not have a recognized image file extension')
    }

    // Step 7: Options validation
    if (options) {
      if (options.timeout && (options.timeout < 1000 || options.timeout > 30000)) {
        return { isValid: false, error: 'Timeout must be between 1000ms and 30000ms' }
      }

      if (options.maxSize && (options.maxSize < 1024 || options.maxSize > 50 * 1024 * 1024)) {
        return { isValid: false, error: 'Max size must be between 1KB and 50MB' }
      }
    }

    console.log('🛡️  URL validation passed for:', hostname)
    return { isValid: true, warnings: warnings.length > 0 ? warnings : undefined }

  } catch (error) {
    console.error('🛡️  URL validation error:', error)
    return { isValid: false, error: 'URL validation failed' }
  }
}

/**
 * Fetch image securely with timeout, size limits, and content validation
 */
async function fetchImageSecurely(
  imageUrl: string,
  options?: ImageFetchOptions
): Promise<{ blob: Blob; contentType: string; size: number }> {
  const controller = new AbortController()
  const timeoutMs = options?.timeout || 10000 // Default 10 seconds

  // Set up timeout
  const timeoutId = setTimeout(() => {
    controller.abort()
  }, timeoutMs)

  try {
    console.log('🖼️  🌐 Starting secure image fetch...')

    // Prepare fetch options
    const fetchOptions: RequestInit = {
      signal: controller.signal,
      method: 'GET',
      headers: {
        'Accept': 'image/*',
        'User-Agent': 'Magic-ARIA-Extension/1.0'
      }
    }

    // Make the request
    const response = await fetch(imageUrl, fetchOptions)

    // Clear timeout on successful response
    clearTimeout(timeoutId)

    // Check response status
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    // Get content type from headers
    const contentType = response.headers.get('content-type') || 'application/octet-stream'
    console.log('🖼️  📋 Response content-type:', contentType)

    // Validate content type
    const allowedTypes = options?.allowedContentTypes || [
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif',
      'image/webp', 'image/svg+xml', 'image/bmp', 'image/ico',
      'image/avif', 'image/heic', 'image/heif', 'image/tiff'
    ]

    if (!allowedTypes.some(type => contentType.toLowerCase().includes(type.toLowerCase()))) {
      throw new Error(`Invalid content type: ${contentType}. Expected image content.`)
    }

    // Check content length before downloading
    const contentLength = response.headers.get('content-length')
    const maxSize = options?.maxSize || 10 * 1024 * 1024 // Default 10MB

    if (contentLength && parseInt(contentLength) > maxSize) {
      throw new Error(`Image too large: ${contentLength} bytes. Maximum allowed: ${maxSize} bytes.`)
    }

    // Download the blob
    const blob = await response.blob()
    const size = blob.size

    console.log('🖼️  📥 Downloaded blob size:', size, 'bytes')

    // Double-check size after download
    if (size > maxSize) {
      throw new Error(`Downloaded image too large: ${size} bytes. Maximum allowed: ${maxSize} bytes.`)
    }

    // Final size check - warn if very small (might be error page)
    if (size < 100) {
      console.warn('🖼️  ⚠️  Image is very small (', size, 'bytes), might be an error response')
    }

    return {
      blob,
      contentType,
      size
    }

  } catch (error) {
    clearTimeout(timeoutId)

    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        throw new Error(`Request timeout after ${timeoutMs}ms`)
      }
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        throw new Error('Network error: Unable to fetch image')
      }
    }

    throw error
  }
}

// ===== MULTIMODAL AI REQUEST HANDLERS =====

/**
 * Handle multimodal AI requests (text + image) from content scripts
 */
async function handleMultimodalRequest(
  message: any,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  const startTime = performance.now()

  try {
    console.log('🖼️ ════════════════════════════════════════════════════════════════')
    console.log('🖼️ 📸 BACKGROUND MULTIMODAL AI REQUEST')
    console.log('🖼️ ════════════════════════════════════════════════════════════════')
    console.log('🖼️ 📝 Prompt length:', message.prompt?.length || 0)
    console.log('🖼️ 🖼️  Image blob size:', message.imageBlob?.size || 0, 'bytes')
    console.log('🖼️ 🆔 Request ID:', message.requestId)

    if (!message.prompt) {
      sendErrorResponse(sendResponse, 'MISSING_PROMPT', 'No prompt provided for multimodal request')
      return
    }

    if (!message.imageBlob) {
      sendErrorResponse(sendResponse, 'MISSING_IMAGE', 'No image blob provided for multimodal request')
      return
    }

    // Generate multimodal response using AI service
    const responseText = await aiService.generateTextMultimodal(message.prompt, [message.imageBlob])

    const processingTime = performance.now() - startTime
    console.log('🖼️ ✅ ════════════════════════════════════════════════════════════════')
    console.log('🖼️ ✅ MULTIMODAL REQUEST COMPLETED')
    console.log('🖼️ ✅ ════════════════════════════════════════════════════════════════')
    console.log('🖼️ 📏 Response length:', responseText.length, 'characters')
    console.log('🖼️ ⏱️  Processing time:', processingTime.toFixed(2), 'ms')

    // Send response back to content script
    sendResponse({
      type: 'MULTIMODAL_RESPONSE',
      requestId: message.requestId,
      success: true,
      text: responseText,
      timestamp: Date.now()
    })

  } catch (error) {
    const processingTime = performance.now() - startTime

    console.error('🖼️ ❌ ════════════════════════════════════════════════════════════════')
    console.error('🖼️ ❌ MULTIMODAL REQUEST FAILED')
    console.error('🖼️ ❌ ════════════════════════════════════════════════════════════════')
    console.error('🖼️ 💥 Error details:', error)
    console.error('🖼️ ⏱️  Failed after:', processingTime.toFixed(2), 'ms')

    sendResponse({
      type: 'MULTIMODAL_RESPONSE',
      requestId: message.requestId,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown multimodal error',
      timestamp: Date.now()
    })
  }
}

/**
 * Handle text-only AI requests from content scripts
 */
async function handleTextOnlyRequest(
  message: any,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): Promise<void> {
  const startTime = performance.now()

  try {
    console.log('📝 ════════════════════════════════════════════════════════════════')
    console.log('📝 📄 BACKGROUND TEXT-ONLY AI REQUEST')
    console.log('📝 ════════════════════════════════════════════════════════════════')
    console.log('📝 📏 Prompt length:', message.prompt?.length || 0)
    console.log('📝 🆔 Request ID:', message.requestId)

    if (!message.prompt) {
      sendErrorResponse(sendResponse, 'MISSING_PROMPT', 'No prompt provided for text-only request')
      return
    }

    // Generate text-only response using AI service
    const responseText = await aiService.generateText(message.prompt)

    const processingTime = performance.now() - startTime
    console.log('📝 ✅ ════════════════════════════════════════════════════════════════')
    console.log('📝 ✅ TEXT-ONLY REQUEST COMPLETED')
    console.log('📝 ✅ ════════════════════════════════════════════════════════════════')
    console.log('📝 📏 Response length:', responseText.length, 'characters')
    console.log('📝 ⏱️  Processing time:', processingTime.toFixed(2), 'ms')

    // Send response back to content script
    sendResponse({
      type: 'TEXT_ONLY_RESPONSE',
      requestId: message.requestId,
      success: true,
      text: responseText,
      timestamp: Date.now()
    })

  } catch (error) {
    const processingTime = performance.now() - startTime

    console.error('📝 ❌ ════════════════════════════════════════════════════════════════')
    console.error('📝 ❌ TEXT-ONLY REQUEST FAILED')
    console.error('📝 ❌ ════════════════════════════════════════════════════════════════')
    console.error('📝 💥 Error details:', error)
    console.error('📝 ⏱️  Failed after:', processingTime.toFixed(2), 'ms')

    sendResponse({
      type: 'TEXT_ONLY_RESPONSE',
      requestId: message.requestId,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown text-only error',
      timestamp: Date.now()
    })
  }
}