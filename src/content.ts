/**
 * Content script for Magic ARIA Chrome extension
 * Handles accessibility scanning and DOM analysis on web pages
 */

import type {
         AccessibilityScanRequest,
         ScanResult,
         DOMAnalysisRequest,
         DOMAnalysisResult,
         ErrorResponse,
         ContentScriptReady,
         AIRequest,
         AccessibilityAnalysisRequest,
         AccessibilityIssue,
         ScanMetadata,
         FormLabelResult,
         LinkButtonAriaLabelResult
       } from './types.js'

// Import form label generator
import { formAnalyzer } from './form-label-generator.js'

// Import link/button aria-label generator
import { linkButtonAriaLabelGenerator } from './link-button-aria-label-generator.js'

// Import heading analyzer
import { headingAnalyzer } from './heading-analyzer.js'

/**
 * Comprehensive DOM analysis module for accessibility scanning
 * Implements systematic DOM traversal and accessibility issue detection
 */
class DOMAnalyzer {
  private elementCache = new WeakMap<Element, AccessibilityIssue[]>()
  private observer?: IntersectionObserver
  private scanQueue: Element[] = []
  private isScanning = false

  constructor() {
    this.observer = this.setupIntersectionObserver()
  }

  /**
   * Main scanning method that supports different scan types
   */
  async scanPage(scanType: 'full' | 'images' | 'forms' | 'links' | 'headings' = 'full'): Promise<{
    issues: AccessibilityIssue[]
    metadata: ScanMetadata
  }> {
    const startTime = performance.now()
    const allIssues: AccessibilityIssue[] = []

    try {
      console.log(`Starting ${scanType} accessibility scan...`)

      switch (scanType) {
        case 'full':
          allIssues.push(...await this.scanAllElements())
          break
        case 'images':
          allIssues.push(...await this.scanImages())
          break
        case 'forms':
          allIssues.push(...await this.scanForms())
          break
        case 'links':
          allIssues.push(...await this.scanLinks())
          break
        case 'headings':
          console.log('🔍 SCAN_HEADINGS: Starting heading-specific scan')
          allIssues.push(...await this.scanHeadings())
          break
      }

      const scanTime = performance.now() - startTime
      const metadata: ScanMetadata = {
        scanType,
        totalElements: document.querySelectorAll('*').length,
        issuesFound: allIssues.length,
        scanTime,
        url: window.location.href,
        timestamp: Date.now()
      }

      console.log(`Scan completed in ${scanTime.toFixed(2)}ms. Found ${allIssues.length} issues.`)
      return { issues: allIssues, metadata }

    } catch (error) {
      console.error('Error during accessibility scan:', error)
      throw error
    }
  }

  /**
   * Scan all elements on the page for accessibility issues
   */
  private async scanAllElements(): Promise<AccessibilityIssue[]> {
    const allElements = document.querySelectorAll('*')
    const issues: AccessibilityIssue[] = []

    // Process elements directly without chunking for small pages
    allElements.forEach(element => {
      const elementIssues = this.analyzeElement(element)
      if (elementIssues.length > 0) {
        issues.push(...elementIssues)
      }
    })

    // Add advanced heading structure analysis and AI-powered remediation to full scans
    try {
      console.log('🔍 FULL_SCAN: Including advanced heading analysis and AI remediation in full scan')
      const headingAnalysis = await headingAnalyzer.analyzeHeadingStructure()

      // Convert heading issues to accessibility issues
      headingAnalysis.hierarchyIssues.forEach(issue => {
        issues.push({
          type: `heading-${issue.type}`,
          severity: issue.severity === 'critical' ? 'high' : issue.severity,
          element: 'heading',
          description: issue.description,
          suggestion: issue.suggestion,
          location: `H${issue.affectedElement || 'unknown'}`,
          xpath: issue.xpath,
          domPath: issue.xpath
        })
      })

      // Add visual heading issues
      headingAnalysis.visualHeadings.forEach(visualHeading => {
        if (visualHeading.confidence > 0.7) {
          issues.push({
            type: 'visual-heading-detected',
            severity: 'medium',
            element: visualHeading.element.tagName.toLowerCase(),
            description: `Text styled as heading but using ${visualHeading.element.tagName} tag`,
            suggestion: `Convert to H${visualHeading.suggestedLevel} or add role="heading" with aria-level="${visualHeading.suggestedLevel}"`,
            location: this.getElementLocation(visualHeading.element as HTMLElement),
            xpath: visualHeading.xpath,
            domPath: visualHeading.xpath
          })
        }
      })

      // Add missing heading issues
      headingAnalysis.missingHeadings.forEach(missing => {
        issues.push({
          type: 'missing-heading',
          severity: 'high',
          element: 'document',
          description: `Missing H${missing.suggestedLevel} heading`,
          suggestion: `Add H${missing.suggestedLevel} heading: "${missing.context}"`,
          location: missing.location,
          xpath: missing.xpath,
          domPath: missing.xpath
        })
      })

      console.log(`✅ FULL_SCAN: Added ${headingAnalysis.hierarchyIssues.length + headingAnalysis.visualHeadings.length + headingAnalysis.missingHeadings.length} heading-related issues`)

      // AI-POWERED AUTOMATIC REMEDIATION
      console.log(`🎯 FULL_SCAN: Starting AI-powered heading remediation for ${headingAnalysis.remediationSuggestions.length} suggestions...`)

      if (headingAnalysis.remediationSuggestions.length > 0) {
        const remediationResults = await applyHeadingRemediations(headingAnalysis.remediationSuggestions)

        if (remediationResults.length > 0) {
          console.log(`✅ FULL_SCAN: Successfully applied ${remediationResults.length} AI-powered heading remediations`)

          // Log each remediation result
          remediationResults.forEach((result, index) => {
            if (result.success) {
              // Use stored metadata instead of element reference
              const elementInfo = typeof result.oldElement === 'object' && result.oldElement?.tagName
                ? result.oldElement.tagName
                : result.newElement?.tagName || 'Unknown'
              console.log(`   ✅ ${index + 1}. ${result.action}: ${elementInfo} -> H${result.suggestedLevel || 'N/A'}`)
            } else {
              console.log(`   ❌ ${index + 1}. Failed: ${result.error}`)
            }
          })

          // Create new issues array without the fixed heading issues
          const issuesBeforeRemediation = issues.length
          const filteredIssues = issues.filter(issue =>
            !issue.type.startsWith('heading-') &&
            issue.type !== 'visual-heading-detected' &&
            issue.type !== 'missing-heading'
          )

          if (filteredIssues.length < issuesBeforeRemediation) {
            console.log(`🔄 FULL_SCAN: Removed ${issuesBeforeRemediation - filteredIssues.length} fixed heading issues`)
            // Replace the issues array with filtered version
            issues.length = 0
            issues.push(...filteredIssues)
          }

        } else {
          console.log(`⚠️ FULL_SCAN: No heading remediations were actually applied`)
        }
      } else {
        console.log(`ℹ️ FULL_SCAN: No heading remediations needed`)
      }

    } catch (error) {
      console.error('Error during full scan heading analysis and remediation:', error)
      // Continue without heading analysis if it fails
    }

    return issues
  }

  /**
   * Scan images for accessibility issues
   */
  private async scanImages(): Promise<AccessibilityIssue[]> {
    const images = document.querySelectorAll('img')
    const issues: AccessibilityIssue[] = []

    console.log(`🔍 DOMAnalyzer: Scanning ${images.length} images for accessibility issues`)

    images.forEach((img, index) => {
      console.log(`   🖼️ Image ${index + 1}: src="${img.src}", alt="${img.getAttribute('alt') || '[no alt]'}"`)

      const imageIssues = this.analyzeElement(img)
      console.log(`      Issues found: ${imageIssues.length}`)

      if (imageIssues.length > 0) {
        imageIssues.forEach(issue => {
          console.log(`      ❌ ${issue.type}: ${issue.description}`)
        })
      }

      issues.push(...imageIssues)
    })

    return issues
  }

