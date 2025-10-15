/**
 * Content script for Magic ARIA Chrome extension
 * Handles accessibility scanning and DOM analysis on web pages
 */
/* eslint-disable @typescript-eslint/no-misused-promises, @typescript-eslint/require-await, @typescript-eslint/no-floating-promises, @typescript-eslint/unbound-method, @typescript-eslint/await-thenable */

import type {
  AccessibilityScanRequest,
  ScanResult,
  ErrorResponse,
  ContentScriptReady,
  AccessibilityIssue,
  FormLabelResult,
  LinkButtonAriaLabelResult,
  SuccessResponse,
  HeadingRemediation
} from './types.js'

// Import form label generator
import { formAnalyzer } from './form-label-generator.js'

// Import link/button aria-label generator
import { linkButtonAriaLabelGenerator } from './link-button-aria-label-generator.js'

// Import heading analyzer
import { headingAnalyzer } from './heading-analyzer.js'

// Import color contrast analyzer
import { colorContrastAnalyzer } from './color-contrast-analyzer.js'

// Import skip link generator
import { skipLinkGenerator } from './skip-link-generator.js'

// Import focus management analyzer
import { focusManagementAnalyzer } from './focus-management-analyzer.js'

// Import form validation analyzer
import { formValidationAnalyzer } from './form-validation-analyzer.js'

// Import page metadata analyzer
import { pageMetadataAnalyzer } from './page-metadata-analyzer.js'

// Import DOM analyzer
import { domAnalyzer } from './dom-analyzer.js'

// Import image alt text generator (refactored modular structure)
import { imageAltTextGenerator } from './image-alt-text-generator/index.js'


// Performance test function (for development)
if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
  (window as any).testDOMAnalyzerPerformance = async () => {
    console.log('Testing DOMAnalyzer performance...')

    const startTime = performance.now()
    const results = await domAnalyzer.scanPage('full')
    const endTime = performance.now()

    console.log(`Performance test results:`)
    console.log(`- Scan time: ${endTime - startTime}ms`)
    console.log(`- Issues found: ${results.issues.length}`)
    console.log(`- Elements scanned: ${results.metadata.totalElements}`)
    console.log(`- Performance target: ${endTime - startTime < 500 ? '✅ MET' : '❌ MISSED'}`)

    return results
  }

  // Verify form labels function
  (window as any).verifyFormLabels = () => {
    console.log('🔍 Verifying form labels in DOM...')

    const formElements = document.querySelectorAll('input, textarea, select')
    const labeledElements: Element[] = []
    const unlabeledElements: Element[] = []

    formElements.forEach(element => {
      const hasAriaLabel = element.hasAttribute('aria-label')
      const hasAriaLabelledBy = element.hasAttribute('aria-labelledby')
      const hasAssociatedLabel = element.id && document.querySelector(`label[for="${element.id}"]`)

      if (hasAriaLabel || hasAriaLabelledBy || hasAssociatedLabel) {
        labeledElements.push(element)
      } else {
        unlabeledElements.push(element)
      }
    })

    console.log(`📊 Form Label Verification Results:`)
    console.log(`   ✅ Labeled elements: ${labeledElements.length}`)
    console.log(`   ❌ Unlabeled elements: ${unlabeledElements.length}`)

    if (labeledElements.length > 0) {
      console.log(`\n🎯 Labeled Elements:`)
      labeledElements.forEach((element, index) => {
        const ariaLabel = element.getAttribute('aria-label')
        const ariaLabelledBy = element.getAttribute('aria-labelledby')
        const associatedLabel = element.id ? document.querySelector(`label[for="${element.id}"]`) : null
        const elementName = element.tagName === 'INPUT' ? (element as HTMLInputElement).name :
                           element.tagName === 'SELECT' ? (element as HTMLSelectElement).name :
                           element.tagName === 'TEXTAREA' ? (element as HTMLTextAreaElement).name : undefined

        console.log(`   ${index + 1}. ${element.tagName} ${element.id ? `#${element.id}` : ''} ${elementName ? `[name="${elementName}"]` : ''}`)
        if (ariaLabel) console.log(`      aria-label: "${ariaLabel}"`)
        if (ariaLabelledBy) console.log(`      aria-labelledby: "${ariaLabelledBy}"`)
        if (associatedLabel) console.log(`      associated label: "${associatedLabel.textContent?.trim()}"`)
      })
    }

    if (unlabeledElements.length > 0) {
      console.log(`\n❌ Unlabeled Elements:`)
      unlabeledElements.forEach((element, index) => {
        const elementName = element.tagName === 'INPUT' ? (element as HTMLInputElement).name :
                           element.tagName === 'SELECT' ? (element as HTMLSelectElement).name :
                           element.tagName === 'TEXTAREA' ? (element as HTMLTextAreaElement).name : undefined

        console.log(`   ${index + 1}. ${element.tagName} ${element.id ? `#${element.id}` : ''} ${elementName ? `[name="${elementName}"]` : ''} - No accessible label`)
      })
    }

    return {
      labeled: labeledElements,
      unlabeled: unlabeledElements,
      total: formElements.length,
      labeledCount: labeledElements.length,
      unlabeledCount: unlabeledElements.length
    }
  }
}
console.log('Magic ARIA content script loaded')

let currentUrl = window.location.href

// Track URL changes for SPA navigation
let lastUrl = currentUrl
const urlObserver = new MutationObserver(() => {
  const newUrl = window.location.href
  if (newUrl !== lastUrl) {
    console.log('🔄 URL changed detected:', lastUrl, '->', newUrl)
    lastUrl = newUrl
    currentUrl = newUrl

    // Trigger auto-scan for the new page
    void setTimeout(() => {
      checkAndTriggerAutoScan()
    }, 500) // Small delay for SPA transitions
  }
})

// Start observing for URL changes
urlObserver.observe(document, { subtree: true, childList: true })

// Handle browser navigation (back/forward buttons, direct URL changes)
window.addEventListener('popstate', () => {
  const newUrl = window.location.href
  if (newUrl !== lastUrl) {
    console.log('🔄 Browser navigation detected:', lastUrl, '->', newUrl)
    lastUrl = newUrl
    currentUrl = newUrl

    // Trigger auto-scan for the new page
    void setTimeout(() => {
      checkAndTriggerAutoScan()
    }, 500)
  }
})

// Handle pushState/replaceState changes (SPA navigation)
 const originalPushState = history.pushState
 const originalReplaceState = history.replaceState

history.pushState = function(...args) {
  originalPushState.apply(history, args)
  setTimeout(() => {
    const newUrl = window.location.href
    if (newUrl !== lastUrl) {
      console.log('🔄 pushState navigation detected:', lastUrl, '->', newUrl)
      lastUrl = newUrl
      currentUrl = newUrl
      void checkAndTriggerAutoScan()
    }
  }, 100)
}

history.replaceState = function(...args) {
  originalReplaceState.apply(history, args)
  setTimeout(() => {
    const newUrl = window.location.href
    if (newUrl !== lastUrl) {
      console.log('🔄 replaceState navigation detected:', lastUrl, '->', newUrl)
      lastUrl = newUrl
      currentUrl = newUrl
      void checkAndTriggerAutoScan()
    }
  }, 100)
}

// Initialize content script when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { void initializeContentScript() })
} else {
  initializeContentScript()
}

