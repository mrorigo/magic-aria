/**
 * Advanced Heading Structure Analyzer for Magic ARIA Chrome extension
 * Implements AI-powered logical heading structure analysis and remediation
 */

import type {
  HeadingStructureAnalysis,
  DocumentOutline,
  VisualHeading,
  SemanticHeading,
  MissingHeading,
  HierarchyIssue,
  HeadingRemediation,
  VisualHeadingStyles,
  HeadingGap,
  OrphanedSection,
  ARIAEnhancement,
  AIRequest
} from './types.js'

import { PersistentCache } from './persistent-cache-client.js'

/**
 * Advanced heading analyzer with AI-powered remediation capabilities
 */
export class HeadingAnalyzer {
  private analysisCache: PersistentCache<{ analysis: HeadingStructureAnalysis; timestamp: number; expiresAt: number; domain: string }>

  constructor() {
    try {
      this.analysisCache = new PersistentCache<{ analysis: HeadingStructureAnalysis; timestamp: number; expiresAt: number; domain: string }>(
        typeof window !== 'undefined' ? window.location.href : ''
      )
      console.log('✅ HeadingAnalyzer constructor completed successfully')
    } catch (error) {
      console.error('❌ Error in HeadingAnalyzer constructor:', error)
      throw error
    }
  }

  /**
   * Main analysis method for comprehensive heading structure analysis
   */
  async analyzeHeadingStructure(): Promise<HeadingStructureAnalysis> {
    try {
      console.log('🚀 HeadingAnalyzer.analyzeHeadingStructure() - START')

      const cacheKey = window.location.href
      console.log('🔑 Cache key:', cacheKey)

      // Check cache first, but handle cache errors gracefully
      let cached: any = null
      try {
        cached = await this.analysisCache.get(cacheKey)
        console.log('💾 Cache result:', cached ? 'HIT' : 'MISS')
      } catch (error) {
        console.warn('Cache read failed, proceeding with fresh analysis:', error)
      }

      if (cached && cached.analysis) {
        console.log('✅ Returning cached analysis')
        return cached.analysis
      }

      console.log('🔍 Starting comprehensive heading structure analysis...')
      // Get all semantic headings
      const semanticHeadings = this.getSemanticHeadings()

      // Detect visual headings (styled text that should be headings)
      const visualHeadings = await this.detectVisualHeadings()

      // Analyze document outline and structure
      const documentOutline = this.analyzeDocumentOutline(semanticHeadings)

      // Find missing headings and gaps
      const missingHeadings = this.findMissingHeadings(semanticHeadings, visualHeadings)

      // Analyze hierarchy issues
      const hierarchyIssues = this.analyzeHierarchyIssues(semanticHeadings, documentOutline)

      // Generate remediation suggestions
      const remediationSuggestions = await this.generateRemediationSuggestions(
        semanticHeadings,
        visualHeadings,
        hierarchyIssues,
        documentOutline
      )

      const analysis: HeadingStructureAnalysis = {
        documentOutline,
        visualHeadings,
        currentHeadings: semanticHeadings,
        missingHeadings,
        hierarchyIssues,
        remediationSuggestions
      }

      // Cache the results
      await this.analysisCache.set(cacheKey, {
        analysis,
        timestamp: Date.now(),
        expiresAt: Date.now() + 86400000, // 24 hours
        domain: window.location.hostname
      })

      console.log('✅ Heading structure analysis completed:', {
        semanticHeadings: semanticHeadings.length,
        visualHeadings: visualHeadings.length,
        missingHeadings: missingHeadings.length,
        hierarchyIssues: hierarchyIssues.length,
        remediations: remediationSuggestions.length
      })

      return analysis

      console.log('✅ Heading structure analysis completed successfully')
      return analysis

    } catch (error) {
      console.error('❌ Error during heading structure analysis:', error)
      // Return a safe fallback analysis instead of throwing
      return {
        documentOutline: {
          hasH1: false,
          headingLevels: [],
          gaps: [],
          orphanedSections: [],
          overallScore: 0
        },
        visualHeadings: [],
        currentHeadings: [],
        missingHeadings: [],
        hierarchyIssues: [],
        remediationSuggestions: []
      }
    }
  }

