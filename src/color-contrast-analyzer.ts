/**
 * Color Contrast Analyzer for Magic ARIA Chrome extension
 * Handles AI-powered color contrast analysis and remediation suggestions
 */

import type {
  ContrastIssue,
  ContrastRemediation,
  ContrastCacheEntry,
  ContrastAnalysisOptions,
  ContrastProcessingStats,
  RemediationOption
} from './types.js'

// RGB color interface for color manipulation
interface RGBColor {
  r: number;
  g: number;
  b: number;
}

// Create a simple cache interface for color contrast analysis
interface ContrastCache {
  get(key: string): ContrastCacheEntry | null;
  set(key: string, entry: Omit<ContrastCacheEntry, 'timestamp' | 'expiresAt'>): void;
  clear(): void;
  cleanup(): void;
}

/**
 * Color contrast cache implementation
 */
class ContrastCacheImpl implements ContrastCache {
  private cache = new Map<string, ContrastCacheEntry>()
  private readonly CACHE_DURATION = 24 * 60 * 60 * 1000 // 24 hours

  get(key: string): ContrastCacheEntry | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }

    return entry
  }

  set(key: string, entry: Omit<ContrastCacheEntry, 'timestamp' | 'expiresAt'>): void {
    const cacheEntry: ContrastCacheEntry = {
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
 * Color contrast analyzer for accessibility compliance
 */
export class ColorContrastAnalyzer {
  private cache: ContrastCache = new ContrastCacheImpl()
  private stats: ContrastProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0,
    issuesFound: 0,
    remediationsGenerated: 0,
    remediationsApplied: 0,
    wcagLevels: {
      'A': 0,
      'AA': 0,
      'AAA': 0
    }
  }

  private processingTimes: number[] = []


  constructor(_options?: ContrastAnalysisOptions) {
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
   * Analyze contrast ratios for all elements on the page
   * Follows WCAG 2.1 standards for contrast calculation
   */
  async analyzeContrastRatios(_options?: ContrastAnalysisOptions): Promise<ContrastIssue[]> {
    const issues: ContrastIssue[] = []
    const elements = document.querySelectorAll('*')

    console.log('🔍 ColorContrastAnalyzer: Starting contrast analysis for all elements...')

    for (const element of elements) {
      const contrastIssue = await this.analyzeElementContrast(element as HTMLElement)
      if (contrastIssue) {
        issues.push(contrastIssue)
      }
    }

    console.log(`✅ ColorContrastAnalyzer: Found ${issues.length} contrast issues`)

    return issues
  }

  /**
   * Analyze contrast for a single element
   */
  private async analyzeElementContrast(element: HTMLElement): Promise<ContrastIssue | null> {
    try {
      const styles = window.getComputedStyle(element)
      const foregroundColor = styles.color
      const backgroundColor = styles.backgroundColor

      // Skip transparent or invisible elements
      if (foregroundColor === 'rgba(0, 0, 0, 0)' || backgroundColor === 'rgba(0, 0, 0, 0)') {
        return null
      }

      // Skip elements that aren't visible
      if (!this.isElementVisible(element)) {
        return null
      }

      const contrastRatio = this.getContrastRatio(foregroundColor, backgroundColor)

      // Check against WCAG standards
      const wcagLevel = this.getWCAGLevel(contrastRatio, element)
      if (wcagLevel !== 'AAA') { // Only flag if below AAA
        // Map 'A' level to 'AA' for required ratio calculation
        const targetLevel = wcagLevel === 'A' ? 'AA' : wcagLevel

        return {
          type: 'contrast-violation',
          severity: this.getSeverityForWCAGLevel(wcagLevel),
          element: this.getElementSelector(element),
          elementReference: element,
          description: `Contrast ratio ${contrastRatio.toFixed(2)}:1 does not meet WCAG standards`,
          suggestion: `Contrast ratio ${contrastRatio.toFixed(2)}:1 is below WCAG ${wcagLevel} requirement`,
          location: `Element at position ${element.tagName.toLowerCase()}`,
          xpath: this.getElementXPath(element),
          domPath: this.getElementDomPath(element),
          foregroundColor,
          backgroundColor,
          contrastRatio,
          wcagLevel,
          requiredRatio: this.getRequiredRatio(element, targetLevel),
          cssSelector: this.getElementSelector(element)
        }
      }

      return null
    } catch (error) {
      console.error('Error analyzing element contrast:', error)
      return null
    }
  }


  /**
   * Check if element is visible for contrast analysis
   */
  private isElementVisible(element: HTMLElement): boolean {
    const styles = window.getComputedStyle(element)
    const rect = element.getBoundingClientRect()

    // Check if element has dimensions
    if (rect.width === 0 || rect.height === 0) return false

    // Check if element is hidden
    if (styles.display === 'none' || styles.visibility === 'hidden') return false

    // Check if element has opacity 0
    if (parseFloat(styles.opacity) === 0) return false

    // Check if element is positioned off-screen
    if (rect.top < -10000 || rect.left < -10000) return false

    // Check if element has any text content
    const textContent = element.textContent?.trim()
    if (!textContent) return false

    return true
  }

  /**
   * Get WCAG compliance level for contrast ratio and element
   */
  private getWCAGLevel(contrastRatio: number, element: HTMLElement): 'A' | 'AA' | 'AAA' {
    // WCAG 2.1 contrast requirements:
    // - Normal text: AA = 4.5:1, AAA = 7:1
    // - Large text: AA = 3:1, AAA = 4.5:1
    // - Graphics: AA = 3:1, AAA = 4.5:1

    const fontSize = parseFloat(window.getComputedStyle(element).fontSize)
    const fontWeight = window.getComputedStyle(element).fontWeight
    const isLargeText = fontSize >= 18 || (fontSize >= 14 && fontWeight >= '700')
    const isGraphic = element.tagName === 'IMG' || element.tagName === 'SVG'

    if (isGraphic) {
      return contrastRatio >= 4.5 ? 'AAA' : contrastRatio >= 3 ? 'AA' : 'A'
    }

    if (isLargeText) {
      return contrastRatio >= 4.5 ? 'AAA' : contrastRatio >= 3 ? 'AA' : 'A'
    }

    return contrastRatio >= 7 ? 'AAA' : contrastRatio >= 4.5 ? 'AA' : 'A'
  }

  /**
   * Get severity level for WCAG compliance level
   */
  private getSeverityForWCAGLevel(wcagLevel: 'A' | 'AA' | 'AAA'): 'low' | 'medium' | 'high' {
    switch (wcagLevel) {
      case 'A': return 'high'
      case 'AA': return 'medium'
      case 'AAA': return 'low'
      default: return 'medium'
    }
  }

  /**
   * Get DOM path for element (alternative to XPath)
   */
  private getElementDomPath(element: HTMLElement): string {
    const parts: string[] = []
    let current: HTMLElement | null = element

    while (current && current !== document.body && parts.length < 5) {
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

  /**
   * Get required contrast ratio for element and target WCAG level
   */
  private getRequiredRatio(element: HTMLElement, targetLevel: 'AA' | 'AAA'): number {
    const fontSize = parseFloat(window.getComputedStyle(element).fontSize)
    const fontWeight = window.getComputedStyle(element).fontWeight
    const isLargeText = fontSize >= 18 || (fontSize >= 14 && fontWeight >= '700')
    const isGraphic = element.tagName === 'IMG' || element.tagName === 'SVG'

    if (isGraphic) {
      return targetLevel === 'AAA' ? 4.5 : 3
    }

    if (isLargeText) {
      return targetLevel === 'AAA' ? 4.5 : 3
    }

    return targetLevel === 'AAA' ? 7 : 4.5
  }

  /**
   * Calculate luminance value for a color (0-1 range)
   * @param color - Color string in hex, rgb, rgba, hsl, hsla, or named color format
   * @returns Luminance value between 0 (black) and 1 (white)
   *
   * Implements the WCAG 2.1 luminance calculation algorithm:
   * https://www.w3.org/WAI/GLC/WCAG20/tests/contrastcalculator.js
   */
  calculateLuminance(color: string): number {
    const rgb = this.parseColor(color)
    if (!rgb) return 0

    // Calculate relative luminance using WCAG standard formula
    const { r, g, b } = rgb
    const rsRGB = r / 255
    const gsRGB = g / 255
    const bsRGB = b / 255

    // Apply gamma correction for sRGB
    const rLinear = rsRGB <= 0.03928 ? rsRGB / 12.92 : Math.pow((rsRGB + 0.055) / 1.055, 2.4)
    const gLinear = gsRGB <= 0.03928 ? gsRGB / 12.92 : Math.pow((gsRGB + 0.055) / 1.055, 2.4)
    const bLinear = bsRGB <= 0.03928 ? bsRGB / 12.92 : Math.pow((bsRGB + 0.055) / 1.055, 2.4)

    // Calculate luminance using WCAG coefficients
    return 0.2126 * rLinear + 0.7152 * gLinear + 0.0722 * bLinear
  }

  /**
   * Calculate contrast ratio between foreground and background colors
   * @param foreground - Foreground color (text color)
   * @param background - Background color
   * @returns Contrast ratio as a number (1:1 to 21:1)
   *
   * Implements WCAG 2.1 contrast ratio formula:
   * (L1 + 0.05) / (L2 + 0.05) where L1 > L2
   * Reference: https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html
   */
  getContrastRatio(foreground: string, background: string): number {
    const l1 = this.calculateLuminance(foreground)
    const l2 = this.calculateLuminance(background)

    if (l1 === 0 && l2 === 0) return 1

    const lighter = Math.max(l1, l2)
    const darker = Math.min(l1, l2)

    return (lighter + 0.05) / (darker + 0.05)
  }

  /**
   * Parse color string to RGB values with comprehensive format support
   * @param color - Color string in any valid CSS color format
   * @returns RGB values as { r, g, b } object, or null if parsing fails
   *
   * Supported formats:
   * - Hex colors: #RGB, #RRGGBB, #RRGGBBAA
   * - RGB colors: rgb(r, g, b), rgba(r, g, b, a)
   * - HSL colors: hsl(h, s%, l%), hsla(h, s%, l%, a)
   * - Named colors: white, black, red, blue, etc.
   *
   * Reference: https://drafts.csswg.org/css-color-4/
   */
  parseColor(color: string): { r: number; g: number; b: number } | null {
    if (!color || typeof color !== 'string') {
      return null
    }

    // Normalize color string
    const normalizedColor = color.trim().toLowerCase()

    // Skip transparent colors
    if (normalizedColor === 'transparent' || normalizedColor === 'rgba(0, 0, 0, 0)') {
      return null
    }

    try {
      // Handle hex colors (#RGB, #RRGGBB, #RRGGBBAA)
      if (normalizedColor.startsWith('#')) {
        const hex = normalizedColor.slice(1)

        if (hex.length === 3) {
          // #RGB format
          return {
            r: parseInt(hex[0] + hex[0], 16),
            g: parseInt(hex[1] + hex[1], 16),
            b: parseInt(hex[2] + hex[2], 16)
          }
        } else if (hex.length === 6) {
          // #RRGGBB format
          return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16)
          }
        } else if (hex.length === 8) {
          // #RRGGBBAA format - ignore alpha channel for RGB conversion
          return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16)
          }
        }
      }

      // Handle rgb/rgba colors
      const rgbMatch = normalizedColor.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/) ||
                      normalizedColor.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*[\d.]+\)/)
      if (rgbMatch) {
        return {
          r: parseInt(rgbMatch[1]),
          g: parseInt(rgbMatch[2]),
          b: parseInt(rgbMatch[3])
        }
      }

      // Handle hsl/hsla colors (convert to RGB)
      const hslMatch = normalizedColor.match(/hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/) ||
                      normalizedColor.match(/hsla\((\d+),\s*(\d+)%,\s*(\d+)%,\s*[\d.]+\)/)
      if (hslMatch) {
        return this.hslToRgb(
          parseInt(hslMatch[1]),
          parseInt(hslMatch[2]),
          parseInt(hslMatch[3])
        )
      }

      // Handle named colors
      const namedColorRgb = this.getNamedColorRgb(normalizedColor)
      if (namedColorRgb) {
        return namedColorRgb
      }

      return null
    } catch (error) {
      console.error('Error parsing color:', color, error)
      return null
    }
  }

  /**
   * Convert HSL color to RGB
   */
  private hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } | null {
    try {
      h = h / 360
      s = s / 100
      l = l / 100

      const hue2rgb = (p: number, q: number, t: number): number => {
        if (t < 0) t += 1
        if (t > 1) t -= 1
        if (t < 1/6) return p + (q - p) * 6 * t
        if (t < 1/2) return q
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6
        return p
      }

      let r: number, g: number, b: number

      if (s === 0) {
        r = g = b = l // Achromatic
      } else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s
        const p = 2 * l - q
        r = hue2rgb(p, q, h + 1/3)
        g = hue2rgb(p, q, h)
        b = hue2rgb(p, q, h - 1/3)
      }

      return {
        r: Math.round(r * 255),
        g: Math.round(g * 255),
        b: Math.round(b * 255)
      }
    } catch (error) {
      console.error('Error converting HSL to RGB:', error)
      return null
    }
  }

  /**
   * Get RGB values for named colors
   */
  private getNamedColorRgb(colorName: string): { r: number; g: number; b: number } | null {
    const namedColors: Record<string, { r: number; g: number; b: number }> = {
      // Basic colors
      'white': { r: 255, g: 255, b: 255 },
      'black': { r: 0, g: 0, b: 0 },
      'red': { r: 255, g: 0, b: 0 },
      'green': { r: 0, g: 128, b: 0 },
      'blue': { r: 0, g: 0, b: 255 },
      'yellow': { r: 255, g: 255, b: 0 },
      'cyan': { r: 0, g: 255, b: 255 },
      'magenta': { r: 255, g: 0, b: 255 },

      // Gray colors
      'gray': { r: 128, g: 128, b: 128 },
      'grey': { r: 128, g: 128, b: 128 },
      'lightgray': { r: 211, g: 211, b: 211 },
      'lightgrey': { r: 211, g: 211, b: 211 },
      'darkgray': { r: 169, g: 169, b: 169 },
      'darkgrey': { r: 169, g: 169, b: 169 },
      'silver': { r: 192, g: 192, b: 192 },

      // Additional common colors
      'orange': { r: 255, g: 165, b: 0 },
      'purple': { r: 128, g: 0, b: 128 },
      'pink': { r: 255, g: 192, b: 203 },
      'brown': { r: 165, g: 42, b: 42 },
      'lime': { r: 0, g: 255, b: 0 },
      'olive': { r: 128, g: 128, b: 0 },
      'navy': { r: 0, g: 0, b: 128 },
      'teal': { r: 0, g: 128, b: 128 },
      'maroon': { r: 128, g: 0, b: 0 },
      'gold': { r: 255, g: 215, b: 0 },

      // System colors (may not be consistently supported)
      'transparent': { r: 0, g: 0, b: 0 }, // This will be filtered out by caller
    }

    return namedColors[colorName] || null
  }



  /**
   * Get CSS selector for element
   */
  private getElementSelector(element: HTMLElement): string {
    if (element.id) return `#${element.id}`
    if (element.className) return `${element.tagName.toLowerCase()}.${element.className.split(' ')[0]}`
    return element.tagName.toLowerCase()
  }

  /**
   * Get element XPath
   */
  private getElementXPath(element: HTMLElement): string {
    if (element.id) return `//*[@id="${element.id}"]`

    const parts: string[] = []
    let current: HTMLElement | null = element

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
    * Generate contrast remediations for issues using AI-powered suggestions
    */
   async generateContrastRemediations(issues: ContrastIssue[]): Promise<ContrastRemediation[]> {
     const remediations: ContrastRemediation[] = []

     for (const issue of issues) {
       try {
         const remediation = await this.generateSingleContrastRemediation(issue)
         if (remediation) {
           remediations.push(remediation)
           this.stats.remediationsApplied++
         }
       } catch (error) {
         console.error('Error generating remediation for contrast issue:', error)
         this.stats.errors++
       }
     }

     return remediations
   }


  /**
   * Generate single contrast remediation with multiple options
   */
  private async generateSingleContrastRemediation(issue: ContrastIssue): Promise<ContrastRemediation | null> {
    const startTime = performance.now()

    try {
      // Generate multiple remediation options
      const remediationOptions = await this.generateRemediationOptions(issue)

      if (remediationOptions.length === 0) {
        return null
      }

      // Select best remediation option
      const bestOption = this.selectBestRemediationOption(remediationOptions, issue)

      // Create remediation object
      const remediation: ContrastRemediation = {
        type: bestOption.type,
        element: issue.elementReference,
        currentContrast: issue.contrastRatio,
        requiredContrast: issue.requiredRatio,
        suggestedColors: bestOption.suggestedColors || {
          foreground: issue.foregroundColor,
          background: issue.backgroundColor,
          alternatives: [],
          reasoning: 'Basic color suggestion'
        },
        cssSuggestion: bestOption.css,
        confidence: bestOption.confidence,
        reasoning: bestOption.reasoning || 'Generated remediation option',
        alternatives: remediationOptions.map(opt => ({
          type: opt.type,
          css: opt.css,
          confidence: opt.confidence,
          description: opt.description
        }))
      }

      const processingTime = performance.now() - startTime
      this.processingTimes.push(processingTime)
      this.updateAverageProcessingTime()

      return remediation
    } catch (error) {
      console.error('Error in generateSingleContrastRemediation:', error)
      return null
    }
  }

  /**
   * Generate multiple remediation options for a contrast issue
   */
  private async generateRemediationOptions(issue: ContrastIssue): Promise<RemediationOption[]> {
    const options: RemediationOption[] = []

    try {
      // Option 1: CSS color modification
      const cssOption = await this.generateCSSColorOption(issue)
      if (cssOption) options.push(cssOption)

      // Option 2: Text shadow enhancement
      const shadowOption = this.generateTextShadowOption(issue)
      if (shadowOption) options.push(shadowOption)

      // Option 3: Overlay technique for background elements
      const overlayOption = this.generateOverlayOption(issue)
      if (overlayOption) options.push(overlayOption)

      // Option 4: AI-powered color suggestions
      const aiOptions = await this.generateAIPoweredOptions(issue)
      options.push(...aiOptions)

    } catch (error) {
      console.error('Error generating remediation options:', error)
    }

    return options
  }

  /**
   * Generate CSS color modification option
   */
  private async generateCSSColorOption(issue: ContrastIssue): Promise<RemediationOption | null> {
    try {
      const foregroundColor = this.generateAccessibleColor(
        issue.foregroundColor,
        issue.backgroundColor,
        'foreground',
        issue.elementReference
      )

      if (foregroundColor) {
        return {
          type: 'css-modification',
          css: `color: ${foregroundColor};`,
          confidence: 0.9,
          description: `Change text color to ${foregroundColor}`,
          reasoning: 'Direct color modification maintains element structure',
          suggestedColors: {
            foreground: foregroundColor,
            background: issue.backgroundColor,
            alternatives: [],
            reasoning: 'CSS color modification for better contrast'
          }
        }
      }

      return null
    } catch (error) {
      console.error('Error generating CSS color option:', error)
      return null
    }
  }

  /**
   * Generate text shadow enhancement option
   */
  private generateTextShadowOption(issue: ContrastIssue): RemediationOption | null {
    // Only for text elements where color can't be changed
    if (issue.elementReference.tagName === 'IMG' || issue.elementReference.tagName === 'SVG') {
      return null
    }

    const currentColor = this.parseColor(issue.foregroundColor)
    if (!currentColor) return null

    // Generate contrasting shadow color
    const shadowColor = this.generateContrastingShadowColor(currentColor)

    return {
      type: 'text-shadow',
      css: `text-shadow: 1px 1px 2px ${shadowColor}, -1px -1px 2px ${shadowColor};`,
      confidence: 0.7,
      description: `Add text shadow for better contrast`,
      reasoning: 'Text shadow enhances readability without changing colors',
      suggestedColors: {
        foreground: issue.foregroundColor,
        background: issue.backgroundColor,
        alternatives: [],
        reasoning: 'Text shadow enhancement'
      }
    }
  }

  /**
   * Generate overlay option for background elements
   */
  private generateOverlayOption(issue: ContrastIssue): RemediationOption | null {
    // Only for elements that can have pseudo-elements
    const overlayElements = ['DIV', 'SECTION', 'ARTICLE', 'ASIDE', 'HEADER', 'FOOTER']
    if (!overlayElements.includes(issue.elementReference.tagName)) {
      return null
    }

    return {
      type: 'overlay',
      css: `&::before { content: ''; position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.6); z-index: -1; }`,
      confidence: 0.6,
      description: `Add semi-transparent overlay for better contrast`,
      reasoning: 'Overlay provides contrast without modifying original colors',
      suggestedColors: {
        foreground: issue.foregroundColor,
        background: issue.backgroundColor,
        alternatives: [],
        reasoning: 'Overlay technique for background contrast'
      }
    }
  }

  /**
   * Generate AI-powered remediation options
   */
  private async generateAIPoweredOptions(issue: ContrastIssue): Promise<RemediationOption[]> {
    const options: RemediationOption[] = []

    try {
      const prompt = `Generate CSS color remediation for accessibility issue:
Element: ${issue.elementReference.tagName}
Current colors: foreground=${issue.foregroundColor}, background=${issue.backgroundColor}
Current contrast: ${issue.contrastRatio.toFixed(2)}:1
Required contrast: ${issue.requiredRatio}:1
Element type: ${this.getElementContext(issue.elementReference)}

Generate 2-3 specific CSS suggestions that:
1. Meet WCAG ${issue.wcagLevel} requirements
2. Preserve the design intent as much as possible
3. Are technically feasible

Return only the CSS suggestions, no explanations.`

      const aiResponse = await this.callAIGenerationAPI(prompt)

      if (aiResponse?.text) {
        const suggestions = this.parseAIColorSuggestions(aiResponse.text)
        options.push(...suggestions)
      }
    } catch (error) {
      console.error('Error generating AI-powered options:', error)
    }

    return options
  }

  /**
   * Generate accessible color that meets contrast requirements
   */
  private generateAccessibleColor(currentColor: string, backgroundColor: string, target: 'foreground' | 'background', element?: HTMLElement): string | null {
    try {
      const current = this.parseColor(currentColor)
      const background = this.parseColor(backgroundColor)

      if (!current || !background) return null

      const targetRatio = target === 'foreground' && element ? this.getRequiredRatio(element, 'AA') : 4.5

      // Generate colors that meet the target ratio
      const suggestions = this.generateColorVariations(current, background, targetRatio)

      // Return the color with minimal visual difference
      return suggestions[0] || null
    } catch (error) {
      console.error('Error generating accessible color:', error)
      return null
    }
  }

  /**
   * Generate color variations that meet contrast requirements
   */
  private generateColorVariations(color: RGBColor, background: RGBColor, targetRatio: number): string[] {
    const variations: string[] = []

    // Try darkening the foreground color
    const darkerForeground = {
      r: Math.max(0, color.r - 20),
      g: Math.max(0, color.g - 20),
      b: Math.max(0, color.b - 20)
    }

    if (this.getContrastRatioFromRGB(darkerForeground, background) >= targetRatio) {
      variations.push(this.rgbToHex(darkerForeground))
    }

    // Try lightening the background color
    const lighterBackground = {
      r: Math.min(255, background.r + 20),
      g: Math.min(255, background.g + 20),
      b: Math.min(255, background.b + 20)
    }

    if (this.getContrastRatioFromRGB(color, lighterBackground) >= targetRatio) {
      variations.push(this.rgbToHex(lighterBackground))
    }

    return variations
  }

  /**
   * Convert RGB to hex color
   */
  private rgbToHex(rgb: RGBColor): string {
    const toHex = (n: number) => {
      const hex = Math.round(n).toString(16)
      return hex.length === 1 ? '0' + hex : hex
    }

    return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`
  }

  /**
   * Generate contrasting shadow color
   */
  private generateContrastingShadowColor(color: RGBColor): string {
    // Create a contrasting color by inverting and darkening
    const inverted = {
      r: 255 - color.r,
      g: 255 - color.g,
      b: 255 - color.b
    }

    // Darken it for shadow effect
    const darkened = {
      r: Math.max(0, inverted.r - 100),
      g: Math.max(0, inverted.g - 100),
      b: Math.max(0, inverted.b - 100)
    }

    return this.rgbToHex(darkened)
  }

  /**
   * Get contrast ratio from RGB values
   */
  private getContrastRatioFromRGB(color1: RGBColor, color2: RGBColor): number {
    const lum1 = this.calculateLuminanceFromRGB(color1)
    const lum2 = this.calculateLuminanceFromRGB(color2)

    const lighter = Math.max(lum1, lum2)
    const darker = Math.min(lum1, lum2)

    return (lighter + 0.05) / (darker + 0.05)
  }

  /**
   * Calculate luminance from RGB values
   */
  private calculateLuminanceFromRGB(rgb: RGBColor): number {
    const { r, g, b } = rgb
    const rsRGB = r / 255
    const gsRGB = g / 255
    const bsRGB = b / 255

    // Apply gamma correction for sRGB
    const rLinear = rsRGB <= 0.03928 ? rsRGB / 12.92 : Math.pow((rsRGB + 0.055) / 1.055, 2.4)
    const gLinear = gsRGB <= 0.03928 ? gsRGB / 12.92 : Math.pow((gsRGB + 0.055) / 1.055, 2.4)
    const bLinear = bsRGB <= 0.03928 ? bsRGB / 12.92 : Math.pow((bsRGB + 0.055) / 1.055, 2.4)

    // Calculate luminance using WCAG coefficients
    return 0.2126 * rLinear + 0.7152 * gLinear + 0.0722 * bLinear
  }


  /**
   * Select best remediation option based on confidence and visual impact
   */
  private selectBestRemediationOption(options: RemediationOption[], _issue: ContrastIssue): RemediationOption {
    // Sort by confidence and minimal visual impact
    return options.sort((a, b) => {
      if (a.confidence !== b.confidence) {
        return b.confidence - a.confidence
      }
      // Prefer CSS modifications over overlays
      if (a.type === 'css-modification' && b.type !== 'css-modification') return -1
      if (a.type !== 'css-modification' && b.type === 'css-modification') return 1
      return 0
    })[0]
  }

  /**
   * Get element context for AI prompts
   */
  private getElementContext(element: HTMLElement): string {
    const tagName = element.tagName.toLowerCase()
    const className = element.className || 'no-class'
    const id = element.id || 'no-id'
    return `${tagName} class="${className}" id="${id}"`
  }

  /**
   * Parse AI color suggestions from response text
   */
  private parseAIColorSuggestions(aiText: string): RemediationOption[] {
    const options: RemediationOption[] = []
    const lines = aiText.split('\n').filter(line => line.trim())

    for (const line of lines.slice(0, 3)) { // Max 3 suggestions
      const cssMatch = line.match(/css:\s*([^;]+);?/i)
      if (cssMatch) {
        options.push({
          type: 'css-modification',
          css: cssMatch[1].trim(),
          confidence: 0.8,
          description: `AI-suggested: ${cssMatch[1].trim()}`,
          reasoning: 'Generated by AI based on design context'
        })
      }
    }

    return options
  }

  /**
   * Call AI generation API using existing service pattern
   */
  private async callAIGenerationAPI(prompt: string): Promise<{ text: string } | null> {
    try {
      // Try to use chrome.runtime messaging to access AI service
      const aiRequest = {
        type: 'AI_REQUEST',
        action: 'GENERATE_TEXT',
        prompt: prompt,
        timestamp: Date.now()
      }

      try {
        const response = await chrome.runtime.sendMessage(aiRequest)

        if (response?.success && response?.data?.text) {
          return { text: response.data.text }
        }

        if (response?.error) {
          console.warn('AI service error:', response.error)
        }
      } catch (chromeError) {
        console.warn('Chrome runtime error:', chromeError)
      }

      // Fallback: return a basic suggestion if AI fails
      console.log('Using fallback color suggestion')
      return { text: 'color: #333333;' }
    } catch (error) {
      console.error('AI generation failed:', error)
      return { text: 'color: #333333;' }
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
  getStats(): ContrastProcessingStats {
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
      issuesFound: 0,
      remediationsGenerated: 0,
      remediationsApplied: 0,
      wcagLevels: {
        'A': 0,
        'AA': 0,
        'AAA': 0
      }
    }
    this.processingTimes = []
  }

  /**
   * Validate the contrast analyzer configuration and dependencies
   */
  validate(): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = []
    const warnings: string[] = []

    try {
      // Check if we're in a browser environment
      if (typeof window === 'undefined') {
        errors.push('ColorContrastAnalyzer must be used in a browser environment')
      }

      // Check if DOM is available
      if (typeof document === 'undefined') {
        errors.push('DOM is not available')
      }

      // Validate cache functionality
      try {
        this.cache.get('test-key')
        this.cache.set('test-key', {
          analysis: {
            totalElements: 0,
            issues: [],
            remediations: [],
            overallScore: 100,
            wcagCompliance: {
              levelA: true,
              levelAA: true,
              levelAAA: true,
              score: 100,
              missingCriteria: []
            }
          },
          remediations: [],
          url: 'test-url',
          elementCount: 0
        })
      } catch (cacheError) {
        errors.push(`Cache functionality failed: ${cacheError instanceof Error ? cacheError.message : 'Unknown error'}`)
      }

      // Check for required DOM APIs
      const requiredAPIs = ['querySelectorAll', 'getComputedStyle', 'getBoundingClientRect']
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
export const colorContrastAnalyzer = new ColorContrastAnalyzer()

// Make debug functions available globally for testing
if (typeof window !== 'undefined') {
  (window as any).debugContrastCache = () => {
    console.log('🔧 CONTRAST CACHE DEBUG FUNCTIONS:')
    console.log('  window.colorContrastAnalyzer.getCacheStats() - Show cache statistics')
    console.log('  window.colorContrastAnalyzer.clearCache() - Clear all cached analyses')
    console.log('  window.debugContrastKeys() - Show current cache keys')

    const stats = colorContrastAnalyzer.getCacheStats()
    console.log('📊 Current cache stats:', stats)
  }

  (window as any).debugContrastKeys = () => {
    const stats = colorContrastAnalyzer.getCacheStats()
    console.log('🔑 Current cache keys:', stats.entries)
    console.log('📊 Cache size:', stats.size)
  }

  console.log('🔧 Debug functions loaded:')
  console.log('  window.debugContrastCache() - Show contrast cache debug functions')
}