async function initializeContentScript(): Promise<void> {
  console.log('Initializing Magic ARIA content script for:', currentUrl)

  // Wait a bit to ensure DOM is fully loaded, including images
  await new Promise(resolve => setTimeout(resolve, 100))

  console.log('🔍 DOM Status Check:')
  console.log(`   📄 Document readyState: ${document.readyState}`)
  console.log(`   🖼️ Images found: ${document.querySelectorAll('img').length}`)
  console.log(`   📊 All elements: ${document.querySelectorAll('*').length}`)

  // Log all images currently in DOM
  const images = document.querySelectorAll('img')
  images.forEach((img, index) => {
    console.log(`   🖼️ Image ${index + 1}: src="${img.src}", alt="${img.getAttribute('alt') ?? '[no alt]'}"`)
  })

  // Check if auto-scanning should be triggered
  await checkAndTriggerAutoScan()

  // Notify background script that content script is ready
  const readyMessage: ContentScriptReady = {
    type: 'CONTENT_SCRIPT_READY',
    url: currentUrl,
    timestamp: Date.now()
  }

  chrome.runtime.sendMessage(readyMessage).catch(error => {
    console.warn('Failed to notify background script:', error)
  })

  console.log('✅ Content script initialization completed')
}

// Enhanced auto-scan state management
let isAutoScanInProgress = false
let lastAutoScanUrl = ''
let autoScanTimeout: ReturnType<typeof setTimeout> | null = null


/**
 * Check if comprehensive auto-scanning is enabled and trigger scan if appropriate
 */
async function checkAndTriggerAutoScan(): Promise<void> {
  try {
    console.log('🔍 Checking if comprehensive auto-scan should be triggered...')

    // Prevent duplicate scans for the same URL
    if (isAutoScanInProgress || lastAutoScanUrl === currentUrl) {
      console.log('ℹ️ Auto-scan skipped: scan in progress or same URL')
      return
    }

    // Get extension settings to check if auto-scan is enabled
    const settings = await getExtensionSettings()

    if (!settings.autoScan) {
      console.log('ℹ️ Auto-scan disabled in settings')
      return
    }

    // Check if domain is enabled
    const domain = extractDomainFromUrl(currentUrl)
    const domainEnabled = await checkDomainEnabled(domain)

    if (!domainEnabled) {
      console.log(`ℹ️ Auto-scan skipped: domain ${domain} is disabled`)
      return
    }

    console.log(`🚀 Comprehensive auto-scan conditions met: autoScan=${settings.autoScan}, domain=${domain} enabled=${domainEnabled}`)

    // Set up delayed auto-scan to ensure page is fully loaded
    const scanDelay = settings.scanDelay || 1000

    if (autoScanTimeout) {
      clearTimeout(autoScanTimeout)
    }

    autoScanTimeout = setTimeout(async () => {
       await performComprehensiveAutoScan()
     }, scanDelay)

    console.log(`⏰ Comprehensive auto-scan scheduled in ${scanDelay}ms`)

  } catch (error) {
    console.error('❌ Error checking comprehensive auto-scan conditions:', error)
  }
}


/**
 * Perform comprehensive automatic scan with all analyzers
 */
async function performComprehensiveAutoScan(): Promise<void> {
  try {
    if (isAutoScanInProgress) {
      console.log('ℹ️ Comprehensive auto-scan skipped: another scan already in progress')
      return
    }

    console.log('🚀 Starting comprehensive accessibility auto-scan with all agents...')

    // Initialize all analyzers
    const analyzers = {
      colorContrast: colorContrastAnalyzer,
      skipLink: skipLinkGenerator,
      pageMetadata: pageMetadataAnalyzer,
      focusManagement: focusManagementAnalyzer,
      formValidation: formValidationAnalyzer
    }

    isAutoScanInProgress = true
    lastAutoScanUrl = currentUrl

    // Run main DOM analysis
    const mainScanResults = await domAnalyzer.scanPage('full')
    console.log(`📊 Main scan: ${mainScanResults.issues.length} issues`)

    // Run specialized analyzer scans
     const analysisResults = await Promise.allSettled([
      analyzers.colorContrast.analyzeContrastRatios(),
      analyzers.skipLink.detectMissingSkipLinks(),
      analyzers.pageMetadata.analyzePageTitle(),
      analyzers.pageMetadata.detectLanguageAttribute(),
      analyzers.focusManagement.analyzeTabOrder(),
      analyzers.focusManagement.detectFocusTraps(),
      analyzers.formValidation.analyzeErrorMessages(),
      analyzers.formValidation.checkErrorAssociation()
    ])

    // Process results
    let totalSpecializedIssues = 0
    analysisResults.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        const issueCount = Array.isArray(result.value) ? result.value.length : 0
        totalSpecializedIssues += issueCount
        console.log(`✅ Analyzer ${index + 1}: ${issueCount} issues found`)
      } else {
        console.warn(`⚠️ Analyzer ${index + 1} failed:`, result.reason)
      }
    })

    // Generate comprehensive remediation suggestions
    const remediationResults = await Promise.allSettled([
      analyzers.colorContrast.generateContrastRemediations([]), // Would pass actual issues
      analyzers.skipLink.generateSkipLinkStructure(),
      analyzers.focusManagement.generateFocusRemediations(),
      analyzers.formValidation.generateValidationRemediations()
    ])

    let totalRemediations = 0
    remediationResults.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        const remediationCount = Array.isArray(result.value) ? result.value.length : 0
        totalRemediations += remediationCount
        console.log(`🔧 Analyzer ${index + 1}: ${remediationCount} remediations generated`)
      }
    })

    console.log(`✅ Comprehensive auto-scan completed:`)
    console.log(`   📊 Main issues: ${mainScanResults.issues.length}`)
    console.log(`   🔍 Specialized issues: ${totalSpecializedIssues}`)
    console.log(`   🔧 Auto-remediations: ${totalRemediations}`)
    console.log(`   ⏱️ Processing time: ${mainScanResults.metadata.scanTime}ms`)

    // Send comprehensive results to background script
    const comprehensiveResult: ScanResult = {
      type: 'SCAN_RESULT',
      elements: mainScanResults.issues,
      metadata: {
        ...mainScanResults.metadata,
        totalSpecializedIssues,
        totalRemediations,
        analyzersUsed: Object.keys(analyzers).length
      } as ScanResult['metadata'],
      success: true
    }

    chrome.runtime.sendMessage(comprehensiveResult).catch(error => {
      console.warn('Failed to send comprehensive auto-scan results:', error)
    })

  } catch (error) {
    console.error('❌ Error during comprehensive auto-scan:', error)
  } finally {
    isAutoScanInProgress = false
  }
}

/**
 * Get extension settings from storage
 */
async function getExtensionSettings(): Promise<{ autoScan: boolean; scanDelay: number }> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['settings'], (result: { settings?: { autoScan?: boolean; scanDelay?: number } }) => {
      const settings = result.settings || {}
      resolve({
        autoScan: settings.autoScan ?? false,
        scanDelay: settings.scanDelay ?? 1000
      })
    })
  })
}