  /**
   * Get all semantic heading elements (H1-H6)
   */
  private getSemanticHeadings(): SemanticHeading[] {
     const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
     const semanticHeadings: SemanticHeading[] = []

     if (!headings || headings.length === 0) {
       console.log('No semantic headings found')
       return semanticHeadings
     }

    headings.forEach((heading) => {
      const level = parseInt(heading.tagName.charAt(1))
      const issues: string[] = []

      // Check for empty headings
      if (!heading.textContent?.trim()) {
        issues.push('empty-heading')
      }

      // Check for very long headings
      if (heading.textContent && heading.textContent.length > 100) {
        issues.push('heading-too-long')
      }

      semanticHeadings.push({
        element: heading as HTMLHeadingElement,
        level,
        textContent: heading.textContent?.trim() ?? '',
        xpath: this.getElementXPath(heading),
        issues
      })
    })

    return semanticHeadings
  }

  /**
   * Detect visual headings - text styled like headings but not using semantic tags
   */
  private async detectVisualHeadings(): Promise<VisualHeading[]> {
    const visualHeadings: VisualHeading[] = []

    // More comprehensive selector patterns for potential visual headings
    const potentialVisualHeadings = document.querySelectorAll(`
      div[style*="font-size"],
      span[style*="font-size"],
      p[style*="font-size"],
      div[style*="font-weight"],
      span[style*="font-weight"],
      p[style*="font-weight"],
      .heading,
      .title,
      .headline,
      .subtitle,
      .visual-heading,
      .fake-heading,
      .styled-contact-heading,
      [class*="heading"],
      [class*="title"],
      [class*="headline"],
      [class*="subtitle"],
      div[style*="text-transform"],
      span[style*="text-transform"],
      p[style*="text-transform"]
    `)

    console.log(`🔍 Analyzing ${potentialVisualHeadings.length} potential visual headings...`)

    for (const element of potentialVisualHeadings) {
      // Skip if already a semantic heading
      if (/^H[1-6]$/.test(element.tagName)) continue

      // Skip if too small or too large
      const rect = element.getBoundingClientRect()
      if (rect.width < 50 || rect.height < 20) continue

      // Get computed styles for analysis
      const styles = window.getComputedStyle(element)
      const visualStyles = this.extractVisualHeadingStyles(styles)

      // console.log(`🔍 Checking element:`, {
      //   tagName: element.tagName,
      //   className: element.className,
      //   textContent: element.textContent?.trim(),
      //   fontSize: visualStyles.fontSize,
      //   fontWeight: visualStyles.fontWeight,
      //   textTransform: visualStyles.textTransform
      // })

      // Skip if doesn't look like a heading
      if (!this.looksLikeHeading(visualStyles, element.textContent ?? '')) {
        // console.log(`   ❌ Doesn't look like heading`)
        continue
      }

      // console.log(`   ✅ Looks like heading!`)

      // Determine suggested heading level
      const suggestedLevel = this.suggestHeadingLevel(visualStyles, element.textContent ?? '')
      const confidence = this.calculateConfidence(visualStyles, element.textContent ?? '')

      // console.log(`   📊 Confidence: ${confidence.toFixed(2)}, Suggested Level: H${suggestedLevel}`)

      if (confidence > 0.5) { // Lower threshold for testing
        visualHeadings.push({
          element,
          xpath: this.getElementXPath(element),
          computedStyles: visualStyles,
          textContent: element.textContent?.trim() ?? '',
          suggestedLevel,
          confidence,
          reason: this.generateReason(visualStyles, element.textContent ?? '')
        })
        // console.log(`   ✅ Added as visual heading!`)
      } else {
        // console.log(`   ❌ Confidence too low: ${confidence.toFixed(2)}`)
      }
    }

    console.log(`✅ Found ${visualHeadings.length} visual headings`)
    return visualHeadings
  }

