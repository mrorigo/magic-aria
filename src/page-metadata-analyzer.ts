/**
 * Page Metadata Analyzer for Magic ARIA Chrome extension
 * Handles AI-powered page metadata analysis and accessibility suggestions
 */

import type {
  PageTitleIssue,
  LanguageIssue,
  PageMetadataCacheEntry,
  PageMetadataAnalysisOptions,
  PageMetadataProcessingStats
} from './types.js'

// Create a simple cache interface for page metadata analysis
interface PageMetadataCache {
  get(key: string): PageMetadataCacheEntry | null;
  set(key: string, entry: Omit<PageMetadataCacheEntry, 'timestamp' | 'expiresAt'>): void;
  clear(): void;
  cleanup(): void;
}

/**
 * Page metadata cache implementation
 */
class PageMetadataCacheImpl implements PageMetadataCache {
  private cache = new Map<string, PageMetadataCacheEntry>()
  private readonly CACHE_DURATION = 24 * 60 * 60 * 1000 // 24 hours

  get(key: string): PageMetadataCacheEntry | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }

    return entry
  }

  set(key: string, entry: Omit<PageMetadataCacheEntry, 'timestamp' | 'expiresAt'>): void {
    const cacheEntry: PageMetadataCacheEntry = {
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
 * Page metadata analyzer for accessibility compliance
 */
export class PageMetadataAnalyzer {
  private cache: PageMetadataCache = new PageMetadataCacheImpl()
  private stats: PageMetadataProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0,
    titleIssuesFound: 0,
    languageIssuesFound: 0,
    suggestionsGenerated: 0
  }

  private processingTimes: number[] = []

  constructor(_options?: PageMetadataAnalysisOptions) {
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
   * Analyze page title for accessibility issues
   */
  async analyzePageTitle(): Promise<PageTitleIssue[]> {
    const startTime = performance.now()

    try {
      console.log('🔍 PageMetadataAnalyzer: Starting page title analysis...')

      // Generate cache key for page analysis
      const cacheKey = this.generatePageCacheKey()
      const cached = this.cache.get(cacheKey)

      if (cached && cached.titleAnalysis) {
        console.log('🎯 CACHE HIT! Using cached title analysis')
        this.stats.cacheHits++
        return cached.titleAnalysis
      }

      // Analyze current page title
      const titleIssues = await this.analyzeCurrentPageTitle()

      console.log(`✅ PageMetadataAnalyzer: Found ${titleIssues.length} title issues`)

      // Update statistics
      this.stats.titleIssuesFound += titleIssues.length

      const processingTime = performance.now() - startTime
      this.processingTimes.push(processingTime)
      this.updateAverageProcessingTime()
      this.stats.totalProcessed++

      return titleIssues

    } catch (error) {
      console.error('Error during page title analysis:', error)
      this.stats.errors++
      return []
    }
  }

  /**
    * Analyze current page title for accessibility issues
    */
   private async analyzeCurrentPageTitle(): Promise<PageTitleIssue[]> {
     const issues: PageTitleIssue[] = []
     const currentTitle = document.title || ''

     try {
       // Check if title is missing
       if (!currentTitle || currentTitle.trim().length === 0) {
         issues.push({
           type: 'page-title-issue',
           severity: 'high',
           element: 'title',
           description: 'Page is missing a title element',
           suggestion: await this.generateSuggestedTitle(),
           location: 'Document head title element',
           currentTitle: currentTitle,
           confidence: 1.0,
           issueType: 'missing'
         })
         return issues // Don't check other issues if title is missing
       }

       // Check title length
       if (currentTitle.length < 10) {
         issues.push({
           type: 'page-title-issue',
           severity: 'medium',
           element: 'title',
           description: `Page title is too short (${currentTitle.length} characters)`,
           suggestion: `Expand title to be more descriptive. Consider: "${await this.generateSuggestedTitle()}"`,
           location: 'Document head title element',
           currentTitle: currentTitle,
           confidence: 0.9,
           issueType: 'too-short'
         })
       }

       if (currentTitle.length > 70) {
         issues.push({
           type: 'page-title-issue',
           severity: 'low',
           element: 'title',
           description: `Page title is too long (${currentTitle.length} characters)`,
           suggestion: 'Shorten the title while keeping it descriptive (aim for 50-60 characters)',
           location: 'Document head title element',
           currentTitle: currentTitle,
           confidence: 0.8,
           issueType: 'too-long'
         })
       }

       // Check for generic titles with enhanced patterns
       const genericTitleIssues = this.analyzeGenericTitles(currentTitle)
       issues.push(...genericTitleIssues)

       // Check for URL-focused titles
       const urlTitleIssues = this.analyzeURLFocusedTitles(currentTitle)
       issues.push(...urlTitleIssues)

       // Check for repetitive titles
       const repetitiveTitleIssues = this.analyzeRepetitiveTitles(currentTitle)
       issues.push(...repetitiveTitleIssues)

       // Check for inadequate content description
       const mainContent = this.getMainContentText()
       if (mainContent && !this.titleReflectsContent(currentTitle, mainContent)) {
         issues.push({
           type: 'page-title-issue',
           severity: 'medium',
           element: 'title',
           description: 'Page title may not adequately describe the main content',
           suggestion: `Consider updating title to better reflect content. Possible suggestion: "${await this.generateSuggestedTitle()}"`,
           location: 'Document head title element',
           currentTitle: currentTitle,
           confidence: 0.7,
           issueType: 'inadequate'
         })
       }

     } catch (error) {
       console.error('Error analyzing page title:', error)
       this.stats.errors++
     }

     return issues
   }

  /**
   * Get main content text for title relevance analysis
   */
  private getMainContentText(): string {
    // Look for main content areas
    const mainSelectors = [
      'main',
      '[role="main"]',
      '.main',
      '#main',
      'article',
      '.content',
      '#content'
    ]

    for (const selector of mainSelectors) {
      const element = document.querySelector(selector)
      if (element) {
        const text = element.textContent?.trim()
        if (text && text.length > 50) {
          return text.substring(0, 200) // First 200 characters
        }
      }
    }

    // Fallback to body content
    const bodyText = document.body.textContent?.trim()
    return bodyText?.substring(0, 200) || ''
  }

  /**
    * Check if title reflects page content
    */
   private titleReflectsContent(title: string, content: string): boolean {
     const titleLower = title.toLowerCase()
     const contentLower = content.toLowerCase()

     // Simple relevance check - look for common words between title and content
     const titleWords = titleLower.split(/\s+/).filter(word => word.length > 3)
     const contentWords = contentLower.split(/\s+/).filter(word => word.length > 3)

     const commonWords = titleWords.filter(word => contentWords.includes(word))
     const relevanceRatio = commonWords.length / Math.max(titleWords.length, 1)

     return relevanceRatio >= 0.2 // At least 20% word overlap
   }

   /**
    * Analyze generic title patterns
    */
   private analyzeGenericTitles(title: string): PageTitleIssue[] {
     const issues: PageTitleIssue[] = []

     // Enhanced generic patterns
     const genericPatterns = [
       {
         pattern: /^(home|index|main|page|untitled|new page|default|welcome)$/i,
         description: 'Title appears to be a generic page name',
         confidence: 0.9
       },
       {
         pattern: /^(website|site|web page|webpage|homepage|internet site)/i,
         description: 'Title appears to be generic website terminology',
         confidence: 0.8
       },
       {
         pattern: /^(\s*|\.\.\.|\-\-\-|\*\*\*)$/,
         description: 'Title appears to be placeholder text or empty',
         confidence: 0.9
       },
       {
         pattern: /^(.*)\s*\|\s*\1$/, // Same text repeated
         description: 'Title has repetitive content',
         confidence: 0.7
       },
       {
         pattern: /^(no title|untitled document|document|page \d+)$/i,
         description: 'Title appears to be system-generated placeholder',
         confidence: 0.8
       }
     ]

     for (const { pattern, description, confidence } of genericPatterns) {
       if (pattern.test(title)) {
         issues.push({
           type: 'page-title-issue',
           severity: 'medium',
           element: 'title',
           description,
           suggestion: 'Use a more descriptive and specific title that describes the page content and purpose',
           location: 'Document head title element',
           currentTitle: title,
           confidence,
           issueType: 'generic'
         })
         break // Only report one generic issue
       }
     }

     return issues
   }

   /**
    * Analyze URL-focused titles
    */
   private analyzeURLFocusedTitles(title: string): PageTitleIssue[] {
     const issues: PageTitleIssue[] = []

     const url = window.location.hostname.toLowerCase()

     // Check if title is too URL-focused
      const titleLower = title.toLowerCase()
      const urlMentions = titleLower.includes(url) ? 1 : 0
 
      if (urlMentions > 0 && title.length < 50 && (titleLower.includes('http') || titleLower.includes('www'))) {
       issues.push({
         type: 'page-title-issue',
         severity: 'medium',
         element: 'title',
         description: 'Title appears to be too URL-focused rather than content-focused',
         suggestion: 'Focus on describing the page content rather than just the URL',
         location: 'Document head title element',
         currentTitle: title,
         confidence: 0.6,
         issueType: 'inadequate'
       })
     }

     return issues
   }

   /**
    * Analyze repetitive titles
    */
   private analyzeRepetitiveTitles(title: string): PageTitleIssue[] {
     const issues: PageTitleIssue[] = []

     // Check for various repetitive patterns
     const repetitivePatterns = [
       {
         pattern: /^(.+)\s*\|\s*\1/,
         description: 'Title has the same text repeated before and after separator'
       },
       {
         pattern: /^(.+)\s*-\s*\1/,
         description: 'Title has the same text repeated with dash separator'
       },
       {
         pattern: /(.{5,})\1{2,}/,
         description: 'Title contains repeated words or phrases'
       }
     ]

     for (const { pattern, description } of repetitivePatterns) {
       if (pattern.test(title)) {
         issues.push({
           type: 'page-title-issue',
           severity: 'low',
           element: 'title',
           description,
           suggestion: 'Remove repetitive content and focus on unique, descriptive information',
           location: 'Document head title element',
           currentTitle: title,
           confidence: 0.7,
           issueType: 'inadequate'
         })
         break
       }
     }

     return issues
   }

   /**
    * Generate suggested title for missing or inadequate titles
    */
   private async generateSuggestedTitle(): Promise<string> {
     try {
       // Try to generate title from main heading
       const h1 = document.querySelector('h1')
       if (h1?.textContent?.trim()) {
         const headingText = h1.textContent.trim()
         if (headingText.length > 0 && headingText.length < 60) {
           return `${headingText} | ${window.location.hostname}`
         }
       }

       // Try to generate from page content
       const pageContent = this.extractPageContent()
       if (pageContent.length > 0) {
         const suggestedTitle = await this.generateTitleFromContent(pageContent)
         if (suggestedTitle) {
           return suggestedTitle
         }
       }

       // Fallback to URL-based title
       return `${window.location.hostname} - ${window.location.pathname.split('/').pop() || 'Page'}`

     } catch (error) {
       console.error('Error generating suggested title:', error)
       return `${window.location.hostname} - Page`
     }
   }

  /**
   * Detect language attribute issues
   */
  async detectLanguageAttribute(): Promise<LanguageIssue[]> {
    const startTime = performance.now()

    try {
      console.log('🔍 PageMetadataAnalyzer: Starting language attribute analysis...')

      // Generate cache key for page analysis
      const cacheKey = this.generatePageCacheKey()
      const cached = this.cache.get(cacheKey)

      if (cached && cached.languageAnalysis) {
        console.log('🎯 CACHE HIT! Using cached language analysis')
        this.stats.cacheHits++
        return cached.languageAnalysis
      }

      // Analyze language attributes
      const languageIssues = await this.analyzeLanguageAttributes()

      console.log(`✅ PageMetadataAnalyzer: Found ${languageIssues.length} language issues`)

      // Update statistics
      this.stats.languageIssuesFound += languageIssues.length

      const processingTime = performance.now() - startTime
      this.processingTimes.push(processingTime)
      this.updateAverageProcessingTime()
      this.stats.totalProcessed++

      return languageIssues

    } catch (error) {
      console.error('Error during language analysis:', error)
      this.stats.errors++
      return []
    }
  }

  /**
   * Analyze language attributes for accessibility issues
   */
  private async analyzeLanguageAttributes(): Promise<LanguageIssue[]> {
    const issues: LanguageIssue[] = []

    try {
      // Check HTML lang attribute
      const htmlLang = document.documentElement.getAttribute('lang')
      const detectedLanguage = await this.detectPageLanguage()

      // Check for missing lang attribute
      if (!htmlLang) {
        issues.push({
          type: 'language-issue',
          severity: 'high',
          element: 'html',
          description: 'HTML element is missing lang attribute',
          suggestion: 'Add lang attribute to HTML element to specify the primary language',
          location: 'HTML element lang attribute',
          detectedLanguage: detectedLanguage || 'unknown',
          suggestedLanguage: detectedLanguage || 'en',
          confidence: 0.9,
          issueType: 'missing',
          affectedElements: [document.documentElement]
        })
        return issues // Don't check other issues if lang is missing
      }

      // Check for incorrect lang attribute
      if (detectedLanguage && !this.isLanguageMatch(htmlLang, detectedLanguage)) {
        issues.push({
          type: 'language-issue',
          severity: 'medium',
          element: 'html',
          description: `HTML lang attribute (${htmlLang}) may not match page content language (${detectedLanguage})`,
          suggestion: 'Update lang attribute to match the primary language of the page content',
          location: 'HTML element lang attribute',
          detectedLanguage: detectedLanguage,
          suggestedLanguage: detectedLanguage,
          confidence: 0.8,
          issueType: 'incorrect',
          affectedElements: [document.documentElement]
        })
      }

      // Check for inconsistent language declarations
       const inconsistentElements = this.findInconsistentLanguageElements()
       for (const element of inconsistentElements) {
         issues.push({
           type: 'language-issue',
           severity: 'medium',
           element: element.element.tagName.toLowerCase(),
           description: `Element has language declaration (${element.element.getAttribute('lang')}) that differs from page language (${htmlLang})`,
           suggestion: `Update element language to match page language or remove if not needed`,
           location: `Element with lang="${element.element.getAttribute('lang')}"`,
           detectedLanguage: element.detectedLang,
           suggestedLanguage: htmlLang,
           confidence: 0.6,
           issueType: 'inconsistent',
           affectedElements: [element.element]
         })
       }

    } catch (error) {
      console.error('Error analyzing language attributes:', error)
      this.stats.errors++
    }

    return issues
  }

  /**
    * Detect the primary language of page content
    */
   private async detectPageLanguage(): Promise<string | null> {
     try {
       // Enhanced language detection with comprehensive word patterns
       const pageText = document.body.textContent?.toLowerCase() || ''

       if (pageText.length < 50) return null

       // Comprehensive language patterns with common words
       const languagePatterns = {
         'en': [
           'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had',
           'her', 'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his',
           'how', 'its', 'may', 'new', 'now', 'old', 'see', 'two', 'way', 'who',
           'boy', 'did', 'she', 'use', 'why', 'year', 'good', 'make', 'time'
         ],
         'es': [
           'que', 'del', 'para', 'una', 'con', 'por', 'como', 'pero', 'sus',
           'las', 'los', 'más', 'este', 'esta', 'estos', 'estas', 'desde',
           'hasta', 'entre', 'sobre', 'también', 'tambien', 'después', 'despues',
           'donde', 'mientras', 'quién', 'quien', 'cuando', 'donde', 'porque'
         ],
         'fr': [
           'les', 'des', 'une', 'dans', 'sur', 'avec', 'par', 'pour', 'plus',
           'cette', 'comme', 'mais', 'leurs', 'aussi', 'être', 'etre', 'fait',
           'faire', 'comme', 'ainsi', 'alors', 'avant', 'après', 'apres',
           'contre', 'depuis', 'devant', 'durant', 'malgré', 'malgre', 'parmi'
         ],
         'de': [
           'der', 'die', 'und', 'sie', 'das', 'wir', 'ihr', 'mit', 'aus', 'auf',
           'dass', 'werden', 'können', 'können', 'müssen', 'müssen', 'wollen',
           'lassen', 'sollen', 'dürfen', 'dürfen', 'mögen', 'mögen', 'gehen',
           'kommen', 'stehen', 'sitzen', 'liegen', 'tragen', 'halten', 'geben'
         ],
         'pt': [
           'que', 'para', 'com', 'uma', 'são', 'por', 'como', 'mais', 'seus',
           'essa', 'esse', 'deles', 'dela', 'desde', 'pelo', 'pela', 'até',
           'ate', 'entre', 'sobre', 'também', 'tambem', 'depois', 'antes',
           'durante', 'através', 'atraves', 'perante', 'mediante', 'conforme'
         ],
         'it': [
           'che', 'del', 'dei', 'della', 'delle', 'nella', 'nelle', 'loro',
           'loro', 'loro', 'sono', 'come', 'però', 'perche', 'anche', 'anche',
           'molto', 'tutto', 'altro', 'stesso', 'proprio', 'grande', 'piccolo',
           'primo', 'ultimo', 'nuovo', 'vecchio', 'buono', 'cattivo', 'bello'
         ],
         'ru': [
           'что', 'как', 'это', 'для', 'или', 'они', 'они', 'они', 'когда',
           'где', 'ещё', 'ещё', 'ещё', 'чтобы', 'чтобы', 'чтобы', 'который',
           'который', 'который', 'может', 'может', 'может', 'очень', 'очень',
           'очень', 'можно', 'можно', 'можно', 'будет', 'будет', 'будет'
         ],
         'ja': [
           'の', 'を', 'だ', 'が', 'は', 'に', 'で', 'と', 'し', 'か',
           'ある', 'いる', 'する', 'なる', 'から', 'まで', 'より', 'について',
           'として', 'という', 'この', 'その', 'あの', 'どの', 'こんな',
           'そんな', 'あんな', 'どんな', 'ここ', 'そこ', 'あそこ', 'どこ'
         ],
         'zh': [
           '的', '一', '是', '在', '着', '有', '人', '和', '他', '她',
           '它', '这', '那', '个', '上', '下', '中', '里', '大', '小',
           '多', '少', '好', '坏', '对', '错', '前', '后', '左', '右',
           '内', '外', '新', '旧', '快', '慢', '高', '低', '长', '短'
         ]
       }

       let bestMatch = { language: 'en', score: 0 }

       for (const [language, words] of Object.entries(languagePatterns)) {
         let score = 0
         for (const word of words) {
           const regex = new RegExp(`\\b${word}\\b`, 'g')
           const matches = (pageText.match(regex) || []).length
           score += matches
         }

         // Weight by text length for more accurate detection
         const weightedScore = score * (Math.min(pageText.length / 1000, 1.0) + 0.5)

         if (weightedScore > bestMatch.score) {
           bestMatch = { language, score: weightedScore }
         }
       }

       // Only return language if we have sufficient confidence
       return bestMatch.score > 3 ? bestMatch.language : null
     } catch (error) {
       console.error('Error detecting page language:', error)
       return null
     }
   }

  /**
   * Check if HTML lang matches detected language
   */
  private isLanguageMatch(htmlLang: string, detectedLanguage: string): boolean {
    // Exact match
    if (htmlLang.toLowerCase() === detectedLanguage.toLowerCase()) {
      return true
    }

    // Language code prefix match (e.g., "en-US" vs "en")
    if (htmlLang.toLowerCase().startsWith(detectedLanguage.toLowerCase() + '-') ||
        detectedLanguage.toLowerCase().startsWith(htmlLang.toLowerCase() + '-')) {
      return true
    }

    return false
  }


   /**
    * Find elements with inconsistent language declarations and their detected languages
    */
   private findInconsistentLanguageElements(): Array<{ element: Element; detectedLang: string }> {
     const inconsistent: Array<{ element: Element; detectedLang: string }> = []

     // Look for elements with lang attributes different from document
     const elementsWithLang = document.querySelectorAll('[lang]')
     for (const element of elementsWithLang) {
       const elementLang = element.getAttribute('lang') || ''
       const detectedLang = this.detectElementLanguage(element)

       if (this.compareLanguages(elementLang, detectedLang) < 0.5) {
         inconsistent.push({ element, detectedLang })
       }
     }

     return inconsistent
   }

   /**
    * Detect language of specific element content
    */
   private detectElementLanguage(element: Element): string {
     const text = element.textContent?.toLowerCase() || ''
     if (text.length < 20) return 'unknown'

     // Use same detection logic but on element content
     const languagePatterns = {
       'en': ['the', 'and', 'for', 'are', 'but', 'not', 'you', 'all'],
       'es': ['que', 'del', 'para', 'una', 'con', 'por', 'como', 'pero'],
       'fr': ['les', 'des', 'une', 'dans', 'sur', 'avec', 'par', 'pour']
     }

     let bestMatch = 'en'
     let maxScore = 0

     for (const [lang, words] of Object.entries(languagePatterns)) {
       let score = 0
       for (const word of words) {
         const regex = new RegExp(`\\b${word}\\b`, 'g')
         const matches = (text.match(regex) || []).length
         score += matches
       }

       if (score > maxScore) {
         maxScore = score
         bestMatch = lang
       }
     }

     return bestMatch
   }

   /**
    * Compare language similarity
    */
   private compareLanguages(lang1: string, lang2: string): number {
     if (lang1 === lang2) return 1.0
     if (lang1.split('-')[0] === lang2.split('-')[0]) return 0.8 // Same base language
     return 0.0
   }

  /**
    * Generate title suggestions based on content
    */
   async generateTitleSuggestions(content: string): Promise<string[]> {
     const suggestions: string[] = []

     try {
       if (content.length < 20) {
         return suggestions
       }

       // Add suggestions based on page structure
       suggestions.push(...this.generateStructuralTitleSuggestions())

       // Extract key phrases from content
       const keyPhrases = this.extractKeyPhrases(content)
       for (const phrase of keyPhrases.slice(0, 3)) {
         if (phrase.length >= 10 && phrase.length <= 60) {
           suggestions.push(phrase)
         }
       }

       // Add AI-powered suggestions if content is substantial
       if (content.length > 100) {
         const aiSuggestions = await this.generateAISuggestions(content)
         suggestions.push(...aiSuggestions)
       }

       // Generate contextual suggestions
       const contextualSuggestions = await this.generateContextualTitleSuggestions(content)
       suggestions.push(...contextualSuggestions.slice(0, 3))

       // Add fallback suggestions
       suggestions.push(...this.generateFallbackSuggestions())

       // Ensure suggestions are unique and properly formatted
       const uniqueSuggestions = [...new Set(suggestions)]
         .filter(title => title.length >= 10 && title.length <= 70)
         .map(title => this.formatTitle(title))

       // Update statistics
       this.stats.suggestionsGenerated += uniqueSuggestions.length

       return uniqueSuggestions.slice(0, 5)

     } catch (error) {
       console.error('Error generating title suggestions:', error)
       this.stats.errors++
       return suggestions
     }
   }

  /**
   * Extract key phrases from content for title suggestions
   */
  private extractKeyPhrases(content: string): string[] {
    const phrases: string[] = []

    // Split into sentences
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 20)

    for (const sentence of sentences.slice(0, 3)) {
      const trimmed = sentence.trim()

      // Extract meaningful phrases (between 15-60 characters)
      if (trimmed.length >= 15 && trimmed.length <= 60) {
        // Clean up the phrase
        const cleanPhrase = trimmed
          .replace(/^\s*[-–—]\s*/, '') // Remove leading dashes
          .replace(/\s+/g, ' ') // Normalize spaces
          .trim()

        if (cleanPhrase.length >= 10) {
          phrases.push(cleanPhrase)
        }
      }

      // Also try to extract shorter meaningful phrases
      const words = trimmed.split(/\s+/)
      for (let i = 0; i < words.length - 2; i++) {
        const shortPhrase = words.slice(i, i + 4).join(' ')
        if (shortPhrase.length >= 15 && shortPhrase.length <= 50) {
          phrases.push(shortPhrase)
        }
      }
    }

    return phrases
  }

  /**
   * Generate contextual title suggestions
   */
  private async generateContextualTitleSuggestions(_content: string): Promise<string[]> {
    const suggestions: string[] = []

    try {
      // Look for headings that might make good titles
      const headings = document.querySelectorAll('h1, h2')
      for (const heading of Array.from(headings).slice(0, 3)) {
        const headingText = heading.textContent?.trim()
        if (headingText && headingText.length >= 10 && headingText.length <= 60) {
          suggestions.push(headingText)
        }
      }

      // Generate suggestions based on URL structure
      const urlSuggestions = this.generateTitleFromURL()
      suggestions.push(...urlSuggestions)

      // Generate suggestions based on page structure
      const structureSuggestions = this.generateTitleFromStructure()
      suggestions.push(...structureSuggestions)

    } catch (error) {
      console.error('Error generating contextual suggestions:', error)
    }

    return suggestions
  }

  /**
   * Generate title suggestions from URL
   */
  private generateTitleFromURL(): string[] {
    const suggestions: string[] = []

    try {
      const url = window.location.pathname
      const urlParts = url.split('/').filter(part => part.length > 0)

      // Use last meaningful part of URL
      if (urlParts.length > 0) {
        const lastPart = urlParts[urlParts.length - 1]
        if (lastPart.length > 3 && lastPart.length < 30) {
          const formatted = lastPart
            .replace(/[-_]/g, ' ')
            .split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ')
          suggestions.push(formatted)
        }
      }

      // Use second-to-last part if last part is generic
      if (urlParts.length > 1) {
        const secondLast = urlParts[urlParts.length - 2]
        if (secondLast.length > 3 && !['page', 'index', 'home'].includes(secondLast.toLowerCase())) {
          const formatted = secondLast
            .replace(/[-_]/g, ' ')
            .split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ')
          suggestions.push(formatted)
        }
      }
    } catch (error) {
      console.error('Error generating title from URL:', error)
    }

    return suggestions
  }

  /**
    * Generate title suggestions from page structure
    */
   private generateTitleFromStructure(): string[] {
     const suggestions: string[] = []

     try {
       // Look for main headings
       const h1 = document.querySelector('h1')
       if (h1) {
         const h1Text = h1.textContent?.trim()
         if (h1Text && h1Text.length >= 10 && h1Text.length <= 60) {
           suggestions.push(h1Text)
         }
       }

       // Look for page purpose indicators
       const purposeElements = document.querySelectorAll('[role="main"], main, .hero, .banner')
       for (const element of Array.from(purposeElements).slice(0, 2)) {
         const text = element.textContent?.trim()
         if (text && text.length >= 15 && text.length <= 50) {
           // Extract first meaningful sentence
           const firstSentence = text.split(/[.!?]/)[0].trim()
           if (firstSentence.length >= 10) {
             suggestions.push(firstSentence)
           }
         }
       }
     } catch (error) {
       console.error('Error generating title from structure:', error)
     }

     return suggestions
   }

   /**
    * Extract meaningful content from the page for analysis
    */
   private extractPageContent(): string {
     // Extract meaningful content from the page
     const contentSelectors = [
       'main',
       '[role="main"]',
       'article',
       '.content',
       '#content'
     ]

     for (const selector of contentSelectors) {
       const element = document.querySelector(selector)
       if (element) {
         const text = element.textContent?.trim()
         if (text && text.length > 50 && text.length < 500) {
           return text
         }
       }
     }

     // Fallback to body content
     const bodyText = document.body.textContent?.trim()
     if (bodyText) {
       // Extract first meaningful paragraph or heading
       const lines = bodyText.split('\n').filter(line => line.trim().length > 20)
       return lines.slice(0, 3).join(' ').substring(0, 300)
     }

     return ''
   }

   /**
    * Generate title from content using AI
    */
   private async generateTitleFromContent(content: string): Promise<string | null> {
     try {
       // Import AI service for enhanced title generation
       const { aiService } = await import('./ai-service.js')

       if (!aiService) {
         console.warn('AI service not available for title generation')
         return null
       }

       const prompt = `Generate a concise, descriptive page title (under 60 characters) based on this content:

${content.substring(0, 500)}

Guidelines:
- Be descriptive but concise
- Include site name if apparent
- Focus on main topic or purpose
- Use title case

Title:`

       const aiResponse = await aiService.generateText(prompt)

       if (aiResponse) {
         const title = aiResponse.trim().split('\n')[0].substring(0, 60)
         return title || null
       }

       return null
     } catch (error) {
       console.error('Error generating title from content:', error)
       return null
     }
   }

  /**
    * Format title with proper capitalization
    */
   private formatTitle(title: string): string {
     return title
       .split(' ')
       .map(word => {
         // Capitalize first letter, lowercase the rest
         if (word.length === 0) return word
         return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
       })
       .join(' ')
       .trim()
   }

   /**
    * Generate structural title suggestions
    */
   private generateStructuralTitleSuggestions(): string[] {
     const suggestions: string[] = []

     // From H1
     const h1 = document.querySelector('h1')
     if (h1?.textContent?.trim()) {
       const h1Text = h1.textContent.trim()
       if (h1Text.length < 50) {
         suggestions.push(`${h1Text} | ${window.location.hostname}`)
       }
     }

     // From site name in various locations
     const siteNamePatterns = [
       '.site-name',
       '.site-title',
       '.brand',
       '.logo',
       '[role="banner"]'
     ]

     for (const pattern of siteNamePatterns) {
       const element = document.querySelector(pattern)
       if (element?.textContent?.trim()) {
         const siteName = element.textContent.trim()
         if (siteName.length > 0 && siteName.length < 30) {
           suggestions.push(`${siteName} - Page`)
           break
         }
       }
     }

     return suggestions
   }

   /**
    * Generate AI-powered title suggestions
    */
   private async generateAISuggestions(content: string): Promise<string[]> {
     const suggestions: string[] = []

     try {
       // Import AI service for enhanced title generation
       const { aiService } = await import('./ai-service.js')

       if (!aiService) {
         console.warn('AI service not available for title suggestions')
         return suggestions
       }

       const prompt = `Generate 2 concise, descriptive page titles (under 60 characters each) based on this content:

${content.substring(0, 300)}

Focus on the main topic or purpose. Return only the titles, one per line.`

       const aiResponse = await aiService.generateText(prompt)

       if (aiResponse) {
         const aiTitles = aiResponse.split('\n')
           .filter(title => title.trim().length > 0 && title.trim().length < 60)
           .slice(0, 2)

         suggestions.push(...aiTitles)
       }
     } catch (error) {
       console.error('Error generating AI title suggestions:', error)
     }

     return suggestions
   }

   /**
    * Generate fallback title suggestions
    */
   private generateFallbackSuggestions(): string[] {
     return [
       `${window.location.hostname} - ${window.location.pathname.replace('/', ' ').trim() || 'Home'}`,
       `Page - ${window.location.hostname}`,
       `${document.title || 'Content'} - ${window.location.hostname}`
     ]
   }

  /**
   * Generate page-level cache key
   */
  private generatePageCacheKey(): string {
    const url = window.location.href
    const timestamp = Math.floor(Date.now() / (1000 * 60 * 60)) // Hour-based cache
    return `metadata_${url}_${timestamp}`.substring(0, 150)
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
  getStats(): PageMetadataProcessingStats {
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
      titleIssuesFound: 0,
      languageIssuesFound: 0,
      suggestionsGenerated: 0
    }
    this.processingTimes = []
  }

  /**
   * Validate the page metadata analyzer configuration and dependencies
   */
  validate(): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = []
    const warnings: string[] = []

    try {
      // Check if we're in a browser environment
      if (typeof window === 'undefined') {
        errors.push('PageMetadataAnalyzer must be used in a browser environment')
      }

      // Check if DOM is available
      if (typeof document === 'undefined') {
        errors.push('DOM is not available')
      }

      // Validate cache functionality
      try {
        this.cache.get('test-key')
        this.cache.set('test-key', {
          titleAnalysis: [],
          languageAnalysis: [],
          url: 'test-url',
          contentSample: 'test content'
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
export const pageMetadataAnalyzer = new PageMetadataAnalyzer()

// Make debug functions available globally for testing
if (typeof window !== 'undefined') {
  (window as any).debugMetadataCache = () => {
    console.log('🔧 METADATA CACHE DEBUG FUNCTIONS:')
    console.log('  window.pageMetadataAnalyzer.getCacheStats() - Show cache statistics')
    console.log('  window.pageMetadataAnalyzer.clearCache() - Clear all cached analyses')
    console.log('  window.debugMetadataKeys() - Show current cache keys')

    const stats = pageMetadataAnalyzer.getCacheStats()
    console.log('📊 Current cache stats:', stats)
  }

  (window as any).debugMetadataKeys = () => {
    const stats = pageMetadataAnalyzer.getCacheStats()
    console.log('🔑 Current cache keys:', stats.entries)
    console.log('📊 Cache size:', stats.size)
  }

  console.log('🔧 Debug functions loaded:')
  console.log('  window.debugMetadataCache() - Show metadata cache debug functions')
}