  /**
   * Scan forms for accessibility issues
   */
  private async scanForms(): Promise<AccessibilityIssue[]> {
    const formElements = document.querySelectorAll('input, select, textarea, button, form')
    const issues: AccessibilityIssue[] = []

    formElements.forEach(element => {
      const elementIssues = this.analyzeElement(element)
      issues.push(...elementIssues)
    })

    return issues
  }

  /**
   * Scan links for accessibility issues
   */
  private async scanLinks(): Promise<AccessibilityIssue[]> {
    const links = document.querySelectorAll('a')
    const issues: AccessibilityIssue[] = []

    links.forEach(link => {
      const linkIssues = this.analyzeElement(link)
      issues.push(...linkIssues)
    })

    return issues
  }

  /**
   * Scan headings for accessibility issues
   */
  private async scanHeadings(): Promise<AccessibilityIssue[]> {
    const issues: AccessibilityIssue[] = []

    try {
      console.log(`🔍 Starting advanced heading analysis...`)

      // Use advanced heading analysis
      const headingAnalysis = await headingAnalyzer.analyzeHeadingStructure()

      console.log(`🔍 Advanced heading analysis found:`, {
        semanticHeadings: headingAnalysis.currentHeadings.length,
        visualHeadings: headingAnalysis.visualHeadings.length,
        missingHeadings: headingAnalysis.missingHeadings.length,
        hierarchyIssues: headingAnalysis.hierarchyIssues.length,
        remediations: headingAnalysis.remediationSuggestions.length
      })

      console.log(`📋 Detailed analysis results:`, {
        documentOutline: headingAnalysis.documentOutline,
        visualHeadings: headingAnalysis.visualHeadings.map(vh => ({
          text: vh.textContent,
          confidence: vh.confidence,
          suggestedLevel: vh.suggestedLevel,
          reason: vh.reason
        })),
        hierarchyIssues: headingAnalysis.hierarchyIssues.map(hi => ({
          type: hi.type,
          severity: hi.severity,
          description: hi.description
        }))
      })

      // Convert hierarchy issues to accessibility issues
      headingAnalysis.hierarchyIssues.forEach(issue => {
        issues.push({
          type: `heading-${issue.type}`,
          severity: issue.severity === 'critical' ? 'high' : issue.severity,
          element: 'heading',
          description: issue.description,
          suggestion: issue.suggestion,
          location: `H${issue.affectedElement || 'unknown'}`,
          xpath: issue.xpath,
          domPath: issue.xpath
        })
      })

      // Add issues for visual headings that should be semantic
      headingAnalysis.visualHeadings.forEach(visualHeading => {
        if (visualHeading.confidence > 0.7) {
          issues.push({
            type: 'visual-heading-detected',
            severity: 'medium',
            element: visualHeading.element.tagName.toLowerCase(),
            description: `Text styled as heading but using ${visualHeading.element.tagName} tag`,
            suggestion: `Convert to H${visualHeading.suggestedLevel} or add role="heading" with aria-level="${visualHeading.suggestedLevel}"`,
            location: this.getElementLocation(visualHeading.element as HTMLElement),
            xpath: visualHeading.xpath,
            domPath: visualHeading.xpath
          })
        }
      })

      // Add issues for missing headings
      headingAnalysis.missingHeadings.forEach(missing => {
        issues.push({
          type: 'missing-heading',
          severity: 'high',
          element: 'document',
          description: `Missing H${missing.suggestedLevel} heading`,
          suggestion: `Add H${missing.suggestedLevel} heading: "${missing.context}"`,
          location: missing.location,
          xpath: missing.xpath,
          domPath: missing.xpath
        })
      })

      // Scan existing semantic headings with enhanced analysis
      const semanticHeadings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
      semanticHeadings.forEach(heading => {
        const basicIssues = this.analyzeElement(heading)

        // Add enhanced heading-specific issues

        // Check for empty headings
        if (!heading.textContent?.trim()) {
          issues.push({
            type: 'empty-heading',
            severity: 'medium',
            element: heading.tagName.toLowerCase(),
            description: 'Heading is empty',
            suggestion: 'Add meaningful text content to the heading',
            location: this.getElementLocation(heading as HTMLElement),
            xpath: this.getElementXPath(heading as HTMLElement),
            domPath: this.getElementDomPath(heading as HTMLElement)
          })
        }

        // Check for very long headings
        if (heading.textContent && heading.textContent.length > 100) {
          issues.push({
            type: 'heading-too-long',
            severity: 'low',
            element: heading.tagName.toLowerCase(),
            description: 'Heading text is very long',
            suggestion: 'Consider breaking into multiple headings or shortening the text',
            location: this.getElementLocation(heading as HTMLElement),
            xpath: this.getElementXPath(heading as HTMLElement),
            domPath: this.getElementDomPath(heading as HTMLElement)
          })
        }

        // Add basic issues
        issues.push(...basicIssues)
      })

    } catch (error) {
      console.error('Error during advanced heading scan:', error)

      // Fallback to basic heading scan
      const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
      headings.forEach(heading => {
        const headingIssues = this.analyzeElement(heading)
        issues.push(...headingIssues)
      })
    }

    return issues
  }

