/**
 * Form Validation Analyzer for Magic ARIA Chrome extension
 * Handles AI-powered form validation accessibility analysis and remediation
 */

import type {
  ValidationIssue,
  ErrorAssociationIssue,
  ErrorTimingIssue,
  ValidationRemediation,
  FormValidationCacheEntry,
  FormValidationAnalysisOptions,
  FormValidationProcessingStats
} from './types.js'

// Create a simple cache interface for form validation analysis
interface FormValidationCache {
  get(key: string): FormValidationCacheEntry | null;
  set(key: string, entry: Omit<FormValidationCacheEntry, 'timestamp' | 'expiresAt'>): void;
  clear(): void;
  cleanup(): void;
}

/**
 * Form validation cache implementation
 */
class FormValidationCacheImpl implements FormValidationCache {
  private cache = new Map<string, FormValidationCacheEntry>()
  private readonly CACHE_DURATION = 24 * 60 * 60 * 1000 // 24 hours

  get(key: string): FormValidationCacheEntry | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }

    return entry
  }

  set(key: string, entry: Omit<FormValidationCacheEntry, 'timestamp' | 'expiresAt'>): void {
    const cacheEntry: FormValidationCacheEntry = {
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
 * Form validation analyzer for accessibility compliance
 */
export class FormValidationAnalyzer {
  private cache: FormValidationCache = new FormValidationCacheImpl()
  private stats: FormValidationProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0,
    validationIssuesFound: 0,
    associationIssuesFound: 0,
    fixesGenerated: 0,
    formsAnalyzed: 0
  }

  private processingTimes: number[] = []

  constructor(_options?: FormValidationAnalysisOptions) {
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
   * Analyze error messages for accessibility issues
   */
  async analyzeErrorMessages(): Promise<ValidationIssue[]> {
    const startTime = performance.now()

    try {
      console.log('🔍 FormValidationAnalyzer: Starting error message analysis...')

      // Generate cache key for page analysis
      const cacheKey = this.generatePageCacheKey()
      const cached = this.cache.get(cacheKey)

      if (cached && cached.validationIssues) {
        console.log('🎯 CACHE HIT! Using cached validation analysis')
        this.stats.cacheHits++
        return cached.validationIssues
      }

      const issues: ValidationIssue[] = []

      // Find all forms on the page
      const forms = document.querySelectorAll('form')

      for (const form of forms) {
        const formIssues = await this.analyzeFormErrors(form as HTMLFormElement)
        issues.push(...formIssues)
      }

      // Also check for forms created with JavaScript (no form element)
      const jsForms = this.findJavaScriptForms()
      for (const jsForm of jsForms) {
        const formIssues = await this.analyzeJavaScriptFormErrors(jsForm)
        issues.push(...formIssues)
      }

      console.log(`✅ FormValidationAnalyzer: Found ${issues.length} validation issues`)

      // Update statistics
      this.stats.validationIssuesFound += issues.length
      this.stats.formsAnalyzed += forms.length + jsForms.length

      const processingTime = performance.now() - startTime
      this.processingTimes.push(processingTime)
      this.updateAverageProcessingTime()
      this.stats.totalProcessed++

      return issues

    } catch (error) {
      console.error('Error during error message analysis:', error)
      this.stats.errors++
      return []
    }
  }

  /**
   * Analyze error messages in a single form
   */
  private async analyzeFormErrors(form: HTMLFormElement): Promise<ValidationIssue[]> {
    const issues: ValidationIssue[] = []

    // Check for form validation attributes
    const inputs = form.querySelectorAll('input, select, textarea')

    for (const input of inputs) {
      const inputIssues = await this.analyzeInputValidation(input as HTMLElement)
      issues.push(...inputIssues)
    }

    return issues
  }

  /**
   * Analyze validation for a single input
   */
  private async analyzeInputValidation(input: HTMLElement): Promise<ValidationIssue[]> {
    const issues: ValidationIssue[] = []

    // Check for required fields without error messages
    if (input.hasAttribute('required') || input.hasAttribute('aria-required')) {
      const errorMessageIssue = this.checkForErrorMessage(input)
      if (errorMessageIssue) {
        issues.push(errorMessageIssue)
      }
    }

    // Check for pattern validation
    if (input.hasAttribute('pattern')) {
      const patternErrorIssue = this.checkPatternErrorMessage(input)
      if (patternErrorIssue) {
        issues.push(patternErrorIssue)
      }
    }

    // Check for custom validation
    if (input.hasAttribute('data-validation')) {
      const customErrorIssue = this.checkCustomValidationError(input)
      if (customErrorIssue) {
        issues.push(customErrorIssue)
      }
    }

    return issues
  }

  /**
   * Check for error message for required input
   */
  private checkForErrorMessage(input: HTMLElement): ValidationIssue | null {
    // Look for associated error message
    const errorId = input.getAttribute('aria-describedby')
    if (errorId) {
      const errorElement = document.getElementById(errorId)
      if (errorElement && errorElement.textContent?.trim()) {
        return null // Error message exists
      }
    }

    // Check for validation message
    const validationMessage = (input as HTMLInputElement).validationMessage
    if (validationMessage) {
      return null // Browser validation message available
    }

    // Check for custom error span
    const errorSpan = input.parentElement?.querySelector('.error, .invalid-feedback, .error-message')
    if (errorSpan && errorSpan.textContent?.trim()) {
      return null // Error message exists
    }

    return {
      type: 'validation-issue',
      severity: 'high',
      element: this.getElementSelector(input),
      elementReference: input,
      description: 'Field is required but no error message found',
      suggestion: 'Add aria-describedby attribute pointing to error message element',
      location: `Input at position (${this.getElementPosition(input).x}, ${this.getElementPosition(input).y})`,
      xpath: this.getElementXPath(input),
      issue: 'missing-error',
      errorMessage: '',
      suggestedFix: 'Add error message element with aria-describedby or aria-labelledby'
    }
  }

  /**
   * Check pattern error message for input with pattern attribute
   */
  private checkPatternErrorMessage(input: HTMLElement): ValidationIssue | null {
    const pattern = input.getAttribute('pattern')
    const title = input.getAttribute('title')

    if (pattern && !title) {
      return {
        type: 'validation-issue',
        severity: 'high',
        element: this.getElementSelector(input),
        elementReference: input,
        description: 'Pattern validation without accessible error message',
        suggestion: 'Add title attribute explaining the required format',
        location: `Input at position (${this.getElementPosition(input).x}, ${this.getElementPosition(input).y})`,
        xpath: this.getElementXPath(input),
        issue: 'missing-error',
        errorMessage: '',
        suggestedFix: 'Add title attribute explaining the required format'
      }
    }

    return null
  }

  /**
   * Check custom validation error message
   */
  private checkCustomValidationError(input: HTMLElement): ValidationIssue | null {
    const validationRules = input.getAttribute('data-validation')

    if (validationRules) {
      const errorElement = input.parentElement?.querySelector('.error, .invalid-feedback')
      if (!errorElement) {
        return {
          type: 'validation-issue',
          severity: 'high',
          element: this.getElementSelector(input),
          elementReference: input,
          description: 'Custom validation without error message container',
          suggestion: 'Add error message element with aria-live="polite"',
          location: `Input at position (${this.getElementPosition(input).x}, ${this.getElementPosition(input).y})`,
          xpath: this.getElementXPath(input),
          issue: 'missing-error',
          errorMessage: '',
          suggestedFix: 'Add error message element with aria-live="polite"'
        }
      }
    }

    return null
  }

  /**
   * Find JavaScript forms (form-like containers)
   */
  private findJavaScriptForms(): HTMLElement[] {
    // Find form-like containers that might be created with JavaScript
    const jsFormSelectors = [
      '.form-container',
      '.js-form',
      '[data-form]',
      '.contact-form',
      '.search-form'
    ]

    const jsForms: HTMLElement[] = []

    for (const selector of jsFormSelectors) {
      const forms = document.querySelectorAll(selector)
      for (const form of forms) {
        if (form.querySelectorAll('input, select, textarea').length > 0) {
          jsForms.push(form as HTMLElement)
        }
      }
    }

    return jsForms
  }

  /**
   * Analyze JavaScript form errors
   */
  private async analyzeJavaScriptFormErrors(form: HTMLElement): Promise<ValidationIssue[]> {
    const issues: ValidationIssue[] = []

    // Similar analysis for JavaScript forms
    const inputs = form.querySelectorAll('input, select, textarea')

    for (const input of inputs) {
      const inputIssues = await this.analyzeInputValidation(input as HTMLElement)
      issues.push(...inputIssues)
    }

    return issues
  }


  /**
   * Find all inputs within a form
   */
  private findFormInputs(form: HTMLFormElement): (HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)[] {
    const inputs: (HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)[] = []

    // Find different types of form controls
    const inputSelectors = [
      'input:not([type="hidden"])',
      'textarea',
      'select'
    ]

    inputSelectors.forEach(selector => {
      const elements = form.querySelectorAll(selector)
      elements.forEach(element => {
        inputs.push(element as any)
      })
    })

    return inputs
  }











  /**
   * Find all forms on the page
   */
  private findAllForms(): HTMLFormElement[] {
    const forms = Array.from(document.querySelectorAll('form')) as HTMLFormElement[]

    // Also look for form-like containers with inputs
    const formLikeContainers = Array.from(document.querySelectorAll('[role="form"], .form-container')) as HTMLElement[]

    const allForms = [...forms]

    // Convert form-like containers to form elements for consistent processing
    formLikeContainers.forEach(container => {
      if (container.querySelector('input, textarea, select')) {
        // Create a synthetic form object for analysis
        allForms.push(container as any)
      }
    })

    return allForms.filter(form => {
      const rect = form.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    })
  }

  /**
   * Check error association issues
   */
  async checkErrorAssociation(): Promise<ErrorAssociationIssue[]> {
    const issues: ErrorAssociationIssue[] = []

    try {
      // Find all error messages
      const errorElements = this.findErrorElements()

      for (const errorElement of errorElements) {
        const associationIssue = await this.analyzeErrorAssociation(errorElement)
        if (associationIssue) {
          issues.push(associationIssue)
        }
      }

    } catch (error) {
      console.error('Error checking error association:', error)
      this.stats.errors++
    }

    return issues
  }

  /**
   * Find all error elements on the page
   */
  private findErrorElements(): HTMLElement[] {
    const errorSelectors = [
      '.error',
      '.invalid-feedback',
      '.error-message',
      '[role="alert"]',
      '.alert-danger',
      '.validation-error'
    ]

    const errorElements: HTMLElement[] = []

    for (const selector of errorSelectors) {
      const elements = document.querySelectorAll(selector)
      for (const element of elements) {
        if (element.textContent?.trim()) {
          errorElements.push(element as HTMLElement)
        }
      }
    }

    return errorElements
  }


  /**
   * Calculate association strength between input and error
   */
  private calculateAssociationStrength(input: HTMLElement, error: HTMLElement): number {
    let strength = 0.5 // Base strength

    // Stronger association if IDs are used
    if (error.id && input.getAttribute('aria-describedby')?.includes(error.id)) {
      strength += 0.3
    }

    // Stronger if error is visually adjacent
    if (this.areElementsAdjacent(input, error)) {
      strength += 0.2
    }

    return Math.min(strength, 1.0)
  }

  /**
   * Check if elements are adjacent (within 100 pixels)
   */
  private areElementsAdjacent(input: HTMLElement, error: HTMLElement): boolean {
    const inputRect = input.getBoundingClientRect()
    const errorRect = error.getBoundingClientRect()

    const distance = Math.sqrt(
      Math.pow(errorRect.left - inputRect.left, 2) +
      Math.pow(errorRect.top - inputRect.top, 2)
    )

    return distance < 100 // Within 100 pixels
  }

  /**
   * Analyze error association for a single error element
   */
  private async analyzeErrorAssociation(errorElement: HTMLElement): Promise<ErrorAssociationIssue | null> {
    try {
      // Check for aria-describedby associations
      const describedById = errorElement.id
      if (describedById) {
        const associatedInputs = document.querySelectorAll(`[aria-describedby~="${describedById}"]`)

        if (associatedInputs.length > 0) {
          for (const input of associatedInputs) {
            const strength = this.calculateAssociationStrength(input as HTMLElement, errorElement)

            return {
              type: 'error-association-issue',
              severity: strength < 0.7 ? 'high' : 'medium',
              element: this.getElementSelector(input),
              description: 'Error message association analysis',
              suggestion: 'Ensure error message is properly associated with input',
              location: `Error association between input and error element`,
              xpath: this.getElementXPath(input),
              inputElement: input as HTMLElement,
              errorElement,
              associationMethod: 'aria-describedby',
              strength
            }
          }
        }
      }

      // Check for aria-labelledby associations
      const labelledById = errorElement.getAttribute('aria-labelledby')
      if (labelledById) {
        const associatedInputs = document.querySelectorAll(`[aria-labelledby~="${labelledById}"]`)

        if (associatedInputs.length > 0) {
          for (const input of associatedInputs) {
            const strength = this.calculateAssociationStrength(input as HTMLElement, errorElement)

            return {
              type: 'error-association-issue',
              severity: strength < 0.7 ? 'high' : 'medium',
              element: this.getElementSelector(input),
              description: 'Error message association analysis',
              suggestion: 'Ensure error message is properly associated with input',
              location: `Error association between input and error element`,
              xpath: this.getElementXPath(input),
              inputElement: input as HTMLElement,
              errorElement,
              associationMethod: 'aria-labelledby',
              strength
            }
          }
        }
      }

      // Check for wrapping associations
      const parentInput = errorElement.closest('label')?.querySelector('input, select, textarea')
      if (parentInput) {
        return {
          type: 'error-association-issue',
          severity: 'medium',
          element: this.getElementSelector(parentInput),
          description: 'Error message association analysis',
          suggestion: 'Ensure error message is properly associated with input',
          location: `Error association between input and error element`,
          xpath: this.getElementXPath(parentInput),
          inputElement: parentInput as HTMLElement,
          errorElement,
          associationMethod: 'wrapping',
          strength: 0.9
        }
      }

      // No clear association found
      return {
        type: 'error-association-issue',
        severity: 'high',
        element: this.getElementSelector(errorElement),
        description: 'Error message has no clear association with input',
        suggestion: 'Associate error message with input using aria-describedby',
        location: `Unassociated error element`,
        xpath: this.getElementXPath(errorElement),
        inputElement: errorElement, // Use error element as fallback
        errorElement,
        associationMethod: 'none',
        strength: 0.0
      }

    } catch (error) {
      console.error('Error analyzing error association:', error)
      return null
    }
  }




  /**
   * Generate page-level cache key
   */
  private generatePageCacheKey(): string {
    const url = window.location.href
    const timestamp = Math.floor(Date.now() / (1000 * 60 * 60)) // Hour-based cache
    return `formvalidation_${url}_${timestamp}`.substring(0, 150)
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
  getStats(): FormValidationProcessingStats {
    return { ...this.stats }
  }


  /**
   * Get element selector for an element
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
   * Get element position
   */
  private getElementPosition(element: Element): { x: number; y: number } {
    const rect = element.getBoundingClientRect()
    return { x: rect.left, y: rect.top }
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
      validationIssuesFound: 0,
      associationIssuesFound: 0,
      fixesGenerated: 0,
      formsAnalyzed: 0
    }
    this.processingTimes = []
  }

  /**
   * Validate error timing for form validation
   */
  async validateErrorTiming(): Promise<ErrorTimingIssue[]> {
    try {
      console.log('🔍 FormValidationAnalyzer: Starting error timing validation...')

      // Generate cache key for page analysis
      const cacheKey = this.generatePageCacheKey()
      const cached = this.cache.get(cacheKey)

      if (cached && cached.timingIssues) {
        console.log('🎯 CACHE HIT! Using cached timing analysis')
        this.stats.cacheHits++
        return cached.timingIssues
      }

      // Find forms with potential timing issues
      const forms = this.findAllForms()
      const allIssues: ErrorTimingIssue[] = []

      for (const form of forms) {
        const timingIssues = await this.analyzeFormTiming(form as HTMLFormElement)
        allIssues.push(...timingIssues)
      }

      console.log(`✅ FormValidationAnalyzer: Found ${allIssues.length} error timing issues`)

      // Update statistics
      this.stats.validationIssuesFound += allIssues.length

      const processingTime = performance.now() - Date.now()
      this.processingTimes.push(processingTime)
      this.updateAverageProcessingTime()
      this.stats.totalProcessed++

      return allIssues

    } catch (error) {
      console.error('Error during error timing validation:', error)
      this.stats.errors++
      return []
    }
  }

  /**
   * Analyze form timing for validation issues
   */
  private async analyzeFormTiming(form: HTMLFormElement): Promise<ErrorTimingIssue[]> {
    const issues: ErrorTimingIssue[] = []

    try {
      const inputs = this.findFormInputs(form)

      for (const input of inputs) {
        const timingIssue = this.analyzeInputTiming(input as HTMLElement)
        if (timingIssue) {
          issues.push(timingIssue)
        }
      }

    } catch (error) {
      console.error('Error analyzing form timing:', error)
      this.stats.errors++
    }

    return issues
  }

  /**
   * Analyze input timing for validation issues
   */
  private analyzeInputTiming(input: HTMLElement): ErrorTimingIssue | null {
    // Check for immediate validation (might be too aggressive)
    const hasBlurValidation = input.hasAttribute('data-validate-on-blur') ||
                             input.hasAttribute('data-immediate-validation')

    if (hasBlurValidation) {
      return {
        element: input,
        issue: 'immediate-validation',
        timing: 'onblur',
        suggestion: 'Consider validating on form submission instead of onblur',
        reasoning: 'Immediate validation can be disruptive for users'
      }
    }

    // Check for missing validation timing
    if (input.hasAttribute('required') && !input.hasAttribute('data-validation-timing')) {
      return {
        element: input,
        issue: 'missing-validation-timing',
        timing: 'unknown',
        suggestion: 'Specify when validation should occur (onsubmit, onblur, etc.)',
        reasoning: 'Clear validation timing improves user experience'
      }
    }

    return null
  }

  /**
   * Generate validation remediations for all issues
   */
  async generateValidationRemediations(): Promise<ValidationRemediation[]> {
    const remediations: ValidationRemediation[] = []

    try {
      console.log('🔧 FormValidationAnalyzer: Generating validation remediations...')

      // Generate error message remediations
      const errorIssues = await this.analyzeErrorMessages()
      for (const issue of errorIssues) {
        const remediation = this.generateErrorMessageRemediation(issue)
        if (remediation) {
          remediations.push(remediation)
        }
      }

      // Generate error association remediations
      const associationIssues = await this.checkErrorAssociation()
      for (const issue of associationIssues) {
        const remediation = this.generateErrorAssociationRemediation(issue)
        if (remediation) {
          remediations.push(remediation)
        }
      }

      // Generate timing remediations
      const timingIssues = await this.validateErrorTiming()
      for (const issue of timingIssues) {
        const remediation = this.generateErrorTimingRemediation(issue)
        if (remediation) {
          remediations.push(remediation)
        }
      }

      console.log(`✅ FormValidationAnalyzer: Generated ${remediations.length} remediations`)

      // Update statistics
      this.stats.fixesGenerated += remediations.length

    } catch (error) {
      console.error('Error generating validation remediations:', error)
      this.stats.errors++
    }

    return remediations
  }

  /**
   * Generate remediation for error message issue
   */
  private generateErrorMessageRemediation(issue: ValidationIssue): ValidationRemediation | null {
    try {
      switch (issue.issue) {
        case 'missing-error':
          return {
            element: issue.elementReference,
            issue: 'missing-error-message',
            remediation: 'add-error-message',
            suggestedFix: this.generateErrorMessageHTML(issue.elementReference),
            reasoning: 'Error messages help users understand and fix validation failures'
          }

        case 'error-not-associated':
          return {
            element: issue.elementReference,
            issue: 'improve-error-association',
            remediation: 'associate-error-message',
            suggestedFix: 'Add aria-describedby attribute to associate error with input',
            reasoning: 'Screen readers need proper error-to-input associations'
          }

        case 'error-not-visible':
          return {
            element: issue.elementReference,
            issue: 'make-error-visible',
            remediation: 'show-error-message',
            suggestedFix: 'Ensure error message has proper CSS to be visible',
            reasoning: 'Error messages must be visible to all users'
          }
      }

      return null
    } catch (error) {
      console.error('Error generating error message remediation:', error)
      return null
    }
  }

  /**
   * Generate HTML for error message element
   */
  private generateErrorMessageHTML(element: HTMLElement): string {
    const elementId = element.id || `input-${Date.now()}`
    const errorId = `error-${elementId}`

    return `<span id="${errorId}" class="error" aria-live="polite" style="color: red; font-size: 0.9em;"></span>`
  }

  /**
   * Generate remediation for error association issue
   */
  private generateErrorAssociationRemediation(issue: ErrorAssociationIssue): ValidationRemediation | null {
    try {
      if (issue.strength === 0.0) {
        return {
          element: issue.inputElement,
          issue: 'no-error-association',
          remediation: 'create-error-association',
          suggestedFix: `Add aria-describedby="${issue.errorElement.id}" to input element`,
          reasoning: 'Error messages must be properly associated with form inputs'
        }
      }

      if (issue.strength < 0.7) {
        return {
          element: issue.inputElement,
          issue: 'weak-error-association',
          remediation: 'strengthen-error-association',
          suggestedFix: 'Ensure error message is visually adjacent to input',
          reasoning: 'Weak associations can confuse screen reader users'
        }
      }

      return null
    } catch (error) {
      console.error('Error generating error association remediation:', error)
      return null
    }
  }

  /**
   * Generate remediation for error timing issue
   */
  private generateErrorTimingRemediation(issue: ErrorTimingIssue): ValidationRemediation | null {
    try {
      return {
        element: issue.element,
        issue: 'validation-timing-issue',
        remediation: 'improve-validation-timing',
        suggestedFix: issue.suggestion,
        reasoning: issue.reasoning
      }
    } catch (error) {
      console.error('Error generating error timing remediation:', error)
      return null
    }
  }

  /**
   * Validate the form validation analyzer configuration and dependencies
   */
  validate(): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = []
    const warnings: string[] = []

    try {
      // Check if we're in a browser environment
      if (typeof window === 'undefined') {
        errors.push('FormValidationAnalyzer must be used in a browser environment')
      }

      // Check if DOM is available
      if (typeof document === 'undefined') {
        errors.push('DOM is not available')
      }

      // Validate cache functionality
      try {
        this.cache.get('test-key')
        this.cache.set('test-key', {
          validationIssues: [],
          associationIssues: [],
          timingIssues: [],
          url: 'test-url',
          formCount: 0,
          totalInputs: 0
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
export const formValidationAnalyzer = new FormValidationAnalyzer()

// Make debug functions available globally for testing
if (typeof window !== 'undefined') {
  (window as any).debugFormValidationCache = () => {
    console.log('🔧 FORM VALIDATION CACHE DEBUG FUNCTIONS:')
    console.log('  window.formValidationAnalyzer.getCacheStats() - Show cache statistics')
    console.log('  window.formValidationAnalyzer.clearCache() - Clear all cached analyses')
    console.log('  window.debugFormValidationKeys() - Show current cache keys')

    const stats = formValidationAnalyzer.getCacheStats()
    console.log('📊 Current cache stats:', stats)
  }

  (window as any).debugFormValidationKeys = () => {
    const stats = formValidationAnalyzer.getCacheStats()
    console.log('🔑 Current cache keys:', stats.entries)
    console.log('📊 Cache size:', stats.size)
  }

  console.log('🔧 Debug functions loaded:')
  console.log('  window.debugFormValidationCache() - Show form validation cache debug functions')
}