  /**
   * Extract visual styles that indicate heading-like appearance
   */
  private extractVisualHeadingStyles(styles: CSSStyleDeclaration): VisualHeadingStyles {
    return {
      fontSize: styles.fontSize,
      fontWeight: styles.fontWeight,
      textTransform: styles.textTransform,
      color: styles.color,
      margin: `${styles.marginTop} ${styles.marginRight} ${styles.marginBottom} ${styles.marginLeft}`,
      lineHeight: styles.lineHeight
    }
  }

  /**
   * Determine if element visually looks like a heading
   */
  private looksLikeHeading(styles: VisualHeadingStyles, textContent: string): boolean {
    // Check font size (should be relatively large)
    const fontSize = parseFloat(styles.fontSize)
    if (fontSize < 16) return false

    // Check font weight (should be bold)
    const fontWeight = styles.fontWeight
    if (fontWeight !== 'bold' && fontWeight !== '700' && parseInt(fontWeight) >= 600) {
      // Allow if it's not explicitly bold but has good size and other characteristics
    }

    // Check text transform (uppercase often indicates headings)
    if (styles.textTransform === 'uppercase' && textContent.length > 3) {
      return true
    }

    // Check for class names that suggest headings
    // Note: element parameter refers to the element being checked, not a DOM API call

    // Check if text content looks like a heading (short, punchy)
    if (textContent.length > 0 && textContent.length < 80 && !textContent.includes('.') && !textContent.includes(',')) {
      return true
    }

    return false
  }

  /**
   * Suggest appropriate heading level for visual heading
   */
  private suggestHeadingLevel(styles: VisualHeadingStyles, _textContent: string): number {
    const fontSize = parseFloat(styles.fontSize)

    // Base level on font size
    if (fontSize >= 32) return 1
    if (fontSize >= 28) return 2
    if (fontSize >= 24) return 3
    if (fontSize >= 20) return 4
    if (fontSize >= 18) return 5
    return 6
  }

  /**
   * Calculate confidence score for visual heading detection
   */
  private calculateConfidence(styles: VisualHeadingStyles, textContent: string): number {
    let confidence = 0

    // Font size contributes to confidence
    const fontSize = parseFloat(styles.fontSize)
    if (fontSize >= 32) confidence += 0.3
    else if (fontSize >= 24) confidence += 0.2
    else if (fontSize >= 18) confidence += 0.1

    // Font weight contributes to confidence
    if (styles.fontWeight === 'bold' || styles.fontWeight === '700') confidence += 0.2
    if (parseInt(styles.fontWeight) >= 600) confidence += 0.1

    // Text transform contributes
    if (styles.textTransform === 'uppercase') confidence += 0.2

    // Class name contributes significantly - use the actual element being analyzed
    // Note: We can't easily get the element here without passing it as parameter, so we'll rely on other factors

    // Text length appropriateness
    if (textContent.length > 5 && textContent.length < 60) confidence += 0.1

    // Text content patterns that suggest headings
    if (textContent.toLowerCase().includes('contact') ||
        textContent.toLowerCase().includes('about') ||
        textContent.toLowerCase().includes('information')) confidence += 0.2

    return Math.min(confidence, 1.0)
  }

  /**
   * Generate explanation for why this is considered a visual heading
   */
  private generateReason(styles: VisualHeadingStyles, textContent: string): string {
    const reasons: string[] = []

    if (parseFloat(styles.fontSize) >= 24) {
      reasons.push(`large font size (${styles.fontSize})`)
    }

    if (styles.fontWeight === 'bold' || styles.fontWeight === '700') {
      reasons.push('bold font weight')
    }

    if (styles.textTransform === 'uppercase') {
      reasons.push('uppercase text transform')
    }

    // Class name analysis would be done here if we had access to the element
    // For now, we'll rely on other visual cues

    if (textContent.length < 60 && textContent.length > 5) {
      reasons.push('appropriate text length for heading')
    }

    return reasons.join(', ')
  }

