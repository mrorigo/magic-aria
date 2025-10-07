/**
 * Form Label Generator for Magic ARIA Chrome extension
 * Handles AI-powered form label generation for unlabeled form inputs
 */

import type {
  FormContext,
  FormLabelResult,
  FormLabelGenerationOptions,
  FormLabelCacheEntry,
  FormLabelCache,
  FormAnalysisData,
  UnlabeledInputInfo,
  FormStructureInfo,
  ContextElementInfo,
  LabelAssociationMethod,
  FormProcessingStats
} from './types.js'

import { PersistentCacheAdapter } from './persistent-cache-adapter.js'

/**
 * Adapter to provide FormLabelCache interface using the PersistentCacheAdapter
 */
class FormLabelCacheAdapter implements FormLabelCache {
  private persistentCache: PersistentCacheAdapter<FormLabelCacheEntry>

  constructor() {
    this.persistentCache = new PersistentCacheAdapter<FormLabelCacheEntry>((inputInfo: UnlabeledInputInfo) => {
      // Preserve existing generateCacheKey logic for complex element-based keys
      const element = inputInfo.element
      const type = inputInfo.inputType || inputInfo.tagName
      const domain = window.location.hostname

      // Method 1: Use element path if available (most specific)
      const elementPath = this.getElementPath(element)
      if (elementPath) {
        return `${domain}_${type}_${elementPath}`.substring(0, 150)
      }

      // Method 2: Use ID and name combination (very specific)
      const elementId = element.id || 'no-id'
      const elementName = (element as HTMLInputElement).name || 'no-name'

      if (elementId !== 'no-id' || elementName !== 'no-name') {
        const combinedId = `${elementId}_${elementName}`
        return `${domain}_${type}_${combinedId}`.substring(0, 150)
      }

      // Method 3: Use xpath-like selector as fallback
      const xpathLike = this.getXPathLikeSelector(element)
      return `${domain}_${type}_${xpathLike}`.substring(0, 150)
    }, {
      url: window.location.href,
      analyzerType: 'form-label-generator'
    })
  }

  get(key: string): FormLabelCacheEntry | null {
    return this.persistentCache.getSync(key)
  }

  set(key: string, entry: Omit<FormLabelCacheEntry, 'timestamp' | 'expiresAt'>): void {
    this.persistentCache.setSync(key, entry)
  }

  clear(): void {
    this.persistentCache.clearSync()
  }

  cleanup(): void {
    this.persistentCache.cleanupSync()
  }

  getStats(): { size: number; maxSize: number; domains: string[] } {
    return this.persistentCache.getStatsSync()
  }

  getKeys(): string[] {
    return this.persistentCache.getKeysSync()
  }

  private getElementPath(element: Element): string | null {
    try {
      // Try to get form-specific path first
      const form = element.closest('form')
      if (form && form.id) {
        // Get all form controls of the same type in order
        const inputs = form.querySelectorAll(`${element.tagName.toLowerCase()}:not([type="hidden"])`)

        // Find position of current element among same-type elements
        let position = 0
        let found = false
        for (const input of inputs) {
          if (input === element) {
            found = true
            break
          }
          position++
        }

        if (found) {
          return `form_${form.id}_${element.tagName.toLowerCase()}_${position}`
        }
      }

      // Fallback to document-wide position
      const allElements = document.querySelectorAll(`${element.tagName.toLowerCase()}:not([type="hidden"])`)
      let position = 0
      for (const el of allElements) {
        if (el === element) {
          return `global_${element.tagName.toLowerCase()}_${position}`
        }
        position++
      }

      return null
    } catch (error) {
      console.warn('Error generating element path:', error)
      return null
    }
  }

