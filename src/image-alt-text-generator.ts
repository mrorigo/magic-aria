/**
 * Image Alt Text Generator for Magic ARIA Chrome extension
 * Handles AI-powered alt text generation for images missing alt attributes
 */

import type {
  ImageAnalysisRequest,
  AltTextResult,
  ImageBatch,
  AltTextGenerationOptions,
  AltTextCacheEntry,
  AltTextCache,
  ImageProcessingStats
} from './types.js'

// AccessibilityPrompts will be injected at build time

// Default configuration for alt text generation
const DEFAULT_OPTIONS: AltTextGenerationOptions = {
  batchSize: 5,
  rateLimit: 1000, // 1 second between batches
  contextRadius: 100, // characters of context around image
  maxRetries: 3
}

/**
 * Simple in-memory cache for alt text entries
 */
class SimpleAltTextCache implements AltTextCache {
  private cache = new Map<string, AltTextCacheEntry>()
  private readonly CACHE_DURATION = 24 * 60 * 60 * 1000 // 24 hours

  get(imageSrc: string, context: string): AltTextCacheEntry | null {
    const key = this.generateKey(imageSrc, context)
    const entry = this.cache.get(key)

    if (!entry) return null

    // Check if entry has expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }

    return entry
  }

  set(imageSrc: string, context: string, entry: Omit<AltTextCacheEntry, 'timestamp' | 'expiresAt'>): void {
    const key = this.generateKey(imageSrc, context)
    const fullEntry: AltTextCacheEntry = {
      ...entry,
      timestamp: Date.now(),
      expiresAt: Date.now() + this.CACHE_DURATION
    }

    this.cache.set(key, fullEntry)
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

  private generateKey(imageSrc: string, context: string): string {
    // Create a hash-like key from image src and context
    const combined = imageSrc + '|' + context
    let hash = 0
    for (let i = 0; i < combined.length; i++) {
      const char = combined.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36)
  }
}

/**
 * Main image alt text generator class
 */
export class ImageAltTextGenerator {
  private options: AltTextGenerationOptions
  private cache: AltTextCache
  private processingQueue: ImageBatch[] = []
  private stats: ImageProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0
  }
  private rateLimitTimer?: number
  private observer?: IntersectionObserver
  private visibleImages = new Set<HTMLImageElement>()

  constructor(options: Partial<AltTextGenerationOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options }
    this.cache = new SimpleAltTextCache()
    this.observer = this.setupIntersectionObserver()

