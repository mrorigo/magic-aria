// Popup script for Magic ARIA Chrome extension
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-non-null-assertion, @typescript-eslint/prefer-nullish-coalescing */
console.log('Magic ARIA popup script loaded')

import type {
  AccessibilityScanRequest,
  ScanResult,
  ExtensionState,
  GetStateRequest,
  DomainSettings,
  UpdateDomainStateRequest,
  UpdateSettingsRequest
} from './types.js'

// Popup state management
interface PopupState {
  isInitialized: boolean
  currentTab?: chrome.tabs.Tab
  extensionState?: ExtensionState
  isScanning: boolean
  lastError?: string
  currentDomain?: string
  domainSettings?: DomainSettings
  masterEnabled?: boolean
  domainEnabled?: boolean
  autoScanEnabled?: boolean
}

// Initialize popup state
const popupState: PopupState = {
  isInitialized: false,
  isScanning: false
}

// Utility Functions
function extractDomainFromUrl(url: string): string {
  try {
    const urlObj = new URL(url)
    return urlObj.hostname
  } catch (error) {
    console.error('Error extracting domain from URL:', error)
    return 'unknown'
  }
}

async function getCurrentDomain(): Promise<string> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.url) {
      return 'unknown'
    }
    return extractDomainFromUrl(tab.url)
  } catch (error) {
    console.error('Error getting current domain:', error)
    return 'unknown'
  }
}

function getDomainSettings(domain: string, allSettings: DomainSettings): { enabled: boolean; lastModified: number } {
  const domainSetting = allSettings[domain]
  if (domainSetting) {
    return {
      enabled: domainSetting.enabled,
      lastModified: domainSetting.lastModified
    }
  }

  // Default to enabled if no setting exists
  return {
    enabled: true,
    lastModified: Date.now()
  }
}

function isExtensionEnabledForCurrentContext(masterEnabled: boolean, domainEnabled: boolean): boolean {
  return masterEnabled && domainEnabled
}