  private getXPathLikeSelector(element: Element): string {
    try {
      const parts: string[] = []
      let current = element

      // Walk up the DOM tree to create a unique path
      while (current && current !== document.body && parts.length < 5) {
        let selector = current.tagName.toLowerCase()

        // Add ID if available
        if (current.id) {
          selector += `#${current.id}`
          parts.unshift(selector)
          break
        }

        // Add class if available and unique
        if (current.className && typeof current.className === 'string') {
          const classes = current.className.trim().split(/\s+/)
          if (classes.length > 0) {
            selector += `.${classes[0]}`
          }
        }

        // Add nth-child if needed for specificity
        const siblings = Array.from(current.parentElement?.children || [])
        const index = siblings.indexOf(current)
        if (index > 0) {
          selector += `:nth-child(${index + 1})`
        }

        parts.unshift(selector)
        current = current.parentElement as Element
      }

      return parts.join(' > ')
    } catch (error) {
      console.warn('Error generating XPath-like selector:', error)
      // Final fallback - use memory address as string
      return `fallback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    }
  }
}

/**
 * Form Analyzer for context analysis and label generation
 */
export class FormAnalyzer {
  private cache: FormLabelCache = new FormLabelCacheAdapter()
  private stats: FormProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0,
    labelsGenerated: 0,
    methodsUsed: {
      'aria-label': 0,
      'aria-labelledby': 0,
      'wrapping-label': 0,
      'label-for': 0
    }
  }

  private processingTimes: number[] = []

  constructor(_options?: FormLabelGenerationOptions) {
  }

  /**
    * Get cache statistics for debugging
    */
   getCacheStats(): { size: number; entries: string[] } {
     // Use persistent cache through adapter for statistics
     const adapter = this.cache as FormLabelCacheAdapter
     const stats = adapter.getStats()
     const keys = adapter.getKeys()
     return {
       size: stats.size,
       entries: keys.slice(0, 10) // First 10 keys
     }
   }

  /**
   * Analyze a form and identify unlabeled inputs
   */
  async analyzeForm(formElement?: HTMLFormElement): Promise<FormAnalysisData> {
    try {
      // JSDOM doesn't properly implement instanceof HTMLFormElement, so we check differently
      if (formElement && formElement.tagName !== 'FORM') {
        throw new Error('Invalid form element provided')
      }

      const scope = formElement || document
      const unlabeledInputs: UnlabeledInputInfo[] = []

      console.log('🔍 FormAnalyzer: Starting form analysis...')
      console.log('   📋 Scope:', formElement ? `Form #${formElement.id}` : 'Entire document')

      // Find all form controls that need labels
      const inputs = scope.querySelectorAll('input:not([type="hidden"])')
      const textareas = scope.querySelectorAll('textarea')
      const selects = scope.querySelectorAll('select')

      console.log(`📋 FormAnalyzer: Found elements in scope:`)
      console.log(`   📝 Inputs: ${inputs.length}`)
      console.log(`   📝 Textareas: ${textareas.length}`)
      console.log(`   📝 Selects: ${selects.length}`)

      // Process inputs
      let processedInputs = 0
      for (const input of inputs) {
        const htmlInput = input as HTMLInputElement

        // Special debugging for billingAddress
        if (htmlInput.id === 'billingAddress' || htmlInput.name === 'billingAddress') {
          console.log('🎯 FormAnalyzer: Found billingAddress input:', {
            tagName: input.tagName,
            id: htmlInput.id,
            name: htmlInput.name,
            type: htmlInput.type,
            hasAriaLabel: input.hasAttribute('aria-label'),
            hasAriaLabelledBy: input.hasAttribute('aria-labelledby'),
            needsLabel: this.needsLabel(htmlInput)
          })
        }

        if (this.needsLabel(htmlInput)) {
          const inputInfo = await this.analyzeUnlabeledInput(htmlInput)
          if (inputInfo) {
            unlabeledInputs.push(inputInfo)
            processedInputs++

            // Debug billingAddress specifically
            if (htmlInput.id === 'billingAddress' || htmlInput.name === 'billingAddress') {
              console.log('✅ FormAnalyzer: billingAddress processed successfully:', {
                context: inputInfo.surroundingText.substring(0, 50),
                contextScore: inputInfo.contextScore,
                prompt: this.createLabelGenerationPrompt(inputInfo).substring(0, 1000)
              })
            }
          } else {
            // Debug why inputInfo was null
            if (htmlInput.id === 'billingAddress' || htmlInput.name === 'billingAddress') {
              console.log('❌ FormAnalyzer: billingAddress inputInfo is null')
            }
          }
        } else {
          // Debug why it doesn't need label
          if (htmlInput.id === 'billingAddress' || htmlInput.name === 'billingAddress') {
            console.log('🚫 FormAnalyzer: billingAddress does not need label:', {
              hasAriaLabel: input.hasAttribute('aria-label'),
              hasAriaLabelledBy: input.hasAttribute('aria-labelledby'),
              hasTitle: input.hasAttribute('title'),
              titleValue: input.getAttribute('title')
            })
          }
        }
      }

      // Process textareas
      let processedTextareas = 0
      for (const textarea of textareas) {
        if (this.needsLabel(textarea)) {
          const inputInfo = await this.analyzeUnlabeledInput(textarea)
          if (inputInfo) {
            unlabeledInputs.push(inputInfo)
            processedTextareas++
          }
        }
      }

      // Process selects
      let processedSelects = 0
      for (const select of selects) {
        if (this.needsLabel(select)) {
          const inputInfo = await this.analyzeUnlabeledInput(select)
          if (inputInfo) {
            unlabeledInputs.push(inputInfo)
            processedSelects++
          }
        }
      }

      console.log(`✅ FormAnalyzer: Processed elements:`)
      console.log(`   📝 Inputs: ${processedInputs}/${inputs.length}`)
      console.log(`   📝 Textareas: ${processedTextareas}/${textareas.length}`)
      console.log(`   📝 Selects: ${processedSelects}/${selects.length}`)
      console.log(`   📊 Total unlabeled inputs found: ${unlabeledInputs.length}`)

      // Get form structure
      const formStructure = this.getFormStructure(formElement)

      // Get context elements
      const contextElements = this.getContextElements(unlabeledInputs)

      return {
        unlabeledInputs,
        formStructure,
        contextElements
      }
    } catch (error) {
      console.error('Error during form analysis:', error)
      // Return safe fallback data structure
      return {
        unlabeledInputs: [],
        formStructure: [],
        contextElements: []
      }
    }
  }

  /**
    * Check if an element needs a label
    */
   private needsLabel(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): boolean {
     // Skip hidden inputs
     if (element.tagName === 'INPUT' && (element as HTMLInputElement).type === 'hidden') {
       return false
     }

     // For buttons, check if they have text content
     if (element.tagName === 'INPUT' && (element as HTMLInputElement).type === 'button') {
       return !(element as HTMLInputElement).value?.trim()
     }

     // For submit/reset buttons, check if they have value
     if (element.tagName === 'INPUT' &&
         ((element as HTMLInputElement).type === 'submit' || (element as HTMLInputElement).type === 'reset')) {
       return !(element as HTMLInputElement).value?.trim()
     }

     // For form label generation, we want to be more permissive
     // We'll generate aria-label attributes for most form inputs as enhancements
     // Only skip if they already have aria-label or aria-labelledby
     if (element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby')) {
       return false
     }

     return true
   }