  /**
   * Analyze document outline and structure
   */
  private analyzeDocumentOutline(semanticHeadings: SemanticHeading[]): DocumentOutline {
    const headingLevels = semanticHeadings.map(h => h.level)
    const gaps: HeadingGap[] = []
    const orphanedSections: OrphanedSection[] = []

    // Check for missing H1
    const hasH1 = headingLevels.includes(1)

    // Find gaps in heading levels
    const sortedLevels = [...new Set(headingLevels)].sort((a, b) => a - b)
    for (let i = 0; i < sortedLevels.length - 1; i++) {
      const currentLevel = sortedLevels[i]
      const nextLevel = sortedLevels[i + 1]

      if (nextLevel - currentLevel > 1) {
        const missingLevels = []
        for (let level = currentLevel + 1; level < nextLevel; level++) {
          missingLevels.push(level)
        }

        gaps.push({
          startLevel: currentLevel,
          endLevel: nextLevel,
          missingLevels,
          suggestedLevel: missingLevels[0],
          context: `Gap between H${currentLevel} and H${nextLevel}`
        })
      }
    }

    // Find orphaned sections (content between headings of same level without intermediate headings)
    this.findOrphanedSections(semanticHeadings, orphanedSections)

    // Calculate overall score
    const issues = gaps.length + (hasH1 ? 0 : 1) + orphanedSections.length
    const maxIssues = Math.max(1, semanticHeadings.length)
    const overallScore = Math.max(0, 100 - (issues / maxIssues) * 100)

    return {
      hasH1,
      headingLevels,
      gaps,
      orphanedSections,
      overallScore
    }
  }

  /**
   * Find orphaned sections in the document
   */
  private findOrphanedSections(semanticHeadings: SemanticHeading[], orphanedSections: OrphanedSection[]): void {
    // Group headings by level
    const headingsByLevel = new Map<number, SemanticHeading[]>()
    semanticHeadings.forEach(heading => {
       if (!headingsByLevel.has(heading.level)) {
         headingsByLevel.set(heading.level, [])
       }
       const levelHeadings = headingsByLevel.get(heading.level)
       if (levelHeadings) {
         levelHeadings.push(heading)
       }
     })

    // Check each level for orphaned sections
    headingsByLevel.forEach((headings, level) => {
      if (headings.length <= 1) return

      headings.forEach((heading, index) => {
        const nextHeading = headings[index + 1]
        if (!nextHeading) return

        // Check if there are any subsections between these headings
        const hasSubsections = semanticHeadings.some(h =>
          h.level > level &&
          this.isBetweenHeadings(heading.element, nextHeading.element, h.element)
        )

        if (!hasSubsections) {
          // This might be an orphaned section
          const content = this.getContentBetweenElements(heading.element, nextHeading.element)
          if (content.length > 100) { // Only consider substantial content
            orphanedSections.push({
              xpath: this.getElementXPath(heading.element),
              content: content.substring(0, 100) + '...',
              suggestedHeadingLevel: level + 1,
              reason: `Large content section between H${level} headings without subsections`
            })
          }
        }
      })
    })
  }

  /**
   * Check if element is between two other elements in DOM order
   */
  private isBetweenHeadings(start: Element, end: Element, target: Element): boolean {
    const startRect = start.getBoundingClientRect()
    const endRect = end.getBoundingClientRect()
    const targetRect = target.getBoundingClientRect()

    return targetRect.top > startRect.top && targetRect.top < endRect.top
  }