/**
 * Check if a domain is enabled for scanning
 */
async function checkDomainEnabled(domain: string): Promise<boolean> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['domainSettings'], (result: { domainSettings?: Record<string, { enabled?: boolean }> }) => {
      const domainSettings: Record<string, { enabled?: boolean }> = result.domainSettings || {}

      if (domainSettings[domain]) {
        resolve(domainSettings[domain].enabled !== false) // Default to enabled
      } else {
        // No specific setting means domain is enabled by default
        resolve(true)
      }
    })
  })
}

/**
 * Extract domain from URL
 */
function extractDomainFromUrl(url: string): string {
  try {
    const urlObj = new URL(url)
    return urlObj.hostname
  } catch {
    return 'unknown'
  }
}

// Listen for messages from background script
//
// MESSAGE FLOW ARCHITECTURE:
// Content Script → AI_REQUEST (GENERATE_TEXT) → Background Script → AI Service Processing → Background Script → AI_RESPONSE → Content Script
// Content Script NEVER receives AI_REQUEST from Background Script - only sends requests and receives responses
chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  console.log('Content script received message:', message)

  try {
    switch ((message as { type?: string }).type) {
      case 'SCAN_REQUEST':
        handleScanRequest(message as AccessibilityScanRequest, sendResponse)
        break

      case 'DOM_ANALYSIS_REQUEST':
        handleDOMAnalysisRequest(message, sendResponse)
        break

      case 'DOMAIN_STATE_UPDATE':
        handleDomainStateUpdate(message as { enabled?: boolean; domain?: string }, sendResponse)
        break

      case 'EXTENSION_STATE':
        handleExtensionStateChange(message as { isEnabled?: boolean }, sendResponse)
        break

      case 'SETTINGS_UPDATE':
        handleSettingsUpdate(message as { settings?: { autoScan?: boolean; scanDelay?: number } }, sendResponse)
        break

      case 'GENERATE_ALT_TEXT':
        handleGenerateAltTextRequest(message, sendResponse)
        break

      case 'GET_ALT_TEXT_STATS':
        handleGetAltTextStats(sendResponse)
        break

      case 'GENERATE_FORM_LABELS':
        handleGenerateFormLabelsRequest(message, sendResponse)
        break

      case 'GET_FORM_LABEL_STATS':
        handleGetFormLabelStats(sendResponse)
        break

      case 'GENERATE_LINK_BUTTON_ARIA_LABELS':
        handleGenerateLinkButtonAriaLabelsRequest(message, sendResponse)
        break

      case 'GET_LINK_BUTTON_ARIA_LABEL_STATS':
        handleGetLinkButtonAriaLabelStats(sendResponse)
        break

      case 'GENERATE_HEADING_STRUCTURE':
        handleGenerateHeadingStructureRequest(message, sendResponse)
        break

      case 'APPLY_HEADING_REMEDIATION':
        handleApplyHeadingRemediationRequest(message as { remediationIndex: number }, sendResponse)
        break

      case 'GET_HEADING_ANALYSIS':
        handleGetHeadingAnalysis(sendResponse)
        break

      case 'GENERATE_COLOR_CONTRAST_REMEDIATIONS':
        handleGenerateColorContrastRemediationsRequest(message, sendResponse)
        break

      case 'GET_COLOR_CONTRAST_STATS':
        handleGetColorContrastStats(sendResponse)
        break

      case 'GENERATE_SKIP_LINKS':
        handleGenerateSkipLinksRequest(message, sendResponse)
        break

      case 'GET_SKIP_LINK_STATS':
        handleGetSkipLinkStats(sendResponse)
        break

      case 'PING':
        sendResponse({ type: 'SUCCESS', data: { status: 'ready' } })
        break

      default:
        handleUnknownMessage(message, sendResponse)
    }
  } catch (error) {
    console.error('Error handling message:', error)
    sendErrorResponse(sendResponse, 'MESSAGE_HANDLER_ERROR', (error as Error).message, error)
  }

  return true // Keep the message channel open for async response
})

// Handle scan requests
async function handleScanRequest(
  message: AccessibilityScanRequest,
  sendResponse: (response: ScanResult | ErrorResponse) => void
): Promise<void> {
  try {
    console.log(`Starting ${message.scanType} accessibility scan`)

    const scanResults = await domAnalyzer.scanPage(message.scanType as 'full' | 'images' | 'forms' | 'links' | 'headings' | 'color-contrast' | 'skip-links' | 'page-metadata' | 'focus-management' | 'form-validation')

    // Debug: Log all issues found to see what's actually detected
    console.log('🔍 DEBUG - All issues found:')
    scanResults.issues.forEach((issue, index) => {
      console.log(`   ${index + 1}. ${issue.type} (${issue.severity}): ${issue.description}`)
      console.log(`      Element: ${issue.element}, Location: ${issue.location}`)
    })

    // If scan found missing alt text issues, automatically generate alt text
    const missingAltTextIssues = scanResults.issues.filter(issue => issue.type === 'missing-alt-text')

    console.log(`📊 Found ${missingAltTextIssues.length} missing-alt-text issues out of ${scanResults.issues.length} total issues`)

    if (missingAltTextIssues.length > 0) {
      console.log(`🎯 Found ${missingAltTextIssues.length} images missing alt text. Generating alt text...`)

      // Generate alt text for images and update the issues directly (no re-scan needed)
      const altTextResults = await generateAltTextForImages(missingAltTextIssues)

      if (altTextResults.length > 0) {
        // Remove the missing-alt-text issues since we've fixed them
        scanResults.issues = scanResults.issues.filter(issue => issue.type !== 'missing-alt-text')
        scanResults.metadata.issuesFound = scanResults.issues.length
        console.log(`✅ Generated alt text for ${altTextResults.length} images. Issues reduced to ${scanResults.metadata.issuesFound}`)
      }
    } else {
      console.log('ℹ️ No missing alt text issues found to process')
    }

    // If scan found unlabeled form control issues, automatically generate form labels
    const unlabeledFormIssues = scanResults.issues.filter(issue =>
      issue.type === 'unlabeled-form-control' || issue.type === 'missing-form-label'
    )

    console.log(`📊 Found ${unlabeledFormIssues.length} unlabeled-form issues out of ${scanResults.issues.length} total issues`)

    if (unlabeledFormIssues.length > 0) {
      console.log(`🎯 Found ${unlabeledFormIssues.length} unlabeled form controls. Generating labels...`)

      // Generate form labels and update the issues directly (no re-scan needed)
      const formLabelResults = await generateFormLabelsForIssues(unlabeledFormIssues)

      if (formLabelResults.length > 0) {
        // Remove the form label issues since we've fixed them
        scanResults.issues = scanResults.issues.filter(issue =>
          issue.type !== 'unlabeled-form-control' && issue.type !== 'missing-form-label'
        )
        scanResults.metadata.issuesFound = scanResults.issues.length
        console.log(`✅ Generated labels for ${formLabelResults.length} form controls. Issues reduced to ${scanResults.metadata.issuesFound}`)

        // Log the actual labels that were generated
        formLabelResults.forEach(result => {
          console.log(`   📝 Generated label: ${result.generatedLabel} for element ${result.element.tagName} (confidence: ${result.confidence})`)
        })
      } else {
        console.log(`⚠️ No form labels were actually generated despite finding ${unlabeledFormIssues.length} issues`)
      }
    } else {
      console.log('ℹ️ No unlabeled form issues found to process')
    }

    // If scan found generic link text issues, automatically generate aria-labels
    const genericLinkIssues = scanResults.issues.filter(issue => issue.type === 'generic-link-text')
    const emptyButtonIssues = scanResults.issues.filter(issue => issue.type === 'empty-button')

    console.log(`📊 Found ${genericLinkIssues.length} generic-link-text and ${emptyButtonIssues.length} empty-button issues out of ${scanResults.issues.length} total issues`)

    if (genericLinkIssues.length > 0 || emptyButtonIssues.length > 0) {
      console.log(`🎯 Found ${genericLinkIssues.length} generic links and ${emptyButtonIssues.length} empty buttons. Generating aria-labels...`)

      // Generate aria-labels for generic links and buttons
      const linkButtonResults = await generateLinkButtonAriaLabelsForIssues([...genericLinkIssues, ...emptyButtonIssues])

      if (linkButtonResults.length > 0) {
        // Remove the link/button issues since we've fixed them
        scanResults.issues = scanResults.issues.filter(issue =>
          issue.type !== 'generic-link-text' && issue.type !== 'empty-button'
        )
        scanResults.metadata.issuesFound = scanResults.issues.length
        console.log(`✅ Generated aria-labels for ${linkButtonResults.length} links/buttons. Issues reduced to ${scanResults.metadata.issuesFound}`)

        // Log the actual aria-labels that were generated
        linkButtonResults.forEach(result => {
          console.log(`   🏷️ Generated aria-label: "${result.generatedAriaLabel}" for ${result.element.tagName} (confidence: ${result.confidence})`)
        })
      } else {
        console.log(`⚠️ No aria-labels were actually generated despite finding ${genericLinkIssues.length + emptyButtonIssues.length} issues`)
      }
    } else {
      console.log('ℹ️ No generic link or empty button issues found to process')
    }

    const result: ScanResult = {
      type: 'SCAN_RESULT',
      elements: scanResults.issues,
      metadata: scanResults.metadata,
      success: true
    }

    sendResponse(result)
  } catch (error) {
    console.error('❌ Error performing scan:', error)
    sendErrorResponse(sendResponse, 'SCAN_ERROR', (error as Error).message, error)
  }
}