    console.log('ImageAltTextGenerator initialized with options:', this.options)
  }

  /**
   * Setup IntersectionObserver for prioritizing visible images
   */
  private setupIntersectionObserver(): IntersectionObserver {
    const options = {
      root: null,
      rootMargin: '50px',
      threshold: 0.1
    }

    return new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const img = entry.target as HTMLImageElement
        if (entry.isIntersecting) {
          this.visibleImages.add(img)
        } else {
          this.visibleImages.delete(img)
        }
      })
    }, options)
  }

  /**
   * Observe an image element for visibility
   */
  public observeImage(imageElement: HTMLImageElement): void {
    if (this.observer) {
      this.observer.observe(imageElement)
    }
  }

  /**
   * Process all images on the current page that are missing alt text
   */
  async processPageImages(): Promise<AltTextResult[]> {
    const startTime = performance.now()
    console.log('🚀 Starting AI alt text generation for page...')

    try {
      // Find images without alt text
      const imagesWithoutAlt = this.findImagesWithoutAlt()

      if (imagesWithoutAlt.length === 0) {
        console.log('✋ No images found that need alt text - all images already have alt attributes')
        return []
      }

      // Set up observers for all images to track visibility
      imagesWithoutAlt.forEach(img => this.observeImage(img))

      console.log(`🔍 Found ${imagesWithoutAlt.length} images missing alt text`)

      // Show some examples of images being processed
      const exampleImages = imagesWithoutAlt.slice(0, 3).map(img => img.src || '[no src]').join(', ')
      console.log(`📷 Example images: ${exampleImages}${imagesWithoutAlt.length > 3 ? '...' : ''}`)

      // Convert to analysis requests with context
      console.log('📝 Extracting context for images...')
      const analysisRequests = await this.createAnalysisRequests(imagesWithoutAlt)
      console.log(`✅ Context extracted for ${analysisRequests.length} images`)

      // Sort requests to prioritize visible images
      const sortedRequests = this.prioritizeVisibleImages(analysisRequests)
      const visibleCount = sortedRequests.filter(req => this.visibleImages.has(req.imageElement)).length
      console.log(`📊 Prioritized ${visibleCount} visible images out of ${sortedRequests.length} total`)

      // Process in batches
      console.log('⚡ Processing images in optimized batches...')
      const results = await this.processBatches(sortedRequests)

      // Update statistics
      this.updateStats(results)

      const totalTime = performance.now() - startTime
      const successRate = results.length > 0 ? (results.length / imagesWithoutAlt.length * 100).toFixed(1) : '0'

      console.log(`🎉 Alt text generation completed in ${totalTime.toFixed(2)}ms:`)
      console.log(`   📊 Processed: ${results.length}/${imagesWithoutAlt.length} images (${successRate}% success rate)`)
      console.log(`   📈 Stats: ${this.stats.cacheHits} cache hits, ${this.stats.apiCalls} API calls, ${this.stats.errors} errors`)
      console.log(`   ⏱️  Average processing time: ${this.stats.averageProcessingTime.toFixed(2)}ms per image`)

      return results

    } catch (error) {
      const totalTime = performance.now() - startTime
      console.error(`💥 Alt text generation failed after ${totalTime.toFixed(2)}ms:`, error)

      // Handle specific error types
      if (error instanceof Error) {
        if (error.name === 'QuotaExceededError' || error.message.includes('quota')) {
          console.error('🚫 CRITICAL: AI service quota exceeded. Further generation requests will fail.')
        } else if (error.message.includes('network')) {
          console.error('🌐 Network error - check internet connection and try again.')
        }
      }

      throw error
    }
  }

  /**
   * Find images without alt text on the current page
   */
  private findImagesWithoutAlt(): HTMLImageElement[] {
    const images = Array.from(document.querySelectorAll('img'))
    return images.filter(img => {
      return !img.hasAttribute('alt') || img.getAttribute('alt') === ''
    })
  }

  /**
   * Create analysis requests with surrounding context for each image
   */
  private async createAnalysisRequests(images: HTMLImageElement[]): Promise<ImageAnalysisRequest[]> {
    const requests: ImageAnalysisRequest[] = []

    for (const img of images) {
      const context = await this.extractSurroundingContext(img)
      const imageSrc = img.src || img.getAttribute('data-src') || ''

      requests.push({
        imageElement: img,
        surroundingContext: context,
        imageSrc,
        currentAlt: img.getAttribute('alt') || undefined
      })
    }

    return requests
  }

  /**
   * Extract surrounding text context for better AI prompts
   */
  private async extractSurroundingContext(imageElement: HTMLImageElement): Promise<string> {
    const radius = this.options.contextRadius || 100

    // Get the image's position in the document
    const treeWalker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null
    )

    let context = ''
    const texts: string[] = []

    // Collect nearby text nodes
    while (treeWalker.nextNode()) {
      const textNode = treeWalker.currentNode
      const range = document.createRange()

      try {
        range.selectNodeContents(textNode)
        const textRect = range.getBoundingClientRect()
        const imageRect = imageElement.getBoundingClientRect()

        // Check if text is near the image (within 200px vertically)
        const verticalDistance = Math.abs(textRect.top - imageRect.top)
        if (verticalDistance < 200) {
          const text = textNode.textContent?.trim()
          if (text && text.length > 3) { // Filter very short text
            texts.push(text)
          }
        }
      } catch (error) {
        // Skip problematic text nodes
        continue
      }
    }

    // Combine nearby texts into context
    context = texts.slice(0, 5).join(' ') // Limit to first 5 relevant texts

    // Also check for nearby headings and landmarks
    const nearbyElements = this.getNearbySemanticElements(imageElement)
    if (nearbyElements.length > 0) {
      context += ' Near: ' + nearbyElements.join(', ')
    }

    return context.substring(0, radius * 2) // Limit total context length
  }

  /**
   * Get nearby semantic elements like headings, landmarks, etc.
   */
  private getNearbySemanticElements(imageElement: HTMLImageElement): string[] {
    const nearby: string[] = []

    // Check for nearby headings
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    for (const heading of headings) {
      const headingRect = heading.getBoundingClientRect()
      const imageRect = imageElement.getBoundingClientRect()

      if (Math.abs(headingRect.top - imageRect.top) < 300) {
        const headingText = heading.textContent?.trim()
        if (headingText && headingText.length > 0) {
          nearby.push(`${heading.tagName.toLowerCase()}: ${headingText}`)
        }
      }
    }

    // Check for landmarks
    const landmarks = document.querySelectorAll('[role="banner"], [role="navigation"], [role="main"], [role="contentinfo"]')
    for (const landmark of landmarks) {
      const landmarkRect = landmark.getBoundingClientRect()
      const imageRect = imageElement.getBoundingClientRect()

      if (Math.abs(landmarkRect.top - imageRect.top) < 400) {
        const role = landmark.getAttribute('role') || landmark.tagName.toLowerCase()
        nearby.push(`landmark: ${role}`)
      }
    }

    return nearby.slice(0, 3) // Limit to 3 nearby elements
  }

  /**
   * Process images in batches with rate limiting
   */
  private async processBatches(requests: ImageAnalysisRequest[]): Promise<AltTextResult[]> {
    const batches = this.createBatches(requests)
    const allResults: AltTextResult[] = []

    for (const batch of batches) {
      try {
        const batchResults = await this.processBatch(batch)
        allResults.push(...batchResults)

        // Rate limiting between batches
        if (this.options.rateLimit && this.options.rateLimit > 0) {
          await this.delay(this.options.rateLimit)
        }
      } catch (error) {
        console.error('Error processing batch:', error)
        this.stats.errors++

        // Continue with next batch even if current batch fails
        continue
      }
    }

    return allResults
  }

  /**
   * Create batches from analysis requests
   */
  private createBatches(requests: ImageAnalysisRequest[]): ImageBatch[] {
    const batchSize = this.options.batchSize || 5
    const batches: ImageBatch[] = []

    for (let i = 0; i < requests.length; i += batchSize) {
      const batchRequests = requests.slice(i, i + batchSize)
      batches.push({
        id: `batch_${Date.now()}_${i}`,
        images: batchRequests,
        priority: this.determineBatchPriority(batchRequests),
        created: Date.now()
      })
    }

    return batches
  }

  /**
   * Prioritize images based on visibility using IntersectionObserver data
   */
  private prioritizeVisibleImages(requests: ImageAnalysisRequest[]): ImageAnalysisRequest[] {
    return requests.sort((a, b) => {
      const aVisible = this.visibleImages.has(a.imageElement)
      const bVisible = this.visibleImages.has(b.imageElement)

      // Prioritize visible images first
      if (aVisible && !bVisible) return -1
      if (!aVisible && bVisible) return 1

      // Then prioritize images above the fold
      const aRect = a.imageElement.getBoundingClientRect()
      const bRect = b.imageElement.getBoundingClientRect()
      const aAboveFold = aRect.top < window.innerHeight
      const bAboveFold = bRect.top < window.innerHeight

      if (aAboveFold && !bAboveFold) return -1
      if (!aAboveFold && bAboveFold) return 1

      // Finally sort by vertical position
      return aRect.top - bRect.top
    })
  }

  /**
   * Determine priority for a batch based on image visibility and position
   */
  private determineBatchPriority(requests: ImageAnalysisRequest[]): 'high' | 'normal' | 'low' {
    // Check if any images in the batch are visible in viewport
    const visibleImages = requests.filter(req => this.visibleImages.has(req.imageElement))

    if (visibleImages.length > 0) return 'high'

    // Check if images are above the fold (likely to be seen first)
    const aboveFoldImages = requests.filter(req => {
      return req.imageElement.getBoundingClientRect().top < window.innerHeight
    })

    if (aboveFoldImages.length > 0) return 'normal'

    return 'low'
  }

  /**
   * Process a single batch of images
   */
  private async processBatch(batch: ImageBatch): Promise<AltTextResult[]> {
    const results: AltTextResult[] = []
    const startTime = performance.now()

    console.log(`🔄 Processing batch ${batch.id} with ${batch.images.length} images (priority: ${batch.priority})`)

    let successCount = 0
    let errorCount = 0

    for (let i = 0; i < batch.images.length; i++) {
      const request = batch.images[i]
      try {
        console.log(`   📷 [${i + 1}/${batch.images.length}] Processing: ${request.imageSrc.substring(0, 60)}${request.imageSrc.length > 60 ? '...' : ''}`)

        const result = await this.processSingleImage(request)
        if (result) {
          results.push(result)
          successCount++
          console.log(`   ✅ Success: "${result.generatedAlt.substring(0, 50)}${result.generatedAlt.length > 50 ? '...' : ''}" (${result.confidence.toFixed(2)} confidence)`)
        } else {
          errorCount++
          console.log(`   ⚠️  Skipped image (no result generated)`)
        }
      } catch (error) {
        errorCount++
        console.error(`   ❌ Error processing image ${i + 1}:`, error)
        this.stats.errors++

        // Handle specific error types
        if (error instanceof Error) {
          if (error.name === 'QuotaExceededError' || error.message.includes('quota')) {
            console.error(`   🚫 Quota exceeded for batch ${batch.id}. Stopping batch processing.`)
            break // Stop processing this batch if quota exceeded
          }
        }
      }
    }

    const processingTime = performance.now() - startTime
    console.log(`📊 Batch ${batch.id} completed in ${processingTime.toFixed(2)}ms: ${successCount} success, ${errorCount} errors`)

    return results
  }

  /**
   * Process a single image for alt text generation
   */
  private async processSingleImage(request: ImageAnalysisRequest): Promise<AltTextResult | null> {
    const startTime = performance.now()

    try {
      // Check cache first
      const cached = this.cache.get(request.imageSrc, request.surroundingContext)
      if (cached) {
        console.log('Using cached alt text for image:', request.imageSrc)
        this.stats.cacheHits++

        const result: AltTextResult = {
          element: request.imageElement,
          generatedAlt: cached.altText,
          confidence: cached.confidence,
          processingTime: performance.now() - startTime
        }

        // Apply the cached alt text to the DOM
        this.applyAltTextToElement(request.imageElement, cached.altText)
        return result
      }
      
      // Generate alt text using AI
      const generatedAlt = await this.generateAltTextWithAI(request)

      if (!generatedAlt) {
        throw new Error('No alt text generated')
      }

      this.stats.apiCalls++

      // Create result
      const confidence = this.calculateConfidence(generatedAlt, request.surroundingContext)
      const processingTime = performance.now() - startTime

      const result: AltTextResult = {
        element: request.imageElement,
        generatedAlt,
        confidence,
        processingTime
      }

      // Cache the result
      this.cache.set(request.imageSrc, request.surroundingContext, {
        altText: generatedAlt,
        confidence,
        context: request.surroundingContext,
        imageSrc: request.imageSrc,
        domain: window.location.hostname
      })

      // Apply alt text to DOM
      this.applyAltTextToElement(request.imageElement, generatedAlt)

      return result

    } catch (error) {
      console.error('Failed to process image:', error)
      this.stats.errors++
      return null
    }
  }

  /**
   * Generate alt text using AI service with specialized prompts
   */
  private async generateAltTextWithAI(request: ImageAnalysisRequest): Promise<string> {
    const startTime = performance.now()

    try {
      // For this implementation, we'll use the surrounding context as a proxy for the image description
      // In a full implementation, you would extract actual image content or use image analysis APIs
      const imageDescription = this.createImageDescription(request)

      // Create alt text prompt directly (inlined to avoid imports)
      const promptText = `You are an expert at writing concise, meaningful alt text for images.
Describe this image in a way that's helpful for screen reader users.
Focus on the main subject and any text content.
Keep descriptions under 125 characters.
Response should be only the alt text, no quotes or explanations.

Image: ${imageDescription}

Generate appropriate alt text:`

      // Log prompt details
      const promptSize = this.getTextSize(promptText)
      console.log('🤖 AI Alt Text Generation:')
      console.log(`   📝 Prompt: "${promptText.substring(0, 100)}${promptText.length > 100 ? '...' : ''}"`)
      console.log(`   📏 Prompt size: ${promptSize.characters} chars, ~${promptSize.tokens} tokens`)
      console.log(`   🖼️  Image context: ${imageDescription.substring(0, 80)}${imageDescription.length > 80 ? '...' : ''}`)

      // Import aiService dynamically to avoid circular dependencies
      const { aiService } = await import('./ai-service.js')

      // Generate text with comprehensive error handling
      const generatedText = await aiService.generateText(promptText)

      // Log response details
      const responseSize = this.getTextSize(generatedText)
      console.log(`   ✅ Response: "${generatedText.substring(0, 100)}${generatedText.length > 100 ? '...' : ''}"`)
      console.log(`   📏 Response size: ${responseSize.characters} chars, ~${responseSize.tokens} tokens`)

      // Extract the alt text from the response (take first line, limit length)
      let altText = generatedText.trim().split('\n')[0]

      // Ensure alt text is under 125 characters as per requirements
      if (altText.length > 125) {
        const originalLength = altText.length
        altText = altText.substring(0, 122) + '...'
        console.log(`   ✂️  Truncated alt text from ${originalLength} to ${altText.length} characters`)
      }

      const processingTime = performance.now() - startTime
      console.log(`   ⏱️  Generation completed in ${processingTime.toFixed(2)}ms`)

      return altText

    } catch (error) {
      const processingTime = performance.now() - startTime

      // Comprehensive error logging and handling
      console.error('❌ AI Alt Text Generation Failed:')
      console.error(`   🖼️  Image: ${request.imageSrc}`)
      console.error(`   ⏱️  Failed after ${processingTime.toFixed(2)}ms`)
      console.error(`   💥 Error:`, error)

      // Handle specific error types
      if (error instanceof Error) {
        if (error.name === 'QuotaExceededError' || error.message.includes('quota')) {
          console.error('   🚫 Quota exceeded - rate limit or usage limit reached')
        } else if (error.message.includes('network') || error.message.includes('fetch')) {
          console.error('   🌐 Network error - check internet connection')
        } else if (error.message.includes('timeout')) {
          console.error('   ⏰ Request timeout - model may be overloaded')
        } else if (error.message.includes('model') || error.message.includes('unavailable')) {
          console.error('   🤖 Model unavailable - check if Prompt API is supported')
        }
      }

      throw error
    }
  }

  /**
   * Calculate text size in characters and estimated tokens
   */
  private getTextSize(text: string): { characters: number; tokens: number } {
    const characters = text.length
    // Rough token estimation (1 token ≈ 4 characters for most languages)
    const tokens = Math.ceil(characters / 4)
    return { characters, tokens }
  }

  /**
   * Create a description of the image based on available information
   */
  private createImageDescription(request: ImageAnalysisRequest): string {
    let description = ''

    // Use filename as a hint if available
    if (request.imageSrc) {
      const filename = request.imageSrc.split('/').pop() || ''
      const cleanFilename = filename.split('?')[0] // Remove query parameters
      if (cleanFilename && !cleanFilename.includes('.') === false) {
        const nameWithoutExt = cleanFilename.substring(0, cleanFilename.lastIndexOf('.'))
        description += `Filename: ${nameWithoutExt}. `
      }
    }

    // Add surrounding context
    if (request.surroundingContext) {
      description += `Context: ${request.surroundingContext}`
    }

    // Add image attributes as hints
    const img = request.imageElement
    if (img.title) {
      description += ` Title: ${img.title}.`
    }

    if (img.className) {
      description += ` Classes: ${img.className}.`
    }

    return description || 'Image with no additional context available'
  }

  /**
   * Calculate confidence score for generated alt text
   */
  private calculateConfidence(altText: string, context: string): number {
    let confidence = 0.5 // Base confidence

    // Higher confidence for longer, more descriptive alt text
    if (altText.length > 20) confidence += 0.2
    if (altText.length > 50) confidence += 0.1

    // Higher confidence if alt text relates to context
    if (context && altText.toLowerCase().includes(context.toLowerCase().substring(0, 20))) {
      confidence += 0.2
    }

    // Higher confidence for specific image types that are easier to describe
    const imgSrc = context.toLowerCase()
    if (imgSrc.includes('logo') || imgSrc.includes('icon')) {
      confidence += 0.1
    }

    return Math.min(confidence, 1.0)
  }

  /**
   * Apply generated alt text to DOM element
   */
  private applyAltTextToElement(element: HTMLImageElement, altText: string): void {
    try {
      element.setAttribute('alt', altText)
      console.log('Applied alt text to image:', altText)
    } catch (error) {
      console.error('Failed to apply alt text to element:', error)
    }
  }

  /**
   * Update processing statistics
   */
  private updateStats(results: AltTextResult[]): void {
    this.stats.totalProcessed += results.length

    const totalTime = results.reduce((sum, result) => sum + result.processingTime, 0)
    this.stats.averageProcessingTime = totalTime / results.length
  }

  /**
   * Get current processing statistics
   */
  getStats(): ImageProcessingStats {
    return { ...this.stats }
  }

  /**
   * Clear the alt text cache
   */
  clearCache(): void {
    this.cache.clear()
    console.log('Alt text cache cleared')
  }

  /**
   * Clean up expired cache entries
   */
  cleanupCache(): void {
    this.cache.cleanup()
    console.log('Cache cleanup completed')
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Disconnect the intersection observer
   */
  public disconnectObserver(): void {
    if (this.observer) {
      this.observer.disconnect()
    }
    this.visibleImages.clear()
  }

  /**
   * Destroy the generator and clean up resources
   */
  destroy(): void {
    if (this.rateLimitTimer) {
      clearTimeout(this.rateLimitTimer)
      this.rateLimitTimer = undefined
    }

    this.disconnectObserver()
    this.processingQueue.length = 0
    this.clearCache()

    console.log('ImageAltTextGenerator destroyed')
  }
}

// Export singleton instance for global use
export const imageAltTextGenerator = new ImageAltTextGenerator()