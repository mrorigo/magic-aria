// Popup script for Magic ARIA Chrome extension
console.log('Magic ARIA popup script loaded')

document.addEventListener('DOMContentLoaded', () => {
  const scanButton = document.getElementById('scanButton') as HTMLButtonElement
  const toggleButton = document.getElementById('toggleButton') as HTMLButtonElement
  const statusDiv = document.getElementById('status') as HTMLDivElement
  const extensionStatus = document.getElementById('extensionStatus') as HTMLSpanElement
  const lastScan = document.getElementById('lastScan') as HTMLSpanElement
  const issuesCount = document.getElementById('issuesCount') as HTMLSpanElement

  // Initialize popup
  initializePopup()

  // Event listeners
  scanButton.addEventListener('click', handleScanPage)
  toggleButton.addEventListener('click', handleToggleExtension)

  async function initializePopup(): Promise<void> {
    try {
      // Get current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

      if (!tab?.id) {
        showError('Cannot access current tab')
        return
      }

      // Get extension state
      chrome.runtime.sendMessage({ type: 'GET_EXTENSION_STATE' }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error getting extension state:', chrome.runtime.lastError)
          showError('Error getting extension state')
          return
        }

        updateExtensionState(response)
      })
    } catch (error) {
      console.error('Error initializing popup:', error)
      showError('Error initializing popup')
    }
  }

  async function handleScanPage(): Promise<void> {
    try {
      scanButton.disabled = true
      scanButton.textContent = 'Scanning...'

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

      if (!tab?.id) {
        showError('Cannot access current tab')
        return
      }

      // Send scan request to background script
      chrome.runtime.sendMessage({ type: 'SCAN_PAGE', tabId: tab.id }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error scanning page:', chrome.runtime.lastError)
          showError('Error scanning page')
          return
        }

        if (response.success) {
          showSuccess(`Scan completed! Found ${response.data.summary.issuesFound} issues`)
          updateScanResults(response.data)
        } else {
          showError(`Scan failed: ${response.error}`)
        }

        // Re-enable button
        scanButton.disabled = false
        scanButton.textContent = 'Scan Current Page'
      })
    } catch (error) {
      console.error('Error handling scan:', error)
      showError('Error scanning page')
      scanButton.disabled = false
      scanButton.textContent = 'Scan Current Page'
    }
  }

  async function handleToggleExtension(): Promise<void> {
    try {
      chrome.runtime.sendMessage({ type: 'TOGGLE_EXTENSION' }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error toggling extension:', chrome.runtime.lastError)
          showError('Error toggling extension')
          return
        }

        updateExtensionState(response)
      })
    } catch (error) {
      console.error('Error toggling extension:', error)
      showError('Error toggling extension')
    }
  }

  function updateExtensionState(state: { isEnabled?: boolean; lastScan?: number; issuesFound?: number }): void {
    if (state.isEnabled !== undefined) {
      const isEnabled = state.isEnabled
      statusDiv.className = `status ${isEnabled ? 'enabled' : 'disabled'}`
      statusDiv.textContent = isEnabled ? 'Extension is enabled' : 'Extension is disabled'
      toggleButton.textContent = isEnabled ? 'Disable Extension' : 'Enable Extension'
      extensionStatus.textContent = isEnabled ? 'Enabled' : 'Disabled'
    }

    if (state.lastScan) {
      const scanDate = new Date(state.lastScan).toLocaleString()
      lastScan.textContent = scanDate
    }

    if (state.issuesFound !== undefined) {
      issuesCount.textContent = state.issuesFound.toString()
    }
  }

  function updateScanResults(data: { summary: { issuesFound: number; scanTime: number } }): void {
    const scanDate = new Date(data.summary.scanTime).toLocaleString()
    lastScan.textContent = scanDate
    issuesCount.textContent = data.summary.issuesFound.toString()
  }

  function showSuccess(message: string): void {
    statusDiv.className = 'status enabled'
    statusDiv.textContent = message
    setTimeout(() => {
      initializePopup() // Reset status after 3 seconds
    }, 3000)
  }

  function showError(message: string): void {
    statusDiv.className = 'status disabled'
    statusDiv.textContent = message
    setTimeout(() => {
      initializePopup() // Reset status after 3 seconds
    }, 3000)
  }
})