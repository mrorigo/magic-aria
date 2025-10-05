/**
 * Skip Link Generator for Magic ARIA Chrome extension
 * Handles AI-powered skip link detection and generation for better keyboard navigation
 */

import type {
  SkipLinkOpportunity,
  SkipLinkElement,
  SkipLinkCacheEntry,
  SkipLinkGenerationOptions,
  SkipLinkProcessingStats
} from './types.js'

// Create a simple cache interface for skip link analysis
interface SkipLinkCache {
  get(key: string): SkipLinkCacheEntry | null;
  set(key: string, entry: Omit<SkipLinkCacheEntry, 'timestamp' | 'expiresAt'>): void;
  clear(): void;
  cleanup(): void;
}

// Focus management result interface
interface FocusManagementResult {
  element: Element;
  action: string;
  success: boolean;
  details: string;
}

/**
 * Skip link cache implementation
 */
class SkipLinkCacheImpl implements SkipLinkCache {
  private cache = new Map<string, SkipLinkCacheEntry>()
  private readonly CACHE_DURATION = 24 * 60 * 60 * 1000 // 24 hours

  get(key: string): SkipLinkCacheEntry | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }

    return entry
  }

  set(key: string, entry: Omit<SkipLinkCacheEntry, 'timestamp' | 'expiresAt'>): void {
    const cacheEntry: SkipLinkCacheEntry = {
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
 * Skip link generator for enhanced keyboard navigation
 */
export class SkipLinkGenerator {
  private cache: SkipLinkCache = new SkipLinkCacheImpl()
  private stats: SkipLinkProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0,
    opportunitiesFound: 0,
    skipLinksGenerated: 0,
    targetAreas: {
      'main': 0,
      'navigation': 0,
      'content': 0
    }
  }

  private processingTimes: number[] = []

  constructor(_options?: SkipLinkGenerationOptions) {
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
   * Detect missing skip links on the current page
   */
  async detectMissingSkipLinks(): Promise<SkipLinkOpportunity[]> {
    const startTime = performance.now()

    try {
      console.log('🔍 SkipLinkGenerator: Starting skip link detection...')

      // Generate cache key for page analysis
      const cacheKey = this.generatePageCacheKey()
      const cached = this.cache.get(cacheKey)

      if (cached && cached.opportunities) {
        console.log('🎯 CACHE HIT! Using cached skip link analysis')
        this.stats.cacheHits++
        return cached.opportunities
      }

      // Find potential skip link opportunities
      const opportunities = await this.analyzePageForSkipLinks()

      console.log(`✅ SkipLinkGenerator: Found ${opportunities.length} skip link opportunities`)

      // Cache the results
      this.cache.set(cacheKey, {
        opportunities,
        skipLinks: [],
        url: window.location.href,
        hasMainContent: this.hasMainContent()
      })

      const processingTime = performance.now() - startTime
      this.processingTimes.push(processingTime)
      this.updateAverageProcessingTime()
      this.stats.totalProcessed++
      this.stats.opportunitiesFound += opportunities.length

      return opportunities

    } catch (error) {
      console.error('Error during skip link detection:', error)
      this.stats.errors++
      return []
    }
  }

  /**
    * Analyze page for skip link opportunities
    */
  private async analyzePageForSkipLinks(): Promise<SkipLinkOpportunity[]> {
    const opportunities: SkipLinkOpportunity[] = []

    try {
      // Detect main content areas using multiple methods
      const mainContentAreas = await this.detectMainContentAreas()
      for (const area of mainContentAreas) {
        opportunities.push(area)
      }

      // Detect navigation areas
      const navigationAreas = await this.detectNavigationAreas()
      for (const area of navigationAreas) {
        opportunities.push(area)
      }

      // Detect complementary content
      const complementaryAreas = await this.detectComplementaryContent()
      for (const area of complementaryAreas) {
        opportunities.push(area)
      }

    } catch (error) {
      console.error('Error detecting skip link opportunities:', error)
      this.stats.errors++
    }

    return opportunities
  }

  /**
   * Find main content area
   */
  private findMainContent(): Element | null {
    // Look for main landmark
    const mainSelectors = [
      'main',
      '[role="main"]',
      '.main',
      '#main',
      '.content',
      '#content',
      'article',
      '[role="article"]'
    ]

    for (const selector of mainSelectors) {
      const element = document.querySelector(selector)
      if (element) {
        return element
      }
    }

    return null
  }

  /**
   * Check if page has main content
   */
  private hasMainContent(): boolean {
    return this.findMainContent() !== null
  }

 // Removed old methods - replaced with enhanced versions above

 // Removed old methods - replaced with enhanced versions above

 // Removed duplicate - using enhanced version above

 // Removed old method - replaced with enhanced version above

  /**
   * Generate implementation code for skip link
   */
  private generateSkipLinkImplementation(opportunity: SkipLinkOpportunity): string {
    return `<!-- Skip link implementation -->
<a href="#${opportunity.targetElement.id || 'main'}" class="skip-link">
  ${opportunity.suggestedText}
</a>

<style>
.skip-link {
  position: absolute;
  top: -40px;
  left: 6px;
  background: #000;
  color: #fff;
  padding: 8px;
  text-decoration: none;
  border-radius: 0 0 4px 4px;
  z-index: 1000;
  transition: top 0.3s;
}

.skip-link:focus {
  top: 0;
}
</style>`
  }

 // Removed duplicate - using enhanced version above

 // Removed duplicate - using enhanced version above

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
   * Get approximate line number for element
   */
  private getElementLineNumber(element: Element): number {
    // This is an approximation - in a real implementation you might use a more sophisticated method
    const rect = element.getBoundingClientRect()
    return Math.floor(rect.top / 20) + 1 // Rough estimate based on viewport position
  }

  /**
   * Generate page-level cache key
   */
  private generatePageCacheKey(): string {
    const url = window.location.href
    const timestamp = Math.floor(Date.now() / (1000 * 60 * 60)) // Hour-based cache
    return `skiplink_${url}_${timestamp}`.substring(0, 150)
  }

  /**
   * Detect main content areas using multiple methods
   */
  private async detectMainContentAreas(): Promise<SkipLinkOpportunity[]> {
    const opportunities: SkipLinkOpportunity[] = []

    // Method 1: Look for semantic main element
    const mainElement = document.querySelector('main')
    if (mainElement) {
      opportunities.push({
        type: 'missing-skip-link',
        severity: 'high',
        element: this.getElementSelector(mainElement),
        description: 'Page has main content area but no skip link for keyboard users',
        suggestion: 'Add a skip link to allow keyboard users to jump directly to main content',
        location: `Main content area at line ${this.getElementLineNumber(mainElement)}`,
        xpath: this.getElementXPath(mainElement),
        targetArea: 'main',
        suggestedText: 'Skip to main content',
        targetElement: mainElement,
        priority: 'high',
        insertionPoint: this.findSkipLinkInsertionPoint()
      })
    }

    // Method 2: Look for role="main"
    const roleMain = document.querySelector('[role="main"]')
    if (roleMain && roleMain !== mainElement) {
      opportunities.push({
        type: 'missing-skip-link',
        severity: 'high',
        element: this.getElementSelector(roleMain),
        description: 'Page has main content area (role="main") but no skip link for keyboard users',
        suggestion: 'Add a skip link to allow keyboard users to jump directly to main content',
        location: `Main content area at line ${this.getElementLineNumber(roleMain)}`,
        xpath: this.getElementXPath(roleMain),
        targetArea: 'main',
        suggestedText: 'Skip to main content',
        targetElement: roleMain,
        priority: 'high',
        insertionPoint: this.findSkipLinkInsertionPoint()
      })
    }

    // Method 3: Use heading structure to identify main content
    const mainContentFromHeadings = this.detectMainContentFromHeadings()
    for (const content of mainContentFromHeadings) {
      if (!opportunities.some(opp => opp.targetElement === content.targetElement)) {
        opportunities.push(content)
      }
    }

    return opportunities
  }

  /**
   * Detect navigation areas
   */
  private async detectNavigationAreas(): Promise<SkipLinkOpportunity[]> {
    const opportunities: SkipLinkOpportunity[] = []

    // Method 1: Look for semantic nav elements
    const navElements = document.querySelectorAll('nav')
    for (const nav of navElements) {
      if (this.isSubstantialNavigation(nav)) {
        opportunities.push({
          type: 'missing-skip-link',
          severity: 'medium',
          element: this.getElementSelector(nav),
          description: 'Page has substantial navigation area without skip link',
          suggestion: 'Add skip link to allow keyboard users to skip this navigation section',
          location: `Navigation area at line ${this.getElementLineNumber(nav)}`,
          xpath: this.getElementXPath(nav),
          targetArea: 'navigation',
          suggestedText: 'Skip to navigation',
          targetElement: nav,
          priority: 'medium',
          insertionPoint: this.findSkipLinkInsertionPoint()
        })
      }
    }

    // Method 2: Look for role="navigation"
    const roleNav = document.querySelectorAll('[role="navigation"]')
    for (const nav of roleNav) {
      if (!opportunities.some(opp => opp.targetElement === nav) && this.isSubstantialNavigation(nav)) {
        opportunities.push({
          type: 'missing-skip-link',
          severity: 'medium',
          element: this.getElementSelector(nav),
          description: 'Page has navigation area (role="navigation") without skip link',
          suggestion: 'Add skip link to allow keyboard users to skip this navigation section',
          location: `Navigation area at line ${this.getElementLineNumber(nav)}`,
          xpath: this.getElementXPath(nav),
          targetArea: 'navigation',
          suggestedText: 'Skip to navigation',
          targetElement: nav,
          priority: 'medium',
          insertionPoint: this.findSkipLinkInsertionPoint()
        })
      }
    }

    return opportunities
  }

  /**
   * Detect complementary content
   */
  private async detectComplementaryContent(): Promise<SkipLinkOpportunity[]> {
    const opportunities: SkipLinkOpportunity[] = []

    // Look for aside, sidebar, complementary content
    const complementarySelectors = [
      'aside',
      '[role="complementary"]',
      '.sidebar',
      '.complementary',
      '#sidebar'
    ]

    for (const selector of complementarySelectors) {
      const elements = document.querySelectorAll(selector)
      for (const element of elements) {
        if (this.isContentElement(element) && this.hasSubstantialContent(element)) {
          opportunities.push({
            type: 'missing-skip-link',
            severity: 'low',
            element: this.getElementSelector(element),
            description: 'Page has sidebar/complementary content that could benefit from skip link',
            suggestion: 'Add skip link for better keyboard navigation of sidebar content',
            location: `Complementary content at line ${this.getElementLineNumber(element)}`,
            xpath: this.getElementXPath(element),
            targetArea: 'content',
            suggestedText: 'Skip to sidebar',
            targetElement: element,
            priority: 'low',
            insertionPoint: this.findSkipLinkInsertionPoint()
          })
        }
      }
    }

    return opportunities
  }

  /**
   * Detect main content from headings
   */
  private detectMainContentFromHeadings(): SkipLinkOpportunity[] {
    const opportunities: SkipLinkOpportunity[] = []
    const h1Elements = document.querySelectorAll('h1')

    // If there's an H1, the content after it might be main content
    for (const h1 of h1Elements) {
      const nextElement = h1.nextElementSibling
      if (nextElement && this.isContentElement(nextElement)) {
        opportunities.push({
          type: 'missing-skip-link',
          severity: 'high',
          element: this.getElementSelector(nextElement),
          description: 'Page has H1 followed by content that could be main content area',
          suggestion: 'Add a skip link to allow keyboard users to jump directly to main content',
          location: `Main content area at line ${this.getElementLineNumber(nextElement)}`,
          xpath: this.getElementXPath(nextElement),
          targetArea: 'main',
          suggestedText: 'Skip to main content',
          targetElement: nextElement,
          priority: 'high',
          insertionPoint: this.findSkipLinkInsertionPoint()
        })
      }
    }

    return opportunities
  }

  /**
   * Generate skip link structure for implementation
   */
  async generateSkipLinkStructure(): Promise<SkipLinkElement[]> {
    const skipLinks: SkipLinkElement[] = []

    try {
      const opportunities = await this.detectMissingSkipLinks()

      for (const opportunity of opportunities) {
        const skipLink = await this.generateSkipLink(opportunity)
        if (skipLink) {
          skipLinks.push(skipLink)
        }
      }

    } catch (error) {
      console.error('Error generating skip link structure:', error)
      this.stats.errors++
    }

    return skipLinks
  }

  /**
   * Generate skip link for a specific opportunity
   */
  private async generateSkipLink(opportunity: SkipLinkOpportunity): Promise<SkipLinkElement | null> {
    try {
      // Generate unique ID for target element
      const targetId = this.generateTargetId(opportunity.targetElement)

      // Apply ID to target element if it doesn't have one
      if (!opportunity.targetElement.id) {
        opportunity.targetElement.id = targetId
      }

      // Generate insertion point (usually after body tag or first heading)
      const insertionPoint = this.findSkipLinkInsertionPoint()

      return {
        text: opportunity.suggestedText,
        href: `#${opportunity.targetElement.id}`,
        targetElement: opportunity.targetElement,
        insertionPoint: insertionPoint,
        targetId,
        cssClasses: ['skip-link'],
        implementation: this.generateSkipLinkImplementation(opportunity)
      }

    } catch (error) {
      console.error('Error generating individual skip link:', error)
      return null
    }
  }

  /**
   * Generate unique target ID
   */
  private generateTargetId(element: Element): string {
    // Generate unique ID based on element type and content
    const baseId = `${element.tagName.toLowerCase()}-${Date.now()}`
    let uniqueId = baseId
    let counter = 1

    while (document.getElementById(uniqueId)) {
      uniqueId = `${baseId}-${counter}`
      counter++
    }

    return uniqueId
  }

 // Removed old method - using enhanced version above

  /**
   * Ensure focus management for skip links
   */
  async ensureFocusManagement(): Promise<FocusManagementResult[]> {
    const results: FocusManagementResult[] = []

    try {
      const skipLinks = await this.generateSkipLinkStructure()

      for (const skipLink of skipLinks) {
        const focusResult = await this.ensureSkipLinkFocus(skipLink)
        results.push(focusResult)
      }

    } catch (error) {
      console.error('Error ensuring focus management:', error)
      this.stats.errors++
    }

    return results
  }

  /**
   * Ensure skip link focus
   */
  private async ensureSkipLinkFocus(skipLink: SkipLinkElement): Promise<FocusManagementResult> {
    try {
      // Ensure target element is focusable
      const targetFocusable = this.makeElementFocusable(skipLink.targetElement)

      // Ensure skip link is properly focusable
      const skipLinkFocusable = await this.createFocusableSkipLink(skipLink)

      return {
        element: skipLink.targetElement,
        action: 'focusable',
        success: targetFocusable && skipLinkFocusable,
        details: `Made target element focusable for skip link ${skipLink.text}`
      }

    } catch (error) {
      console.error('Error ensuring skip link focus:', error)
      return {
        element: skipLink.targetElement,
        action: 'focusable',
        success: false,
        details: `Failed to make target element focusable: ${error instanceof Error ? error.message : 'Unknown error'}`
      }
    }
  }

  /**
   * Make element focusable
   */
  private makeElementFocusable(element: Element): boolean {
    try {
      // Add tabindex if element is not naturally focusable
      if (!this.isNaturallyFocusable(element)) {
        (element as HTMLElement).setAttribute('tabindex', '-1')
      }

      return true
    } catch (error) {
      console.error('Error making element focusable:', error)
      return false
    }
  }

  /**
   * Check if element is naturally focusable
   */
  private isNaturallyFocusable(element: Element): boolean {
    const focusableSelectors = [
      'a[href]',
      'button',
      'input',
      'select',
      'textarea',
      '[tabindex]:not([tabindex="-1"])',
      '[contenteditable="true"]'
    ]

    return focusableSelectors.some(selector => element.matches(selector))
  }

  /**
   * Create focusable skip link
   */
  private async createFocusableSkipLink(skipLink: SkipLinkElement): Promise<boolean> {
    try {
      // Create a skip link element that can receive focus
      const skipLinkElement = document.createElement('a')
      skipLinkElement.href = skipLink.href
      skipLinkElement.textContent = skipLink.text
      skipLinkElement.className = 'skip-link'

      // Style the skip link for accessibility
      Object.assign(skipLinkElement.style, {
        position: 'absolute',
        left: '-9999px',
        width: '1px',
        height: '1px',
        overflow: 'hidden',
        zIndex: '9999'
      })

      // Add focus styles
      skipLinkElement.addEventListener('focus', () => {
        Object.assign(skipLinkElement.style, {
          position: 'static',
          width: 'auto',
          height: 'auto',
          overflow: 'visible',
          backgroundColor: '#000',
          color: '#fff',
          padding: '8px',
          textDecoration: 'none'
        })
      })

      skipLinkElement.addEventListener('blur', () => {
        Object.assign(skipLinkElement.style, {
          position: 'absolute',
          left: '-9999px',
          width: '1px',
          height: '1px',
          overflow: 'hidden'
        })
      })

      // Insert at the insertion point
      skipLink.insertionPoint.parentNode?.insertBefore(skipLinkElement, skipLink.insertionPoint)

      return true
    } catch (error) {
      console.error('Error creating focusable skip link:', error)
      return false
    }
  }

  /**
   * Check if element is a content element
   */
  private isContentElement(element: Element): boolean {
    const contentTags = ['div', 'section', 'article', 'main', 'p', 'ul', 'ol', 'table']
    return contentTags.includes(element.tagName.toLowerCase())
  }

  /**
   * Check if element has substantial content
   */
  private hasSubstantialContent(element: Element): boolean {
    const textLength = element.textContent?.trim().length || 0
    const rect = element.getBoundingClientRect()

    // Consider element substantial if it has lots of text or takes up significant viewport space
    return textLength >= 200 || rect.height >= 400
  }


  /**
   * Check if navigation is substantial enough for a skip link
   */
 private isSubstantialNavigation(nav: Element): boolean {
   const linkCount = nav.querySelectorAll('a').length
   const textLength = nav.textContent?.trim().length || 0

   // Consider navigation substantial if it has many links or lots of text
   return linkCount >= 3 || textLength >= 100
 }

 /**
  * Find appropriate insertion point for skip links
  */
 private findSkipLinkInsertionPoint(): Element {
   // Look for existing skip links container
   const existingSkipContainer = document.querySelector('.skip-links, .skip-nav')
   if (existingSkipContainer) {
     return existingSkipContainer
   }

   // Look for body start
   return document.body
 }


  /**
    * Update average processing time
    */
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
  getStats(): SkipLinkProcessingStats {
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
      opportunitiesFound: 0,
      skipLinksGenerated: 0,
      targetAreas: {
        'main': 0,
        'navigation': 0,
        'content': 0
      }
    }
    this.processingTimes = []
  }

  /**
   * Validate the skip link generator configuration and dependencies
   */
  validate(): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = []
    const warnings: string[] = []

    try {
      // Check if we're in a browser environment
      if (typeof window === 'undefined') {
        errors.push('SkipLinkGenerator must be used in a browser environment')
      }

      // Check if DOM is available
      if (typeof document === 'undefined') {
        errors.push('DOM is not available')
      }

      // Validate cache functionality
      try {
        this.cache.get('test-key')
        this.cache.set('test-key', {
          opportunities: [],
          skipLinks: [],
          url: 'test-url',
          hasMainContent: false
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
export const skipLinkGenerator = new SkipLinkGenerator()

// Make debug functions available globally for testing
if (typeof window !== 'undefined') {
  (window as any).debugSkipLinkCache = () => {
    console.log('🔧 SKIP LINK CACHE DEBUG FUNCTIONS:')
    console.log('  window.skipLinkGenerator.getCacheStats() - Show cache statistics')
    console.log('  window.skipLinkGenerator.clearCache() - Clear all cached analyses')
    console.log('  window.debugSkipLinkKeys() - Show current cache keys')

    const stats = skipLinkGenerator.getCacheStats()
    console.log('📊 Current cache stats:', stats)
  }

  (window as any).debugSkipLinkKeys = () => {
    const stats = skipLinkGenerator.getCacheStats()
    console.log('🔑 Current cache keys:', stats.entries)
    console.log('📊 Cache size:', stats.size)
  }

  console.log('🔧 Debug functions loaded:')
  console.log('  window.debugSkipLinkCache() - Show skip link cache debug functions')
}