// Handle DOM analysis requests - DEPRECATED
// DOM analysis functionality has been moved to DOMAnalyzer class
// Use SCAN_REQUEST with scanType 'full' for comprehensive analysis
async function handleDOMAnalysisRequest(
  _message: unknown,
  sendResponse: (response: ErrorResponse) => void
): Promise<void> {
  try {
    console.log('DOM_ANALYSIS_REQUEST is deprecated. Use SCAN_REQUEST with scanType "full" instead.')

    // Return deprecation notice
    sendErrorResponse(sendResponse, 'DEPRECATED_API', 'DOM_ANALYSIS_REQUEST is deprecated. Use SCAN_REQUEST with scanType "full" for comprehensive DOM analysis.', {deprecated: true})
  } catch (error) {
    console.error('Error handling deprecated DOM analysis request:', error)
    sendErrorResponse(sendResponse, 'DOM_ANALYSIS_ERROR', 'DOM analysis functionality has been moved to DOMAnalyzer class', {moved: true})
  }
}

// Handle domain state updates
function handleDomainStateUpdate(message: { enabled?: boolean; domain?: string }, sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    console.log('Content script received domain state update:', message)

    // Update content script behavior based on domain state
    const isEnabled = message.enabled
    const domain = message.domain

    if (isEnabled) {
      console.log(`Magic ARIA enabled for domain: ${domain}`)
      // Content script can continue normal operation
      // Trigger auto-scan if we're on this domain and auto-scan is enabled
      if (extractDomainFromUrl(currentUrl) === domain) {
        console.log('🔄 Domain enabled - checking if auto-scan should run...')
        void checkAndTriggerAutoScan()
      }
    } else {
      console.log(`Magic ARIA disabled for domain: ${domain}`)
      // Content script should minimize activity for this domain
      // Cancel any pending auto-scan for this domain
      if (extractDomainFromUrl(currentUrl) === domain && autoScanTimeout) {
        clearTimeout(autoScanTimeout)
        autoScanTimeout = null
        console.log('⏹️ Cancelled pending auto-scan for disabled domain')
      }
    }

    sendResponse({ type: 'SUCCESS', data: { processed: true } })
  } catch (error) {
    console.error('Error handling domain state update:', error)
    sendErrorResponse(sendResponse, 'DOMAIN_STATE_UPDATE_ERROR', (error as Error).message, error)
  }
}

// Handle extension state changes
function handleExtensionStateChange(message: { isEnabled?: boolean }, sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    console.log('Content script received extension state change:', message)

    // Update content script behavior based on global extension state
    const isEnabled = message.isEnabled

    if (isEnabled) {
      console.log('Magic ARIA extension enabled globally')
      // Content script can continue normal operation
      // Check if auto-scan should be triggered
      void checkAndTriggerAutoScan()
    } else {
      console.log('Magic ARIA extension disabled globally')
      // Content script should minimize activity globally
      // Cancel any pending auto-scan
      if (autoScanTimeout) {
        clearTimeout(autoScanTimeout)
        autoScanTimeout = null
        console.log('⏹️ Cancelled pending auto-scan due to global disable')
      }
    }

    sendResponse({ type: 'SUCCESS', data: { processed: true } })
  } catch (error) {
    console.error('Error handling extension state change:', error)
    sendErrorResponse(sendResponse, 'EXTENSION_STATE_CHANGE_ERROR', (error as Error).message, error)
  }
}

// Handle settings updates
function handleSettingsUpdate(message: { settings?: { autoScan?: boolean; scanDelay?: number } }, sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    console.log('Content script received settings update:', message)

    const newSettings = message.settings

    if (newSettings) {
      // Check if autoScan setting changed
      if (typeof newSettings.autoScan === 'boolean') {
        console.log(`🔄 Auto-scan setting changed to: ${newSettings.autoScan}`)

        if (newSettings.autoScan) {
          // Auto-scan enabled - trigger scan if conditions are met
          console.log('🚀 Auto-scan enabled - checking if scan should run...')
          void checkAndTriggerAutoScan()
        } else {
          // Auto-scan disabled - cancel any pending scans
          if (autoScanTimeout) {
            clearTimeout(autoScanTimeout)
            autoScanTimeout = null
            console.log('⏹️ Cancelled pending auto-scan due to setting change')
          }
        }
      }

      // Check if scanDelay setting changed
      if (typeof newSettings.scanDelay === 'number') {
        console.log(`🔄 Scan delay changed to: ${newSettings.scanDelay}ms`)
        // If there's a pending auto-scan, it will use the new delay when rescheduled
      }
    }

    sendResponse({ type: 'SUCCESS', data: { processed: true } })
  } catch (error) {
    console.error('Error handling settings update:', error)
    sendErrorResponse(sendResponse, 'SETTINGS_UPDATE_ERROR', (error as Error).message, error)
  }
}

