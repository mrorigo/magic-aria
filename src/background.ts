// Background script for Magic ARIA Chrome extension
console.log('Magic ARIA background script loaded')

// Handle extension installation
chrome.runtime.onInstalled.addListener((details) => {
  console.log('Magic ARIA extension installed/updated:', details.reason)

  // Initialize extension state
  chrome.storage.local.set({
    isEnabled: true,
    lastScan: null,
    issuesFound: 0
  })
})

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Background received message:', message)

  if (message.type === 'SCAN_PAGE') {
    // Handle page scanning request
    handlePageScan(sender.tab?.id, sendResponse)
    return true // Keep the message channel open for async response
  }

  if (message.type === 'GET_EXTENSION_STATE') {
    chrome.storage.local.get(['isEnabled', 'lastScan', 'issuesFound'], (result) => {
      sendResponse(result)
    })
    return true
  }

  if (message.type === 'TOGGLE_EXTENSION') {
    chrome.storage.local.get(['isEnabled'], (result) => {
      const newState = !result.isEnabled
      chrome.storage.local.set({ isEnabled: newState }, () => {
        sendResponse({ isEnabled: newState })
      })
    })
    return true
  }
})

async function handlePageScan(tabId?: number, sendResponse?: (response: any) => void) {
  if (!tabId || !sendResponse) return

  try {
    // Inject content script to scan the page
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    })

    // Send message to content script to start scanning
    const response = await chrome.tabs.sendMessage(tabId, { type: 'START_SCAN' })

    if (sendResponse) {
      sendResponse({ success: true, data: response })
    }
  } catch (error) {
    console.error('Error scanning page:', error)
    if (sendResponse) {
      sendResponse({ success: false, error: (error as Error).message })
    }
  }
}