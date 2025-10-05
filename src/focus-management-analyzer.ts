/**
 * Focus Management Analyzer for Magic ARIA Chrome extension
 * Handles AI-powered focus management analysis and remediation suggestions
 */

import type {
  TabOrderIssue,
  FocusTrapIssue,
  FocusManagementCacheEntry,
  FocusManagementAnalysisOptions,
  FocusManagementProcessingStats,
  FocusTrapRemediation,
  FocusabilityIssue,
  FocusRemediation
} from './types.js'

// Create a simple cache interface for focus management analysis
interface FocusManagementCache {
  get(key: string): FocusManagementCacheEntry | null;
  set(key: string, entry: Omit<FocusManagementCacheEntry, 'timestamp' | 'expiresAt'>): void;
  clear(): void;
  cleanup(): void;
}

/**
 * Focus management cache implementation
 */
class FocusManagementCacheImpl implements FocusManagementCache {
  private cache = new Map<string, FocusManagementCacheEntry>()
  private readonly CACHE_DURATION = 24 * 60 * 60 * 1000 // 24 hours

  get(key: string): FocusManagementCacheEntry | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }

    return entry
  }

  set(key: string, entry: Omit<FocusManagementCacheEntry, 'timestamp' | 'expiresAt'>): void {
    const cacheEntry: FocusManagementCacheEntry = {
      ...entry,
      timestamp: Date.now(),
      expiresAt: Date.now() + this.CACHE_DURATION
    }
    this.cache.set(key, cacheEntry)
  }

  clear(): void {
    this.cache.clear()
  }

  cleanup(): void {
    const now = Date.now()
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key)
      }
    }
  }
}

/**
 * Focus management analyzer for accessibility compliance
 */