  /**
   * Analyze a single element for accessibility issues
   */
  public analyzeElement(element: Element): AccessibilityIssue[] {
    // Check cache first
    if (this.elementCache.has(element)) {
      return this.elementCache.get(element)!
    }

    const issues: AccessibilityIssue[] = []
    const htmlElement = element as HTMLElement

    // Debug: Log element analysis
    if (element.tagName === 'IMG') {
      console.log(`🔍 DOMAnalyzer: Analyzing IMG element: src="${(element as HTMLImageElement).src}", alt="${(element as HTMLImageElement).getAttribute('alt') || '[no alt]'}"`)
    }

    // Images without alt text (High)
    if (element.tagName === 'IMG') {
      const img = element as HTMLImageElement
      if (!img.hasAttribute('alt') || img.getAttribute('alt') === '') {
        console.log(`❌ DOMAnalyzer: Found missing alt text for image: ${img.src}`)
        issues.push({
          type: 'missing-alt-text',
          severity: 'high',
          element: img.tagName.toLowerCase(),
          description: 'Image is missing alt text',
          suggestion: 'Add descriptive alt text to the image',
          location: this.getElementLocation(img),
          xpath: this.getElementXPath(img),
          domPath: this.getElementDomPath(img)
        })
      } else {
        console.log(`✅ DOMAnalyzer: Image has alt text: "${img.getAttribute('alt')}"`)
      }
    }

    // Unlabeled form controls (High)
    if (this.isLabelableFormControl(element) && !this.hasAccessibleLabel(element)) {
      const controlType = this.getFormControlType(element)
      issues.push({
        type: 'unlabeled-form-control',
        severity: 'high',
        element: element.tagName.toLowerCase(),
        description: `${controlType} is missing an accessible label`,
        suggestion: 'Add a label element, aria-label, or aria-labelledby attribute. Consider using AI-powered label generation for automatic remediation.',
        location: this.getElementLocation(htmlElement),
        xpath: this.getElementXPath(htmlElement),
        domPath: this.getElementDomPath(htmlElement)
      })
    }

    // Generic link text (High)
    if (element.tagName === 'A' && this.hasGenericLinkText(element)) {
      issues.push({
        type: 'generic-link-text',
        severity: 'high',
        element: element.tagName.toLowerCase(),
        description: 'Link has generic or non-descriptive text',
        suggestion: 'Use more descriptive link text or add aria-label',
        location: this.getElementLocation(htmlElement),
        xpath: this.getElementXPath(htmlElement),
        domPath: this.getElementDomPath(htmlElement)
      })
    }

    // Missing form labels (High)
    if (this.isFormInput(element) && !this.hasAssociatedLabel(element)) {
      issues.push({
        type: 'missing-form-label',
        severity: 'high',
        element: element.tagName.toLowerCase(),
        description: 'Form input is missing an associated label',
        suggestion: 'Add a proper label element or use aria-labelledby',
        location: this.getElementLocation(htmlElement),
        xpath: this.getElementXPath(htmlElement),
        domPath: this.getElementDomPath(htmlElement)
      })
    }

    // Empty buttons (High)
    if (element.tagName === 'BUTTON' && !htmlElement.textContent?.trim()) {
      issues.push({
        type: 'empty-button',
        severity: 'high',
        element: element.tagName.toLowerCase(),
        description: 'Button is empty or has no accessible name',
        suggestion: 'Add text content or aria-label to the button',
        location: this.getElementLocation(htmlElement),
        xpath: this.getElementXPath(htmlElement),
        domPath: this.getElementDomPath(htmlElement)
      })
    }

    // Heading hierarchy issues (High)
    if (/^H[1-6]$/.test(element.tagName)) {
      const headingLevel = parseInt(element.tagName.charAt(1))
      const previousHeading = this.findPreviousHeading(element)

      if (previousHeading && headingLevel > previousHeading + 1) {
        issues.push({
          type: 'heading-hierarchy',
          severity: 'high',
          element: element.tagName.toLowerCase(),
          description: `Heading level ${headingLevel} skips levels after H${previousHeading}`,
          suggestion: 'Use proper heading hierarchy (H1 → H2 → H3, etc.)',
          location: this.getElementLocation(htmlElement),
          xpath: this.getElementXPath(htmlElement),
          domPath: this.getElementDomPath(htmlElement)
        })
      }
    }

    // Color contrast issues (Medium)
    const contrastIssue = this.checkColorContrast(htmlElement)
    if (contrastIssue) {
      issues.push({
        type: 'color-contrast',
        severity: 'medium',
        element: element.tagName.toLowerCase(),
        description: contrastIssue.reason,
        suggestion: 'Ensure text has sufficient color contrast (4.5:1 for normal text, 3:1 for large text)',
        location: this.getElementLocation(htmlElement),
        xpath: this.getElementXPath(htmlElement),
        domPath: this.getElementDomPath(htmlElement)
      })
    }

    // Missing ARIA landmarks (Medium)
    if (this.isLandmarkElement(element) && !element.hasAttribute('role') && !this.hasAriaLabel(element)) {
      issues.push({
        type: 'missing-landmark-label',
        severity: 'medium',
        element: element.tagName.toLowerCase(),
        description: 'Landmark element is missing a label',
        suggestion: 'Add aria-label or aria-labelledby to describe the landmark',
        location: this.getElementLocation(htmlElement),
        xpath: this.getElementXPath(htmlElement),
        domPath: this.getElementDomPath(htmlElement)
      })
    }

    // Cache the results
    this.elementCache.set(element, issues)
    return issues
  }