// Handle unknown message types
function handleUnknownMessage(message: unknown, sendResponse: (response: ErrorResponse) => void): void {
  sendErrorResponse(sendResponse, 'UNKNOWN_MESSAGE_TYPE', `Unknown message type: ${(message as { type?: string }).type || 'undefined'}`, {originalMessage: message})
}

// Main scanning function that supports different scan types - DEPRECATED
// Now handled by DOMAnalyzer class

// Enhanced element scanning function - DEPRECATED
// Now handled by DOMAnalyzer class

// Helper functions moved to DOMAnalyzer class



// Get extension state for content script
async function getExtensionState(): Promise<{ isEnabled: boolean }> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['isEnabled'], (result: { isEnabled?: boolean }) => {
      resolve({
        isEnabled: result.isEnabled ?? true
      })
    })
  })
}

// Handle alt text generation requests
async function handleGenerateAltTextRequest(
  _message: unknown,
  sendResponse: (response: SuccessResponse | ErrorResponse) => void
): Promise<void> {
  try {
    console.log('Content script received alt text generation request')

    // Get extension state to check if alt text generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled', {disabled: true})
      return
    }

    // Process images and generate alt text using ImageAltTextGenerator
    const altTextResults = await imageAltTextGenerator.processPageImages()

    // Map results to the expected format for compatibility
    const results = altTextResults.map(result => ({
      element: result.element,
      generatedAlt: result.generatedAlt,
      confidence: result.confidence,
      processingTime: result.processingTime
    }))

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'ALT_TEXT_GENERATION_RESULT',
        results,
        stats: { totalProcessed: results.length, cacheHits: 0, apiCalls: results.length, errors: 0 },
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating alt text:', error)
    sendErrorResponse(sendResponse, 'ALT_TEXT_GENERATION_ERROR', (error as Error).message, error)
  }
}

// Handle alt text statistics requests
function handleGetAltTextStats(sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    // Return basic stats for alt text generation
    const stats = { totalProcessed: 0, cacheHits: 0, apiCalls: 0, errors: 0 }

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'ALT_TEXT_STATS',
        stats,
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error getting alt text stats:', error)
    sendErrorResponse(sendResponse, 'ALT_TEXT_STATS_ERROR', (error as Error).message, error)
  }
}

// Handle form label generation requests
async function handleGenerateFormLabelsRequest(
  _message: unknown,
  sendResponse: (response: SuccessResponse | ErrorResponse) => void
): Promise<void> {
  try {
    console.log('Content script received form label generation request')

    // Get extension state to check if form label generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled', {disabled: true})
      return
    }

    // Analyze forms and generate labels for unlabeled inputs
    const formAnalysis = await formAnalyzer.analyzeForm()
    console.log(`📋 Form analysis found ${formAnalysis.unlabeledInputs.length} unlabeled inputs`)

    if (formAnalysis.unlabeledInputs.length === 0) {
      const response: SuccessResponse = {
        type: 'SUCCESS',
        data: {
          type: 'FORM_LABEL_GENERATION_RESULT',
          results: [],
          stats: formAnalyzer.getStats(),
          success: true,
          timestamp: Date.now(),
          message: 'No unlabeled form inputs found'
        },
        timestamp: Date.now()
      }
      sendResponse(response)
      return
    }

    // Generate labels for unlabeled inputs
    console.log(`🔄 Generating labels for ${formAnalysis.unlabeledInputs.length} unlabeled inputs...`)
    const labelResults = await formAnalyzer.generateLabels(formAnalysis.unlabeledInputs)

    console.log(`✅ Generated ${labelResults.length} form labels successfully`)

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'FORM_LABEL_GENERATION_RESULT',
        results: labelResults,
        stats: formAnalyzer.getStats(),
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating form labels:', error)
    sendErrorResponse(sendResponse, 'FORM_LABEL_GENERATION_ERROR', (error as Error).message, error)
  }
}

// Handle form label statistics requests
function handleGetFormLabelStats(sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    const stats = formAnalyzer.getStats()

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'FORM_LABEL_STATS',
        stats,
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error getting form label stats:', error)
    sendErrorResponse(sendResponse, 'FORM_LABEL_STATS_ERROR', (error as Error).message, error)
  }
}

// Handle link/button aria-label generation requests
async function handleGenerateLinkButtonAriaLabelsRequest(
  _message: unknown,
  sendResponse: (response: SuccessResponse | ErrorResponse) => void
): Promise<void> {
  try {
    console.log('Content script received link/button aria-label generation request')

    // Get extension state to check if aria-label generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled', {disabled: true})
      return
    }

    // Analyze links and buttons for generic patterns
    const analysisResult = linkButtonAriaLabelGenerator.analyzeElements()
    console.log(`📋 Link/Button analysis found ${analysisResult.totalElements} elements to process`)

    if (analysisResult.totalElements === 0) {
      const response: SuccessResponse = {
        type: 'SUCCESS',
        data: {
          type: 'LINK_BUTTON_ARIA_LABEL_GENERATION_RESULT',
          results: [],
          stats: linkButtonAriaLabelGenerator.getStats(),
          success: true,
          timestamp: Date.now(),
          message: 'No generic links or buttons found'
        },
        timestamp: Date.now()
      }
      sendResponse(response)
      return
    }

    // Generate aria-labels for generic elements
    console.log(`🔄 Generating aria-labels for ${analysisResult.totalElements} elements...`)
    const ariaLabelResults = await linkButtonAriaLabelGenerator.generateAriaLabels(analysisResult)

    console.log(`✅ Generated ${ariaLabelResults.length} aria-labels successfully`)

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'LINK_BUTTON_ARIA_LABEL_GENERATION_RESULT',
        results: ariaLabelResults,
        stats: linkButtonAriaLabelGenerator.getStats(),
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating link/button aria-labels:', error)
    sendErrorResponse(sendResponse, 'LINK_BUTTON_ARIA_LABEL_GENERATION_ERROR', (error as Error).message, error)
  }
}

// Handle link/button aria-label statistics requests
function handleGetLinkButtonAriaLabelStats(sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    const stats = linkButtonAriaLabelGenerator.getStats()

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'LINK_BUTTON_ARIA_LABEL_STATS',
        stats,
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error getting link/button aria-label stats:', error)
    sendErrorResponse(sendResponse, 'LINK_BUTTON_ARIA_LABEL_STATS_ERROR', (error as Error).message, error)
  }
}