document.addEventListener('DOMContentLoaded', () => {
  const scanButton = document.getElementById('scanButton') as HTMLButtonElement
  const masterToggle = document.getElementById('masterToggle') as HTMLButtonElement
  const domainToggle = document.getElementById('domainToggle') as HTMLButtonElement
  const autoScanToggle = document.getElementById('autoScanToggle') as HTMLButtonElement
  const statusDiv = document.getElementById('status') as HTMLDivElement
  const extensionStatus = document.getElementById('extensionStatus') as HTMLSpanElement
  const lastScan = document.getElementById('lastScan') as HTMLSpanElement
  const issuesCount = document.getElementById('issuesCount') as HTMLSpanElement
  const currentDomain = document.getElementById('currentDomain') as HTMLSpanElement
  const masterStatus = document.getElementById('masterStatus') as HTMLSpanElement
  const domainStatus = document.getElementById('domainStatus') as HTMLSpanElement
  const autoScanStatus = document.getElementById('autoScanStatus') as HTMLSpanElement

  // Initialize popup
  void initializePopup()

  // Event listeners
  scanButton.addEventListener('click', () => { void handleScanPage() })
  masterToggle.addEventListener('click', () => { void handleMasterToggle() })
  domainToggle.addEventListener('click', () => { void handleDomainToggle() })
  autoScanToggle.addEventListener('click', () => { void handleAutoScanToggle() })

  async function initializePopup(): Promise<void> {
    try {
      popupState.isInitialized = false

      // Get current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

      if (!tab?.id) {
        showError('Cannot access current tab')
        return
      }

      popupState.currentTab = tab

      // Get current domain
      const domain = await getCurrentDomain()
      popupState.currentDomain = domain
      currentDomain.textContent = domain

      // Get extension state using new message format
      const stateRequest: GetStateRequest = {
        type: 'GET_STATE',
        timestamp: Date.now()
      }

      console.log('Popup: Sending GET_STATE request:', stateRequest)

      chrome.runtime.sendMessage(stateRequest, (response) => {
        console.log('Popup: Received response from background script:', response)
        if (chrome.runtime.lastError) {
          console.error('Popup: Error getting extension state:', chrome.runtime.lastError)
          showError('Error getting extension state')
          return
        }

        handleStateResponse(response)
      })
    } catch (error) {
      console.error('Error initializing popup:', error)
      showError('Error initializing popup')
    }
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async function handleScanPage(): Promise<void> {
    try {
      if (popupState.isScanning) {
        return // Prevent multiple simultaneous scans
      }

      if (!popupState.currentTab?.id) {
        showError('Cannot access current tab')
        return
      }

      // Update UI state
      popupState.isScanning = true
      scanButton.disabled = true
      scanButton.textContent = 'Scanning...'
      statusDiv.textContent = 'Scanning page for accessibility issues...'

      // Create scan request with default options
      const scanRequest: AccessibilityScanRequest = {
        type: 'SCAN_REQUEST',
        scanType: 'full', // Default to full scan
        tabId: popupState.currentTab.id,
        options: {
          includeSuggestions: true,
          maxIssues: 100 // Limit to prevent overwhelming the UI
        },
        timestamp: Date.now()
      }

      // Send scan request to background script
      chrome.runtime.sendMessage(scanRequest, (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error scanning page:', chrome.runtime.lastError)
          showError('Error scanning page')
          resetScanButton()
          return
        }

        handleScanResponse(response)
        resetScanButton()
      })
    } catch (error) {
      console.error('Error handling scan:', error)
      showError('Error scanning page')
      resetScanButton()
    }
  }

  function resetScanButton(): void {
    popupState.isScanning = false
    scanButton.disabled = false
    scanButton.textContent = 'Scan Current Page'
  }

  async function handleMasterToggle(): Promise<void> {
    try {
      if (!popupState.currentDomain) {
        showError('Cannot determine current domain')
        return
      }

      const newState = !popupState.masterEnabled
      await updateDomainState(popupState.currentDomain, newState, 'master')

      // Show success message
      const status = newState ? 'enabled' : 'disabled'
      showSuccess(`Extension globally ${status}`)
    } catch (error) {
      console.error('Error toggling master extension:', error)
      showError('Error toggling extension')
    }
  }

  async function handleDomainToggle(): Promise<void> {
    try {
      if (!popupState.currentDomain) {
        showError('Cannot determine current domain')
        return
      }

      const newState = !popupState.domainEnabled
      await updateDomainState(popupState.currentDomain, newState, 'domain')

      // Show success message
      const status = newState ? 'enabled' : 'disabled'
      showSuccess(`Extension ${status} for ${popupState.currentDomain}`)
    } catch (error) {
      console.error('Error toggling domain extension:', error)
      showError('Error toggling extension for domain')
    }
  }

  async function handleAutoScanToggle(): Promise<void> {
    try {
      const newState = !popupState.autoScanEnabled
      await updateAutoScanSetting(newState)

      // Show success message
      const status = newState ? 'enabled' : 'disabled'
      showSuccess(`Auto-scan ${status}`)
    } catch (error) {
      console.error('Error toggling auto-scan:', error)
      showError('Error toggling auto-scan')
    }
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async function updateDomainState(domain: string, enabled: boolean, type: 'master' | 'domain'): Promise<void> {
    const request: UpdateDomainStateRequest = {
      type: 'UPDATE_DOMAIN_STATE',
      domain,
      enabled,
      timestamp: Date.now()
    }

    chrome.runtime.sendMessage(request, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Error updating domain state:', chrome.runtime.lastError)
        throw new Error('Failed to update domain state')
      }

      if (response.type === 'SUCCESS') {
        // Update local state
        if (type === 'master') {
          popupState.masterEnabled = enabled
        } else {
          popupState.domainEnabled = enabled
        }

        // Update UI
        updateToggleUI()

        // Also update overall extension state for compatibility
        updateExtensionStateForContext()
      } else if (response.type === 'ERROR') {
        throw new Error(`Failed to update domain state: ${response.error}`)
      } else {
        throw new Error('Invalid response from background script')
      }
    })
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async function updateAutoScanSetting(enabled: boolean): Promise<void> {
    const request: UpdateSettingsRequest = {
      type: 'UPDATE_SETTINGS',
      settings: { autoScan: enabled },
      timestamp: Date.now()
    }

    chrome.runtime.sendMessage(request, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Error updating auto-scan setting:', chrome.runtime.lastError)
        throw new Error('Failed to update auto-scan setting')
      }

      if (response.type === 'SUCCESS') {
        // Update local state
        popupState.autoScanEnabled = enabled

        // Update UI
        updateAutoScanToggleUI()

        // Also update overall extension state for compatibility
        updateExtensionStateForContext()
      } else if (response.type === 'ERROR') {
        throw new Error(`Failed to update auto-scan setting: ${response.error}`)
      } else {
        throw new Error('Invalid response from background script')
      }
    })
  }

  // Handle state response from background script
  function handleStateResponse(response: any): void {
    console.log('Popup received state response:', response)

    if (response.type === 'ERROR') {
      console.error('State response error:', response.error)
      showError(`Error getting state: ${response.error}`)
      return
    }

    if (!response || typeof response !== 'object') {
      console.error('Invalid state response: not an object', response)
      showError('Invalid state response from background script')
      return
    }

    if (response.type !== 'EXTENSION_STATE') {
      console.error('Invalid state response type:', response.type, 'expected EXTENSION_STATE')
      showError('Invalid state response from background script')
      return
    }

    popupState.extensionState = response as ExtensionState

    // Update auto-scan setting from extension state
    if (response.settings && typeof response.settings === 'object') {
      popupState.autoScanEnabled = response.settings.autoScan || false
    } else {
      console.warn('No settings found in extension state response')
      popupState.autoScanEnabled = false
    }

    // Get domain settings and update toggle states
    if (popupState.currentDomain) {
      getDomainSettingsFromStorage(popupState.currentDomain)
    }

    updateExtensionState(response)
    updateAutoScanToggleUI()
    popupState.isInitialized = true
  }

  function getDomainSettingsFromStorage(domain: string): void {
    chrome.storage.local.get(['domainSettings', 'settings'], (result) => {
      if (chrome.runtime.lastError) {
        console.error('Error getting domain settings:', chrome.runtime.lastError)
        return
      }

      const allSettings = result.domainSettings || {}
      const domainSetting = getDomainSettings(domain, allSettings)

      popupState.masterEnabled = domainSetting.enabled
      popupState.domainEnabled = domainSetting.enabled

      // Get auto-scan setting from global settings
      const globalSettings = result.settings || {}
      popupState.autoScanEnabled = globalSettings.autoScan || false

      updateToggleUI()
      updateAutoScanToggleUI()
      updateExtensionStateForContext()
    })
  }

  // Handle scan response from background script
  function handleScanResponse(response: any): void {
    if (response.type === 'ERROR') {
      showError(`Scan failed: ${response.error}`)
      return
    }

    if (response.type !== 'SCAN_RESULT') {
      showError('Invalid scan response from background script')
      return
    }

    const scanResult = response as ScanResult
    if (popupState.extensionState) {
      popupState.extensionState.lastScan = {
        timestamp: scanResult.metadata.timestamp,
        issuesFound: scanResult.metadata.issuesFound,
        url: scanResult.metadata.url
      }

      // Update UI
      updateExtensionState(popupState.extensionState)
    }

    // Show success message
    showSuccess(`Scan completed! Found ${scanResult.metadata.issuesFound} issues`)
  }

  function updateToggleUI(): void {
    if (popupState.masterEnabled !== undefined) {
      const masterEnabled = popupState.masterEnabled
      masterToggle.className = `button toggle-button ${masterEnabled ? 'enabled' : 'disabled'}`
      const masterToggleText = masterToggle.querySelector('.toggle-text')
      if (masterToggleText) {
        masterToggleText.textContent = masterEnabled ? 'Disable Globally' : 'Enable Globally'
      }
      masterStatus.textContent = masterEnabled ? 'ON' : 'OFF'
      masterStatus.className = `status-indicator ${masterEnabled ? 'enabled' : 'disabled'}`
    }

    if (popupState.domainEnabled !== undefined) {
      const domainEnabled = popupState.domainEnabled
      domainToggle.className = `button toggle-button ${domainEnabled ? 'enabled' : 'disabled'}`
      const domainToggleText = domainToggle.querySelector('.toggle-text')
      if (domainToggleText) {
        domainToggleText.textContent = domainEnabled ? 'Disable for Domain' : 'Enable for Domain'
      }
      domainStatus.textContent = domainEnabled ? 'ON' : 'OFF'
      domainStatus.className = `status-indicator ${domainEnabled ? 'enabled' : 'disabled'}`
    }
  }

  function updateAutoScanToggleUI(): void {
    if (popupState.autoScanEnabled !== undefined) {
      const autoScanEnabled = popupState.autoScanEnabled
      autoScanToggle.className = `button toggle-button ${autoScanEnabled ? 'enabled' : 'disabled'}`
      const autoScanToggleText = autoScanToggle.querySelector('.toggle-text')
      if (autoScanToggleText) {
        autoScanToggleText.textContent = autoScanEnabled ? 'Disable Auto-Scan' : 'Enable Auto-Scan'
      }
      autoScanStatus.textContent = autoScanEnabled ? 'ON' : 'OFF'
      autoScanStatus.className = `status-indicator ${autoScanEnabled ? 'enabled' : 'disabled'}`
    }
  }

  function updateExtensionStateForContext(): void {
    if (popupState.masterEnabled !== undefined && popupState.domainEnabled !== undefined) {
      const isEnabled = isExtensionEnabledForCurrentContext(popupState.masterEnabled, popupState.domainEnabled)

      statusDiv.className = `status ${isEnabled ? 'enabled' : 'disabled'}`
      statusDiv.textContent = isEnabled
        ? `Extension is enabled for ${popupState.currentDomain}`
        : `Extension is disabled for ${popupState.currentDomain}`

      extensionStatus.textContent = isEnabled ? 'Enabled' : 'Disabled'
    }
  }

  function updateExtensionState(state: ExtensionState): void {
    if (state.isEnabled !== undefined) {
      const isEnabled = state.isEnabled
      statusDiv.className = `status ${isEnabled ? 'enabled' : 'disabled'}`
      statusDiv.textContent = isEnabled ? 'Extension is enabled' : 'Extension is disabled'
      extensionStatus.textContent = isEnabled ? 'Enabled' : 'Disabled'
    }

    if (state.lastScan) {
      const scanDate = new Date(state.lastScan.timestamp).toLocaleString()
      lastScan.textContent = scanDate
      issuesCount.textContent = state.lastScan.issuesFound.toString()
    } else {
      lastScan.textContent = 'Never'
      issuesCount.textContent = '0'
    }
  }

  function showSuccess(message: string): void {
    statusDiv.className = 'status enabled'
    statusDiv.textContent = message

    // Clear any previous error state
    popupState.lastError = undefined

    setTimeout(() => {
      if (popupState.lastError === undefined) {
        // Only reset if no new error occurred
        if (popupState.extensionState) {
          statusDiv.className = `status ${popupState.extensionState.isEnabled ? 'enabled' : 'disabled'}`
          statusDiv.textContent = popupState.extensionState.isEnabled
            ? 'Extension is enabled'
            : 'Extension is disabled'
        }
      }
    }, 3000)
  }

  function showError(message: string): void {
    statusDiv.className = 'status disabled'
    statusDiv.textContent = message
    popupState.lastError = message

    setTimeout(() => {
      if (popupState.lastError === message) {
        // Only reset if this error is still the current one
        if (popupState.extensionState) {
          statusDiv.className = `status ${popupState.extensionState.isEnabled ? 'enabled' : 'disabled'}`
          statusDiv.textContent = popupState.extensionState.isEnabled
            ? 'Extension is enabled'
            : 'Extension is disabled'
        }
        popupState.lastError = undefined
      }
    }, 3000)
  }
})