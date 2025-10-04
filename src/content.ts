// Content script for Magic ARIA Chrome extension
console.log('Magic ARIA content script loaded')

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  console.log('Content script received message:', message)

  if (message.type === 'START_SCAN') {
    scanForAccessibilityIssues().then((results) => {
      sendResponse(results)
    })
    return true // Keep the message channel open for async response
  }
})

// Scan the current page for accessibility issues
async function scanForAccessibilityIssues(): Promise<{
  success: boolean
  issues: AccessibilityIssue[]
  summary: ScanSummary
}> {
  try {
    console.log('Starting accessibility scan...')

    const issues: AccessibilityIssue[] = []
    const scanSummary: ScanSummary = {
      totalElements: 0,
      issuesFound: 0,
      scanTime: Date.now(),
    }

    // Get all elements on the page
    const allElements = document.querySelectorAll('*')
    scanSummary.totalElements = allElements.length

    // Scan for common accessibility issues
    for (const element of allElements) {
      const elementIssues = await scanElement(element as HTMLElement)
      issues.push(...elementIssues)
    }

    scanSummary.issuesFound = issues.length

    // Store results in extension storage
    await chrome.storage.local.set({
      lastScan: scanSummary.scanTime,
      issuesFound: scanSummary.issuesFound,
    })

    console.log(`Scan completed. Found ${issues.length} issues on page with ${scanSummary.totalElements} elements`)

    return {
      success: true,
      issues,
      summary: scanSummary,
    }
  } catch (error) {
    console.error('Error during accessibility scan:', error)
    return {
      success: false,
      issues: [],
      summary: {
        totalElements: 0,
        issuesFound: 0,
        scanTime: Date.now(),
      },
    }
  }
}

// Scan individual element for accessibility issues
async function scanElement(element: HTMLElement): Promise<AccessibilityIssue[]> {
  const issues: AccessibilityIssue[] = []

  // Check for missing alt text on images
  if (element.tagName === 'IMG' && (!element.hasAttribute('alt') || element.getAttribute('alt') === '')) {
    issues.push({
      type: 'missing-alt-text',
      severity: 'high',
      element: element.tagName.toLowerCase(),
      description: 'Image is missing alt text',
      suggestion: 'Add descriptive alt text to the image',
      location: getElementLocation(element),
    })
  }

  // Check for empty buttons
  if (element.tagName === 'BUTTON' && element.textContent?.trim() === '') {
    issues.push({
      type: 'empty-button',
      severity: 'medium',
      element: element.tagName.toLowerCase(),
      description: 'Button is empty or has no accessible name',
      suggestion: 'Add text content or aria-label to the button',
      location: getElementLocation(element),
    })
  }

  // Check for headings hierarchy
  if (/^H[1-6]$/.test(element.tagName)) {
    const headingLevel = parseInt(element.tagName.charAt(1))
    const previousHeading = findPreviousHeading(element)

    if (previousHeading && headingLevel > previousHeading + 1) {
      issues.push({
        type: 'heading-hierarchy',
        severity: 'medium',
        element: element.tagName.toLowerCase(),
        description: `Heading level ${headingLevel} skips levels after H${previousHeading}`,
        suggestion: 'Use proper heading hierarchy (H1 -> H2 -> H3, etc.)',
        location: getElementLocation(element),
      })
    }
  }

  // Check for color contrast (basic check)
  const colorContrast = checkColorContrast(element)
  if (!colorContrast.passed) {
    issues.push({
      type: 'color-contrast',
      severity: 'high',
      element: element.tagName.toLowerCase(),
      description: colorContrast.reason,
      suggestion: 'Ensure text has sufficient color contrast (4.5:1 for normal text, 3:1 for large text)',
      location: getElementLocation(element),
    })
  }

  return issues
}

// Helper function to get element location
function getElementLocation(element: HTMLElement): string {
  const selector = element.id ? `#${element.id}` : element.className ? `.${element.className.split(' ')[0]}` : element.tagName.toLowerCase()
  return `${selector} (line ${getApproximateLineNumber(element)})`
}

// Helper function to get approximate line number
function getApproximateLineNumber(element: HTMLElement): number {
  // This is a simplified approximation
  const elements = document.querySelectorAll('*')
  let lineNumber = 1

  for (const el of elements) {
    if (el === element) break
    lineNumber += Math.ceil(el.textContent?.length || 0 / 80) // Rough estimate
  }

  return Math.max(1, lineNumber)
}

// Helper function to find previous heading
function findPreviousHeading(currentHeading: HTMLElement): number | null {
  const allHeadings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
  let previousLevel: number | null = null

  for (const heading of allHeadings) {
    if (heading === currentHeading) break
    previousLevel = parseInt(heading.tagName.charAt(1))
  }

  return previousLevel
}

// Basic color contrast check
function checkColorContrast(element: HTMLElement): { passed: boolean; reason: string } {
  const styles = window.getComputedStyle(element)
  const color = styles.color
  const backgroundColor = styles.backgroundColor

  // This is a very basic check - in a real implementation,
  // you'd use a proper color contrast calculation library
  if (color === 'rgb(255, 255, 255)' && backgroundColor === 'rgb(0, 0, 0)') {
    return { passed: true, reason: 'Good contrast' }
  }

  return {
    passed: false,
    reason: `Potentially low contrast: text color ${color}, background ${backgroundColor}`
  }
}

// Type definitions
interface AccessibilityIssue {
  type: string
  severity: 'low' | 'medium' | 'high'
  element: string
  description: string
  suggestion: string
  location: string
}

interface ScanSummary {
  totalElements: number
  issuesFound: number
  scanTime: number
}