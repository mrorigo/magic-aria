/**
 * DOM Analyzer module for Magic ARIA Chrome extension
 * Handles comprehensive DOM analysis and accessibility issue detection
 */

import type {
  AccessibilityIssue,
  ScanMetadata,
  SkipLinkOpportunity
} from './types.js'

// Import specialized analyzers
import { headingAnalyzer } from './heading-analyzer.js'
import { colorContrastAnalyzer } from './color-contrast-analyzer.js'
import { skipLinkGenerator } from './skip-link-generator.js'

/**
 * Comprehensive DOM analysis module for accessibility scanning
 * Implements systematic DOM traversal and accessibility issue detection
 */
export class DOMAnalyzer {
  private elementCache = new WeakMap<Element, AccessibilityIssue[]>()
  private observer?: IntersectionObserver
  private scanQueue: Element[] = []
  private isScanning = false
  private colorContrastAnalyzer?: { analyzeContrastRatios: () => any[]; generateContrastRemediations: (issues: any[]) => Promise<any[]>; getStats: () => any }
  private skipLinkGenerator?: { detectMissingSkipLinks: () => Promise<any[]>; generateSkipLinkStructure: () => Promise<any[]>; ensureFocusManagement: () => Promise<any>; getStats: () => any }

  constructor() {
    // Only setup IntersectionObserver if available (not in test environments)
    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = this.setupIntersectionObserver()
    }
    this.colorContrastAnalyzer = colorContrastAnalyzer
    this.skipLinkGenerator = skipLinkGenerator
  }

  /**
   * Main scanning method that supports different scan types
   */
  async scanPage(scanType: 'full' | 'images' | 'forms' | 'links' | 'headings' | 'color-contrast' | 'skip-links' | 'page-metadata' | 'focus-management' | 'form-validation' = 'full'): Promise<{
    issues: AccessibilityIssue[]
    metadata: ScanMetadata
  }> {
    const startTime = performance.now()
    const allIssues: AccessibilityIssue[] = []

    try {
      console.log(`Starting ${scanType} accessibility scan...`)

      switch (scanType) {
        case 'full':
          // Use async version for full scan with AI remediation
          const fullScanIssues = await this.scanAllElementsAsync()
          allIssues.push(...fullScanIssues)
          break
        case 'images':
          allIssues.push(...this.scanImages())
          break
        case 'forms':
          allIssues.push(...this.scanForms())
          break
        case 'links':
          allIssues.push(...this.scanLinks())
          break
        case 'headings':
          console.log('🔍 SCAN_HEADINGS: Starting heading-specific scan')
          allIssues.push(...await this.scanHeadings())
          break
        case 'color-contrast':
          allIssues.push(...await this.scanColorContrast())
          break
        case 'skip-links':
          allIssues.push(...await this.scanSkipLinks())
          break
        case 'page-metadata':
          allIssues.push(...await this.scanPageMetadata())
          break
        case 'focus-management':
          allIssues.push(...await this.scanFocusManagement())
          break
        case 'form-validation':
          allIssues.push(...await this.scanFormValidation())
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
  private scanAllElements(): AccessibilityIssue[] {
    const allElements = document.querySelectorAll('*')
    const issues: AccessibilityIssue[] = []

    // Process elements directly without chunking for small pages
    allElements.forEach(element => {
      const elementIssues = this.analyzeElement(element)
      if (elementIssues.length > 0) {
        issues.push(...elementIssues)
      }
    })

    return issues
  }

  /**
   * Scan all elements on the page for accessibility issues (async version for full scan)
   */
  private async scanAllElementsAsync(): Promise<AccessibilityIssue[]> {
    const issues = this.scanAllElements()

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
          location: `H${issue.affectedElement ?? 'unknown'}`,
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

      // Add color contrast analysis to full scans
      try {
        console.log('🔍 FULL_SCAN: Including color contrast analysis in full scan')
        const contrastIssues = await this.colorContrastAnalyzer?.analyzeContrastRatios() ?? []

        // Convert contrast issues to accessibility issues
        const convertedContrastIssues: AccessibilityIssue[] = contrastIssues.map((issue: any) => ({
          type: 'color-contrast',
          severity: (issue.contrastRatio < 3 ? 'high' : issue.contrastRatio < 4.5 ? 'medium' : 'low') as 'high' | 'medium' | 'low',
          element: issue.element?.tagName?.toLowerCase() ?? 'unknown',
          description: `Contrast ratio ${issue.contrastRatio.toFixed(2)}:1 is below WCAG ${issue.wcagLevel} requirement of ${issue.requiredRatio}:1`,
          suggestion: issue.suggestion,
          location: this.getElementLocation(issue.element),
          xpath: this.getElementXPath(issue.element),
          domPath: this.getElementDomPath(issue.element)
        }))

        issues.push(...convertedContrastIssues)
        console.log(`✅ FULL_SCAN: Added ${convertedContrastIssues.length} color contrast issues`)
      } catch (error) {
        console.error('Error during color contrast analysis:', error)
        // Continue without color contrast analysis if it fails
      }

      // Add skip link analysis to full scans
      try {
        console.log('🔍 FULL_SCAN: Including skip link analysis in full scan')
        const skipLinkOpportunities = await this.skipLinkGenerator?.detectMissingSkipLinks() ?? []

        // Convert skip link opportunities to accessibility issues
        const convertedSkipLinkIssues: AccessibilityIssue[] = skipLinkOpportunities.map((opportunity: SkipLinkOpportunity) => ({
          type: 'missing-skip-link',
          severity: (opportunity.priority === 'high' ? 'high' : opportunity.priority === 'medium' ? 'medium' : 'low') as 'high' | 'medium' | 'low',
          element: opportunity.targetArea,
          description: `Missing skip link for ${opportunity.targetArea} content area`,
          suggestion: `Add skip link: "${opportunity.suggestedText}" linking to #${opportunity.targetElement.id ?? 'target-id'}`,
          location: this.getElementLocation(opportunity.targetElement as HTMLElement),
          xpath: this.getElementXPath(opportunity.targetElement as HTMLElement),
          domPath: this.getElementDomPath(opportunity.targetElement as HTMLElement)
        }))

        issues.push(...convertedSkipLinkIssues)
        console.log(`✅ FULL_SCAN: Added ${convertedSkipLinkIssues.length} skip link issues`)
      } catch (error) {
        console.error('Error during skip link analysis:', error)
        // Continue without skip link analysis if it fails
      }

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
              const resultWithElements = result as any
              const elementInfo = resultWithElements?.oldElement?.tagName ?? resultWithElements?.newElement?.tagName ?? 'Unknown'
              console.log(`   ✅ ${index + 1}. ${result.action}: ${elementInfo} -> H${result.suggestedLevel ?? 'N/A'}`)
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
  private scanImages(): AccessibilityIssue[] {
    const images = document.querySelectorAll('img')
    const issues: AccessibilityIssue[] = []

    console.log(`🔍 DOMAnalyzer: Scanning ${images.length} images for accessibility issues`)

    images.forEach((img, index) => {
      console.log(`   🖼️ Image ${index + 1}: src="${img.src}", alt="${img.getAttribute('alt') ?? '[no alt]'}"`)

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
  private scanForms(): AccessibilityIssue[] {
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
  private scanLinks(): AccessibilityIssue[] {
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
          location: `H${issue.affectedElement ?? 'unknown'}`,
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
   * Scan for color contrast issues
   */
  private async scanColorContrast(): Promise<AccessibilityIssue[]> {
    try {
      console.log('🔍 Starting color contrast scan...')

      const contrastIssues = await this.colorContrastAnalyzer?.analyzeContrastRatios() ?? []

      const accessibilityIssues: AccessibilityIssue[] = contrastIssues.map((issue: any) => ({
        type: 'color-contrast',
        severity: (issue.contrastRatio < 3 ? 'high' : issue.contrastRatio < 4.5 ? 'medium' : 'low') as 'high' | 'medium' | 'low',
        element: issue.element?.tagName?.toLowerCase() ?? 'unknown',
        description: `Contrast ratio ${issue.contrastRatio.toFixed(2)}:1 is below WCAG ${issue.wcagLevel} requirement of ${issue.requiredRatio}:1`,
        suggestion: issue.suggestion,
        location: this.getElementLocation(issue.element),
        xpath: this.getElementXPath(issue.element),
        domPath: this.getElementDomPath(issue.element)
      }))

      console.log(`✅ Color contrast scan completed: Found ${accessibilityIssues.length} issues`)
      return accessibilityIssues
    } catch (error) {
      console.error('Error during color contrast scan:', error)
      return []
    }
  }

  /**
   * Scan for missing skip links
   */
  private async scanSkipLinks(): Promise<AccessibilityIssue[]> {
    try {
      console.log('🔍 Starting skip link scan...')

      const skipLinkOpportunities = await this.skipLinkGenerator?.detectMissingSkipLinks() ?? []

      const accessibilityIssues: AccessibilityIssue[] = skipLinkOpportunities.map((opportunity: SkipLinkOpportunity) => ({
        type: 'missing-skip-link',
        severity: (opportunity.priority === 'high' ? 'high' : opportunity.priority === 'medium' ? 'medium' : 'low') as 'high' | 'medium' | 'low',
        element: opportunity.targetArea,
        description: `Missing skip link for ${opportunity.targetArea} content area`,
        suggestion: `Add skip link: "${opportunity.suggestedText}" linking to #${opportunity.targetElement.id ?? 'target-id'}`,
        location: this.getElementLocation(opportunity.targetElement as HTMLElement),
        xpath: this.getElementXPath(opportunity.targetElement as HTMLElement),
        domPath: this.getElementDomPath(opportunity.targetElement as HTMLElement)
      }))

      console.log(`✅ Skip link scan completed: Found ${accessibilityIssues.length} missing skip links`)
      return accessibilityIssues
    } catch (error) {
      console.error('Error during skip link scan:', error)
      return []
    }
  }

  /**
   * Scan page metadata (title, language)
   */
  private scanPageMetadata(): AccessibilityIssue[] {
    // TODO: Phase 3.1 - Implement page metadata analysis
    // Import and use PageMetadataAnalyzer
    return []
  }

  /**
   * Scan focus management issues
   */
  private scanFocusManagement(): AccessibilityIssue[] {
    // TODO: Phase 3.2 - Implement focus management analysis
    // Import and use FocusManagementAnalyzer
    return []
  }

  /**
   * Scan form validation issues
   */
  private scanFormValidation(): AccessibilityIssue[] {
    // TODO: Phase 3.3 - Implement form validation analysis
    // Import and use FormValidationAnalyzer
    return []
  }

  /**
   * Analyze a single element for accessibility issues
   */
  public analyzeElement(element: Element): AccessibilityIssue[] {
    // Check cache first
    if (this.elementCache.has(element)) {
      const cached = this.elementCache.get(element)
      return cached ?? []
    }

    const issues: AccessibilityIssue[] = []
    const htmlElement = element as HTMLElement

    // Debug: Log element analysis
    if (element.tagName === 'IMG') {
      console.log(`🔍 DOMAnalyzer: Analyzing IMG element: src="${(element as HTMLImageElement).src}", alt="${(element as HTMLImageElement).getAttribute('alt') ?? '[no alt]'}"`)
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
          this.scanQueue.push(entry.target)
          this.processScanQueue()
        }
      })
    }, options)
  }

  /**
   * Process the scan queue for lazy analysis
   */
  private async processScanQueue(): Promise<void> {
    if (this.isScanning ?? this.scanQueue.length === 0) return

    this.isScanning = true

    while (this.scanQueue.length > 0) {
      const element = this.scanQueue.shift()
      if (element) {
        this.analyzeElement(element)
      }

      // Yield control to prevent blocking
      await new Promise(resolve => setTimeout(resolve, 0))
    }

    this.isScanning = false
  }

  /**
   * Add element to lazy scanning queue
   */
  public observeElement(element: Element): void {
    if (this.observer && typeof IntersectionObserver !== 'undefined') {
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
      const type = input.type?.toLowerCase() ?? 'text'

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
    if (element.hasAttribute('aria-label') ?? element.hasAttribute('aria-labelledby')) {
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
    return genericTexts.test(text ?? '')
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
    return element.hasAttribute('aria-label') ?? element.hasAttribute('aria-labelledby')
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
   if (!element?.tagName) {
     return 'unknown element'
   }

   const selector = element.id ? `#${element.id}` :
                   (element.className && typeof element.className === 'string' && element.className.trim()) ? `.${element.className.split(' ')[0]}` :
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
      lineNumber += Math.ceil(el.textContent?.length ?? 0 / 80)
    }

    return Math.max(1, lineNumber)
  }

  /**
   * Get element XPath
   */
  private getElementXPath(element: HTMLElement): string {
    if (!element?.tagName) {
      return '/html/body'
    }

    if (element.id) {
      return `//*[@id="${element.id}"]`
    }

    if (element === document.body) {
      return '/html/body'
    }

    let index = 0
    const siblings = element.parentNode?.children ?? []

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
   if (!element?.tagName) {
     return 'body'
   }

   const parts: string[] = []

   let current: HTMLElement | null = element
   while (current && current.nodeType === Node.ELEMENT_NODE) {
     let selector = current.tagName.toLowerCase()

     if (current.id) {
       selector += `#${current.id}`
     } else if (current.className && typeof current.className === 'string' && current.className.trim()) {
       selector += `.${current.className.split(' ')[0]}`
     }

     parts.unshift(selector)
     current = current.parentElement
   }

   return parts.join(' > ')
 }
}

// Global instance
export const domAnalyzer = new DOMAnalyzer()

/**
 * Apply heading remediations to improve structure
 */
async function applyHeadingRemediations(remediations: Array<{action: string; element?: Element; xpath?: string; suggestedLevel?: number; suggestedContent?: string; ariaEnhancement?: any}>): Promise<Array<{success: boolean; error?: string; action: string; xpath?: string; suggestedLevel?: number; remediationDetails?: any}>> {
  const results: any[] = []

  for (let i = 0; i < remediations.length; i++) {
    const remediation = remediations[i]

    try {
      console.log(`🔧 Applying remediation ${i + 1}/${remediations.length}: ${remediation.action}`)

      const result = await applySingleHeadingRemediation(remediation)
      results.push(result)

      // Use stored metadata safely instead of element reference
      const elementInfo = (result as any)?.oldElement?.tagName ?? (result as any)?.newElement?.tagName ?? 'Unknown'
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

    // If XPath failed, try to find element by more flexible means
    if (!targetElement && xpath) {
      try {
        // Try a broader XPath search
        const broaderResults = document.evaluate(xpath.replace(/\[\d+\]/, ''), document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null)
        for (let i = 0; i < broaderResults.snapshotLength; i++) {
          const node = broaderResults.snapshotItem(i) as Element
          if (node && node.tagName) {
            targetElement = node
            break
          }
        }
      } catch (xpathError) {
        console.warn('XPath evaluation failed:', xpathError)
      }
    }

    if (!targetElement) {
      throw new Error(`Could not find element for remediation. XPath: ${xpath}, Element provided: ${element?.tagName ?? 'undefined'}`)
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

    if (!insertionPoint?.parentNode) {
      throw new Error(`Could not find valid insertion point for: ${xpath}`)
    }

    console.log(`📍 Inserting H${suggestedLevel} before:`, (insertionPoint as Element).tagName)

    // Create new heading element
    const heading = document.createElement(`h${suggestedLevel}`)
    heading.textContent = suggestedContent ?? `Section ${suggestedLevel} Heading`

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
  newHeading.textContent = suggestedContent ?? element.textContent ?? `Heading Level ${suggestedLevel}`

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
    newElement.textContent = suggestedContent ?? element.textContent ?? ''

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
    console.error(`   Element provided:`, element?.tagName ?? 'undefined')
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