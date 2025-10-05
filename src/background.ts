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
    UpdateDomainStateRequest
  } from './types.js'

import { aiService } from './ai-service.js'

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

// Handle extension installation and updates
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('Magic ARIA extension installed/updated:', details.reason)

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

  // Notify all active content scripts about the update
  notifyContentScripts({
    type: 'BACKGROUND_READY' as any,
    version: initialState.version,
    timestamp: Date.now()
  } as any)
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