  /**
   * Get text content between two elements
   */
  private getContentBetweenElements(start: Element, end: Element): string {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          const element = node.parentElement
          if (!element) return NodeFilter.FILTER_REJECT

          // Skip script and style elements
          if (element.tagName === 'SCRIPT' || element.tagName === 'STYLE') {
            return NodeFilter.FILTER_REJECT
          }

          return NodeFilter.FILTER_ACCEPT
        }
      }
    )

    let content = ''
    let node: Node | null
    let foundStart = false

    while ((node = walker.nextNode())) {
      const element = node.parentElement

      if (!element) continue

      if (element === start) {
        foundStart = true
        continue
      }

      if (element === end) {
        break
      }

      if (foundStart) {
        content += node.textContent + ' '
      }
    }

    return content.trim()
  }

  /**
   * Find missing headings in the structure
   */
  private findMissingHeadings(semanticHeadings: SemanticHeading[], _visualHeadings: VisualHeading[]): MissingHeading[] {
    const missingHeadings: MissingHeading[] = []

    // Check for missing H1
    if (!semanticHeadings.some(h => h.level === 1)) {
      // Look for page title or main heading
      const pageTitle = document.title ?? this.findMainContentHeading()
      if (pageTitle) {
        missingHeadings.push({
          location: 'document-start',
          xpath: '/html/body',
          suggestedLevel: 1,
          context: `Page title: ${pageTitle}`,
          reason: 'No H1 found - documents should start with a main heading'
        })
      }
    }

    // Check for content sections without headings
    const contentSections = document.querySelectorAll('section, article, div[role="main"], main')
    contentSections.forEach(section => {
      const hasHeading = section.querySelector('h1, h2, h3, h4, h5, h6')
      if (!hasHeading && section.textContent && section.textContent.trim().length > 200) {
        missingHeadings.push({
          location: 'section-content',
          xpath: this.getElementXPath(section),
          suggestedLevel: 2,
          context: `Section with ${section.textContent.trim().length} characters of content`,
          reason: 'Content section lacks heading structure'
        })
      }
    })

    return missingHeadings
  }

  /**
   * Find main content heading for missing H1
   */
  private findMainContentHeading(): string | null {
    // Look for main content area
    const main = document.querySelector('main, [role="main"], .main, #main')
    if (main) {
      const firstHeading = main.querySelector('h1, h2, h3, h4, h5, h6')
      if (firstHeading) {
        return firstHeading.textContent?.trim() ?? null
      }

      // Look for first substantial text in main content
      const textNodes = main.querySelectorAll('p, div, span')
      for (const node of textNodes) {
        const text = node.textContent?.trim()
        if (text && text.length > 20 && text.length < 100) {
          return text
        }
      }
    }

    return document.title ?? null
  }

  /**
   * Analyze heading hierarchy issues
   */
  private analyzeHierarchyIssues(semanticHeadings: SemanticHeading[], documentOutline: DocumentOutline): HierarchyIssue[] {
     const issues: HierarchyIssue[] = []

     // Ensure we have valid inputs
     if (!semanticHeadings || !Array.isArray(semanticHeadings)) {
       console.warn('analyzeHierarchyIssues: Invalid semanticHeadings provided')
       return issues
     }

     if (!documentOutline) {
       console.warn('analyzeHierarchyIssues: Invalid documentOutline provided')
       return issues
     }

    // Check for missing H1
    if (!documentOutline.hasH1) {
      issues.push({
        type: 'missing-h1',
        severity: 'high',
        description: 'Document is missing an H1 heading',
        suggestion: 'Add an H1 heading at the beginning of the main content',
        xpath: '/html/body'
      })
    }

    // Check for multiple H1s
    const h1Count = semanticHeadings.filter(h => h.level === 1).length
    if (h1Count > 1) {
      issues.push({
        type: 'multiple-h1',
        severity: 'medium',
        description: `Document has ${h1Count} H1 headings (should typically have 1)`,
        suggestion: 'Consider using H2+ for subsection headings or restructure content',
        xpath: semanticHeadings.filter(h => h.level === 1)[0].xpath
      })
    }

    // Check for skipped levels
    for (let i = 0; i < semanticHeadings.length - 1; i++) {
      const current = semanticHeadings[i]
      const next = semanticHeadings[i + 1]

      if (next.level > current.level + 1) {
        issues.push({
          type: 'skipped-level',
          severity: 'medium',
          description: `Heading skipped from H${current.level} to H${next.level}`,
          suggestion: `Add H${current.level + 1} heading before H${next.level}`,
          xpath: next.xpath,
          affectedElement: next.xpath
        })
      }
    }

    // Check for invalid progressions (e.g., H3 before H2)
    for (let i = 1; i < semanticHeadings.length; i++) {
      const current = semanticHeadings[i]
      const previous = semanticHeadings[i - 1]

      if (current.level < previous.level && !this.isValidProgression(current.level, previous.level)) {
        issues.push({
          type: 'invalid-progression',
          severity: 'low',
          description: `Invalid heading progression from H${previous.level} to H${current.level}`,
          suggestion: 'Ensure headings follow logical hierarchy (H1 → H2 → H3, etc.)',
          xpath: current.xpath,
          affectedElement: current.xpath
        })
      }
    }

    // Add issues for gaps
    documentOutline.gaps.forEach(gap => {
      issues.push({
        type: 'skipped-level',
        severity: 'medium',
        description: gap.context,
        suggestion: `Add H${gap.suggestedLevel} heading(s) to fill the gap`,
        xpath: gap.startLevel.toString()
      })
    })

    // Add issues for orphaned sections
    documentOutline.orphanedSections.forEach(section => {
      issues.push({
        type: 'orphaned-section',
        severity: 'low',
        description: 'Large content section without proper heading structure',
        suggestion: `Add H${section.suggestedHeadingLevel} heading for this section`,
        xpath: section.xpath
      })
    })

    return issues
  }

  /**
   * Check if heading level progression is valid
   */
  private isValidProgression(currentLevel: number, previousLevel: number): boolean {
    // H1 can follow anything
    if (currentLevel === 1) return true

    // Lower level than previous is okay (going up hierarchy)
    if (currentLevel < previousLevel) return true

    // Higher level than previous should only be one level higher
    if (currentLevel === previousLevel + 1) return true

    return false
  }

  /**
   * Generate remediation suggestions using AI
   */
  private async generateRemediationSuggestions(
    semanticHeadings: SemanticHeading[],
    visualHeadings: VisualHeading[],
    _hierarchyIssues: HierarchyIssue[],
    _documentOutline: DocumentOutline
  ): Promise<HeadingRemediation[]> {
    const remediations: HeadingRemediation[] = []

    // Generate remediations for visual headings
    for (const visualHeading of visualHeadings) {
      if (visualHeading.confidence > 0.7) {
        console.log(`🎯 Generating remediation for visual heading:`, {
          tagName: visualHeading.element.tagName,
          className: visualHeading.element.className,
          textContent: visualHeading.textContent,
          confidence: visualHeading.confidence,
          suggestedLevel: visualHeading.suggestedLevel
        })

        remediations.push({
          action: 'convert',
          element: visualHeading.element,
          xpath: visualHeading.xpath,
          suggestedLevel: visualHeading.suggestedLevel,
          suggestedContent: visualHeading.textContent,
          confidence: visualHeading.confidence,
          reason: `Convert styled text to semantic H${visualHeading.suggestedLevel} heading`
        })
      }
    }

    // Generate remediations for missing headings
    for (const missing of this.findMissingHeadings(semanticHeadings, visualHeadings)) {
      remediations.push({
        action: 'insert',
        element: this.findInsertionPoint(missing.xpath),
        xpath: missing.xpath,
        suggestedLevel: missing.suggestedLevel,
        suggestedContent: await this.generateHeadingContent(missing),
        confidence: 0.8,
        reason: missing.reason
      })
    }

    // Generate ARIA enhancements for existing headings
    for (const heading of semanticHeadings) {
      const ariaEnhancement = this.suggestARIAEnhancement(heading)
      if (ariaEnhancement) {
        remediations.push({
          action: 'enhance',
          element: heading.element,
          xpath: heading.xpath,
          currentLevel: heading.level,
          suggestedLevel: heading.level,
          ariaEnhancement,
          confidence: 0.9,
          reason: 'Add ARIA attributes for better screen reader support'
        })
      }
    }

    return remediations
  }

  /**
   * Find appropriate insertion point for new heading
   */
  private findInsertionPoint(xpath: string): Element {
    try {
      const element = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue
      return element as Element ?? document.body
    } catch {
      return document.body
    }
  }

  /**
   * Generate heading content using AI
   */
  private async generateHeadingContent(missing: MissingHeading): Promise<string> {
    try {
      // Try to generate contextually appropriate content based on the missing heading location
      if (missing.suggestedLevel === 1) {
        return document.title ?? 'Main Content'
      }

      // For other levels, try to infer content from context
      if (missing.context) {
        // Extract key terms from context
        const contextLower = missing.context.toLowerCase()

        if (contextLower.includes('about')) return 'About'
        if (contextLower.includes('service')) return 'Our Services'
        if (contextLower.includes('contact')) return 'Contact Us'
        if (contextLower.includes('information')) return 'Information'
        if (contextLower.includes('content')) return 'Main Content'

        // Extract first meaningful words from context
        const words = missing.context.split(' ').filter(word => word.length > 3)
        if (words.length > 0) {
          return words.slice(0, 3).join(' ')
        }
      }

      // Use the AI service for more sophisticated content generation
      try {
        const aiRequest: AIRequest = {
          type: 'AI_REQUEST',
          action: 'GENERATE_TEXT',
          prompt: `Generate a concise, meaningful heading (2-5 words) for a level H${missing.suggestedLevel} section.

Context: ${missing.context ?? 'General content section'}
Purpose: Screen reader navigation and document structure

Guidelines:
- Keep it under 50 characters
- Make it descriptive but concise
- Use title case
- Focus on the section's main topic

Generate heading:`,
          timestamp: Date.now()
        }

        const response = await chrome.runtime.sendMessage(aiRequest)

        console.log('🧠 HeadingAnalyzer: AI response received:', response)
        console.log('🧠 HeadingAnalyzer: Response type:', typeof response)
        console.log('🧠 HeadingAnalyzer: Response keys:', response ? Object.keys(response) : 'none')

        if (response?.success && response?.data?.text) {
          const generatedText = response.data.text.trim().split('\n')[0].substring(0, 50)
          console.log('🧠 HeadingAnalyzer: Generated text from AI:', generatedText)
          if (generatedText.length > 2) {
            console.log(`🤖 AI generated heading: "${generatedText}"`)
            return generatedText
          }
        } else {
          console.log('🧠 HeadingAnalyzer: AI response missing success or text data')
          console.log('🧠 HeadingAnalyzer: Response details:', {
            hasSuccess: !!response?.success,
            successValue: response?.success,
            hasData: !!response?.data,
            dataType: typeof response?.data,
            hasText: !!response?.data?.text,
            textValue: response?.data?.text
          })
        }
      } catch (aiError) {
        console.warn('AI heading generation failed, using fallback:', aiError)
      }

      const level = missing.suggestedLevel ?? 2
      return `Section ${level} Heading`
    } catch (error) {
      console.error('Error generating heading content:', error)
      return `Section ${missing.suggestedLevel} Heading`
    }
  }

  /**
   * Suggest ARIA enhancement for heading
   */
  private suggestARIAEnhancement(heading: SemanticHeading): ARIAEnhancement | null {
    const enhancements: ARIAEnhancement = {}

    // Add role="heading" for non-semantic elements (if we were to convert)
    // For actual H1-H6 elements, this is redundant but harmless

    // Add aria-level for consistency
    enhancements.ariaLevel = heading.level

    return Object.keys(enhancements).length > 0 ? enhancements : null
  }

  /**
   * Get element XPath
   */
  private getElementXPath(element: Element): string {
    if (element.id) {
      return `//*[@id="${element.id}"]`
    }

    if (element === document.body) {
      return '/html/body'
    }

    let index = 0
    const siblings = element.parentNode?.children ?? []

    for (let i = 0; i < siblings.length; i++) {
      const sibling = siblings[i]
      if (sibling === element) {
        index = i
        break
      }
    }

    const tagName = element.tagName.toLowerCase()
    const parentXPath = element.parentNode ? this.getElementXPath(element.parentNode as Element) : ''

    return `${parentXPath}/${tagName}[${index + 1}]`
  }

  /**
   * Clear analysis cache
   */
  async clearCache(): Promise<void> {
    await this.analysisCache.clear()
    // Note: WeakMap doesn't have clear() method, it clears automatically when keys are garbage collected
  }

  /**
    * Get analysis statistics
    */
   async getAnalysisStats(): Promise<{
     cacheSize: number;
     lastAnalysis?: string;
   }> {
     const stats = await this.analysisCache.getStats()
     return {
       cacheSize: stats.size,
       lastAnalysis: undefined // PersistentCache doesn't expose keys for security
     }
   }
}

// Export singleton instance
export const headingAnalyzer = new HeadingAnalyzer()