  /**
   * Setup IntersectionObserver for lazy analysis of off-screen content
   */
  private setupIntersectionObserver(): IntersectionObserver {
    const options = {
      root: null,
      rootMargin: '50px',
      threshold: 0.1
    }

    return new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          this.scanQueue.push(entry.target as Element)
          this.processScanQueue()
        }
      })
    }, options)
  }

  /**
   * Process the scan queue for lazy analysis
   */
  private async processScanQueue(): Promise<void> {
    if (this.isScanning || this.scanQueue.length === 0) return

    this.isScanning = true

    while (this.scanQueue.length > 0) {
      const element = this.scanQueue.shift()!
      this.analyzeElement(element)

      // Yield control to prevent blocking
      await new Promise(resolve => setTimeout(resolve, 0))
    }

    this.isScanning = false
  }

  /**
   * Add element to lazy scanning queue
   */
  public observeElement(element: Element): void {
    if (this.observer) {
      this.observer.observe(element)
    }
  }

  /**
   * Disconnect the observer
   */
  public disconnectObserver(): void {
    if (this.observer) {
      this.observer.disconnect()
    }
  }

  /**
   * Check if element is a form control
   */
  private isFormControl(element: Element): boolean {
    return element.tagName === 'INPUT' ||
           element.tagName === 'SELECT' ||
           element.tagName === 'TEXTAREA' ||
           element.tagName === 'BUTTON'
  }

  /**
   * Get descriptive type name for form control
   */
  private getFormControlType(element: Element): string {
    if (element.tagName === 'INPUT') {
      const input = element as HTMLInputElement
      const type = input.type?.toLowerCase() || 'text'

      switch (type) {
        case 'email': return 'Email input'
        case 'password': return 'Password input'
        case 'tel': return 'Phone number input'
        case 'url': return 'URL input'
        case 'number': return 'Number input'
        case 'search': return 'Search input'
        case 'submit': return 'Submit button'
        case 'reset': return 'Reset button'
        case 'button': return 'Button'
        case 'checkbox': return 'Checkbox'
        case 'radio': return 'Radio button'
        case 'file': return 'File input'
        case 'date': return 'Date input'
        case 'time': return 'Time input'
        case 'datetime-local': return 'DateTime input'
        default: return 'Text input'
      }
    }

    if (element.tagName === 'TEXTAREA') return 'Text area'
    if (element.tagName === 'SELECT') return 'Select dropdown'

    return 'Form control'
  }

  /**
   * Check if element is a form control that needs a label
   */
  private isLabelableFormControl(element: Element): boolean {
    if (!this.isFormControl(element)) return false

    // Skip hidden inputs
    if (element.tagName === 'INPUT' && (element as HTMLInputElement).type === 'hidden') {
      return false
    }

    // Skip submit/reset buttons with values
    if (element.tagName === 'INPUT') {
      const input = element as HTMLInputElement
      const type = input.type?.toLowerCase()
      if ((type === 'submit' || type === 'reset' || type === 'button') && input.value?.trim()) {
        return false
      }
    }

    return true
  }

  /**
   * Check if element has accessible label
   */
  private hasAccessibleLabel(element: Element): boolean {
    // Already has ARIA labels
    if (element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby')) {
      return true
    }

    // Has title attribute (can serve as accessible name)
    if (element.hasAttribute('title') && element.getAttribute('title')?.trim()) {
      return true
    }

    // Buttons with text content are self-labeling
    if (element.tagName === 'BUTTON' && element.textContent?.trim()) {
      return true
    }

    // For form inputs, we need to check if they have associated labels
    // But we want to be more permissive for form label generation
    if (this.isFormInput(element)) {
      // Only consider it as having a label if it has a DIRECT associated label element
      // This allows the form label generator to add aria-label as a supplement
      return false
    }

    return false
  }

  /**
   * Check if element has generic link text
   */
  private hasGenericLinkText(element: Element): boolean {
    const text = element.textContent?.toLowerCase().trim()
    const genericTexts = /^(click|learn|read|more|here|this|link|go|submit|download)$/i
    return genericTexts.test(text || '')
  }

  /**
   * Check if element is a form input that needs a label
   */
  private isFormInput(element: Element): boolean {
    if (element.tagName === 'INPUT') {
      const input = element as HTMLInputElement
      const type = input.type.toLowerCase()
      return ['text', 'email', 'password', 'number', 'tel', 'url', 'search'].includes(type)
    }

    return element.tagName === 'TEXTAREA' || element.tagName === 'SELECT'
  }

  /**
   * Check if element has an associated label
   */
  private hasAssociatedLabel(element: Element): boolean {
    const id = element.id
    if (!id) return false

    // Check for label with matching for attribute
    const label = document.querySelector(`label[for="${id}"]`)

    // For form label generation, we want to be more permissive
    // Even if there's an associated label, we might want to add aria-label as a supplement
    // especially for better screen reader support

    // Only block form label generation if there's a DIRECT label association
    // and the label has meaningful content
    if (label && label.textContent?.trim() && label.textContent.trim().length > 0) {
      return true
    }

    return false
  }

  /**
   * Check if element is a landmark
   */
  private isLandmarkElement(element: Element): boolean {
    const landmarkTags = ['nav', 'main', 'aside', 'header', 'footer', 'section']
    return landmarkTags.includes(element.tagName.toLowerCase())
  }

  /**
   * Check if element has aria-label
   */
  private hasAriaLabel(element: Element): boolean {
    return element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby')
  }

  /**
   * Find previous heading level
   */
  private findPreviousHeading(currentHeading: Element): number | null {
    const allHeadings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    let previousLevel: number | null = null

    for (const heading of allHeadings) {
      if (heading === currentHeading) break
      previousLevel = parseInt(heading.tagName.charAt(1))
    }

    return previousLevel
  }

  /**
   * Basic color contrast check
   */
  private checkColorContrast(element: HTMLElement): { reason: string } | null {
    const styles = window.getComputedStyle(element)
    const color = styles.color
    const backgroundColor = styles.backgroundColor

    // Check for very low contrast scenarios
    if (color === 'rgb(255, 255, 255)' && backgroundColor === 'rgb(255, 255, 255)') {
      return { reason: 'White text on white background creates no contrast' }
    }

    if (color === 'rgb(0, 0, 0)' && backgroundColor === 'rgb(0, 0, 0)') {
      return { reason: 'Black text on black background creates no contrast' }
    }

    // Check for potentially problematic light-on-light or dark-on-dark
    const rgbMatch = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
    const bgMatch = backgroundColor.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)

    if (rgbMatch && bgMatch) {
      const r1 = parseInt(rgbMatch[1])
      const g1 = parseInt(rgbMatch[2])
      const b1 = parseInt(rgbMatch[3])
      const r2 = parseInt(bgMatch[1])
      const g2 = parseInt(bgMatch[2])
      const b2 = parseInt(bgMatch[3])

      const brightness1 = (r1 + g1 + b1) / 3
      const brightness2 = (r2 + g2 + b2) / 3

      if (Math.abs(brightness1 - brightness2) < 50) {
        return { reason: `Low contrast: text brightness (${Math.round(brightness1)}) vs background (${Math.round(brightness2)})` }
      }
    }

    return null
  }

  /**
   * Get element location for reporting
   */
  private getElementLocation(element: HTMLElement): string {
    const selector = element.id ? `#${element.id}` :
                    element.className ? `.${element.className.split(' ')[0]}` :
                    element.tagName.toLowerCase()
    return `${selector} (line ${this.getApproximateLineNumber(element)})`
  }

  /**
   * Get approximate line number in source
   */
  private getApproximateLineNumber(element: HTMLElement): number {
    const elements = document.querySelectorAll('*')
    let lineNumber = 1

    for (const el of elements) {
      if (el === element) break
      lineNumber += Math.ceil(el.textContent?.length || 0 / 80)
    }

    return Math.max(1, lineNumber)
  }

  /**
   * Get element XPath
   */
  private getElementXPath(element: HTMLElement): string {
    if (element.id) {
      return `//*[@id="${element.id}"]`
    }

    if (element === document.body) {
      return '/html/body'
    }

    let index = 0
    const siblings = element.parentNode?.children || []

    for (let i = 0; i < siblings.length; i++) {
      const sibling = siblings[i] as HTMLElement
      if (sibling === element) {
        index = i
        break
      }
    }

    const tagName = element.tagName.toLowerCase()
    const parentXPath = element.parentNode ? this.getElementXPath(element.parentNode as HTMLElement) : ''

    return `${parentXPath}/${tagName}[${index + 1}]`
  }

  /**
   * Get element DOM path
   */
  private getElementDomPath(element: HTMLElement): string {
    const parts: string[] = []

    let current: HTMLElement | null = element
    while (current && current.nodeType === Node.ELEMENT_NODE) {
      let selector = current.tagName.toLowerCase()

      if (current.id) {
        selector += `#${current.id}`
      } else if (current.className) {
        selector += `.${current.className.split(' ')[0]}`
      }

      parts.unshift(selector)
      current = current.parentElement
    }

    return parts.join(' > ')
  }
}

// Global instances
const domAnalyzer = new DOMAnalyzer()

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
    setTimeout(() => {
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
    setTimeout(() => {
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
      checkAndTriggerAutoScan()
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
      checkAndTriggerAutoScan()
    }
  }, 100)
}

// Initialize content script when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeContentScript)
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
    console.log(`   🖼️ Image ${index + 1}: src="${img.src}", alt="${img.getAttribute('alt') || '[no alt]'}"`)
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

// Auto-scan state management
let isAutoScanInProgress = false
let lastAutoScanUrl = ''
let autoScanTimeout: number | null = null

/**
 * Check if auto-scanning is enabled and trigger scan if appropriate
 */
async function checkAndTriggerAutoScan(): Promise<void> {
  try {
    console.log('🔍 Checking if auto-scan should be triggered...')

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

    console.log(`🚀 Auto-scan conditions met: autoScan=${settings.autoScan}, domain=${domain} enabled=${domainEnabled}`)

    // Set up delayed auto-scan to ensure page is fully loaded
    const scanDelay = settings.scanDelay || 1000

    if (autoScanTimeout) {
      clearTimeout(autoScanTimeout)
    }

    autoScanTimeout = setTimeout(async () => {
      await performAutoScan()
    }, scanDelay)

    console.log(`⏰ Auto-scan scheduled in ${scanDelay}ms`)

  } catch (error) {
    console.error('❌ Error checking auto-scan conditions:', error)
  }
}

/**
 * Perform automatic scan of the current page
 */
async function performAutoScan(): Promise<void> {
  try {
    if (isAutoScanInProgress) {
      console.log('ℹ️ Auto-scan skipped: another scan already in progress')
      return
    }

    console.log('🚀 Starting automatic accessibility scan...')
    isAutoScanInProgress = true
    lastAutoScanUrl = currentUrl

    // Perform the scan using the existing scanning mechanism
    const scanResults = await domAnalyzer.scanPage('full')

    console.log(`✅ Auto-scan completed: Found ${scanResults.issues.length} issues`)

    // Send results to background script for storage and popup notification
    const scanResult: ScanResult = {
      type: 'SCAN_RESULT',
      elements: scanResults.issues,
      metadata: scanResults.metadata,
      success: true
    }

    // Notify background script about the auto-scan results
    chrome.runtime.sendMessage(scanResult).catch(error => {
      console.warn('Failed to notify background script of auto-scan results:', error)
    })

  } catch (error) {
    console.error('❌ Error during auto-scan:', error)
  } finally {
    isAutoScanInProgress = false
  }
}

/**
 * Get extension settings from storage
 */