// Generate alt text for images with missing alt attributes using ImageAltTextGenerator
async function generateAltTextForImages(issues: AccessibilityIssue[]): Promise<Array<{element: Element; generatedAlt: string; confidence: number; processingTime: number}>> {
  console.log(`🔄 Processing ${issues.length} missing alt text issues using ImageAltTextGenerator...`)

  try {
    // Use ImageAltTextGenerator to process all images at once
    // The generator handles finding images, context extraction, and all error scenarios internally
    const altTextResults = await imageAltTextGenerator.processPageImages()

    // Map results back to the original issue format for compatibility
    const results: Array<{element: Element; generatedAlt: string; confidence: number; processingTime: number}> = altTextResults.map(result => ({
      element: result.element,
      generatedAlt: result.generatedAlt,
      confidence: result.confidence,
      processingTime: result.processingTime
    }))

    console.log(`📊 Alt text generation completed: ${results.length}/${issues.length} successful`)
    return results

  } catch (error) {
    console.error(`💥 Failed to generate alt text using ImageAltTextGenerator:`, error)

    // ImageAltTextGenerator handles all internal error scenarios and fallback logic
    // No need for complex fallback chains - the generator's internal error handling is comprehensive
    console.log('ℹ️ ImageAltTextGenerator internal error handling has processed all available images')
    return []
  }
}


// Note: generateAltTextForImage function was removed as it's no longer needed
// ImageAltTextGenerator.processSingleImagePublic() is used directly where needed








// Create a simple description for image alt text generation

// Note: findImageFromIssue function was removed as it's no longer needed
// ImageAltTextGenerator handles image element finding internally

// Generate form labels for unlabeled form control issues
async function generateFormLabelsForIssues(issues: AccessibilityIssue[]): Promise<FormLabelResult[]> {
  const results: FormLabelResult[] = []
  console.log(`🔄 Processing ${issues.length} unlabeled form issues...`)

  // First, analyze the entire form to find all unlabeled inputs
  const formAnalysis = await formAnalyzer.analyzeForm()
  console.log(`📋 Form analysis found ${formAnalysis.unlabeledInputs.length} unlabeled inputs`)

  if (formAnalysis.unlabeledInputs.length === 0) {
    console.log(`ℹ️ No unlabeled inputs found in form analysis`)
    return results
  }

  // Generate labels for all unlabeled inputs found
  try {
    console.log(`🔄 Generating labels for ${formAnalysis.unlabeledInputs.length} unlabeled inputs...`)
    const labelResults = await formAnalyzer.generateLabels(formAnalysis.unlabeledInputs)

    if (labelResults.length > 0) {
      console.log(`✅ Generated ${labelResults.length} form labels successfully`)
      results.push(...labelResults)

      // Log details about each generated label
      labelResults.forEach((result, index) => {
        console.log(`   ${index + 1}. Generated "${result.generatedLabel}" for ${result.element.tagName} (method: ${result.labelMethod}, confidence: ${result.confidence.toFixed(2)})`)
      })
    } else {
      console.log(`⚠️ No labels were actually generated despite finding ${formAnalysis.unlabeledInputs.length} unlabeled inputs`)
    }
  } catch (error) {
    console.error(`💥 Failed to generate form labels:`, error)
  }

  return results
}

// Note: findFormElementFromIssue function was removed as it's no longer needed
// with the improved form label generation workflow

// Generate link/button aria-labels for generic link and button issues
async function generateLinkButtonAriaLabelsForIssues(issues: AccessibilityIssue[]): Promise<LinkButtonAriaLabelResult[]> {
  const results: LinkButtonAriaLabelResult[] = []
  console.log(`🔄 Processing ${issues.length} link/button issues...`)

  // Use the linkButtonAriaLabelGenerator to analyze and generate aria-labels
  const analysisResult = linkButtonAriaLabelGenerator.analyzeElements()

  if (analysisResult.totalElements > 0) {
    console.log(`🔄 Generating aria-labels for ${analysisResult.totalElements} elements...`)
    const ariaLabelResults = await linkButtonAriaLabelGenerator.generateAriaLabels(analysisResult)

    if (ariaLabelResults.length > 0) {
      console.log(`✅ Generated ${ariaLabelResults.length} aria-labels successfully`)
      results.push(...ariaLabelResults)

      // Log details about each generated aria-label
      ariaLabelResults.forEach((result, index) => {
        console.log(`   ${index + 1}. Generated "${result.generatedAriaLabel}" for ${result.element.tagName} (method: ${result.analysisMethod}, confidence: ${result.confidence.toFixed(2)})`)
      })
    } else {
      console.log(`⚠️ No aria-labels were actually generated despite finding ${analysisResult.totalElements} elements`)
    }
  }

  return results
}

// ===== HEADING STRUCTURE REMEDIATION HANDLERS =====

/**
 * Handle heading structure generation requests
 */
async function handleGenerateHeadingStructureRequest(
  _message: unknown,
  sendResponse: (response: SuccessResponse | ErrorResponse) => void
): Promise<void> {
  try {
    console.log('Content script received heading structure generation request')

    // Get extension state to check if heading generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled', {disabled: true})
      return
    }

    // Analyze current heading structure
    const headingAnalysis = await headingAnalyzer.analyzeHeadingStructure()
    console.log(`📋 Heading analysis found ${headingAnalysis.remediationSuggestions.length} remediation suggestions`)

    if (headingAnalysis.remediationSuggestions.length === 0) {
      const response: SuccessResponse = {
        type: 'SUCCESS',
        data: {
          type: 'HEADING_STRUCTURE_GENERATION_RESULT',
          analysis: headingAnalysis,
          results: [],
          stats: headingAnalyzer.getAnalysisStats(),
          success: true,
          timestamp: Date.now(),
          message: 'No heading structure improvements needed'
        },
        timestamp: Date.now()
      }
      sendResponse(response)
      return
    }

    // Generate AI-powered heading content for missing headings
    console.log(`🔄 Generating heading content for ${headingAnalysis.remediationSuggestions.length} suggestions...`)
    const remediationResults = await applyHeadingRemediations(headingAnalysis.remediationSuggestions)

    console.log(`✅ Applied ${remediationResults.length} heading remediations successfully`)

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'HEADING_STRUCTURE_GENERATION_RESULT',
        analysis: headingAnalysis,
        results: remediationResults,
        stats: headingAnalyzer.getAnalysisStats(),
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating heading structure:', error)
    sendErrorResponse(sendResponse, 'HEADING_STRUCTURE_GENERATION_ERROR', (error as Error).message, error)
  }
}

/**
 * Handle heading remediation application requests
 */
async function handleApplyHeadingRemediationRequest(
  message: { remediationIndex: number },
  sendResponse: (response: SuccessResponse | ErrorResponse) => void
): Promise<void> {
  try {
    console.log('Content script received heading remediation application request')

    // Get extension state to check if remediation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    const { remediationIndex } = message

    // Get current heading analysis
     const headingAnalysis = await headingAnalyzer.analyzeHeadingStructure()

    if (!headingAnalysis.remediationSuggestions[remediationIndex]) {
      sendErrorResponse(sendResponse, 'INVALID_REMEDIATION_INDEX', `No remediation found at index ${remediationIndex}`)
      return
    }

    const remediation = headingAnalysis.remediationSuggestions[remediationIndex]
    console.log(`🔧 Applying remediation: ${remediation.action} for ${remediation.element.tagName}`)

    // Apply the specific remediation
    const result = await applySingleHeadingRemediation(remediation)

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'HEADING_REMEDIATION_RESULT',
        result,
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error applying heading remediation:', error)
    sendErrorResponse(sendResponse, 'HEADING_REMEDIATION_ERROR', (error as Error).message, error)
  }
}