export class FocusManagementAnalyzer {
  private cache: FocusManagementCache = new FocusManagementCacheImpl()
  private stats: FocusManagementProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0,
    tabOrderIssuesFound: 0,
    focusTrapIssuesFound: 0,
    remediationsGenerated: 0
  }

  private processingTimes: number[] = []

  constructor(_options?: FocusManagementAnalysisOptions) {
  }

  /**
   * Get cache statistics for debugging
   */
  getCacheStats(): { size: number; entries: string[] } {
    // Access private cache for debugging (type assertion for development)
    const cacheImpl = this.cache as any
    if (cacheImpl && cacheImpl.cache instanceof Map) {
      return {
        size: cacheImpl.cache.size,
        entries: Array.from(cacheImpl.cache.keys()).slice(0, 10) as string[] // First 10 keys
      }
    }
    return { size: 0, entries: [] }
  }

  /**
    * Analyze tab order for accessibility issues
    */
   async analyzeTabOrder(): Promise<TabOrderIssue[]> {
     const issues: TabOrderIssue[] = []

     try {
       // Get all focusable elements in document order
       const focusableElements = this.getFocusableElements()

       console.log(`🔍 FOCUS: Found ${focusableElements.length} focusable elements`)

       // Analyze tab order for logical flow
       const tabOrderIssues = this.analyzeTabOrderFlow(focusableElements)
       issues.push(...tabOrderIssues)

       // Check for missing tabindex attributes
       const missingTabIndexIssues = this.analyzeMissingTabIndex(focusableElements)
       issues.push(...missingTabIndexIssues)

       // Check for incorrect tabindex values
       const incorrectTabIndexIssues = this.analyzeIncorrectTabIndex(focusableElements)
       issues.push(...incorrectTabIndexIssues)

     } catch (error) {
       console.error('Error analyzing tab order:', error)
       this.stats.errors++
     }

     return issues
   }

   private getFocusableElements(): HTMLElement[] {
     const focusableSelectors = [
       'a[href]',
       'button:not([disabled])',
       'input:not([disabled])',
       'select:not([disabled])',
       'textarea:not([disabled])',
       '[tabindex]:not([tabindex="-1"]):not([disabled])',
       '[contenteditable="true"]:not([disabled])',
       'details:not([disabled])',
       'summary:not([disabled])'
     ]

     const focusableElements: HTMLElement[] = []

     for (const selector of focusableSelectors) {
       const elements = document.querySelectorAll(selector)
       for (const element of elements) {
         if (this.isElementVisible(element as HTMLElement)) {
           focusableElements.push(element as HTMLElement)
         }
       }
     }

     // Sort by DOM position
     return focusableElements.sort((a, b) => {
       const positionA = this.getElementDomPosition(a)
       const positionB = this.getElementDomPosition(b)
       return positionA - positionB
     })
   }

   private getElementDomPosition(element: HTMLElement): number {
     const walker = document.createTreeWalker(
       document.body,
       NodeFilter.SHOW_ELEMENT,
       null
     )

     let position = 0
     let current: Node | null = walker.nextNode()

     while (current) {
       if (current === element) {
         return position
       }
       position++
       current = walker.nextNode()
     }

     return position
   }

   private analyzeTabOrderFlow(elements: HTMLElement[]): TabOrderIssue[] {
     const issues: TabOrderIssue[] = []

     for (let i = 0; i < elements.length - 1; i++) {
       const currentElement = elements[i]
       const nextElement = elements[i + 1]

       const currentPos = this.getElementScreenPosition(currentElement)
       const nextPos = this.getElementScreenPosition(nextElement)

       // Check if tab order makes visual sense
       const visualFlowIssue = this.analyzeVisualFlow(currentElement, nextElement, currentPos, nextPos)
       if (visualFlowIssue) {
         issues.push(visualFlowIssue)
       }
     }

     return issues
   }

   private getElementScreenPosition(element: HTMLElement): { x: number; y: number; width: number; height: number } {
     const rect = element.getBoundingClientRect()
     return {
       x: rect.left,
       y: rect.top,
       width: rect.width,
       height: rect.height
     }
   }

   private analyzeVisualFlow(
     current: HTMLElement,
     next: HTMLElement,
     currentPos: { x: number; y: number; width: number; height: number },
     nextPos: { x: number; y: number; width: number; height: number }
   ): TabOrderIssue | null {
     // Check for illogical vertical flow (next element is much higher on page)
     if (nextPos.y + nextPos.height < currentPos.y && Math.abs(nextPos.x - currentPos.x) > 100) {
       return {
         type: 'tab-order-issue',
         severity: 'medium',
         element: this.getElementSelector(next),
         elementReference: next,
         description: 'Tab order may not follow logical visual flow',
         suggestion: 'Ensure tab order follows visual layout from top to bottom, left to right',
         location: `Element at position (${nextPos.x}, ${nextPos.y})`,
         xpath: this.getElementXPath(next),
         currentTabIndex: this.getElementTabIndex(next),
         suggestedTabIndex: -1, // Suggest removing explicit tabindex
         issue: 'incorrect-order',
         affectedElements: [current, next]
       }
     }

     // Check for right-to-left flow issues
     if (nextPos.x < currentPos.x && nextPos.y > currentPos.y + currentPos.height + 50) {
       return {
         type: 'tab-order-issue',
         severity: 'medium',
         element: this.getElementSelector(next),
         elementReference: next,
         description: 'Tab order may not follow logical visual flow',
         suggestion: 'Ensure tab order follows visual layout from top to bottom, left to right',
         location: `Element at position (${nextPos.x}, ${nextPos.y})`,
         xpath: this.getElementXPath(next),
         currentTabIndex: this.getElementTabIndex(next),
         suggestedTabIndex: -1,
         issue: 'incorrect-order',
         affectedElements: [current, next]
       }
     }

     return null
   }

   private getElementTabIndex(element: HTMLElement): number {
     const tabIndex = element.getAttribute('tabindex')
     return tabIndex ? parseInt(tabIndex, 10) : 0
   }

   private analyzeMissingTabIndex(elements: HTMLElement[]): TabOrderIssue[] {
     const issues: TabOrderIssue[] = []

     for (const element of elements) {
       // Skip naturally focusable elements
       if (this.isNaturallyFocusable(element)) {
         continue
       }

       // Check for missing tabindex on interactive elements
       if (this.isInteractiveElement(element) && !element.hasAttribute('tabindex')) {
         issues.push({
           type: 'tab-order-issue',
           severity: 'medium',
           element: this.getElementSelector(element),
           elementReference: element,
           description: 'Interactive element needs explicit tab index for proper focus order',
           suggestion: 'Add positive tab index to establish correct focus order',
           location: `Element at position (${this.getElementPosition(element).x}, ${this.getElementPosition(element).y})`,
           xpath: this.getElementXPath(element),
           currentTabIndex: -1,
           suggestedTabIndex: 0,
           issue: 'missing-index',
           affectedElements: [element]
         })
       }
     }

     return issues
   }

   private analyzeIncorrectTabIndex(elements: HTMLElement[]): TabOrderIssue[] {
     const issues: TabOrderIssue[] = []

     for (const element of elements) {
       const tabIndex = this.getElementTabIndex(element)

       // Skip negative tabindex (programmatic focus only)
       if (tabIndex < 0) continue

       // Check for tabindex > 0 (should be avoided)
       if (tabIndex > 0) {
         issues.push({
           type: 'tab-order-issue',
           severity: 'low',
           element: this.getElementSelector(element),
           elementReference: element,
           description: 'Element has very high tab index value',
           suggestion: 'Use lower tab index values for better accessibility',
           location: `Element at position (${this.getElementPosition(element).x}, ${this.getElementPosition(element).y})`,
           xpath: this.getElementXPath(element),
           currentTabIndex: tabIndex,
           suggestedTabIndex: 0,
           issue: 'incorrect-order',
           affectedElements: [element]
         })
       }
     }

     return issues
   }

   private isElementVisible(element: HTMLElement): boolean {
     const style = window.getComputedStyle(element)
     return style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            element.offsetWidth > 0 &&
            element.offsetHeight > 0
   }

   private isInteractiveElement(element: HTMLElement): boolean {
     const interactiveTags = [
       'DIV', 'SPAN', 'LI', 'TD', 'TH'
     ]

     return interactiveTags.includes(element.tagName) &&
            (element.hasAttribute('onclick') ||
             element.hasAttribute('onkeydown') ||
             element.getAttribute('role') === 'button')
   }

   /**
    * Find all focusable elements on the page
    */
  private findFocusableElements(): HTMLElement[] {
    const focusableSelectors = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'textarea:not([disabled])',
      'select:not([disabled])',
      '[tabindex]:not([tabindex="-1"]):not([disabled])',
      '[contenteditable="true"]',
      'details',
      'summary'
    ]

    const focusableElements: HTMLElement[] = []

    focusableSelectors.forEach(selector => {
      const elements = Array.from(document.querySelectorAll(selector)) as HTMLElement[]
      focusableElements.push(...elements.filter(el => {
        // Filter elements that are visible and not disabled
        const rect = el.getBoundingClientRect()
        const isDisabled = el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true'
        return rect.width > 0 && rect.height > 0 && !isDisabled && this.isVisible(el)
      }))
    })

    return focusableElements
  }

  /**
   * Check if element is visible
   */
  private isVisible(element: HTMLElement): boolean {
    const style = window.getComputedStyle(element)
    return style.display !== 'none' &&
           style.visibility !== 'hidden' &&
           parseFloat(style.opacity) > 0 &&
           element.offsetWidth > 0 &&
           element.offsetHeight > 0
  }

  /**
   * Analyze tab order issues in focusable elements
   */
  // @ts-ignore: Method may be used for future enhancements
  private async analyzeTabOrderIssues(focusableElements: HTMLElement[]): Promise<TabOrderIssue[]> {
    const issues: TabOrderIssue[] = []

    try {
      // Sort elements by their current tab order
      const elementsWithTabIndex = focusableElements.map(el => ({
        element: el,
        tabIndex: this.getTabIndex(el),
        position: this.getElementPosition(el)
      }))

      // Check for missing tab indices where needed
      for (const item of elementsWithTabIndex) {
        if (this.needsExplicitTabIndex(item.element) && item.tabIndex === 0) {
          issues.push({
            type: 'tab-order-issue',
            severity: 'medium',
            element: this.getElementSelector(item.element),
            elementReference: item.element,
            description: 'Element needs explicit tab index for proper focus order',
            suggestion: 'Add positive tab index to establish correct focus order',
            location: `Element at position (${item.position.x}, ${item.position.y})`,
            xpath: this.getElementXPath(item.element),
            currentTabIndex: item.tabIndex,
            suggestedTabIndex: this.calculateSuggestedTabIndex(item.element, elementsWithTabIndex),
            issue: 'missing-index',
            affectedElements: [item.element]
          })
        }
      }

      // Check for logical discontinuities in tab order
      const logicalIssues = this.analyzeLogicalDiscontinuities(elementsWithTabIndex)
      issues.push(...logicalIssues)

      // Check for incorrect tab order values
      const incorrectOrderIssues = this.analyzeIncorrectTabOrder(elementsWithTabIndex)
      issues.push(...incorrectOrderIssues)

    } catch (error) {
      console.error('Error analyzing tab order issues:', error)
      this.stats.errors++
    }

    return issues
  }

  /**
   * Get tab index for element
   */
  private getTabIndex(element: HTMLElement): number {
    const tabIndex = element.getAttribute('tabindex')
    if (tabIndex === null) {
      // Elements that are naturally focusable have implicit tab index 0
      if (this.isNaturallyFocusable(element)) {
        return 0
      }
      return -1 // Not focusable
    }
    return parseInt(tabIndex, 10)
  }

  /**
   * Check if element is naturally focusable
   */
  private isNaturallyFocusable(element: HTMLElement): boolean {
    const naturallyFocusable = [
      'A', 'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT'
    ]

    if (naturallyFocusable.includes(element.tagName)) {
      return true
    }

    // Check for elements with contenteditable
    if (element.contentEditable === 'true') {
      return true
    }

    return false
  }

  /**
   * Check if element needs explicit tab index
   */
  private needsExplicitTabIndex(element: HTMLElement): boolean {
    // Elements that need explicit tab index for proper order
    return element.hasAttribute('role') && !this.isNaturallyFocusable(element)
  }

  /**
   * Get element position for logical order analysis
   */
  private getElementPosition(element: HTMLElement): { x: number; y: number } {
    const rect = element.getBoundingClientRect()
    return { x: rect.left, y: rect.top }
  }

  /**
   * Calculate suggested tab index for element
   */
  private calculateSuggestedTabIndex(element: HTMLElement, allElements: any[]): number {
    // Simple calculation based on position - in practice this would be more sophisticated
    const elementIndex = allElements.findIndex(item => item.element === element)
    return elementIndex + 1
  }

  /**
   * Analyze logical discontinuities in tab order
   */
  private analyzeLogicalDiscontinuities(elementsWithTabIndex: any[]): TabOrderIssue[] {
    const issues: TabOrderIssue[] = []

    try {
      // Sort by visual position (top to bottom, left to right)
      const sortedByPosition = [...elementsWithTabIndex].sort((a, b) => {
        if (Math.abs(a.position.y - b.position.y) > 50) {
          return a.position.y - b.position.y // Vertical position
        }
        return a.position.x - b.position.x // Horizontal position
      })

      // Compare visual order with tab order
      for (let i = 0; i < sortedByPosition.length - 1; i++) {
        const current = sortedByPosition[i]
        const next = sortedByPosition[i + 1]

        // If visual order doesn't match tab order significantly, it might be an issue
        const visualOrderIndex = i
        const tabOrderIndex = elementsWithTabIndex.findIndex(item => item.element === next.element)

        if (Math.abs(visualOrderIndex - tabOrderIndex) > 2) {
          issues.push({
            type: 'tab-order-issue',
            severity: 'low',
            element: this.getElementSelector(next.element),
            elementReference: next.element,
            description: 'Tab order may not follow logical visual flow',
            suggestion: 'Ensure tab order follows visual layout from top to bottom, left to right',
            location: `Element at position (${next.position.x}, ${next.position.y})`,
            xpath: this.getElementXPath(next.element),
            currentTabIndex: next.tabIndex,
            suggestedTabIndex: visualOrderIndex + 1,
            issue: 'logical-discontinuity',
            affectedElements: [current.element, next.element]
          })
        }
      }

    } catch (error) {
      console.error('Error analyzing logical discontinuities:', error)
    }

    return issues
  }

  /**
   * Analyze incorrect tab order values
   */
  private analyzeIncorrectTabOrder(elementsWithTabIndex: any[]): TabOrderIssue[] {
    const issues: TabOrderIssue[] = []

    try {
      for (const item of elementsWithTabIndex) {
        const tabIndex = item.tabIndex

        // Check for negative tab index on focusable elements
        if (tabIndex < 0 && this.shouldBeFocusable(item.element)) {
          issues.push({
            type: 'tab-order-issue',
            severity: 'high',
            element: this.getElementSelector(item.element),
            elementReference: item.element,
            description: 'Focusable element has negative tab index',
            suggestion: 'Use tab index 0 or positive value for focusable elements',
            location: `Element at position (${item.position.x}, ${item.position.y})`,
            xpath: this.getElementXPath(item.element),
            currentTabIndex: tabIndex,
            suggestedTabIndex: 0,
            issue: 'unfocusable',
            affectedElements: [item.element]
          })
        }

        // Check for very high tab index values
        if (tabIndex > 1000) {
          issues.push({
            type: 'tab-order-issue',
            severity: 'low',
            element: this.getElementSelector(item.element),
            elementReference: item.element,
            description: 'Element has very high tab index value',
            suggestion: 'Use lower tab index values for better accessibility',
            location: `Element at position (${item.position.x}, ${item.position.y})`,
            xpath: this.getElementXPath(item.element),
            currentTabIndex: tabIndex,
            suggestedTabIndex: Math.min(tabIndex, 100),
            issue: 'incorrect-order',
            affectedElements: [item.element]
          })
        }
      }

    } catch (error) {
      console.error('Error analyzing incorrect tab order:', error)
    }

    return issues
  }

  /**
   * Check if element should be focusable
   */
  private shouldBeFocusable(element: HTMLElement): boolean {
    // Elements that should generally be focusable
    if (this.isNaturallyFocusable(element)) {
      return true
    }

    // Elements with click handlers or interactive roles
    if (element.hasAttribute('onclick') || element.getAttribute('role') === 'button') {
      return true
    }

    return false
  }

  /**
   * Detect focus traps on the page
   */
  async detectFocusTraps(): Promise<FocusTrapIssue[]> {
    const issues: FocusTrapIssue[] = []

    try {
      // Find potential focus trap containers
      const containers = this.findPotentialFocusTraps()

      for (const container of containers) {
        const trapIssue = await this.analyzeFocusTrap(container)
        if (trapIssue) {
          issues.push(trapIssue)
        }
      }

    } catch (error) {
      console.error('Error detecting focus traps:', error)
      this.stats.errors++
    }

    return issues
  }

  private findPotentialFocusTraps(): HTMLElement[] {
    const containers: HTMLElement[] = []

    // Look for modal-like containers
    const modalSelectors = [
      '.modal',
      '.dialog',
      '.popup',
      '[role="dialog"]',
      '[role="alertdialog"]',
      '.lightbox',
      '.overlay'
    ]

    for (const selector of modalSelectors) {
      const elements = document.querySelectorAll(selector)
      for (const element of elements) {
        containers.push(element as HTMLElement)
      }
    }

    return containers
  }

  /**
   * Analyze focus trap issues in containers
   */
  // @ts-ignore: Method may be used for future enhancements
  private async analyzeFocusTraps(containers: HTMLElement[]): Promise<FocusTrapIssue[]> {
    const issues: FocusTrapIssue[] = []

    try {
      for (const container of containers) {
        const trapIssue = await this.analyzeFocusTrap(container)
        if (trapIssue) {
          issues.push(trapIssue)
        }
      }

    } catch (error) {
      console.error('Error analyzing focus traps:', error)
      this.stats.errors++
    }

    return issues
  }

  private async analyzeFocusTrap(container: HTMLElement): Promise<FocusTrapIssue | null> {
    try {
      const focusableElements = container.querySelectorAll(
        'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )

      if (focusableElements.length < 2) {
        return null // Not enough elements to create a trap
      }

      // Check if container has focus management
      const hasFocusManagement = this.hasFocusManagement(container)

      if (!hasFocusManagement) {
        return {
          type: 'focus-trap-issue',
          severity: 'high',
          element: this.getElementSelector(container),
          elementReference: container,
          description: `Focus trap detected with ${focusableElements.length} trapped elements and no exit points`,
          suggestion: 'Add escape mechanism to exit focus trap (Escape key or exit button)',
          location: `Container at position (${this.getElementPosition(container).x}, ${this.getElementPosition(container).y})`,
          xpath: this.getElementXPath(container),
          containerElement: container,
          trappedElements: Array.from(focusableElements) as HTMLElement[],
          exitPoints: 0,
          remediation: this.generateFocusTrapRemediation({
            type: 'focus-trap-issue',
            severity: 'high',
            element: this.getElementSelector(container),
            elementReference: container,
            description: `Focus trap detected with ${focusableElements.length} trapped elements and no exit points`,
            suggestion: 'Add escape mechanism to exit focus trap (Escape key or exit button)',
            location: `Container at position (${this.getElementPosition(container).x}, ${this.getElementPosition(container).y})`,
            xpath: this.getElementXPath(container),
            containerElement: container,
            trappedElements: Array.from(focusableElements) as HTMLElement[],
            exitPoints: 0,
            remediation: {
              type: 'add-exit-point',
              suggestion: 'Add Escape key handler and visible close button to exit focus trap',
              implementation: `Add JavaScript to handle Escape key and ensure focus returns to trigger element`,
              elementsToModify: [container],
              codeSuggestion: `// Add Escape key handler
 document.addEventListener('keydown', function(e) {
   if (e.key === 'Escape' && document.body.classList.contains('modal-open')) {
     closeModal();
   }
 });`,
              confidence: 0.8
            }
          })
        }
      }

      return null
    } catch (error) {
      console.error('Error analyzing focus trap:', error)
      return null
    }
  }

  /**
   * Find focusable elements within a container
   */
  // @ts-ignore: Method may be used for future enhancements
  private findFocusableElementsWithin(container: HTMLElement): HTMLElement[] {
    const focusableElements = this.findFocusableElements()
    return focusableElements.filter(el => container.contains(el))
  }

  /**
   * Count exit points in a focus trap
   */
  // @ts-ignore: Method may be used for future enhancements
  private countExitPoints(container: HTMLElement, trappedElements: HTMLElement[]): number {
    let exitPoints = 0

    // Check for Escape key handler
    if (this.hasEscapeKeyHandler(container)) {
      exitPoints++
    }

    // Check for explicit exit buttons
    const exitButtons = container.querySelectorAll('[aria-label*="close"], [aria-label*="exit"], .close, .exit')
    exitPoints += exitButtons.length

    // Check for focus outside container capability
    if (this.canFocusOutsideContainer(container, trappedElements)) {
      exitPoints++
    }

    return exitPoints
  }

  /**
   * Check if container has Escape key handler
   */
  private hasEscapeKeyHandler(container: HTMLElement): boolean {
    // Simple check - in practice this would be more sophisticated
    const body = document.body
    return body.hasAttribute('data-modal-open') || container.hasAttribute('data-trap-focus')
  }

  /**
   * Check if focus can escape the container
   */
  private canFocusOutsideContainer(container: HTMLElement, _trappedElements: HTMLElement[]): boolean {
    // Check if there are focusable elements outside the container
    const allFocusable = this.findFocusableElements()
    const externalFocusable = allFocusable.filter(el => !container.contains(el))

    return externalFocusable.length > 0
  }

  private hasFocusManagement(container: HTMLElement): boolean {
    // Check for focus management patterns
    const hasFocusTrap = container.querySelector('[data-focus-trap]') !== null
    const hasAutoFocus = container.querySelector('[autofocus]') !== null
    const hasEscapeHandler = container.hasAttribute('data-escape-handler')

    return hasFocusTrap || hasAutoFocus || hasEscapeHandler
  }



  /**
   * Validate focusable elements
   */
  async validateFocusableElements(): Promise<FocusabilityIssue[]> {
    const issues: FocusabilityIssue[] = []

    try {
      const focusableElements = this.getFocusableElements()

      for (const element of focusableElements) {
        const focusabilityIssue = this.validateElementFocusability(element)
        if (focusabilityIssue) {
          issues.push(focusabilityIssue)
        }
      }

    } catch (error) {
      console.error('Error validating focusable elements:', error)
      this.stats.errors++
    }

    return issues
  }

  private validateElementFocusability(element: HTMLElement): FocusabilityIssue | null {
    try {
      // Check for minimum touch target size (44x44px for WCAG AA)
      const rect = element.getBoundingClientRect()
      if (rect.width < 44 || rect.height < 44) {
        return {
          element,
          issue: 'touch-target-too-small',
          currentSize: `${rect.width}x${rect.height}`,
          minimumSize: '44x44',
          suggestion: 'Increase touch target size to at least 44x44 pixels'
        }
      }

      // Check for focus indicators
      const focusIndicatorIssue = this.validateFocusIndicator(element)
      if (focusIndicatorIssue) {
        return focusIndicatorIssue
      }

      return null
    } catch (error) {
      console.error('Error validating element focusability:', error)
      return null
    }
  }

  private validateFocusIndicator(element: HTMLElement): FocusabilityIssue | null {
    const computedStyle = window.getComputedStyle(element)
    const hasOutline = computedStyle.outline !== 'none' && computedStyle.outlineWidth !== '0px'
    const hasBorder = computedStyle.borderWidth !== '0px' && computedStyle.borderStyle !== 'none'
    const hasBoxShadow = computedStyle.boxShadow !== 'none'

    if (!hasOutline && !hasBorder && !hasBoxShadow) {
      return {
        element,
        issue: 'missing-focus-indicator',
        currentSize: 'none',
        minimumSize: 'visible outline or border',
        suggestion: 'Add visible focus indicator (outline, border, or box-shadow)'
      }
    }

    return null
  }

  /**
   * Generate focus remediations
   */
  async generateFocusRemediations(): Promise<FocusRemediation[]> {
    const remediations: FocusRemediation[] = []

    try {
      // Generate tab order remediations
      const tabOrderIssues = await this.analyzeTabOrder()
      for (const issue of tabOrderIssues) {
        const remediation = this.generateTabOrderRemediation(issue)
        if (remediation) {
          remediations.push(remediation)
        }
      }

      // Generate focus trap remediations
      const focusTrapIssues = await this.detectFocusTraps()
      for (const issue of focusTrapIssues) {
        const trapRemediation = this.generateFocusTrapRemediation(issue)
        if (trapRemediation) {
          // Convert FocusTrapRemediation to FocusRemediation format
          const remediation: FocusRemediation = {
            element: issue.containerElement,
            issue: 'missing-focus-management',
            remediation: 'add-focus-trap',
            suggestedFix: trapRemediation.suggestion,
            reasoning: 'Modal dialogs should manage focus to prevent keyboard users from accessing background content'
          }
          remediations.push(remediation)
        }
      }

    } catch (error) {
      console.error('Error generating focus remediations:', error)
      this.stats.errors++
    }

    return remediations
  }

  private generateTabOrderRemediation(issue: TabOrderIssue): FocusRemediation | null {
    try {
      const element = issue.elementReference

      switch (issue.issue) {
        case 'missing-index':
          return {
            element,
            issue: 'missing-tabindex',
            remediation: 'add-tabindex',
            suggestedFix: 'tabindex="0"',
            reasoning: 'Interactive element needs tabindex to be keyboard accessible'
          }

        case 'incorrect-order':
          if (issue.currentTabIndex > 0) {
            return {
              element,
              issue: 'positive-tabindex',
              remediation: 'remove-tabindex',
              suggestedFix: 'Remove explicit tabindex or set to 0',
              reasoning: 'Positive tabindex values should be avoided for logical tab order'
            }
          }
          break
      }

      return null
    } catch (error) {
      console.error('Error generating tab order remediation:', error)
      return null
    }
  }

  private generateFocusTrapRemediation(_issue: FocusTrapIssue): FocusTrapRemediation {
    return {
      type: 'add-exit-point',
      suggestion: 'Add Escape key handler and visible close button to exit focus trap',
      implementation: `Add JavaScript to handle Escape key and ensure focus returns to trigger element`,
      elementsToModify: [_issue.containerElement],
      codeSuggestion: `// Add Escape key handler
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape' && document.body.classList.contains('modal-open')) {
    closeModal();
  }
});`,
      confidence: 0.8
    }
  }

  /**
   * Get element selector
   */
  private getElementSelector(element: Element): string {
    if (element.id) return `#${element.id}`
    if (element.className) return `${element.tagName.toLowerCase()}.${element.className.split(' ')[0]}`
    return element.tagName.toLowerCase()
  }

  /**
   * Get element XPath
   */
  private getElementXPath(element: Element): string {
    if (element.id) return `//*[@id="${element.id}"]`

    const parts: string[] = []
    let current: Element | null = element

    while (current && current !== document.body && parts.length < 5) {
      let index = 0
      let sibling = current.previousElementSibling

      while (sibling) {
        if (sibling.tagName === current.tagName) index++
        sibling = sibling.previousElementSibling
      }

      const tagName = current.tagName.toLowerCase()
      parts.unshift(`${tagName}[${index + 1}]`)
      current = current.parentElement
    }

    return `/html/body/${parts.join('/')}`
  }

  /**
   * Generate page-level cache key
   */
  // @ts-ignore: Method may be used for future enhancements
  private generatePageCacheKey(): string {
    const url = window.location.href
    const timestamp = Math.floor(Date.now() / (1000 * 60 * 60)) // Hour-based cache
    return `focus_${url}_${timestamp}`.substring(0, 150)
  }

  /**
   * Update average processing time
   */
  // @ts-ignore: Method may be used for future enhancements
  private updateAverageProcessingTime(): void {
    if (this.processingTimes.length > 0) {
      this.stats.averageProcessingTime =
        this.processingTimes.reduce((sum, time) => sum + time, 0) / this.processingTimes.length

      // Keep only last 100 processing times for average calculation
      if (this.processingTimes.length > 100) {
        this.processingTimes = this.processingTimes.slice(-100)
      }
    }
  }

  /**
   * Get processing statistics
   */
  getStats(): FocusManagementProcessingStats {
    return { ...this.stats }
  }

  /**
   * Clear cache and reset statistics
   */
  clearCache(): void {
    this.cache.clear()
    this.stats = {
      totalProcessed: 0,
      cacheHits: 0,
      apiCalls: 0,
      errors: 0,
      averageProcessingTime: 0,
      tabOrderIssuesFound: 0,
      focusTrapIssuesFound: 0,
      remediationsGenerated: 0
    }
    this.processingTimes = []
  }

  /**
   * Validate the focus management analyzer configuration and dependencies
   */
  validate(): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = []
    const warnings: string[] = []

    try {
      // Check if we're in a browser environment
      if (typeof window === 'undefined') {
        errors.push('FocusManagementAnalyzer must be used in a browser environment')
      }

      // Check if DOM is available
      if (typeof document === 'undefined') {
        errors.push('DOM is not available')
      }

      // Validate cache functionality
      try {
        this.cache.get('test-key')
        this.cache.set('test-key', {
          tabOrderAnalysis: [],
          focusTrapAnalysis: [],
          url: 'test-url',
          elementCount: 0
        })
      } catch (cacheError) {
        errors.push(`Cache functionality failed: ${cacheError instanceof Error ? cacheError.message : 'Unknown error'}`)
      }

      // Check for required DOM APIs
      const requiredAPIs = ['querySelectorAll', 'querySelector', 'getElementById']
      for (const api of requiredAPIs) {
        if (!(api in document)) {
          errors.push(`Required DOM API not available: ${api}`)
        }
      }

      return {
        isValid: errors.length === 0,
        errors,
        warnings
      }
    } catch (error) {
      return {
        isValid: false,
        errors: [`Validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`],
        warnings: []
      }
    }
  }

  /**
   * Get system health status
   */
  getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'unhealthy'
    details: {
      cacheWorking: boolean
      domAvailable: boolean
      errorRate: number
      averageResponseTime: number
    }
  } {
    const validation = this.validate()
    const errorRate = this.stats.totalProcessed > 0 ?
      this.stats.errors / this.stats.totalProcessed : 0

    let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy'

    if (!validation.isValid || errorRate > 0.5) {
      status = 'unhealthy'
    } else if (errorRate > 0.1 || validation.warnings.length > 0) {
      status = 'degraded'
    }

    return {
      status,
      details: {
        cacheWorking: validation.errors.every(error => !error.includes('Cache')),
        domAvailable: typeof document !== 'undefined',
        errorRate,
        averageResponseTime: this.stats.averageProcessingTime
      }
    }
  }
}

// Export singleton instance
export const focusManagementAnalyzer = new FocusManagementAnalyzer()

// Make debug functions available globally for testing
if (typeof window !== 'undefined') {
  (window as any).debugFocusCache = () => {
    console.log('🔧 FOCUS MANAGEMENT CACHE DEBUG FUNCTIONS:')
    console.log('  window.focusManagementAnalyzer.getCacheStats() - Show cache statistics')
    console.log('  window.focusManagementAnalyzer.clearCache() - Clear all cached analyses')
    console.log('  window.debugFocusKeys() - Show current cache keys')

    const stats = focusManagementAnalyzer.getCacheStats()
    console.log('📊 Current cache stats:', stats)
  }

  (window as any).debugFocusKeys = () => {
    const stats = focusManagementAnalyzer.getCacheStats()
    console.log('🔑 Current cache keys:', stats.entries)
    console.log('📊 Cache size:', stats.size)
  }

  console.log('🔧 Debug functions loaded:')
  console.log('  window.debugFocusCache() - Show focus management cache debug functions')
}