async function getExtensionSettings(): Promise<{ autoScan: boolean; scanDelay: number }> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['settings'], (result) => {
      const settings = result.settings || {}
      resolve({
        autoScan: settings.autoScan || false,
        scanDelay: settings.scanDelay || 1000
      })
    })
  })
}

/**
 * Check if a domain is enabled for scanning
 */
async function checkDomainEnabled(domain: string): Promise<boolean> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['domainSettings'], (result) => {
      const domainSettings = result.domainSettings || {}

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
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  console.log('Content script received message:', message)

  try {
    switch (message.type) {
      case 'SCAN_REQUEST':
        handleScanRequest(message, sendResponse)
        break

      case 'DOM_ANALYSIS_REQUEST':
        handleDOMAnalysisRequest(message, sendResponse)
        break

      case 'AI_REQUEST':
        handleAIRequest(message, sendResponse)
        break

      case 'DOMAIN_STATE_UPDATE':
        handleDomainStateUpdate(message, sendResponse)
        break

      case 'EXTENSION_STATE':
        handleExtensionStateChange(message, sendResponse)
        break

      case 'SETTINGS_UPDATE':
        handleSettingsUpdate(message, sendResponse)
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
        handleApplyHeadingRemediationRequest(message, sendResponse)
        break

      case 'GET_HEADING_ANALYSIS':
        handleGetHeadingAnalysis(sendResponse)
        break

      case 'PING':
        sendResponse({ type: 'SUCCESS', data: { status: 'ready' } })
        break

      default:
        handleUnknownMessage(message, sendResponse)
    }
  } catch (error) {
    console.error('Error handling message:', error)
    sendErrorResponse(sendResponse, 'MESSAGE_HANDLER_ERROR', (error as Error).message)
  }

  return true // Keep the message channel open for async response
})

// Handle scan requests
async function handleScanRequest(
  message: AccessibilityScanRequest,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    console.log(`Starting ${message.scanType} accessibility scan`)

    const scanResults = await domAnalyzer.scanPage(message.scanType)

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
    sendErrorResponse(sendResponse, 'SCAN_ERROR', (error as Error).message)
  }
}

// Handle DOM analysis requests
async function handleDOMAnalysisRequest(
  message: DOMAnalysisRequest,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    console.log('Starting DOM analysis for:', message.target)

    const analysisResults = await performDOMAnalysis(message)

    const result: DOMAnalysisResult = {
      type: 'DOM_ANALYSIS_RESULT',
      analysis: analysisResults,
      success: true
    }

    sendResponse(result)
  } catch (error) {
    console.error('Error performing DOM analysis:', error)
    sendErrorResponse(sendResponse, 'DOM_ANALYSIS_ERROR', (error as Error).message)
  }
}

// Handle AI requests
async function handleAIRequest(
  message: AIRequest,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    console.log('Content script handling AI request:', message.action)

    switch (message.action) {
      case 'ANALYZE_ACCESSIBILITY':
        const analysisResult = await performAIAccessibilityAnalysis(message as AccessibilityAnalysisRequest)
        sendResponse({
          type: 'AI_RESPONSE',
          requestId: message.id || 'unknown',
          success: true,
          data: analysisResult
        })
        break

      case 'GENERATE_TEXT':
        // Forward to background script for AI processing
        const aiResponse = await chrome.runtime.sendMessage(message)
        sendResponse(aiResponse)
        break

      default:
        sendErrorResponse(sendResponse, 'UNKNOWN_AI_ACTION', `Unknown AI action: ${message.action}`)
    }
  } catch (error) {
    console.error('Error handling AI request:', error)
    sendErrorResponse(sendResponse, 'AI_REQUEST_ERROR', (error as Error).message)
  }
}

// Perform AI-enhanced accessibility analysis
async function performAIAccessibilityAnalysis(request: AccessibilityAnalysisRequest): Promise<any> {
  try {
    console.log('Performing AI accessibility analysis...')

    // Get DOM analysis data
    const domAnalysis = await performDOMAnalysis({
      type: 'DOM_ANALYSIS_REQUEST',
      target: 'page',
      includeStyles: true,
      includeAttributes: true
    })

    // Send request to background script for AI processing
    const aiRequest: AccessibilityAnalysisRequest = {
      type: 'AI_REQUEST',
      action: 'ANALYZE_ACCESSIBILITY',
      elements: domAnalysis.elements,
      context: `Web page analysis for ${window.location.href}`,
      analysisType: request.analysisType || 'remediation'
    }

    const aiResponse = await chrome.runtime.sendMessage(aiRequest)

    if (aiResponse?.success && aiResponse.data) {
      return aiResponse.data
    } else {
      throw new Error(aiResponse?.error || 'AI analysis failed')
    }
  } catch (error) {
    console.error('AI accessibility analysis failed:', error)
    throw error
  }
}

// Handle domain state updates
function handleDomainStateUpdate(message: any, sendResponse: (response: any) => void): void {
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
        checkAndTriggerAutoScan()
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
    sendErrorResponse(sendResponse, 'DOMAIN_STATE_UPDATE_ERROR', (error as Error).message)
  }
}

// Handle extension state changes
function handleExtensionStateChange(message: any, sendResponse: (response: any) => void): void {
  try {
    console.log('Content script received extension state change:', message)

    // Update content script behavior based on global extension state
    const isEnabled = message.isEnabled

    if (isEnabled) {
      console.log('Magic ARIA extension enabled globally')
      // Content script can continue normal operation
      // Check if auto-scan should be triggered
      checkAndTriggerAutoScan()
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
    sendErrorResponse(sendResponse, 'EXTENSION_STATE_CHANGE_ERROR', (error as Error).message)
  }
}

// Handle settings updates
function handleSettingsUpdate(message: any, sendResponse: (response: any) => void): void {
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
          checkAndTriggerAutoScan()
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
    sendErrorResponse(sendResponse, 'SETTINGS_UPDATE_ERROR', (error as Error).message)
  }
}

// Handle unknown message types
function handleUnknownMessage(message: any, sendResponse: (response: any) => void): void {
  sendErrorResponse(sendResponse, 'UNKNOWN_MESSAGE_TYPE', `Unknown message type: ${message.type}`)
}

// Main scanning function that supports different scan types - DEPRECATED
// Now handled by DOMAnalyzer class

// Enhanced element scanning function - DEPRECATED
// Now handled by DOMAnalyzer class

// Helper functions moved to DOMAnalyzer class

// Get element XPath
function getElementXPath(element: HTMLElement): string {
  if (element.id) {
    return `//*[@id="${element.id}"]`
  }

  if (element === document.body) {
    return '/html/body'
  }

  let index = 0
  const siblings = element.parentNode?.children || []

  for (let i = 0; i < siblings.length; i++) {
    const sibling = siblings[i] as HTMLElement
    if (sibling === element) {
      index = i
      break
    }
  }

  const tagName = element.tagName.toLowerCase()
  const parentXPath = element.parentNode ? getElementXPath(element.parentNode as HTMLElement) : ''

  return `${parentXPath}/${tagName}[${index + 1}]`
}

// Get element DOM path
function getElementDomPath(element: HTMLElement): string {
  const parts: string[] = []

  let current: HTMLElement | null = element
  while (current && current.nodeType === Node.ELEMENT_NODE) {
    let selector = current.tagName.toLowerCase()

    if (current.id) {
      selector += `#${current.id}`
    } else if (current.className) {
      selector += `.${current.className.split(' ')[0]}`
    }

    parts.unshift(selector)
    current = current.parentElement
  }

  return parts.join(' > ')
}