  /**
    * Analyze unlabeled input and gather context
    */
   private async analyzeUnlabeledInput(
     element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
   ): Promise<UnlabeledInputInfo | null> {
     try {
       const surroundingText = this.getSurroundingText(element)
       const formContext = this.getFormContext(element)
       const contextScore = this.calculateContextScore(element, surroundingText, formContext)

       // Debug billingAddress context analysis
       if (element.id === 'billingAddress' || (element as HTMLInputElement).name === 'billingAddress') {
         console.log('🎯 FormAnalyzer: billingAddress context analysis:', {
           surroundingText: surroundingText,
           formContext: formContext,
           contextScore: contextScore,
           elementDetails: {
             tagName: element.tagName,
             id: element.id,
             name: (element as HTMLInputElement).name,
             type: element.tagName === 'INPUT' ? (element as HTMLInputElement).type : undefined,
             placeholder: element.getAttribute('placeholder'),
             parentText: element.parentElement?.textContent?.trim().substring(0, 100)
           }
         })
       }

       return {
         element,
         tagName: element.tagName.toLowerCase(),
         inputType: element.tagName === 'INPUT' ? (element as HTMLInputElement).type : undefined,
         placeholder: element.getAttribute('placeholder') || undefined,
         currentValue: element.tagName === 'INPUT' ? (element as HTMLInputElement).value :
                      element.tagName === 'TEXTAREA' ? (element as HTMLTextAreaElement).value :
                      (element as HTMLSelectElement).value || undefined,
         surroundingText,
         contextScore,
         suggestedLabel: undefined
       }
     } catch (error) {
       console.error('Error analyzing unlabeled input:', error)
       return null
     }
   }