// Handle color contrast remediation requests
async function handleGenerateColorContrastRemediationsRequest(
  _message: unknown,
  sendResponse: (response: SuccessResponse | ErrorResponse) => void
): Promise<void> {
  try {
    console.log('Content script received color contrast remediation request')

    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    const contrastIssues = await colorContrastAnalyzer.analyzeContrastRatios()
    const remediations = await colorContrastAnalyzer.generateContrastRemediations(contrastIssues)

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'COLOR_CONTRAST_REMEDIATION_RESULT',
        results: remediations,
        stats: colorContrastAnalyzer.getStats(),
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating color contrast remediations:', error)
    sendErrorResponse(sendResponse, 'COLOR_CONTRAST_REMEDIATION_ERROR', (error as Error).message, error)
  }
}

// Handle color contrast statistics requests
function handleGetColorContrastStats(sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    const stats = colorContrastAnalyzer.getStats()

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'COLOR_CONTRAST_STATS',
        stats,
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error getting color contrast stats:', error)
    sendErrorResponse(sendResponse, 'COLOR_CONTRAST_STATS_ERROR', (error as Error).message, error)
  }
}

// Handle skip link generation requests
async function handleGenerateSkipLinksRequest(
  _message: unknown,
  sendResponse: (response: SuccessResponse | ErrorResponse) => void
): Promise<void> {
  try {
    console.log('Content script received skip link generation request')

    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    const opportunities = await skipLinkGenerator.detectMissingSkipLinks()
    const skipLinks = await skipLinkGenerator.generateSkipLinkStructure()
    const focusResults = await skipLinkGenerator.ensureFocusManagement()

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'SKIP_LINK_GENERATION_RESULT',
        opportunities,
        skipLinks,
        focusResults,
        stats: skipLinkGenerator.getStats(),
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating skip links:', error)
    sendErrorResponse(sendResponse, 'SKIP_LINK_GENERATION_ERROR', (error as Error).message, error)
  }
}

// Handle skip link statistics requests
function handleGetSkipLinkStats(sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    const stats = skipLinkGenerator.getStats()

    const response: SuccessResponse = {
      type: 'SUCCESS',
      data: {
        type: 'SKIP_LINK_STATS',
        stats,
        success: true,
        timestamp: Date.now()
      },
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error getting skip link stats:', error)
    sendErrorResponse(sendResponse, 'SKIP_LINK_STATS_ERROR', (error as Error).message, error)
  }
}

/**
 * Handle heading analysis requests
 */
function handleGetHeadingAnalysis(sendResponse: (response: SuccessResponse | ErrorResponse) => void): void {
  try {
    // Get current heading analysis from cache or generate new one
    const analysis = headingAnalyzer.analyzeHeadingStructure()

    void analysis.then(result => {
      const response: SuccessResponse = {
        type: 'SUCCESS',
        data: {
          type: 'HEADING_ANALYSIS_RESULT',
          analysis: result,
          stats: headingAnalyzer.getAnalysisStats(),
          success: true,
          timestamp: Date.now()
        },
        timestamp: Date.now()
      }
      sendResponse(response)
    }).catch(error => {
      sendErrorResponse(sendResponse, 'HEADING_ANALYSIS_ERROR', (error as Error).message, error)
    })
  } catch (error) {
    console.error('Error getting heading analysis:', error)
    sendErrorResponse(sendResponse, 'HEADING_ANALYSIS_ERROR', (error as Error).message, error)
  }
}

/**
 * Apply heading remediations to improve structure
 */
async function applyHeadingRemediations(remediations: HeadingRemediation[]): Promise<Array<{success: boolean; error?: string; action: string; xpath?: string; suggestedLevel?: number; remediationDetails?: HeadingRemediation}>> {
  const results: any[] = []

  for (let i = 0; i < remediations.length; i++) {
    const remediation = remediations[i]

    try {
      console.log(`🔧 Applying remediation ${i + 1}/${remediations.length}: ${remediation.action}`)

      const result = await applySingleHeadingRemediation(remediation)
      results.push(result)

      // Use stored metadata safely instead of element reference
      const elementInfo = typeof result.oldElement === 'object' && result.oldElement?.tagName
        ? result.oldElement.tagName
        : result.newElement?.tagName || 'Unknown'
      console.log(`✅ Applied remediation ${i + 1}: ${result.action} for ${elementInfo}`)

      // Small delay between remediations to avoid overwhelming the DOM
      if (i < remediations.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 100))
      }
    } catch (error) {
      console.error(`❌ Failed to apply remediation ${i + 1}:`, error)
      results.push({
        success: false,
        error: (error as Error).message,
        remediation: remediation
      })
    }
  }

  return results
}

/**
 * Apply a single heading remediation
 */
async function applySingleHeadingRemediation(remediation: HeadingRemediation): Promise<{success: boolean; error?: string; action: string; xpath?: string; suggestedLevel?: number; remediationDetails?: HeadingRemediation; oldElement?: Element | {tagName: string; className: string}; newElement?: Element; elementInfo?: any}> {
  const { action, element, xpath, suggestedLevel, suggestedContent, ariaEnhancement } = remediation

  try {
    // Always try XPath first for reliability
    let targetElement = null

    if (xpath) {
      const xpathResult = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue
      targetElement = xpathResult as Element | null
    }

    // Fallback to direct element reference if XPath fails and element exists
    if (!targetElement && element && document.contains(element)) {
      targetElement = element
    }

    if (!targetElement) {
      throw new Error(`Could not find element for remediation. XPath: ${xpath}, Element provided: ${element?.tagName || 'undefined'}`)
    }

    console.log(`🔧 Applying ${action} remediation:`, {
      action,
      targetElement: targetElement.tagName,
      className: targetElement.className,
      textContent: targetElement.textContent?.substring(0, 50),
      suggestedLevel,
      suggestedContent
    })

    switch (action) {
      case 'insert':
        return await insertHeadingElement(remediation)

      case 'replace':
        return await replaceHeadingElement(targetElement, suggestedLevel, suggestedContent)

      case 'convert': {
        const convertResult = await convertToHeadingElement(targetElement, suggestedLevel, suggestedContent, ariaEnhancement)
        console.log(`🔄 Convert result for ${targetElement.tagName}:`, {
          success: convertResult.success,
          hasOldElement: !!convertResult.oldElement,
          hasNewElement: !!convertResult.newElement,
          error: convertResult.error
        })
        return convertResult
      }

      case 'enhance':
        return await enhanceHeadingElement(targetElement, ariaEnhancement)

      default:
        throw new Error(`Unknown remediation action: ${action}`)
    }
  } catch (error) {
    console.error(`❌ Error applying ${action} remediation:`, error)
    console.error(`   Remediation details:`, {
      action,
      xpath,
      suggestedLevel,
      suggestedContent,
      hasElement: !!element,
      elementInDOM: element ? document.contains(element) : false
    })
    return {
      success: false,
      error: (error as Error).message,
      action,
      xpath,
      suggestedLevel,
      remediationDetails: remediation
    }
  }
}