// Perform DOM analysis for specific requests
async function performDOMAnalysis(request: DOMAnalysisRequest): Promise<any> {
  const elements: any[] = []
  const structure: any = {
    totalElements: 0,
    maxDepth: 0,
    headings: [],
    landmarks: [],
    forms: []
  }

  try {
    switch (request.target) {
      case 'page':
        // Analyze entire page
        const allElements = document.querySelectorAll('*')
        structure.totalElements = allElements.length

        for (const element of allElements) {
          const analyzedElement = await analyzeElement(element as HTMLElement, request)
          elements.push(analyzedElement)
        }
        break

      case 'element':
        // Analyze specific element
        const targetElement = request.selector
          ? document.querySelector(request.selector)
          : request.xpath
            ? getElementByXPath(request.xpath)
            : null

        if (targetElement) {
          const analyzedElement = await analyzeElement(targetElement as HTMLElement, request)
          elements.push(analyzedElement)
        }
        break

      case 'region':
        // Analyze elements within a region
        const regionElement = request.selector
          ? document.querySelector(request.selector)
          : request.xpath
            ? getElementByXPath(request.xpath)
            : document.body

        if (regionElement && regionElement.nodeType === Node.ELEMENT_NODE) {
          const regionElements = (regionElement as Element).querySelectorAll('*')
          structure.totalElements = regionElements.length

          for (const element of regionElements) {
            const analyzedElement = await analyzeElement(element as HTMLElement, request)
            elements.push(analyzedElement)
          }
        }
        break
    }

    // Build structure information
    await buildDOMStructure(structure)

    return {
      elements,
      structure,
      accessibility: {
        score: calculateAccessibilityScore(elements),
        issues: elements.filter(el => el.accessibility.issues?.length > 0),
        passed: elements.filter(el => el.accessibility.passed).length,
        failed: elements.filter(el => !el.accessibility.passed).length,
        warnings: elements.filter(el => el.accessibility.warnings?.length > 0).length
      }
    }
  } catch (error) {
    console.error('Error during DOM analysis:', error)
    throw error
  }
}

// Analyze individual element
async function analyzeElement(element: HTMLElement, request: DOMAnalysisRequest): Promise<any> {
  const computedStyles = request.includeStyles ? window.getComputedStyle(element) : {}

  const analyzedElement = {
    tagName: element.tagName,
    id: element.id || undefined,
    classes: Array.from(element.classList),
    attributes: request.includeAttributes ? getElementAttributes(element) : {},
    textContent: element.textContent?.trim() || undefined,
    innerHTML: element.innerHTML || undefined,
    computedStyles: request.includeStyles ? computedStyles : undefined,
    position: {
      x: element.offsetLeft,
      y: element.offsetTop,
      width: element.offsetWidth,
      height: element.offsetHeight,
      xpath: getElementXPath(element),
      domPath: getElementDomPath(element)
    },
    accessibility: {
      role: element.getAttribute('role') || undefined,
      ariaLabel: element.getAttribute('aria-label') || undefined,
      ariaLabelledBy: element.getAttribute('aria-labelledby') || undefined,
      altText: element.tagName === 'IMG' ? element.getAttribute('alt') || undefined : undefined,
      isFocusable: element.matches('input, select, textarea, button, a[href], [tabindex]'),
      isVisible: element.offsetWidth > 0 && element.offsetHeight > 0,
      contrastRatio: calculateContrastRatio(element),
      headingLevel: /^H[1-6]$/.test(element.tagName) ? parseInt(element.tagName.charAt(1)) : undefined,
      issues: domAnalyzer.analyzeElement(element),
      passed: true, // Will be updated after issue analysis
      warnings: []
    }
  }

  // Update passed status based on issues
  analyzedElement.accessibility.passed = analyzedElement.accessibility.issues.length === 0

  return analyzedElement
}

// Get element attributes
function getElementAttributes(element: HTMLElement): Record<string, string> {
  const attributes: Record<string, string> = {}

  for (const attr of element.attributes) {
    attributes[attr.name] = attr.value
  }

  return attributes
}

// Get element by XPath
function getElementByXPath(xpath: string): Node | null {
  try {
    const result = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null)
    return result.singleNodeValue
  } catch {
    return null
  }
}

// Calculate contrast ratio for element
function calculateContrastRatio(element: HTMLElement): number | undefined {
  try {
    const styles = window.getComputedStyle(element)
    const color = styles.color
    const backgroundColor = styles.backgroundColor

    // This is a simplified calculation - in production, use a proper color library
    // For now, return a placeholder value
    return color !== backgroundColor ? 4.5 : undefined
  } catch {
    return undefined
  }
}

// Build DOM structure information
async function buildDOMStructure(structure: any): Promise<void> {
  // Count headings
  const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
  structure.headings = Array.from(headings).map((heading) => ({
    level: parseInt(heading.tagName.charAt(1)),
    text: heading.textContent?.trim() || '',
    xpath: getElementXPath(heading as HTMLElement)
  }))

  // Identify landmarks
  const landmarkRoles = ['banner', 'navigation', 'main', 'complementary', 'contentinfo', 'region']
  const landmarks = document.querySelectorAll(landmarkRoles.map(role => `[role="${role}"]`).join(', '))
  structure.landmarks = Array.from(landmarks).map(landmark => ({
    role: landmark.getAttribute('role') || '',
    label: landmark.getAttribute('aria-label') || landmark.textContent?.trim() || undefined,
    xpath: getElementXPath(landmark as HTMLElement)
  }))

  // Analyze forms
  const forms = document.querySelectorAll('form')
  structure.forms = Array.from(forms).map(form => {
    const inputs = form.querySelectorAll('input, select, textarea')
    const labels = form.querySelectorAll('label')

    return {
      elementCount: inputs.length,
      inputs: inputs.length,
      labels: labels.length,
      fieldsets: form.querySelectorAll('fieldset').length,
      xpath: getElementXPath(form as HTMLElement)
    }
  })
}

// Calculate overall accessibility score
function calculateAccessibilityScore(elements: any[]): number {
  if (elements.length === 0) return 100

  const passedElements = elements.filter(el => el.accessibility.passed).length
  return Math.round((passedElements / elements.length) * 100)
}

// Get extension state for content script
async function getExtensionState(): Promise<{ isEnabled: boolean }> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['isEnabled'], (result) => {
      resolve({
        isEnabled: result.isEnabled ?? true
      })
    })
  })
}

// Handle alt text generation requests
async function handleGenerateAltTextRequest(
  _message: any,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    console.log('Content script received alt text generation request')

    // Get extension state to check if alt text generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    // Process images and generate alt text (simplified version)
    const results = await generateAltTextForImagesSimplified()

    const response = {
      type: 'ALT_TEXT_GENERATION_RESULT',
      results,
      stats: { totalProcessed: results.length, cacheHits: 0, apiCalls: results.length, errors: 0 },
      success: true,
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating alt text:', error)
    sendErrorResponse(sendResponse, 'ALT_TEXT_GENERATION_ERROR', (error as Error).message)
  }
}