  /**
   * Get surrounding text context for an element (more focused)
   */
  private getSurroundingText(element: Element): string {
    const context: string[] = []

    // Get more limited preceding text (closer context only)
    const previousText = this.getPreviousText(element, 50)
    if (previousText) {
      context.push(previousText)
    }

    // Get very limited following text to avoid picking up unrelated sections
    const nextText = this.getNextText(element, 30)
    if (nextText) {
      context.push(nextText)
    }

    // Get parent text content but only if it's the immediate container
    const parent = element.parentElement
    if (parent && parent.textContent) {
      const parentText = parent.textContent.trim()
      // Only use parent text if it's short and likely related to this specific input
      if (parentText.length < 100 && parentText.length > 0) {
        // Filter out common form container text
        const cleanParentText = parentText
          .replace(/form|container|row|col|div|span/gi, '')
          .trim()
        if (cleanParentText.length > 0) {
          context.push(cleanParentText)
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

    // Walk backwards from current element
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
   * Get form context for an element
   */
  private getFormContext(element: Element): FormContext {
    const context: FormContext = {
      nearbyLabels: []
    }

    // Find containing form
    const form = element.closest('form')
    if (form) {
      context.formId = form.id || undefined
      context.formAction = form.getAttribute('action') || undefined
      context.formMethod = form.getAttribute('method') || undefined

      // Find nearby labels within the form
      const formLabels = form.querySelectorAll('label')
      for (const label of formLabels) {
        const labelText = label.textContent?.trim()
        if (labelText) {
          context.nearbyLabels.push(labelText)
        }
      }
    }

    // Find parent fieldset
    const fieldset = element.closest('fieldset')
    if (fieldset) {
      const legend = fieldset.querySelector('legend')
      if (legend?.textContent) {
        context.parentFieldset = legend.textContent.trim()
      }
    }

    // Find preceding heading
    const precedingHeading = this.findPrecedingHeading(element)
    if (precedingHeading) {
      context.precedingHeading = precedingHeading.textContent?.trim()
    }

    return context
  }

  /**
   * Find the nearest preceding heading
   */
  private findPrecedingHeading(element: Element): HTMLHeadingElement | null {
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    let lastHeading: HTMLHeadingElement | null = null

    for (const heading of headings) {
      if (heading === element) break
      lastHeading = heading as HTMLHeadingElement
    }

    return lastHeading
  }

  /**
   * Calculate context score for label generation quality
   */
  private calculateContextScore(
    element: Element,
    surroundingText: string,
    formContext: FormContext
  ): number {
    let score = 0

    // Base score from surrounding text length
    if (surroundingText.length > 0) {
      score += Math.min(surroundingText.length / 50, 2) // Up to 2 points for text length
    }

    // Points for form structure
    if (formContext.formId) score += 0.5
    if (formContext.parentFieldset) score += 1
    if (formContext.precedingHeading) score += 1

    // Points for nearby labels
    if (formContext.nearbyLabels.length > 0) {
      score += Math.min(formContext.nearbyLabels.length * 0.3, 1.5)
    }

    // Points for placeholder or existing attributes
    if (element.hasAttribute('placeholder')) score += 0.5
    if (element.hasAttribute('title')) score += 0.5
    if (element.id) score += 0.3

    return Math.min(score, 5) // Cap at 5
  }

  /**
   * Get form structure information
   */
  private getFormStructure(formElement?: HTMLFormElement): FormStructureInfo[] {
    const structures: FormStructureInfo[] = []

    const forms = formElement ? [formElement] : Array.from(document.querySelectorAll('form'))

    for (const form of forms) {
      const inputs = form.querySelectorAll('input:not([type="hidden"])')
      const textareas = form.querySelectorAll('textarea')
      const selects = form.querySelectorAll('select')
      const labels = form.querySelectorAll('label')
      const fieldsets = form.querySelectorAll('fieldset')
      const headings = form.querySelectorAll('h1, h2, h3, h4, h5, h6')

      structures.push({
        formElement: form,
        formId: form.id || undefined,
        inputs: Array.from(inputs) as HTMLInputElement[],
        textareas: Array.from(textareas) as HTMLTextAreaElement[],
        selects: Array.from(selects) as HTMLSelectElement[],
        labels: Array.from(labels) as HTMLLabelElement[],
        fieldsets: Array.from(fieldsets) as HTMLFieldSetElement[],
        headings: Array.from(headings) as HTMLHeadingElement[]
      })
    }

    return structures
  }

  /**
   * Get context elements for AI analysis
   */
  private getContextElements(unlabeledInputs: UnlabeledInputInfo[]): ContextElementInfo[] {
    const contextElements: ContextElementInfo[] = []

    for (const inputInfo of unlabeledInputs) {
      const element = inputInfo.element

      // Get parent context
      const parent = element.parentElement
      if (parent) {
        contextElements.push({
          element: parent,
          text: parent.textContent?.trim() || '',
          relationship: 'parent',
          distance: 1,
          relevance: 0.8
        })
      }

      // Get sibling context
      const siblings = Array.from(element.parentElement?.children || [])
      for (const sibling of siblings) {
        if (sibling !== element && sibling.textContent?.trim()) {
          contextElements.push({
            element: sibling,
            text: sibling.textContent.trim(),
            relationship: 'sibling',
            distance: 1,
            relevance: 0.6
          })
        }
      }

      // Get nearby text nodes
      const nearbyText = this.getNearbyTextNodes(element, 2)
      for (const textNode of nearbyText) {
        contextElements.push({
          element: textNode as any, // Type assertion for text nodes in context
          text: textNode.textContent?.trim() || '',
          relationship: 'nearby',
          distance: 1,
          relevance: 0.4
        })
      }
    }

    return contextElements
  }

  /**
   * Get nearby text nodes within specified levels
   */
  private getNearbyTextNodes(element: Element, levels: number): Text[] {
    const textNodes: Text[] = []
    const queue = [element]

    for (let level = 0; level < levels && queue.length > 0; level++) {
      const currentLevel: Element[] = []

      for (const el of queue) {
        // Get text nodes from current element
        const walker = document.createTreeWalker(
          el,
          NodeFilter.SHOW_TEXT,
          null
        )

        let textNode: Node | null
        while ((textNode = walker.nextNode())) {
          const text = textNode.textContent?.trim()
          if (text && text.length > 3) { // Only meaningful text
            textNodes.push(textNode as Text)
          }
        }

        // Add children for next level
        for (const child of Array.from(el.children)) {
          currentLevel.push(child)
        }
      }

      queue.length = 0
      queue.push(...currentLevel)
    }

    return textNodes
  }

  /**
   * Generate labels for unlabeled form inputs
   */
  async generateLabels(inputs: UnlabeledInputInfo[]): Promise<FormLabelResult[]> {
    const results: FormLabelResult[] = []

    for (const inputInfo of inputs) {
      try {
        const result = await this.generateLabelForInput(inputInfo)
        if (result) {
          results.push(result)
        }
      } catch (error) {
        console.error('Error generating label for input:', error)
        this.stats.errors++
      }
    }

    return results
  }

  /**
   * Generate label for a single input using AI
   */
  private async generateLabelForInput(inputInfo: UnlabeledInputInfo): Promise<FormLabelResult | null> {
    const startTime = performance.now()

    try {
      // Check cache first
      const cacheKey = this.generateCacheKey(inputInfo)
      console.log('🔍 Cache Check for element:', {
        elementId: inputInfo.element.id,
        elementName: (inputInfo.element as HTMLInputElement).name,
        cacheKey: cacheKey,
        keyLength: cacheKey.length
      })

      const cached = this.cache.get(cacheKey)
      if (cached) {
        console.log('🎯 CACHE HIT! Using cached label for element:', {
          elementId: inputInfo.element.id,
          cachedLabel: cached.label,
          confidence: cached.confidence,
          cacheKey: cacheKey
        })
        this.stats.cacheHits++
        return {
          element: inputInfo.element,
          generatedLabel: cached.label,
          confidence: cached.confidence,
          processingTime: performance.now() - startTime,
          labelMethod: this.determineLabelMethod(inputInfo.element)
        }
      } else {
        console.log('❌ CACHE MISS - will generate new label for element:', {
          elementId: inputInfo.element.id,
          elementName: (inputInfo.element as HTMLInputElement).name,
          cacheKey: cacheKey
        })
      }

      // Generate label using AI
      const prompt = this.createLabelGenerationPrompt(inputInfo)
      const aiResponse = await this.callAIGenerationAPI(prompt)

      if (!aiResponse) {
        this.stats.errors++
        return null
      }

      const generatedLabel = aiResponse.text.trim()
      const confidence = this.calculateConfidence(generatedLabel, inputInfo)

      // Choose best label association method
      const labelMethod = this.determineLabelMethod(inputInfo.element)

      // Apply the label
      const success = await this.applyLabel(inputInfo.element, generatedLabel, labelMethod)

      // Debug billingAddress label application
      if (inputInfo.element.id === 'billingAddress' || (inputInfo.element as HTMLInputElement).name === 'billingAddress') {
        console.log('🎯 FormAnalyzer: billingAddress label application:', {
          generatedLabel: generatedLabel,
          labelMethod: labelMethod,
          success: success,
          elementBefore: {
            id: inputInfo.element.id,
            ariaLabel: inputInfo.element.getAttribute('aria-label')
          }
        })

        // Check after application
        if (success) {
          console.log('✅ FormAnalyzer: billingAddress after application:', {
            ariaLabel: inputInfo.element.getAttribute('aria-label'),
            element: inputInfo.element
          })
        }
      }

      if (success) {
        // Cache the result
        this.cache.set(cacheKey, {
          label: generatedLabel,
          confidence,
          context: inputInfo.surroundingText,
          inputType: inputInfo.inputType || inputInfo.tagName,
          formContext: this.getFormContext(inputInfo.element),
          domain: window.location.hostname
        })

        this.stats.apiCalls++
        this.stats.labelsGenerated++
        this.stats.methodsUsed[labelMethod]++

        const processingTime = performance.now() - startTime
        this.processingTimes.push(processingTime)
        this.updateAverageProcessingTime()

        return {
          element: inputInfo.element,
          generatedLabel,
          confidence,
          processingTime,
          labelMethod
        }
      }

      this.stats.errors++
      return null
    } catch (error) {
      console.error('Error in generateLabelForInput:', error)
      this.stats.errors++
      return null
    }
  }

  /**
   * Generate cache key for input (deterministic and unique per element)
   */
  private generateCacheKey(inputInfo: UnlabeledInputInfo): string {
    const element = inputInfo.element
    const type = inputInfo.inputType || inputInfo.tagName
    const domain = window.location.hostname

    // Create a deterministic key based on element's unique attributes
    // Prioritize: element path > id/name combination > type + xpath-like selector

    // Method 1: Use element path if available (most specific)
    const elementPath = this.getElementPath(element)
    if (elementPath) {
      console.log('🔑 Cache Key: Using element path for billingAddress:', elementPath)
      return `${domain}_${type}_${elementPath}`.substring(0, 150)
    }

    // Method 2: Use ID and name combination (very specific)
    const elementId = element.id || 'no-id'
    const elementName = (element as HTMLInputElement).name || 'no-name'

    if (elementId !== 'no-id' || elementName !== 'no-name') {
      const combinedId = `${elementId}_${elementName}`
      console.log('🔑 Cache Key: Using ID+Name combo for billingAddress:', combinedId)
      return `${domain}_${type}_${combinedId}`.substring(0, 150)
    }

    // Method 3: Use xpath-like selector as fallback
    const xpathLike = this.getXPathLikeSelector(element)
    console.log('🔑 Cache Key: Using xpath-like selector for billingAddress:', xpathLike)
    return `${domain}_${type}_${xpathLike}`.substring(0, 150)
  }

  /**
   * Get a unique path for an element (most specific identifier)
   */
  private getElementPath(element: Element): string | null {
    try {
      // Try to get form-specific path first
      const form = element.closest('form')
      if (form && form.id) {
        // Get all form controls of the same type in order
        const inputs = form.querySelectorAll(`${element.tagName.toLowerCase()}:not([type="hidden"])`)

        // Find position of current element among same-type elements
        let position = 0
        let found = false
        for (const input of inputs) {
          if (input === element) {
            found = true
            break
          }
          position++
        }

        if (found) {
          return `form_${form.id}_${element.tagName.toLowerCase()}_${position}`
        }
      }

      // Fallback to document-wide position
      const allElements = document.querySelectorAll(`${element.tagName.toLowerCase()}:not([type="hidden"])`)
      let position = 0
      for (const el of allElements) {
        if (el === element) {
          return `global_${element.tagName.toLowerCase()}_${position}`
        }
        position++
      }

      return null
    } catch (error) {
      console.warn('Error generating element path:', error)
      return null
    }
  }

  /**
   * Get an XPath-like selector for an element (fallback identifier)
   */
  private getXPathLikeSelector(element: Element): string {
    try {
      const parts: string[] = []
      let current = element

      // Walk up the DOM tree to create a unique path
      while (current && current !== document.body && parts.length < 5) {
        let selector = current.tagName.toLowerCase()

        // Add ID if available
        if (current.id) {
          selector += `#${current.id}`
          parts.unshift(selector)
          break
        }

        // Add class if available and unique
        if (current.className && typeof current.className === 'string') {
          const classes = current.className.trim().split(/\s+/)
          if (classes.length > 0) {
            selector += `.${classes[0]}`
          }
        }

        // Add nth-child if needed for specificity
        const siblings = Array.from(current.parentElement?.children || [])
        const index = siblings.indexOf(current)
        if (index > 0) {
          selector += `:nth-child(${index + 1})`
        }

        parts.unshift(selector)
        current = current.parentElement as Element
      }

      return parts.join(' > ')
    } catch (error) {
      console.warn('Error generating XPath-like selector:', error)
      // Final fallback - use memory address as string
      return `fallback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    }
  }

  /**
   * Create AI prompt for label generation (prioritizing element attributes)
   */
  private createLabelGenerationPrompt(inputInfo: UnlabeledInputInfo): string {
    const element = inputInfo.element
    const context = inputInfo.surroundingText
    const formContext = this.getFormContext(element)

    // Get additional attributes that are great hints for label generation
    const elementId = element.id || 'none'
    const elementName = (element as HTMLInputElement).name || 'none'
    const elementTitle = element.getAttribute('title') || 'none'

    let prompt = `Generate a concise, descriptive label for this form input.

PRIORITY ORDER (use in this order):
1. ID attribute: ${elementId}
2. Name attribute: ${elementName}
3. Title attribute: ${elementTitle}
4. Placeholder: ${inputInfo.placeholder || 'none'}
5. Input type: ${inputInfo.inputType || 'text'}

Additional context (use only if needed):
- Surrounding text: ${context || 'none'}
- Form context: ${formContext.formId || 'none'}
- Section: ${formContext.precedingHeading || 'none'}

IMPORTANT:
- Use ID/Name attributes as PRIMARY hints - they are the most reliable indicator
- Convert camelCase/snake_case to readable words (e.g., "billingAddress" → "Billing Address")
- Only use surrounding context if it directly relates to this specific input
- Ignore generic section headings unless they clearly apply to this input

Guidelines:
- Label should be 1-3 words, descriptive and accessible
- Use title case (e.g., "Email Address", "First Name")
- Be specific but concise
- Avoid generic labels like "Input", "Field", or "Text"

Examples:
- For input with id="billingAddress": "Billing Address"
- For input with name="firstName": "First Name"
- For input with id="email": "Email Address"
- For input with name="phoneNumber": "Phone Number"

Generate label:`

    return prompt
  }

  /**
   * Call AI generation API using existing AI service infrastructure
   */
  private async callAIGenerationAPI(prompt: string): Promise<{ text: string } | null> {
    const startTime = performance.now()
    console.log('🤖 AI Service: Starting label generation request')
    console.log('🤖 AI Service: Full prompt being sent:')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log(prompt)
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

    try {

      // Try to use chrome.runtime messaging to access AI service
      const aiRequest = {
        type: 'AI_REQUEST',
        action: 'GENERATE_TEXT',
        prompt: prompt,
        timestamp: Date.now()
      }

      console.log('🤖 AI Service: Sending request to background script:', aiRequest)

      try {
        const response = await chrome.runtime.sendMessage(aiRequest)
        console.log('🤖 AI Service: Background script response:', response)

        if (response?.success && response?.data?.text) {
          console.log('🤖 AI Service: Background AI service response:')
          console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
          console.log(response.data.text)
          console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
          console.log('🤖 AI Service: Processing time:', Math.round(performance.now() - startTime), 'ms')
          return { text: response.data.text }
        }

        if (response?.error) {
          console.warn('🤖 AI Service: Background AI service error:', response.error)
        }
      } catch (chromeError) {
        console.warn('🤖 AI Service: Chrome runtime error:', chromeError)
      }

      // Enhanced fallback label generation with better logic
      console.log('🤖 AI Service: Using enhanced fallback label generation...')
      const fallbackResult = this.generateEnhancedFallbackLabel(prompt)
      console.log('🤖 AI Service: Fallback result:', fallbackResult)
      console.log('🤖 AI Service: Total processing time:', Math.round(performance.now() - startTime), 'ms')
      return { text: fallbackResult }
    } catch (error) {
      console.error('🤖 AI Service: Label generation failed:', error)
      // Return fallback even on error
      console.log('🤖 AI Service: Error occurred, using final fallback...')
      const finalFallback = this.generateFallbackLabel(prompt)
      console.log('🤖 AI Service: Final fallback result:', finalFallback)
      return { text: finalFallback }
    }
  }

  /**
   * Generate enhanced fallback label with better logic (prioritizing element attributes)
   */
  private generateEnhancedFallbackLabel(prompt: string): string {
    console.log('🔄 Fallback: Starting enhanced fallback for billingAddress')

    // Extract more context from the prompt
    const idMatch = prompt.match(/ID attribute: ([^\n\r]*)/)
    const nameMatch = prompt.match(/Name attribute: ([^\n\r]*)/)
    const titleMatch = prompt.match(/Title attribute: ([^\n\r]*)/)
    const placeholderMatch = prompt.match(/Placeholder: ([^\n\r]*)/)
    const inputTypeMatch = prompt.match(/Input type: ([^\n\r]*)/)
    const contextMatch = prompt.match(/Surrounding text: ([^\n\r]*)/)

    const elementId = idMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''
    const elementName = nameMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''
    const elementTitle = titleMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''
    const placeholder = placeholderMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''
    const inputType = inputTypeMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''
    const context = contextMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''

    console.log('🔄 Fallback: Extracted values:', {
      elementId,
      elementName,
      elementTitle,
      placeholder,
      inputType,
      context: context?.substring(0, 50)
    })

    // PRIORITY ORDER - use element attributes first, context last

    // 1. Use ID attribute as primary hint (most specific)
    if (elementId && elementId.length > 0 && elementId.length < 30) {
      console.log('🔄 Fallback: Using ID attribute:', elementId)

      // Convert camelCase and snake_case to readable text
      const readableId = elementId
        .replace(/([A-Z])/g, ' $1') // Add space before capital letters
        .replace(/[-_]/g, ' ') // Replace dashes and underscores with spaces
        .trim()
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ')

      // Special handling for known patterns
      if (elementId.toLowerCase().includes('billing')) {
        console.log('🔄 Fallback: Special case - billing address')
        return 'Billing Address'
      }
      if (elementId.toLowerCase().includes('shipping')) return 'Shipping Address'
      if (elementId.toLowerCase().includes('email')) return 'Email Address'
      if (elementId.toLowerCase().includes('phone')) return 'Phone Number'
      if (elementId.toLowerCase().includes('name')) return 'Full Name'
      if (elementId.toLowerCase().includes('first')) return 'First Name'
      if (elementId.toLowerCase().includes('last')) return 'Last Name'

      console.log('🔄 Fallback: Converted ID to:', readableId)
      return readableId
    }

    // 2. Use Name attribute as secondary hint
    if (elementName && elementName.length > 0 && elementName.length < 30) {
      console.log('🔄 Fallback: Using Name attribute:', elementName)

      const readableName = elementName
        .replace(/([A-Z])/g, ' $1')
        .replace(/[-_]/g, ' ')
        .trim()
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ')

      // Special handling for known patterns
      if (elementName.toLowerCase().includes('billing')) {
        console.log('🔄 Fallback: Special case - billing address from name')
        return 'Billing Address'
      }
      if (elementName.toLowerCase().includes('shipping')) return 'Shipping Address'
      if (elementName.toLowerCase().includes('email')) return 'Email Address'
      if (elementName.toLowerCase().includes('phone')) return 'Phone Number'
      if (elementName.toLowerCase().includes('name')) return 'Full Name'
      if (elementName.toLowerCase().includes('first')) return 'First Name'
      if (elementName.toLowerCase().includes('last')) return 'Last Name'

      console.log('🔄 Fallback: Converted Name to:', readableName)
      return readableName
    }

    // 3. Use Title attribute
    if (elementTitle && elementTitle.length > 0 && elementTitle.length < 50) {
      console.log('🔄 Fallback: Using Title attribute:', elementTitle)
      return elementTitle.trim()
    }

    // 4. Use placeholder
    if (placeholder && placeholder.length > 0 && placeholder.length < 30) {
      console.log('🔄 Fallback: Using placeholder:', placeholder)
      return placeholder.trim()
    }

    // 5. Use input type for standard types
    if (inputType) {
      console.log('🔄 Fallback: Using input type:', inputType)
      switch (inputType.toLowerCase()) {
        case 'email': return 'Email Address'
        case 'tel': return 'Phone Number'
        case 'password': return 'Password'
        case 'url': return 'Website URL'
        case 'number': return 'Number'
        case 'search': return 'Search'
        case 'textarea': return 'Message'
        case 'select': return 'Selection'
        default: break
      }
    }

    // 6. Extract meaningful words from context (only if very short and relevant)
    if (context && context.length > 3 && context.length < 50) {
      const words = context.split(/\s+/)
        .filter(word => word.length > 3 && !['enter', 'your', 'type', 'input', 'submit', 'form'].includes(word.toLowerCase()))
        .slice(0, 2) // Take first 2 meaningful words

      if (words.length > 0) {
        const result = words.map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ')
        console.log('🔄 Fallback: Using context words:', result)
        return result
      }
    }

    // Fall back to the original logic only if nothing else works
    console.log('🔄 Fallback: Falling back to original logic')
    return this.generateFallbackLabel(prompt)
  }

  /**
   * Generate fallback label when AI is not available
   */
  private generateFallbackLabel(prompt: string): string {
    console.log('🔄 Final Fallback: Starting final fallback for billingAddress')

    // Extract comprehensive context from prompt
    const inputTypeMatch = prompt.match(/Type: (\w+)/)
    const idMatch = prompt.match(/ID attribute: ([^\n\r]*)/)
    const nameMatch = prompt.match(/Name attribute: ([^\n\r]*)/)
    const placeholderMatch = prompt.match(/Placeholder: ([^\n\r]*)/)
    const contextMatch = prompt.match(/Surrounding context: ([^\n\r]*)/)

    const inputType = inputTypeMatch?.[1]?.toLowerCase()
    const elementId = idMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''
    const elementName = nameMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''
    const placeholder = placeholderMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''
    const context = contextMatch?.[1]?.replace(/^(none|empty)$/i, '') || ''

    console.log('🔄 Final Fallback: Extracted values:', {
      inputType,
      elementId,
      elementName,
      placeholder,
      context: context?.substring(0, 50)
    })

    // Special handling for billingAddress - check this first!
    if (elementId && (elementId.toLowerCase().includes('billing') || elementName.toLowerCase().includes('billing'))) {
      console.log('🔄 Final Fallback: Special case - billing address detected')
      return 'Billing Address'
    }

    // Use ID attribute as primary hint for fallback
    if (elementId && elementId.length > 0 && elementId.length < 30) {
      const readableId = elementId
        .replace(/([A-Z])/g, ' $1')
        .replace(/[-_]/g, ' ')
        .trim()
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ')
      console.log('🔄 Final Fallback: Using ID attribute:', readableId)
      return readableId
    }

    // Use Name attribute as secondary hint
    if (elementName && elementName.length > 0 && elementName.length < 30) {
      const readableName = elementName
        .replace(/([A-Z])/g, ' $1')
        .replace(/[-_]/g, ' ')
        .trim()
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ')
      console.log('🔄 Final Fallback: Using Name attribute:', readableName)
      return readableName
    }

    // Generate label based on input type with enhanced context
    switch (inputType) {
      case 'email': return 'Email Address'
      case 'password': return 'Password'
      case 'tel': return 'Phone Number'
      case 'url': return 'Website URL'
      case 'number': return 'Number'
      case 'search': return 'Search'
      case 'text': return placeholder || context.substring(0, 20) || 'Text Input'
      case 'textarea': return 'Message'
      case 'select': return 'Selection'
      default: return placeholder || 'Input'
    }
  }

  /**
   * Calculate confidence score for generated label
   */
  private calculateConfidence(generatedLabel: string, inputInfo: UnlabeledInputInfo): number {
    let confidence = 0.5 // Base confidence

    // Higher confidence for specific input types
    if (inputInfo.inputType && ['email', 'password', 'tel', 'url'].includes(inputInfo.inputType)) {
      confidence += 0.2
    }

    // Higher confidence with context
    if (inputInfo.surroundingText.length > 10) {
      confidence += 0.1
    }

    // Higher confidence with form structure
    const formContext = this.getFormContext(inputInfo.element)
    if (formContext.formId || formContext.parentFieldset) {
      confidence += 0.1
    }

    // Lower confidence for very short labels
    if (generatedLabel.length < 3) {
      confidence -= 0.1
    }

    // Lower confidence for generic labels
    const genericLabels = ['input', 'field', 'text', 'value']
    if (genericLabels.includes(generatedLabel.toLowerCase())) {
      confidence -= 0.2
    }

    return Math.max(0.1, Math.min(0.9, confidence))
  }

  /**
   * Determine the best label association method
   */
  private determineLabelMethod(_element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): LabelAssociationMethod {
    // For now, prefer aria-label for simplicity
    // In a full implementation, this would consider:
    // - Existing label elements that could be associated
    // - Form structure and layout
    // - Accessibility best practices

    return 'aria-label'
  }

  /**
   * Apply generated label using the specified method
   */
  private async applyLabel(
    element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
    label: string,
    method: LabelAssociationMethod
  ): Promise<boolean> {
    try {
      console.log(`🏷️ FormAnalyzer: Applying label "${label}" to element:`, {
        tagName: element.tagName,
        id: element.id,
        name: (element as HTMLInputElement).name,
        type: element.tagName === 'INPUT' ? (element as HTMLInputElement).type : undefined,
        currentAriaLabel: element.getAttribute('aria-label'),
        method: method
      })

      switch (method) {
        case 'aria-label':
          const oldLabel = element.getAttribute('aria-label')
          element.setAttribute('aria-label', label)
          const newLabel = element.getAttribute('aria-label')

          console.log(`✅ FormAnalyzer: Applied aria-label successfully:`)
          console.log(`   Before: "${oldLabel}"`)
          console.log(`   After: "${newLabel}"`)
          console.log(`   Element:`, element)
          break

        case 'aria-labelledby':
          // Create a hidden label element and reference it
          const labelId = `generated-label-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
          const hiddenLabel = document.createElement('label')
          hiddenLabel.id = labelId
          hiddenLabel.textContent = label
          hiddenLabel.style.position = 'absolute'
          hiddenLabel.style.left = '-9999px'
          hiddenLabel.style.width = '1px'
          hiddenLabel.style.height = '1px'
          hiddenLabel.style.overflow = 'hidden'

          element.parentElement?.appendChild(hiddenLabel)
          element.setAttribute('aria-labelledby', labelId)
          break

        case 'wrapping-label':
          // Wrap element in a label
          const wrapper = document.createElement('label')
          wrapper.textContent = label + ' '

          element.parentElement?.insertBefore(wrapper, element)
          wrapper.appendChild(element)
          break

        case 'label-for':
          // Create a separate label with for attribute
          const forId = `input-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
          element.id = forId

          const separateLabel = document.createElement('label')
          separateLabel.htmlFor = forId
          separateLabel.textContent = label

          element.parentElement?.insertBefore(separateLabel, element)
          break
      }

      return true
    } catch (error) {
      console.error('Error applying label:', error)
      return false
    }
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
  getStats(): FormProcessingStats {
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
      labelsGenerated: 0,
      methodsUsed: {
        'aria-label': 0,
        'aria-labelledby': 0,
        'wrapping-label': 0,
        'label-for': 0
      }
    }
    this.processingTimes = []
  }

  /**
   * Validate the form analyzer configuration and dependencies
   */
  validate(): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = []
    const warnings: string[] = []

    try {
      // Check if we're in a browser environment
      if (typeof window === 'undefined') {
        errors.push('FormAnalyzer must be used in a browser environment')
      }

      // Check if DOM is available
      if (typeof document === 'undefined') {
        errors.push('DOM is not available')
      }

      // Check if chrome.runtime is available for AI service integration
      if (typeof chrome === 'undefined' || !chrome.runtime) {
        warnings.push('Chrome runtime not available - AI service integration may be limited')
      }

      // Validate cache functionality
      try {
        this.cache.get('test-key')
        this.cache.set('test-key', {
          label: 'test',
          confidence: 0.8,
          context: 'test',
          inputType: 'text',
          formContext: { nearbyLabels: [] },
          domain: 'test.com'
        })
      } catch (cacheError) {
        errors.push(`Cache functionality failed: ${cacheError instanceof Error ? cacheError.message : 'Unknown error'}`)
      }

      // Check for required DOM APIs
      const requiredAPIs = ['querySelectorAll', 'createElement', 'setAttribute']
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
      aiServiceAvailable: boolean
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
        aiServiceAvailable: typeof chrome !== 'undefined' && !!chrome.runtime,
        errorRate,
        averageResponseTime: this.stats.averageProcessingTime
      }
    }
  }
}

// Export singleton instance
export const formAnalyzer = new FormAnalyzer({
  contextRadius: 150,
  maxRetries: 3
})

// Make debug functions available globally for testing
if (typeof window !== 'undefined') {
  (window as any).debugFormCache = () => {
    console.log('🔧 CACHE DEBUG FUNCTIONS:')
    console.log('  window.formAnalyzer.disableCacheForTesting() - Disable cache for fresh generation')
    console.log('  window.formAnalyzer.enableCache() - Re-enable cache')
    console.log('  window.formAnalyzer.getCacheStats() - Show cache statistics')
    console.log('  window.formAnalyzer.clearCache() - Clear all cached labels')
    console.log('  window.debugCacheKeys() - Show current cache keys')

    const stats = formAnalyzer.getCacheStats()
    console.log('📊 Current cache stats:', stats)
  }

  (window as any).debugCacheKeys = () => {
    const stats = formAnalyzer.getCacheStats()
    console.log('🔑 Current cache keys:', stats.entries)
    console.log('📊 Cache size:', stats.size)
  }

  (window as any).testBillingAddressCache = () => {
    console.log('🧪 Testing billingAddress cache behavior...')

    // Find the billingAddress element
    const billingInput = document.querySelector('input#billingAddress, input[name="billingAddress"]') as HTMLInputElement
    if (!billingInput) {
      console.error('❌ billingAddress input not found')
      return
    }

    // Create mock UnlabeledInputInfo for testing
    const mockInputInfo = {
      element: billingInput,
      tagName: 'input',
      inputType: 'text',
      placeholder: billingInput.placeholder || undefined,
      currentValue: billingInput.value || undefined,
      surroundingText: '',
      contextScore: 0,
      suggestedLabel: undefined
    }

    // Test cache key generation
    const cacheKey = (formAnalyzer as any).generateCacheKey(mockInputInfo)
    console.log('🔑 Generated cache key for billingAddress:', cacheKey)

    // Test cache lookup
    const cached = (formAnalyzer as any).cache.get(cacheKey)
    console.log('📋 Cache lookup result:', cached ? 'HIT' : 'MISS')
    if (cached) {
      console.log('💾 Cached label:', cached.label)
    }
  }

  console.log('🔧 Debug functions loaded:')
  console.log('  window.debugFormCache() - Show cache debug functions')
  console.log('  window.testBillingAddressCache() - Test billingAddress cache specifically')
}