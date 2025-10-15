/**
 * Link/Button Aria Label Generator for Magic ARIA Chrome extension
 * Handles AI-powered descriptive aria-label generation for generic links and buttons
 */

import type {
  LinkButtonAnalysisRequest,
  LinkButtonAnalysisResult,
  LinkButtonAriaLabelResult,
  LinkButtonCacheEntry,
  LinkButtonProcessingStats,
  NearbyElement,
  PageContext,
  AriaLabelGenerationOptions
} from './types.js'

import { PersistentCache } from './persistent-cache-client.js'

// Use persistent cache directly - no fallback mechanisms
type LinkButtonCache = PersistentCache<LinkButtonCacheEntry>

/**
 * Link/Button Aria Label Generator for context analysis and AI-powered label generation
 */
export class LinkButtonAriaLabelGenerator {
  private cache: LinkButtonCache = new PersistentCache<LinkButtonCacheEntry>(window.location.href)
  private stats: LinkButtonProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0,
    labelsGenerated: 0,
    patternsUsed: {
      'click-here': 0,
      'read-more': 0,
      'learn-more': 0,
      'generic-button': 0,
      'empty-button': 0,
      'link-with-href': 0,
      'context-based': 0,
      'ai-fallback': 0
    }
  }

  private processingTimes: number[] = []
  // private _options: AriaLabelGenerationOptions

  constructor(_options?: AriaLabelGenerationOptions) {
    // this._options = options || {}
  }

  /**
   * Analyze links and buttons for generic text patterns
   */
  analyzeElements(): LinkButtonAnalysisResult {
    try {
      console.log('🔍 LinkButtonAriaLabelGenerator: Starting link/button analysis...')

      const genericLinks: LinkButtonAnalysisRequest[] = []
      const genericButtons: LinkButtonAnalysisRequest[] = []

      // Find generic links based on patterns from PLAN.md
      const allLinks = document.querySelectorAll('a')
      console.log(`🔍 Found ${allLinks.length} total links on page`)

      for (const link of allLinks) {
        if (this.hasGenericLinkText(link)) {
          console.log(`🔗 Found generic link: "${link.textContent?.trim()}" -> ${link.href}`)
          const analysisRequest = this.createAnalysisRequest(link, 'link')
          genericLinks.push(analysisRequest)
        }
      }

      console.log(`✅ Found ${genericLinks.length} generic links to process`)

      // Find buttons without accessible names
      const allButtons = document.querySelectorAll('button')

      for (const button of allButtons) {
        // Skip if it's inside a form and has submit/reset type (let form analyzer handle these)
        const isInForm = button.closest('form')
        const buttonType = button.getAttribute('type') ?? 'button'

        if (isInForm && (buttonType === 'submit' || buttonType === 'reset')) {
          console.log(`⏭️ Skipping form ${buttonType} button (let form analyzer handle)`)
          continue // Let form analyzer handle form submit/reset buttons
        }

        if (this.needsAriaLabel(button)) {
          console.log(`🔘 Processing button:`, {
            tagName: button.tagName,
            type: buttonType,
            text: button.textContent?.trim(),
            isInForm: !!isInForm,
            hasAriaLabel: button.hasAttribute('aria-label'),
            hasAriaLabelledBy: button.hasAttribute('aria-labelledby')
          })
          const analysisRequest = this.createAnalysisRequest(button, 'button')
          genericButtons.push(analysisRequest)
        } else {
          console.log(`⏭️ Button already has accessible name or doesn't need label:`, {
            text: button.textContent?.trim(),
            hasAriaLabel: button.hasAttribute('aria-label'),
            hasAriaLabelledBy: button.hasAttribute('aria-labelledby')
          })
        }
      }

      console.log(`📊 LinkButtonAriaLabelGenerator: Found elements:`)
      console.log(`   🔗 Generic links: ${genericLinks.length}`)
      console.log(`   🔘 Generic buttons: ${genericButtons.length}`)

      return {
        genericLinks,
        genericButtons,
        totalElements: genericLinks.length + genericButtons.length,
        analysisTimestamp: Date.now()
      }
    } catch (error) {
      console.error('Error during link/button analysis:', error)
      return {
        genericLinks: [],
        genericButtons: [],
        totalElements: 0,
        analysisTimestamp: Date.now(),
        error: error instanceof Error ? error.message : 'Unknown analysis error'
      }
    }
  }

  /**
   * Check if link has generic text
   */
  private hasGenericLinkText(element: HTMLAnchorElement): boolean {
    const text = element.textContent?.toLowerCase().trim()
    // Focus on the basic patterns used in the test page
    const genericTexts = /^(click here|read more|learn|here|more|download)$/i
    return genericTexts.test(text || '')
  }

  /**
   * Check if button needs aria-label enhancement
   */
  private needsAriaLabel(element: HTMLButtonElement): boolean {
    // Skip if already has accessible name
    if (element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby')) {
      console.log(`⏭️ Button already has aria-label: ${element.getAttribute('aria-label')}`)
      return false
    }

    // Skip if has value attribute (for input[type="button"])
    if (element.tagName === 'INPUT' && (element as HTMLInputElement).value?.trim()) {
      console.log(`⏭️ Input button has value: ${(element as HTMLInputElement).value}`)
      return false
    }

    // Skip if it's a submit button with a value (form analyzer should handle these)
    if (element.tagName === 'INPUT' && (element as HTMLInputElement).type === 'submit' && (element as HTMLInputElement).value) {
      console.log(`⏭️ Submit input with value (form analyzer handles)`)
      return false
    }

    // Skip if it's a submit button in a form (form analyzer should handle these)
    const isInForm = element.closest('form')
    const buttonType = element.getAttribute('type') ?? 'button'
    if (isInForm && (buttonType === 'submit' || buttonType === 'reset')) {
      console.log(`⏭️ Form ${buttonType} button (form analyzer handles)`)
      return false
    }

    // For buttons with generic text, we can enhance them with aria-labels
    const textContent = element.textContent?.trim()
    const genericTexts = /^(submit|save|send|click|button|go|ok|cancel|close|open|download|upload)$/i

    if (textContent && genericTexts.test(textContent)) {
      console.log(`✅ Button has generic text and can be enhanced: "${textContent}"`)
      return true
    }

    // For empty buttons, definitely needs aria-label
    if (!textContent || textContent === '') {
      console.log(`✅ Button is empty and needs aria-label`)
      return true
    }

    console.log(`⏭️ Button has specific text content: "${textContent}"`)
    return false
  }

  /**
   * Create analysis request for an element
   */
  private createAnalysisRequest(
    element: HTMLAnchorElement | HTMLButtonElement,
    elementType: 'link' | 'button'
  ): LinkButtonAnalysisRequest {
    const surroundingContext = this.getSurroundingContext(element)
    const href = elementType === 'link' ? (element as HTMLAnchorElement).href : undefined
    const nearbyElements = this.getNearbyElements(element)
    const pageContext = this.getPageContext()

    return {
      element,
      elementType,
      currentText: element.textContent?.trim() || '',
      surroundingContext,
      href,
      nearbyElements,
      pageContext
    }
  }

  /**
   * Get surrounding context for an element (more focused)
   */
  private getSurroundingContext(element: Element): string {
    const context: string[] = []

    // Get very limited preceding text (closest context only)
    const previousText = this.getPreviousText(element, 30)
    if (previousText) {
      // Only use if it's directly related (not just generic container text)
      const cleanText = previousText
        .replace(/^(click|here|read|more|learn|link|this|go|submit|download)$/gi, '')
        .trim()
      if (cleanText.length > 3) {
        context.push(cleanText)
      }
    }

    // Get very limited following text
    const nextText = this.getNextText(element, 30)
    if (nextText) {
      // Only use if it's directly related
      const cleanText = nextText
        .replace(/^(click|here|read|more|learn|link|this|go|submit|download)$/gi, '')
        .trim()
      if (cleanText.length > 3) {
        context.push(cleanText)
      }
    }

    // Get immediate parent context (only if it's meaningful)
    const parent = element.parentElement
    if (parent && parent !== document.body) {
      const parentText = parent.textContent?.trim()
      if (parentText && parentText.length < 100 && parentText.length > 0) {
        // Look for meaningful parent text that might indicate purpose
        const meaningfulWords = ['newsletter', 'article', 'download', 'signup', 'contact', 'about', 'services']
        const hasMeaningfulContent = meaningfulWords.some(word =>
          parentText.toLowerCase().includes(word)
        )

        if (hasMeaningfulContent) {
          context.push(parentText)
        }
      }
    }

    return context.join(' ').trim()
  }

  /**
   * Get text preceding an element
   */
  private getPreviousText(element: Element, maxLength: number): string {
    const textParts: string[] = []
    let currentLength = 0
    let current = element.previousSibling

    while (current && currentLength < maxLength) {
      if (current.nodeType === Node.TEXT_NODE && current.textContent?.trim()) {
        const text = current.textContent.trim()
        textParts.unshift(text)
        currentLength += text.length
      }
      current = current.previousSibling
    }

    return textParts.join(' ').substring(0, maxLength)
  }

  /**
   * Get text following an element
   */
  private getNextText(element: Element, maxLength: number): string {
    const textParts: string[] = []
    let currentLength = 0
    let current = element.nextSibling

    while (current && currentLength < maxLength) {
      if (current.nodeType === Node.TEXT_NODE && current.textContent?.trim()) {
        const text = current.textContent.trim()
        textParts.push(text)
        currentLength += text.length
      }
      current = current.nextSibling
    }

    return textParts.join(' ').substring(0, maxLength)
  }

  /**
   * Get nearby elements for context
   */
  private getNearbyElements(element: Element): NearbyElement[] {
    const nearby: NearbyElement[] = []
    const allElements = document.querySelectorAll('*')

    for (const el of allElements) {
      if (el === element) continue

      const distance = this.calculateElementDistance(element, el)
      if (distance <= 3) { // Within 3 levels of DOM hierarchy
        nearby.push({
          tagName: el.tagName.toLowerCase(),
          text: el.textContent?.trim() || '',
          distance
        })
      }
    }

    // Sort by distance and relevance
    return nearby
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 10) // Limit to 10 nearby elements
  }

  /**
   * Calculate DOM distance between elements
   */
  private calculateElementDistance(element1: Element, element2: Element): number {
    const path1 = this.getElementPath(element1)
    const path2 = this.getElementPath(element2)

    // Simple distance calculation based on common ancestors
    let distance = 0

    for (let i = 0; i < Math.min(path1.length, path2.length); i++) {
      if (path1[i] === path2[i]) {
        distance = i
      } else {
        break
      }
    }

    // Distance is the sum of remaining path lengths
    const remaining1 = path1.length - distance - 1
    const remaining2 = path2.length - distance - 1

    return remaining1 + remaining2
  }

 /**
   * Get DOM path for an element
   */
 private getElementPath(element: Element): string[] {
   const path: string[] = []
   let current: Element | null = element

   while (current && current !== document.body) {
     let selector = current.tagName.toLowerCase()

     if (current.id) {
       selector += `#${current.id}`
     } else if (current.className && typeof current.className === 'string' && current.className.trim()) {
       selector += `.${current.className.split(' ')[0]}`
     }

     path.unshift(selector)
     current = current.parentElement
   }

   return path
 }

  /**
   * Get page context information
   */
  private getPageContext(): PageContext {
    return {
      pageTitle: document.title,
      pageUrl: window.location.href,
      headings: this.getPageHeadings(),
      landmarks: this.getPageLandmarks(),
      forms: this.getPageForms()
    }
  }

  /**
   * Get page headings for context
   */
  private getPageHeadings(): string[] {
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    return Array.from(headings).map(h => h.textContent?.trim() || '')
  }

  /**
   * Get page landmarks for context
   */
  private getPageLandmarks(): string[] {
    const landmarks = document.querySelectorAll('[role="banner"], [role="navigation"], [role="main"], [role="contentinfo"]')
    return Array.from(landmarks).map(l => l.getAttribute('aria-label') || l.textContent?.trim() || '')
  }

  /**
   * Get page forms for context
   */
  private getPageForms(): string[] {
    const forms = document.querySelectorAll('form')
    return Array.from(forms).map(f => f.id || f.getAttribute('name') || 'unnamed form')
  }

  /**
   * Generate aria-labels for generic links and buttons
   */
  async generateAriaLabels(analysisResult: LinkButtonAnalysisResult): Promise<LinkButtonAriaLabelResult[]> {
    const results: LinkButtonAriaLabelResult[] = []

    // Process generic links
    for (const linkRequest of analysisResult.genericLinks) {
      try {
        const result = await this.generateAriaLabelForElement(linkRequest)
        if (result) {
          // Apply the aria-label immediately
          const applied = this.applyAriaLabel(result.element, result.generatedAriaLabel)
          if (applied) {
            console.log(`✅ Applied aria-label "${result.generatedAriaLabel}" to element`)
          } else {
            console.error(`❌ Failed to apply aria-label to element`)
          }
          results.push(result)
        }
      } catch (error) {
        console.error('Error generating aria-label for link:', error)
        this.stats.errors++
      }
    }

    // Process generic buttons
    for (const buttonRequest of analysisResult.genericButtons) {
      try {
        const result = await this.generateAriaLabelForElement(buttonRequest)
        if (result) {
          // Apply the aria-label immediately
          const applied = this.applyAriaLabel(result.element, result.generatedAriaLabel)
          if (applied) {
            console.log(`✅ Applied aria-label "${result.generatedAriaLabel}" to button`)
          } else {
            console.error(`❌ Failed to apply aria-label to button`)
          }
          results.push(result)
        }
      } catch (error) {
        console.error('Error generating aria-label for button:', error)
        this.stats.errors++
      }
    }

    return results
  }

  /**
   * Generate aria-label for a single element
   */
  private async generateAriaLabelForElement(request: LinkButtonAnalysisRequest): Promise<LinkButtonAriaLabelResult | null> {
    const startTime = performance.now()

    try {
      // Check cache first
      const cacheKey = this.generateCacheKey(request)
      const cached = await this.cache.get(cacheKey)

      if (cached && cached.ariaLabel && cached.ariaLabel !== 'undefined') {
        console.log('🎯 LINK/BUTTON CACHE HIT for element:', {
          element: request.element.tagName,
          currentText: request.currentText,
          cachedLabel: cached.ariaLabel
        })
        this.stats.cacheHits++

        // Apply cached aria-label to DOM element
        this.applyAriaLabel(request.element, cached.ariaLabel)

        return {
          element: request.element,
          generatedAriaLabel: cached.ariaLabel,
          confidence: cached.confidence,
          processingTime: performance.now() - startTime,
          analysisMethod: cached.analysisMethod,
          patternUsed: cached.patternUsed
        }
      }

      // Generate aria-label using pattern recognition and AI
      const generationResult = await this.generateAriaLabelWithAI(request)

      if (generationResult) {
        // Ensure we have a valid aria-label before caching
        const finalAriaLabel = generationResult.ariaLabel && generationResult.ariaLabel.trim().length > 0 ? generationResult.ariaLabel : 'Element'
        const finalConfidence = generationResult.confidence || 0.5

        // Cache the result only if we have a valid label
        if (finalAriaLabel && finalAriaLabel !== 'undefined') {
          await this.cache.set(cacheKey, {
            ariaLabel: finalAriaLabel,
            confidence: finalConfidence,
            analysisMethod: generationResult.analysisMethod,
            patternUsed: generationResult.patternUsed,
            context: request.surroundingContext,
            href: request.href,
            timestamp: Date.now(),
            expiresAt: Date.now() + 86400000, // 24 hours
            domain: window.location.hostname
          })

          this.stats.apiCalls++
          this.stats.labelsGenerated++
          this.stats.patternsUsed[generationResult.patternUsed]++

          const processingTime = performance.now() - startTime
          this.processingTimes.push(processingTime)
          this.updateAverageProcessingTime()

          return {
            element: request.element,
            generatedAriaLabel: finalAriaLabel,
            confidence: finalConfidence,
            processingTime,
            analysisMethod: generationResult.analysisMethod,
            patternUsed: generationResult.patternUsed
          }
        }
      }

      this.stats.errors++
      return null
    } catch (error) {
      console.error('Error in generateAriaLabelForElement:', error)
      this.stats.errors++
      return null
    }
  }

  /**
    * Generate cache key for element (deterministic and unique)
    */
  private generateCacheKey(request: LinkButtonAnalysisRequest): string {
    const element = request.element
    const type = request.elementType
    const domain = window.location.hostname

    // Create deterministic key based on element's unique attributes
    const elementId = element.id ?? 'no-id'
    const elementClass = (element.className && typeof element.className === 'string')
      ? element.className.split(' ')[0]
      : 'no-class'
    const elementText = request.currentText ?? 'no-text'

    // Use combination of attributes for uniqueness
    const combinedKey = `${elementId}_${elementClass}_${elementText}_${type}`

    return `${domain}_${type}_${combinedKey}`.substring(0, 150)
  }

  /**
   * Generate aria-label using pattern recognition and AI
   */
  private async generateAriaLabelWithAI(request: LinkButtonAnalysisRequest): Promise<{
    ariaLabel: string
    confidence: number
    analysisMethod: string
    patternUsed: keyof LinkButtonProcessingStats['patternsUsed']
  } | null> {

    // First, try pattern-based generation (faster, more reliable)
    const patternResult = this.generateAriaLabelFromPatterns(request)
    if (patternResult) {
      // If pattern result has good confidence (> 0.8), use it
      if (patternResult.confidence > 0.8) {
        console.log(`📋 Using high-confidence pattern result: "${patternResult.ariaLabel}" (${patternResult.confidence})`)
        return patternResult
      }

      // For medium confidence patterns (0.7-0.8), try AI for potentially better results
      if (patternResult.confidence >= 0.7) {
        console.log(`📋 Pattern result has medium confidence (${patternResult.confidence}), trying AI for better label`)
        try {
          const aiResult = await this.generateAriaLabelWithAIFallback(request)
          if (aiResult) {
            console.log(`🤖 AI provided result: "${aiResult.ariaLabel}" vs pattern: "${patternResult.ariaLabel}"`)
            return aiResult
          }
        } catch (error) {
          console.log(`⚠️ AI request failed, using pattern result: "${patternResult.ariaLabel}"`)
        }
      }

      // For lower confidence patterns, still try AI
      if (patternResult.confidence < 0.7) {
        console.log(`📋 Pattern result has low confidence (${patternResult.confidence}), trying AI`)
        try {
          const aiResult = await this.generateAriaLabelWithAIFallback(request)
          if (aiResult) {
            console.log(`🤖 AI provided better result for low-confidence pattern`)
            return aiResult
          }
        } catch (error) {
          console.log(`⚠️ AI request failed, using pattern result anyway: "${patternResult.ariaLabel}"`)
        }
      }

      // Use the pattern result if AI fails or isn't available
      console.log(`📋 Using pattern result: "${patternResult.ariaLabel}"`)
      return patternResult
    }

    // If no pattern result, try AI
    console.log(`📋 No pattern result found, trying AI`)
    const aiResult = await this.generateAriaLabelWithAIFallback(request)
    if (aiResult) {
      return aiResult
    }

    return null
  }

  /**
   * Generate aria-label using pattern recognition (improved)
   */
  private generateAriaLabelFromPatterns(request: LinkButtonAnalysisRequest): {
    ariaLabel: string
    confidence: number
    analysisMethod: string
    patternUsed: keyof LinkButtonProcessingStats['patternsUsed']
  } | null {

    const text = request.currentText.toLowerCase()
    const href = request.href
    const context = request.surroundingContext.toLowerCase()

    // Pattern 1: "Click Here" - analyze href specifically
    if (text.includes('click here') || text === 'click') {
      const hrefAnalysis = this.analyzeHrefForLabel(href, context)
      if (hrefAnalysis && !hrefAnalysis.includes('click here')) {
        return {
          ariaLabel: hrefAnalysis,
          confidence: 0.9,
          analysisMethod: 'href-analysis',
          patternUsed: 'click-here'
        }
      }
    }

    // Pattern 2: "Read More" - use focused context
    if (text.includes('read more') || text === 'more') {
      const contextLabel = this.extractContextBasedLabel(context)
      if (contextLabel && !contextLabel.includes('click here') && !contextLabel.includes('read more')) {
        return {
          ariaLabel: contextLabel,
          confidence: 0.8,
          analysisMethod: 'context-analysis',
          patternUsed: 'read-more'
        }
      }
    }

    // Pattern 3: "Learn" - analyze context for learning-related content
    if (text === 'learn' || text.includes('learn more')) {
      const learnLabel = this.generateLearnLabel(context, href)
      if (learnLabel && !learnLabel.includes('learn')) {
        return {
          ariaLabel: learnLabel,
          confidence: 0.8,
          analysisMethod: 'context-analysis',
          patternUsed: 'learn-more'
        }
      }
    }

    // Pattern 4: Generic buttons without text
    if (request.elementType === 'button' && (!request.currentText || request.currentText.trim() === '')) {
      const buttonLabel = this.generateButtonLabelFromContext(request)
      if (buttonLabel) {
        return {
          ariaLabel: buttonLabel,
          confidence: 0.7,
          analysisMethod: 'context-analysis',
          patternUsed: 'empty-button'
        }
      }
    }

    // Pattern 5: Links with href analysis (more specific)
    if (request.elementType === 'link' && href) {
      const hrefLabel = this.analyzeHrefForLabel(href, context)
      if (hrefLabel && hrefLabel.length < 50 && !hrefLabel.includes('click here')) {
        return {
          ariaLabel: hrefLabel,
          confidence: 0.85,
          analysisMethod: 'href-analysis',
          patternUsed: 'link-with-href'
        }
      }
    }

    // Pattern 6: Generic button with simple fallback
    if (request.elementType === 'button') {
      const formButtonLabel = this.generateFormButtonLabel(request)
      if (formButtonLabel) {
        return {
          ariaLabel: formButtonLabel,
          confidence: 0.75,
          analysisMethod: 'form-context-analysis',
          patternUsed: 'generic-button'
        }
      }
    }

    return null
  }

  /**
   * Analyze href for meaningful label generation
   */
  private analyzeHrefForLabel(href?: string, _context?: string): string | null {
    if (!href) return null

    try {
      const url = new URL(href, window.location.origin)
      const pathParts = url.pathname.split('/').filter(p => p.length > 0)
      const lastPart = pathParts[pathParts.length - 1]?.toLowerCase() || ''

      // File download patterns
      if (url.pathname.match(/\.(pdf|doc|docx|txt|rtf|zip|xlsx|pptx)$/i)) {
        const filename = url.pathname.split('/').pop()?.replace(/\.[^.]+$/, '') || 'document'
        const cleanFilename = filename.replace(/[-_]/g, ' ')
        return `Download ${cleanFilename}`
      }

      // Email patterns
      if (url.protocol === 'mailto:') {
        return 'Send email'
      }

      // Contact page patterns
      if (lastPart.includes('contact') || url.pathname.includes('/contact')) {
        return 'Contact us'
      }

      // About page patterns
      if (lastPart.includes('about') || url.pathname.includes('/about')) {
        return 'About us'
      }

      // Services page patterns
      if (lastPart.includes('service') || url.pathname.includes('/service')) {
        return 'Our services'
      }

      // Blog/News patterns
      if (lastPart.includes('blog') || lastPart.includes('news') || url.pathname.includes('/blog') || url.pathname.includes('/news')) {
        return 'Read article'
      }

      // External link patterns
      if (url.hostname !== window.location.hostname) {
        return `Visit ${url.hostname}`
      }

      // Section links (anchors)
      if (url.hash && url.pathname === window.location.pathname) {
        const sectionName = url.hash.replace('#', '').replace(/[-_]/g, ' ')
        return `Go to ${sectionName}`
      }

      // Generic path-based patterns
      if (pathParts.length > 0) {
        const cleanPath = lastPart.replace(/[-_]/g, ' ')
        if (cleanPath.length > 2 && cleanPath.length < 20) {
          return `Go to ${cleanPath}`
        }
      }

      return null
    } catch {
      return null
    }
  }

  /**
   * Extract context-based label
   */
  private extractContextBasedLabel(context: string): string | null {
    if (!context) return null

    // Look for meaningful keywords that indicate what "more" refers to
    const meaningfulKeywords = ['accessibility', 'services', 'products', 'company', 'contact', 'support', 'about', 'blog', 'news', 'guide', 'tutorial', 'tips']
    for (const keyword of meaningfulKeywords) {
      if (context.includes(keyword)) {
        return `Read more about ${keyword}`
      }
    }

    // Look for topic indicators in the context
    const topicWords = ['web development', 'design', 'marketing', 'business', 'technology', 'health', 'fitness', 'travel', 'food', 'music']
    for (const topic of topicWords) {
      if (context.includes(topic)) {
        return `Read more about ${topic}`
      }
    }

    // Check if context contains meaningful content beyond generic words
    const genericWords = ['click', 'here', 'read', 'more', 'learn', 'link', 'this', 'go', 'submit', 'download', 'button', 'form', 'page', 'site', 'website']
    const contextWords = context.toLowerCase().split(' ').filter(word => word.length > 3)
    const meaningfulWords = contextWords.filter(word => !genericWords.includes(word))

    if (meaningfulWords.length > 0) {
      const topic = meaningfulWords.slice(0, 2).join(' ')
      return `Read more about ${topic}`
    }

    return 'Continue reading'
  }

  /**
   * Generate learn-related label
   */
  private generateLearnLabel(context: string, href?: string): string | null {
    if (!context) return null

    // Check for specific learning topics in context
    const learningTopics = ['services', 'products', 'company', 'about us', 'features', 'pricing', 'support']
    for (const topic of learningTopics) {
      if (context.includes(topic)) {
        return `Learn about our ${topic}`
      }
    }

    // Check href for clues
    if (href) {
      try {
        const url = new URL(href, window.location.origin)
        const pathParts = url.pathname.split('/').filter(p => p.length > 0)

        if (pathParts.length > 0) {
          const section = pathParts[pathParts.length - 1].replace(/[-_]/g, ' ')
          return `Learn about ${section}`
        }
      } catch {
        // Ignore URL parsing errors
      }
    }

    return 'Learn more'
  }

  /**
   * Generate button label from context
   */
  private generateButtonLabelFromContext(request: LinkButtonAnalysisRequest): string | null {
    const context = request.surroundingContext
    const nearbyElements = request.nearbyElements

    // Look for form context (but avoid conflicts with form analyzer)
    const form = request.element.closest('form')
    if (form && request.element.getAttribute('type') !== 'submit') {
      // Check if it's a general action button in a form context
      const formInputs = form.querySelectorAll('input, textarea, select')
      if (formInputs.length > 0) {
        return 'Submit form'
      }
    }

    // Look for button-like context with better keyword matching
    const buttonKeywords = ['submit', 'send', 'save', 'update', 'delete', 'cancel', 'close', 'open', 'download', 'upload', 'edit', 'add', 'remove']
    for (const keyword of buttonKeywords) {
      if (context.toLowerCase().includes(keyword)) {
        return `${keyword.charAt(0).toUpperCase() + keyword.slice(1)} data`
      }
    }

    // Look at nearby elements for clues
    for (const nearby of nearbyElements) {
      if (nearby.text && (nearby.relevance || 0) > 0.3) {
        const lowerText = nearby.text.toLowerCase()
        if (lowerText.includes('newsletter') || lowerText.includes('signup')) {
          return 'Subscribe to newsletter'
        }
        if (lowerText.includes('download') || lowerText.includes('file')) {
          return 'Download file'
        }
        if (lowerText.includes('form') || lowerText.includes('submit')) {
          return 'Submit information'
        }
      }
    }

    // Check parent context for clues
    const parent = request.element.parentElement
    if (parent && parent.textContent) {
      const parentText = parent.textContent.toLowerCase()
      if (parentText.includes('newsletter') || parentText.includes('signup')) {
        return 'Subscribe'
      }
      if (parentText.includes('download') || parentText.includes('file')) {
        return 'Download'
      }
    }

    return 'Activate button'
  }

  /**
   * Generate form button label
   */
  private generateFormButtonLabel(request: LinkButtonAnalysisRequest): string | null {
    const context = request.surroundingContext
    const nearbyElements = request.nearbyElements

    // Check for form submission context
    if (context.toLowerCase().includes('submit') || context.toLowerCase().includes('send')) {
      return 'Submit form'
    }

    // Check for action keywords
    const actionKeywords = ['save', 'update', 'delete', 'cancel', 'reset', 'clear']
    for (const keyword of actionKeywords) {
      if (context.toLowerCase().includes(keyword)) {
        return `${keyword.charAt(0).toUpperCase() + keyword.slice(1)} data`
      }
    }

    // Analyze nearby form inputs for context
    for (const nearby of nearbyElements) {
      if (nearby.tagName === 'input' || nearby.tagName === 'textarea' || nearby.tagName === 'select') {
        if (nearby.text && nearby.text.length > 0) {
          return `Submit ${nearby.text.toLowerCase()}`
        }
      }
    }

    return 'Submit'
  }

  /**
   * Generate aria-label using AI as fallback
   */
  private async generateAriaLabelWithAIFallback(request: LinkButtonAnalysisRequest): Promise<{
    ariaLabel: string
    confidence: number
    analysisMethod: string
    patternUsed: keyof LinkButtonProcessingStats['patternsUsed']
  } | null> {

    try {
      console.log('🤖 LinkButtonAriaLabelGenerator: Attempting AI-powered label generation')
      const prompt = this.createAriaLabelGenerationPrompt(request)

      // Use AI service through chrome.runtime messaging
      if (typeof chrome !== 'undefined' && chrome.runtime) {
        console.log('🤖 LinkButtonAriaLabelGenerator: Sending AI request to background script')
        console.log('📝 Prompt length:', prompt.length, 'characters')

        const aiRequest = {
          type: 'AI_REQUEST',
          action: 'GENERATE_TEXT',
          prompt: prompt,
          timestamp: Date.now()
        }

        console.log('📤 Sending AI request:', aiRequest)

        const response = await chrome.runtime.sendMessage(aiRequest)

        console.log('📥 Received AI response:', response)
        console.log('📥 Response type:', typeof response)
        console.log('📥 Response keys:', response ? Object.keys(response) : 'none')

        // Handle different response formats
        if (response?.success && response?.data) {
          const text = response.data.text ?? response.data
          console.log('📋 AI response data:', {
            hasText: !!text,
            textType: typeof text,
            textLength: text?.length,
            textPreview: text?.substring(0, 50)
          })
          if (text && typeof text === 'string') {
            const ariaLabel = text.trim().substring(0, 100) // Limit length
            console.log('🎉 AI generated aria-label:', ariaLabel)

            return {
              ariaLabel,
              confidence: 0.8,
              analysisMethod: 'ai-fallback',
              patternUsed: 'ai-fallback'
            }
          }
        }

        if (response?.type === 'SUCCESS' && response?.data) {
          const text = response.data.text ?? response.data
          if (text && typeof text === 'string') {
            const ariaLabel = text.trim().substring(0, 100)
            console.log('🎉 AI generated aria-label (alt format):', ariaLabel)

            return {
              ariaLabel,
              confidence: 0.8,
              analysisMethod: 'ai-fallback',
              patternUsed: 'ai-fallback'
            }
          }
        }

        console.log('⚠️ AI request failed or returned no text:', response?.error || 'Unknown error')
        console.log('📋 Response details:', {
          hasSuccess: response?.success !== undefined,
          successValue: response?.success,
          hasData: response?.data !== undefined,
          dataType: typeof response?.data,
          dataKeys: response?.data ? Object.keys(response.data) : 'none'
        })
      } else {
        console.log('⚠️ Chrome runtime not available for AI request')
      }

      // Enhanced fallback if AI fails
      console.log('🔄 Using enhanced fallback for label generation')
      return this.generateEnhancedFallbackLabel(request)
    } catch (error) {
      console.error('❌ AI fallback failed:', error)
      return this.generateEnhancedFallbackLabel(request)
    }
  }

  /**
   * Create AI prompt for aria-label generation
   */
  private createAriaLabelGenerationPrompt(request: LinkButtonAnalysisRequest): string {
    const elementType = request.elementType
    const currentText = request.currentText
    const href = request.href
    const context = request.surroundingContext
    const pageContext = request.pageContext

    const prompt = `Generate a concise, descriptive aria-label for this ${elementType} element.

Element Details:
- Current text: "${currentText}"
- Element type: ${elementType}
- Href: ${href || 'none'}
- Surrounding context: "${context}"

Page Context:
- Page title: "${pageContext?.pageTitle || 'unknown'}"
- Nearby headings: ${pageContext?.headings?.slice(0, 3).join(', ') || 'none'}

Guidelines:
- Create a clear, descriptive label that explains what the ${elementType} does
- Keep it under 100 characters when possible
- Be specific about the action or destination
- Use action words (Go to, Read, Learn, Submit, etc.)
- Avoid generic phrases like "click here" or "link"

Examples:
- For "Read More" in an article: "Continue reading article"
- For "Click Here" linking to contact page: "Go to contact page"
- For empty button in form: "Submit form"
- For "Learn" button: "Learn about our services"

Generate aria-label:`

    return prompt
  }

  /**
   * Generate enhanced fallback label when AI is not available
   */
  private generateEnhancedFallbackLabel(request: LinkButtonAnalysisRequest): {
    ariaLabel: string
    confidence: number
    analysisMethod: string
    patternUsed: keyof LinkButtonProcessingStats['patternsUsed']
  } | null {

    const text = request.currentText.toLowerCase()
    const href = request.href

    // Enhanced fallback patterns with better analysis
    if (text.includes('click here') || text === 'click') {
      if (href) {
        try {
          const url = new URL(href, window.location.origin)
          const pathParts = url.pathname.split('/').filter(p => p.length > 0)
          const lastPart = pathParts[pathParts.length - 1]?.toLowerCase() || ''

          if (lastPart.includes('contact')) return { ariaLabel: 'Contact us', confidence: 0.8, analysisMethod: 'href-fallback', patternUsed: 'click-here' }
          if (lastPart.includes('about')) return { ariaLabel: 'About us', confidence: 0.8, analysisMethod: 'href-fallback', patternUsed: 'click-here' }
          if (lastPart.includes('service')) return { ariaLabel: 'Our services', confidence: 0.8, analysisMethod: 'href-fallback', patternUsed: 'click-here' }

          // Generic path-based label
          if (pathParts.length > 0) {
            const cleanPath = lastPart.replace(/[-_]/g, ' ')
            return { ariaLabel: `Go to ${cleanPath}`, confidence: 0.7, analysisMethod: 'href-fallback', patternUsed: 'click-here' }
          }
        } catch {}
      }
      return { ariaLabel: 'Go to page', confidence: 0.6, analysisMethod: 'fallback', patternUsed: 'click-here' }
    }

    if (text.includes('read more') || text === 'more') {
      // Check context for better label
      if (request.surroundingContext.toLowerCase().includes('accessibility')) {
        return { ariaLabel: 'Read more about accessibility', confidence: 0.7, analysisMethod: 'context-fallback', patternUsed: 'read-more' }
      }
      return { ariaLabel: 'Continue reading', confidence: 0.7, analysisMethod: 'context-fallback', patternUsed: 'read-more' }
    }

    if (text === 'learn' || text.includes('learn more')) {
      return { ariaLabel: 'Learn more', confidence: 0.7, analysisMethod: 'context-fallback', patternUsed: 'learn-more' }
    }

    if (text === 'here') {
      if (href) {
        try {
          const url = new URL(href, window.location.origin)
          if (url.pathname.match(/\.(pdf|doc|docx)$/i)) {
            return { ariaLabel: 'Download document', confidence: 0.8, analysisMethod: 'href-fallback', patternUsed: 'link-with-href' }
          }
        } catch {}
      }
      return { ariaLabel: 'Go to page', confidence: 0.6, analysisMethod: 'fallback', patternUsed: 'link-with-href' }
    }

    if (request.elementType === 'button' && (!text || text.trim() === '')) {
      return { ariaLabel: 'Submit form', confidence: 0.6, analysisMethod: 'form-context-fallback', patternUsed: 'empty-button' }
    }

    if (request.elementType === 'link' && href) {
      try {
        const url = new URL(href, window.location.origin)
        if (url.pathname.match(/\.(pdf|doc|docx|txt|zip)$/i)) {
          return { ariaLabel: 'Download file', confidence: 0.8, analysisMethod: 'href-fallback', patternUsed: 'link-with-href' }
        }
      } catch {}
      return { ariaLabel: 'Go to page', confidence: 0.5, analysisMethod: 'href-fallback', patternUsed: 'link-with-href' }
    }

    // Generic fallback - ensure we never return undefined
    const fallbackLabel = `${request.elementType === 'link' ? 'Go to' : 'Activate'} element`
    console.log('🔄 LinkButton Fallback: Using generic fallback:', fallbackLabel)
    return { ariaLabel: fallbackLabel, confidence: 0.4, analysisMethod: 'generic-fallback', patternUsed: 'context-based' }
  }

  /**
   * Apply aria-label to element
   */
  applyAriaLabel(element: HTMLAnchorElement | HTMLButtonElement, ariaLabel: string): boolean {
    try {
      console.log(`🏷️ LinkButtonAriaLabelGenerator: Applying aria-label "${ariaLabel}" to element:`, {
        tagName: element.tagName,
        currentText: element.textContent?.trim(),
        currentAriaLabel: element.getAttribute('aria-label')
      })

      element.setAttribute('aria-label', ariaLabel)

      console.log(`✅ Successfully applied aria-label: "${element.getAttribute('aria-label')}"`)
      return true
    } catch (error) {
      console.error('Error applying aria-label:', error)
      return false
    }
  }

  /**
   * Get processing statistics
   */
  getStats(): LinkButtonProcessingStats {
    return { ...this.stats }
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
    * Clear cache and reset statistics
    */
   async clearCache(): Promise<void> {
     await this.cache.clear()
    this.stats = {
      totalProcessed: 0,
      cacheHits: 0,
      apiCalls: 0,
      errors: 0,
      averageProcessingTime: 0,
      labelsGenerated: 0,
      patternsUsed: {
        'click-here': 0,
        'read-more': 0,
        'learn-more': 0,
        'generic-button': 0,
        'empty-button': 0,
        'link-with-href': 0,
        'context-based': 0,
        'ai-fallback': 0
      }
    }
    this.processingTimes = []
  }
}

// Export singleton instance
export const linkButtonAriaLabelGenerator = new LinkButtonAriaLabelGenerator({
  contextRadius: 150,
  maxRetries: 3
})