// Handle alt text statistics requests
function handleGetAltTextStats(sendResponse: (response: any) => void): void {
  try {
    // Return basic stats for alt text generation
    const stats = { totalProcessed: 0, cacheHits: 0, apiCalls: 0, errors: 0 }

    const response = {
      type: 'ALT_TEXT_STATS',
      stats,
      success: true,
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error getting alt text stats:', error)
    sendErrorResponse(sendResponse, 'ALT_TEXT_STATS_ERROR', (error as Error).message)
  }
}

// Handle form label generation requests
async function handleGenerateFormLabelsRequest(
  _message: any,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    console.log('Content script received form label generation request')

    // Get extension state to check if form label generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    // Analyze forms and generate labels for unlabeled inputs
    const formAnalysis = await formAnalyzer.analyzeForm()
    console.log(`📋 Form analysis found ${formAnalysis.unlabeledInputs.length} unlabeled inputs`)

    if (formAnalysis.unlabeledInputs.length === 0) {
      const response = {
        type: 'FORM_LABEL_GENERATION_RESULT',
        results: [],
        stats: formAnalyzer.getStats(),
        success: true,
        timestamp: Date.now(),
        message: 'No unlabeled form inputs found'
      }
      sendResponse(response)
      return
    }

    // Generate labels for unlabeled inputs
    console.log(`🔄 Generating labels for ${formAnalysis.unlabeledInputs.length} unlabeled inputs...`)
    const labelResults = await formAnalyzer.generateLabels(formAnalysis.unlabeledInputs)

    console.log(`✅ Generated ${labelResults.length} form labels successfully`)

    const response = {
      type: 'FORM_LABEL_GENERATION_RESULT',
      results: labelResults,
      stats: formAnalyzer.getStats(),
      success: true,
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating form labels:', error)
    sendErrorResponse(sendResponse, 'FORM_LABEL_GENERATION_ERROR', (error as Error).message)
  }
}

// Handle form label statistics requests
function handleGetFormLabelStats(sendResponse: (response: any) => void): void {
  try {
    const stats = formAnalyzer.getStats()

    const response = {
      type: 'FORM_LABEL_STATS',
      stats,
      success: true,
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error getting form label stats:', error)
    sendErrorResponse(sendResponse, 'FORM_LABEL_STATS_ERROR', (error as Error).message)
  }
}

// Handle link/button aria-label generation requests
async function handleGenerateLinkButtonAriaLabelsRequest(
  _message: any,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    console.log('Content script received link/button aria-label generation request')

    // Get extension state to check if aria-label generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    // Analyze links and buttons for generic patterns
    const analysisResult = linkButtonAriaLabelGenerator.analyzeElements()
    console.log(`📋 Link/Button analysis found ${analysisResult.totalElements} elements to process`)

    if (analysisResult.totalElements === 0) {
      const response = {
        type: 'LINK_BUTTON_ARIA_LABEL_GENERATION_RESULT',
        results: [],
        stats: linkButtonAriaLabelGenerator.getStats(),
        success: true,
        timestamp: Date.now(),
        message: 'No generic links or buttons found'
      }
      sendResponse(response)
      return
    }

    // Generate aria-labels for generic elements
    console.log(`🔄 Generating aria-labels for ${analysisResult.totalElements} elements...`)
    const ariaLabelResults = await linkButtonAriaLabelGenerator.generateAriaLabels(analysisResult)

    console.log(`✅ Generated ${ariaLabelResults.length} aria-labels successfully`)

    const response = {
      type: 'LINK_BUTTON_ARIA_LABEL_GENERATION_RESULT',
      results: ariaLabelResults,
      stats: linkButtonAriaLabelGenerator.getStats(),
      success: true,
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating link/button aria-labels:', error)
    sendErrorResponse(sendResponse, 'LINK_BUTTON_ARIA_LABEL_GENERATION_ERROR', (error as Error).message)
  }
}

// Handle link/button aria-label statistics requests
function handleGetLinkButtonAriaLabelStats(sendResponse: (response: any) => void): void {
  try {
    const stats = linkButtonAriaLabelGenerator.getStats()

    const response = {
      type: 'LINK_BUTTON_ARIA_LABEL_STATS',
      stats,
      success: true,
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error getting link/button aria-label stats:', error)
    sendErrorResponse(sendResponse, 'LINK_BUTTON_ARIA_LABEL_STATS_ERROR', (error as Error).message)
  }
}

// Generate alt text for images with missing alt attributes
async function generateAltTextForImages(issues: AccessibilityIssue[]): Promise<any[]> {
  const results: any[] = []
  console.log(`🔄 Processing ${issues.length} missing alt text issues...`)

  for (let i = 0; i < issues.length; i++) {
    const issue = issues[i]
    if (issue.type === 'missing-alt-text') {
      try {
        console.log(`🖼️ Processing issue ${i + 1}/${issues.length}:`)
        console.log(`   📋 Issue details:`, issue)

        // Extract image element from the issue location
        const img = findImageFromIssue(issue)
        if (img) {
          console.log(`   🎯 Found image element: src="${img.src}"`)

          // Generate alt text using AI service through message passing
          const altText = await generateAltTextForImage(img)

          if (altText) {
            // Apply alt text to the image
            img.setAttribute('alt', altText)
            console.log(`   ✅ Generated alt text for image: "${altText}"`)

            results.push({
              element: img,
              generatedAlt: altText,
              confidence: 0.8, // Placeholder confidence
              processingTime: 100 // Placeholder processing time
            })
          } else {
            console.log(`   ⚠️ No alt text generated for image: ${img.src}`)
          }
        } else {
          console.log(`   ❌ Could not find image element for issue:`, issue)
        }
      } catch (error) {
        console.error(`   💥 Failed to generate alt text for issue ${i + 1}:`, error)
      }
    }
  }

  console.log(`📊 Alt text generation completed: ${results.length}/${issues.length} successful`)
  return results
}

// Simplified alt text generation using AI service through message passing
async function generateAltTextForImagesSimplified(): Promise<any[]> {
  console.log('🔄 Starting simplified alt text generation...')

  // Find all images without alt text
  const images = document.querySelectorAll('img')
  const imagesWithoutAlt = Array.from(images).filter(img =>
    !img.hasAttribute('alt') || img.getAttribute('alt') === ''
  )

  console.log(`📷 Found ${imagesWithoutAlt.length} images needing alt text`)

  const results: any[] = []

  for (let i = 0; i < imagesWithoutAlt.length; i++) {
    const img = imagesWithoutAlt[i]
    console.log(`   🖼️ Processing image ${i + 1}/${imagesWithoutAlt.length}: ${img.src}`)

    try {
      const altText = await generateAltTextForImage(img)

      if (altText) {
        img.setAttribute('alt', altText)
        console.log(`   ✅ Generated: "${altText}"`)

        results.push({
          element: img,
          generatedAlt: altText,
          confidence: 0.8,
          processingTime: 100
        })
      }
    } catch (error) {
      console.error(`   ❌ Failed to generate alt text:`, error)
    }
  }

  console.log(`🎉 Alt text generation completed for ${results.length}/${imagesWithoutAlt.length} images`)
  return results
}

// Generate alt text for a single image using AI service
async function generateAltTextForImage(img: HTMLImageElement): Promise<string | null> {
  try {
    console.log('🚀 Starting alt text generation for image:', img.src)

    // Create a simple description based on available information
    const imageDescription = createSimpleImageDescription(img)
    console.log('📝 Image description:', imageDescription)

    // Use the existing AI request mechanism through message passing
    const aiRequest: AIRequest = {
      type: 'AI_REQUEST',
      action: 'GENERATE_TEXT',
      prompt: `You are an expert at writing concise, meaningful alt text for images.
Describe this image in a way that's helpful for screen reader users.
Focus on the main subject and any text content.
Keep descriptions under 125 characters.
Response should be only the alt text, no quotes or explanations.

Image description: ${imageDescription}

Generate alt text:`,
      timestamp: Date.now()
    }

    console.log('📤 Content script sending AI_REQUEST to background script...')
    console.log('   📋 Request details:', {
      action: aiRequest.action,
      promptLength: aiRequest.prompt?.length,
      timestamp: aiRequest.timestamp
    })

    // Send to background script for AI processing
    const response = await chrome.runtime.sendMessage(aiRequest)

    console.log('📥 Content script received response from background script:')
    console.log('   📋 Response type:', response?.type)
    console.log('   ✅ Success:', response?.success)
    console.log('   📝 Response data:', response?.data)
    console.log('   ❌ Error:', response?.error)
    console.log('   🔍 Full response object:', response)

    // Check for success response (either response.success = true OR response.type = 'SUCCESS')
    if ((response?.success === true || response?.type === 'SUCCESS') && response?.data?.text) {
      const altText = response.data.text.trim().split('\n')[0].substring(0, 125)
      console.log('🎉 Successfully generated alt text:', altText)
      return altText
    }

    // Handle different response formats
    if (response?.type === 'SUCCESS' && response?.data?.text) {
      const altText = response.data.text.trim().split('\n')[0].substring(0, 125)
      console.log('🎉 Successfully generated alt text (alternative format):', altText)
      return altText
    }

    console.error('❌ AI request failed - no valid response. Response details:', {
      hasSuccess: response?.success !== undefined,
      successValue: response?.success,
      hasData: response?.data !== undefined,
      hasText: response?.data?.text !== undefined,
      textLength: response?.data?.text?.length,
      fullResponse: response
    })
    return null
  } catch (error) {
    console.error('💥 AI alt text generation failed with exception:', error)
    return null
  }
}

// Create a simple description for image alt text generation
function createSimpleImageDescription(img: HTMLImageElement): string {
  let description = ''

  // Use filename as a hint
  if (img.src) {
    const filename = img.src.split('/').pop() || ''
    const cleanFilename = filename.split('?')[0]
    if (cleanFilename && cleanFilename.includes('.')) {
      const nameWithoutExt = cleanFilename.substring(0, cleanFilename.lastIndexOf('.'))
      description += `Filename: ${nameWithoutExt}. `
    }
  }

  // Add title or class information
  if (img.title) {
    description += `Title: ${img.title}. `
  }

  if (img.className) {
    description += `Classes: ${img.className}.`
  }

  return description || 'Image with no additional context available'
}

// Find image element from accessibility issue
function findImageFromIssue(issue: AccessibilityIssue): HTMLImageElement | null {
  try {
    // Try to find by XPath if available
    if (issue.xpath) {
      const element = document.evaluate(issue.xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue
      if (element && (element as Element).tagName === 'IMG') {
        return element as HTMLImageElement
      }
    }

    // Fallback: find all images and try to match by src or position
    const images = document.querySelectorAll('img')
    for (const img of images) {
      if ((!img.hasAttribute('alt') || img.getAttribute('alt') === '') && img.src) {
        return img
      }
    }

    return null
  } catch (error) {
    console.error('Error finding image from issue:', error)
    return null
  }
}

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
  _message: any,
  sendResponse: (response: any) => void
): Promise<void> {
  try {
    console.log('Content script received heading structure generation request')

    // Get extension state to check if heading generation is enabled
    const state = await getExtensionState()
    if (!state.isEnabled) {
      sendErrorResponse(sendResponse, 'EXTENSION_DISABLED', 'Extension is currently disabled')
      return
    }

    // Analyze current heading structure
    const headingAnalysis = await headingAnalyzer.analyzeHeadingStructure()
    console.log(`📋 Heading analysis found ${headingAnalysis.remediationSuggestions.length} remediation suggestions`)

    if (headingAnalysis.remediationSuggestions.length === 0) {
      const response = {
        type: 'HEADING_STRUCTURE_GENERATION_RESULT',
        analysis: headingAnalysis,
        results: [],
        stats: headingAnalyzer.getAnalysisStats(),
        success: true,
        timestamp: Date.now(),
        message: 'No heading structure improvements needed'
      }
      sendResponse(response)
      return
    }

    // Generate AI-powered heading content for missing headings
    console.log(`🔄 Generating heading content for ${headingAnalysis.remediationSuggestions.length} suggestions...`)
    const remediationResults = await applyHeadingRemediations(headingAnalysis.remediationSuggestions)

    console.log(`✅ Applied ${remediationResults.length} heading remediations successfully`)

    const response = {
      type: 'HEADING_STRUCTURE_GENERATION_RESULT',
      analysis: headingAnalysis,
      results: remediationResults,
      stats: headingAnalyzer.getAnalysisStats(),
      success: true,
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error generating heading structure:', error)
    sendErrorResponse(sendResponse, 'HEADING_STRUCTURE_GENERATION_ERROR', (error as Error).message)
  }
}

/**
 * Handle heading remediation application requests
 */
async function handleApplyHeadingRemediationRequest(
  message: any,
  sendResponse: (response: any) => void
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

    const response = {
      type: 'HEADING_REMEDIATION_RESULT',
      result,
      success: true,
      timestamp: Date.now()
    }

    sendResponse(response)
  } catch (error) {
    console.error('Error applying heading remediation:', error)
    sendErrorResponse(sendResponse, 'HEADING_REMEDIATION_ERROR', (error as Error).message)
  }
}

/**
 * Handle heading analysis requests
 */
function handleGetHeadingAnalysis(sendResponse: (response: any) => void): void {
  try {
    // Get current heading analysis from cache or generate new one
    const analysis = headingAnalyzer.analyzeHeadingStructure()

    analysis.then(result => {
      const response = {
        type: 'HEADING_ANALYSIS_RESULT',
        analysis: result,
        stats: headingAnalyzer.getAnalysisStats(),
        success: true,
        timestamp: Date.now()
      }
      sendResponse(response)
    }).catch(error => {
      sendErrorResponse(sendResponse, 'HEADING_ANALYSIS_ERROR', (error as Error).message)
    })
  } catch (error) {
    console.error('Error getting heading analysis:', error)
    sendErrorResponse(sendResponse, 'HEADING_ANALYSIS_ERROR', (error as Error).message)
  }
}

/**
 * Apply heading remediations to improve structure
 */
async function applyHeadingRemediations(remediations: any[]): Promise<any[]> {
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
async function applySingleHeadingRemediation(remediation: any): Promise<any> {
  const { action, element, xpath, suggestedLevel, suggestedContent, ariaEnhancement } = remediation

  try {
    // Always try XPath first for reliability
    let targetElement = null

    if (xpath) {
      targetElement = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue as Element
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

      case 'convert':
        const convertResult = await convertToHeadingElement(targetElement, suggestedLevel, suggestedContent, ariaEnhancement)
        console.log(`🔄 Convert result for ${targetElement.tagName}:`, {
          success: convertResult.success,
          hasOldElement: !!convertResult.oldElement,
          hasNewElement: !!convertResult.newElement,
          error: convertResult.error
        })
        return convertResult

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
async function insertHeadingElement(remediation: any): Promise<any> {
  const { xpath, suggestedLevel, suggestedContent } = remediation

  try {
    // Find insertion point
    let insertionPoint = null

    if (xpath) {
      insertionPoint = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue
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

    console.log(`📍 Inserting H${suggestedLevel} before:`, (insertionPoint as Element).tagName)

    // Create new heading element
    const heading = document.createElement(`h${suggestedLevel}`)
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
async function replaceHeadingElement(element: Element, suggestedLevel: number, suggestedContent?: string): Promise<any> {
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
  ariaEnhancement?: any
): Promise<any> {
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
async function enhanceHeadingElement(element: Element, ariaEnhancement?: any): Promise<any> {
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
  sendResponse: (response: any) => void,
  code: string,
  message: string,
  details?: any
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