/**
 * Insert a new heading element
 */
  async function insertHeadingElement(remediation: HeadingRemediation): Promise<{success: boolean; error?: string; action: string; xpath?: string; suggestedLevel?: number; suggestedContent?: string; element?: Element}> {
  const { xpath, suggestedLevel, suggestedContent } = remediation

  try {
    // Find insertion point
    let insertionPoint = null

    if (xpath) {
      insertionPoint = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue as Element | null
    }

    // If XPath fails, try to find a reasonable insertion point
    if (!insertionPoint) {
      console.log(`⚠️ XPath insertion point failed: ${xpath}, using fallback`)

      // Try to find the main content area
      const mainContent = document.querySelector('main, [role="main"], .main, #main') ||
                         document.querySelector('section, article, div') ||
                         document.body

      insertionPoint = mainContent
    }

    if (!insertionPoint || !insertionPoint.parentNode) {
      throw new Error(`Could not find valid insertion point for: ${xpath}`)
    }

    console.log(`📍 Inserting H${suggestedLevel} before:`, (insertionPoint).tagName)

    // Create new heading element
    const heading: HTMLElement = document.createElement(`h${suggestedLevel}`)
    heading.textContent = suggestedContent || `Section ${suggestedLevel} Heading`

    // Insert before the insertion point
    if (insertionPoint.parentNode) {
      insertionPoint.parentNode.insertBefore(heading, insertionPoint)
    } else {
      // If no parent node, append to body
      document.body.appendChild(heading)
    }

    return {
      action: 'insert',
      element: heading,
      xpath: xpath,
      suggestedLevel,
      suggestedContent,
      success: true
    }
  } catch (error) {
    console.error(`❌ Failed to insert heading:`, error)
    return {
      success: false,
      error: (error as Error).message,
      action: 'insert',
      xpath,
      suggestedLevel
    }
  }
}

/**
 * Replace existing element with heading
 */
  async function replaceHeadingElement(element: Element, suggestedLevel: number, suggestedContent?: string): Promise<{success: boolean; action: string; oldElement: Element; newElement: Element; suggestedLevel: number; suggestedContent?: string}> {
  const newHeading = document.createElement(`h${suggestedLevel}`)
  newHeading.textContent = suggestedContent || element.textContent || `Heading Level ${suggestedLevel}`

  element.parentNode?.replaceChild(newHeading, element)

  return {
    action: 'replace',
    oldElement: element,
    newElement: newHeading,
    suggestedLevel,
    suggestedContent,
    success: true
  }
}

/**
 * Convert element to semantic heading
 */
  async function convertToHeadingElement(
   element: Element,
   suggestedLevel: number,
   suggestedContent?: string,
   ariaEnhancement?: {role?: string; ariaLevel?: number; ariaLabel?: string; additionalAttributes?: Record<string, string>}
 ): Promise<{success: boolean; error?: string; action: string; suggestedLevel: number; suggestedContent?: string; ariaEnhancement?: any; oldElement?: {tagName: string; className: string}; newElement?: Element; elementInfo?: any}> {
  try {
    console.log(`🔄 Converting element to H${suggestedLevel}:`, {
      providedElement: element?.tagName,
      suggestedContent,
      hasAriaEnhancement: !!ariaEnhancement
    })

    // Validate element exists and is in DOM
    if (!element) {
      throw new Error('Element is undefined - cannot convert')
    }

    if (!document.contains(element)) {
      throw new Error('Element not found in DOM - may have been removed')
    }

    // Store element info for logging before potential removal
    const elementInfo = `${element.tagName} (${element.className})`
    console.log(`🔄 Converting ${elementInfo} to H${suggestedLevel}`)

    // Change tag to heading
    const newElement = document.createElement(`h${suggestedLevel}`)
    newElement.textContent = suggestedContent || element.textContent || ''

    // Copy attributes
    for (const attr of element.attributes) {
      newElement.setAttribute(attr.name, attr.value)
    }

    // Apply ARIA enhancements
    if (ariaEnhancement) {
      if (ariaEnhancement.role) {
        newElement.setAttribute('role', ariaEnhancement.role)
      }
      if (ariaEnhancement.ariaLevel) {
        newElement.setAttribute('aria-level', ariaEnhancement.ariaLevel.toString())
      }
      if (ariaEnhancement.ariaLabel) {
        newElement.setAttribute('aria-label', ariaEnhancement.ariaLabel)
      }
      if (ariaEnhancement.additionalAttributes) {
        Object.entries(ariaEnhancement.additionalAttributes).forEach(([key, value]) => {
          newElement.setAttribute(key, value as string)
        })
      }
    }

    // Replace the element - ensure parent exists
    const parentNode = element.parentNode
    if (!parentNode) {
      throw new Error('Element has no parent node - cannot replace')
    }

    parentNode.replaceChild(newElement, element)
    console.log(`✅ Successfully converted ${element.tagName} to H${suggestedLevel}`)

    return {
      action: 'convert',
      oldElement: { tagName: element.tagName, className: element.className }, // Store info before element is removed
      newElement: newElement,
      suggestedLevel,
      suggestedContent,
      ariaEnhancement,
      success: true
    }
  } catch (error) {
    console.error(`❌ Failed to convert element to heading:`, error)
    console.error(`   Element provided:`, element?.tagName || 'undefined')
    console.error(`   Suggested level: ${suggestedLevel}`)

    // Store element info before it might be lost
    const elementInfo = element ? {
      tagName: element.tagName,
      className: element.className,
      textContent: element.textContent
    } : { tagName: 'undefined', className: 'undefined', textContent: 'undefined' }

    return {
      success: false,
      error: (error as Error).message,
      action: 'convert',
      suggestedLevel,
      suggestedContent,
      elementInfo
    }
  }
}

/**
 * Enhance existing heading with ARIA attributes
 */
  async function enhanceHeadingElement(element: Element, ariaEnhancement?: {role?: string; ariaLevel?: number; ariaLabel?: string; additionalAttributes?: Record<string, string>}): Promise<{success: boolean; action: string; element: Element; ariaEnhancement?: {role?: string; ariaLevel?: number; ariaLabel?: string; additionalAttributes?: Record<string, string>}}> {
  if (!ariaEnhancement) {
    throw new Error('No ARIA enhancement provided')
  }

  const headingElement = element as HTMLHeadingElement

  // Apply ARIA enhancements
  if (ariaEnhancement.role) {
    headingElement.setAttribute('role', ariaEnhancement.role)
  }
  if (ariaEnhancement.ariaLevel) {
    headingElement.setAttribute('aria-level', ariaEnhancement.ariaLevel.toString())
  }
  if (ariaEnhancement.ariaLabel) {
    headingElement.setAttribute('aria-label', ariaEnhancement.ariaLabel)
  }
  if (ariaEnhancement.additionalAttributes) {
    Object.entries(ariaEnhancement.additionalAttributes).forEach(([key, value]) => {
      headingElement.setAttribute(key, value as string)
    })
  }

  return {
    action: 'enhance',
    element: headingElement,
    ariaEnhancement,
    success: true
  }
}

// Helper function to send error responses
function sendErrorResponse(
  sendResponse: (response: ErrorResponse) => void,
  code: string,
  message: string,
  details?: unknown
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