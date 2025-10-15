import type {
  ImageAnalysisRequest,
  AltTextResult,
  EnhancedAltTextGenerationOptions,
  MultimodalImageProcessingStats,
  ImageProcessingMetrics
} from '../types'

// Import all extracted modules
import { MemoryManager, ErrorHandler, Logger, MetricsCollector } from '../infrastructure'
import { ImageAwareCacheAdapter } from '../cache'
import { ContextExtractor, BatchProcessor, ImageFetcher } from '../processing'

// Default enhanced configuration for alt text generation
const DEFAULT_ENHANCED_OPTIONS: EnhancedAltTextGenerationOptions = {
  batchSize: 5,
  rateLimit: 1000, // 1 second between batches
  contextRadius: 100, // characters of context around image
  maxRetries: 3,
  enableImageAwareCaching: true,
  enableMultimodalMetrics: true,
  enableEnhancedErrorHandling: true,
  enableMemoryManagement: true,
  maxImageSize: 10 * 1024 * 1024, // 10MB
  imageQuality: 'medium',
  memoryCleanupInterval: 30000, // 30 seconds
  cachePersistence: true,
  retryStrategies: [
    {
      errorType: 'NETWORK',
      maxAttempts: 3,
      baseDelay: 1000,
      maxDelay: 10000,
      backoffMultiplier: 2,
      retryable: true
    },
    {
      errorType: 'AI_SERVICE',
      maxAttempts: 2,
      baseDelay: 2000,
      maxDelay: 8000,
      backoffMultiplier: 2,
      retryable: true
    }
  ]
}

/**
 * Main enhanced image alt text generator class with Phase 3 features (refactored)
 */
export class ImageAltTextGenerator {
  private enhancedOptions: EnhancedAltTextGenerationOptions
  private cache: ImageAwareCacheAdapter
  private memoryManager: MemoryManager
  private errorHandler: ErrorHandler
  private metricsCollector: MetricsCollector
  private processingQueue: any[] = []
  private rateLimitTimer?: number
  private observer?: IntersectionObserver
  private logger: Logger

  // Extracted service modules
  private contextExtractor: ContextExtractor
  private batchProcessor: BatchProcessor
  private imageFetcher: ImageFetcher

  constructor(options: Partial<EnhancedAltTextGenerationOptions> = {}) {
    this.enhancedOptions = { ...DEFAULT_ENHANCED_OPTIONS, ...options }

    // Initialize infrastructure modules
    this.memoryManager = new MemoryManager(this.enhancedOptions)
    this.errorHandler = new ErrorHandler(this.enhancedOptions.retryStrategies ??  [])
    this.metricsCollector = new MetricsCollector()
    this.logger = new Logger(this.enhancedOptions.enableEnhancedErrorHandling ??  false)

    // Initialize cache
    this.cache = new ImageAwareCacheAdapter(this.enhancedOptions)

    // Initialize service modules
    this.contextExtractor = new ContextExtractor(this.enhancedOptions)
    this.batchProcessor = new BatchProcessor(this.enhancedOptions)
    this.imageFetcher = new ImageFetcher(this.memoryManager)

    // Initialize observer for visibility tracking
    this.observer = this.batchProcessor.setupIntersectionObserver()

    console.log('🚀 Enhanced ImageAltTextGenerator initialized with Phase 3 features:', this.enhancedOptions)
  }

  /**
   * Observe an image element for visibility tracking to prioritize processing.
   */
  public observeImage(imageElement: HTMLImageElement): void {
    if (this.observer) {
      this.batchProcessor.observeImage(imageElement, this.observer)
    }
  }

  /**
   * Process a single image for alt text generation using clean approach.
   */
  async processSingleImagePublic(request: ImageAnalysisRequest): Promise<AltTextResult | null> {
    const startTime = performance.now()

    try {
      console.log('🚀 Processing single image:', request.imageSrc)

      // Generate alt text using clean approach (handles all fallback logic internally)
      const generatedAlt = await this.imageFetcher.requestAltTextGeneration(request.imageSrc, request.surroundingContext)

      if (!generatedAlt) {
        throw new Error('No alt text generated')
      }

      // Calculate confidence based on generation method used
      // For now, use a simple heuristic - can be enhanced with actual AI confidence scores
      const confidence = 0.8 // Base confidence for generated alt text
      const processingTime = performance.now() - startTime

      console.log('✅ Alt text generated successfully:', generatedAlt)

      // Apply alt text to DOM
      this.imageFetcher.applyAltTextToElement(request.imageElement, generatedAlt)

      return {
        element: request.imageElement,
        generatedAlt,
        confidence,
        processingTime
      }

    } catch (error) {
      console.error('Failed to process image:', error)
      this.logger.error('Single image processing failed', error)

      // Record error metrics
      this.metricsCollector.recordProcessing({
        imageSrc: request.imageSrc,
        processingMode: 'text-only',
        processingTime: performance.now() - startTime,
        cacheUsed: false,
        confidence: 0,
        error: this.errorHandler.classifyError(error instanceof Error ? error : new Error(String(error))),
        timestamp: Date.now()
      })

      return null
    }
  }

  /**
   * Process all images on the current page that are missing alt text using intelligent batch processing.
   */
  async processPageImages(): Promise<AltTextResult[]> {
    const startTime = performance.now()
    console.log('🚀 Starting AI alt text generation for page...')

    try {
      // Find images without alt text
      const imagesWithoutAlt = this.contextExtractor.findImagesWithoutAlt()

      if (imagesWithoutAlt.length === 0) {
        console.log('✋ No images found that need alt text - all images already have alt attributes')
        return []
      }

      // Set up observers for all images to track visibility
      if (this.observer) {
        this.batchProcessor.setupVisibilityTracking(imagesWithoutAlt, this.observer)
      }

      console.log(`🔍 Found ${imagesWithoutAlt.length} images missing alt text`)

      // Show some examples of images being processed
      const exampleImages = imagesWithoutAlt.slice(0, 3).map(img => img.src ??  '[no src]').join(', ')
      console.log(`📷 Example images: ${exampleImages}${imagesWithoutAlt.length > 3 ? '...' : ''}`)

      // Convert to analysis requests with context
      console.log('📝 Extracting context for images...')
      const analysisRequests = await this.contextExtractor.createAnalysisRequests(imagesWithoutAlt)
      console.log(`✅ Context extracted for ${analysisRequests.length} images`)

      // Sort requests to prioritize visible images
      const sortedRequests = this.batchProcessor.prioritizeVisibleImages(analysisRequests)
      const visibleCount = this.batchProcessor.getVisibleImageCount()
      console.log(`📊 Prioritized ${visibleCount} visible images out of ${sortedRequests.length} total`)

      // Process in batches
      console.log('⚡ Processing images in optimized batches...')
      const results = await this.processBatchesWithModules(sortedRequests)

      // Update statistics
      this.updateStats(results)

      const totalTime = performance.now() - startTime
      const successRate = results.length > 0 ? (results.length / imagesWithoutAlt.length * 100).toFixed(1) : '0'

      console.log(`🎉 Alt text generation completed in ${totalTime.toFixed(2)}ms:`)
      console.log(`   📊 Processed: ${results.length}/${imagesWithoutAlt.length} images (${successRate}% success rate)`)
      const metrics = this.metricsCollector.getMetrics()
      console.log(`   📈 Stats: ${metrics.cacheHits} cache hits, ${metrics.apiCalls} API calls, ${metrics.errors} errors`)
      console.log(`   ⏱️  Average processing time: ${metrics.averageProcessingTime.toFixed(2)}ms per image`)
      console.log(`   🖼️  Multimodal: ${metrics.multimodalSuccesses}/${metrics.multimodalAttempts} (${(metrics.multimodalSuccessRate * 100).toFixed(1)}% success rate)`)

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
   * Process images in batches using extracted modules
   */
  private async processBatchesWithModules(requests: ImageAnalysisRequest[]): Promise<AltTextResult[]> {
    const batches = this.batchProcessor.createBatches(requests)
    const allResults: AltTextResult[] = []

    await this.batchProcessor.processBatches(batches, async (batch) => {
      const batchResults: AltTextResult[] = []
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
            batchResults.push(result)
            successCount++
            console.log(`   ✅ Success: "${result.generatedAlt.substring(0, 50)}${result.generatedAlt.length > 50 ? '...' : ''}" (${result.confidence.toFixed(2)} confidence)`)
          } else {
            errorCount++
            console.log(`   ⚠️  Skipped image (no result generated)`)
          }
        } catch (error) {
          errorCount++
          console.error(`   ❌ Error processing image ${i + 1}:`, error)
          this.logger.error(`Image processing error in batch ${batch.id}`, error)

          // Enhanced error handling with recovery
          if (this.enhancedOptions.enableEnhancedErrorHandling) {
            const canRetry = await this.errorHandler.handleError(error instanceof Error ? error : new Error(String(error)), `${batch.id}_${i}`)
            if (!canRetry) {
              console.error(`   🚫 Max retries exceeded for image ${i + 1}. Stopping batch processing.`)
              break // Stop processing this batch if retries exhausted
            }
          }
        }
      }

      const processingTime = performance.now() - startTime
      console.log(`📊 Batch ${batch.id} completed in ${processingTime.toFixed(2)}ms: ${successCount} success, ${errorCount} errors`)

      return batchResults
    })

    return allResults
  }

  /**
   * Process a single image using extracted modules (simplified version)
   */
  private async processSingleImage(request: ImageAnalysisRequest): Promise<AltTextResult | null> {
    const startTime = performance.now()

    try {
      console.log('🚀 Processing single image in batch:', request.imageSrc)

      // Use the same clean approach as the public method
      const generatedAlt = await this.imageFetcher.requestAltTextGeneration(request.imageSrc, request.surroundingContext)

      if (!generatedAlt) {
        throw new Error('No alt text generated')
      }

      // Calculate confidence based on generation method used
      const confidence = 0.8 // Base confidence for generated alt text
      const processingTime = performance.now() - startTime

      console.log('✅ Alt text generated successfully in batch:', generatedAlt)

      // Apply alt text to DOM
      this.imageFetcher.applyAltTextToElement(request.imageElement, generatedAlt)

      return {
        element: request.imageElement,
        generatedAlt,
        confidence,
        processingTime
      }

    } catch (error) {
      console.error('Failed to process image in batch:', error)
      this.logger.error('Single image processing failed in batch', error)

      // Record error metrics
      this.metricsCollector.recordProcessing({
        imageSrc: request.imageSrc,
        processingMode: 'text-only',
        processingTime: performance.now() - startTime,
        cacheUsed: false,
        confidence: 0,
        error: this.errorHandler.classifyError(error instanceof Error ? error : new Error(String(error))),
        timestamp: Date.now()
      })

      return null
    }
  }

  /**
   * Update processing statistics with enhanced metrics
   */
  private updateStats(results: AltTextResult[]): void {
    // Update aggregated metrics for all results
    results.forEach(result => {
      this.metricsCollector.recordProcessing({
        imageSrc: result.element.src ??  'unknown',
        processingMode: 'text-only', // Will be enhanced with actual mode detection
        processingTime: result.processingTime,
        cacheUsed: false,
        confidence: result.confidence,
        timestamp: Date.now()
      })
    })
  }

  // Public API methods for backward compatibility

  getStats(): MultimodalImageProcessingStats {
    return this.metricsCollector.getMetrics()
  }

  getDetailedMetrics(): ImageProcessingMetrics[] {
    return this.metricsCollector.getDetailedMetrics()
  }

  exportMetrics(): string {
    return this.metricsCollector.exportMetrics()
  }

  resetMetrics(): void {
    this.metricsCollector.reset()
    this.errorHandler = new ErrorHandler(this.enhancedOptions.retryStrategies ??  [])
  }

  getMemoryUsage(): { cacheSize: number; imageHashCacheSize: number; blobCount: number } {
    return this.cache.getMemoryUsage()
  }

  getErrorStats(): { [key: string]: number } {
    return this.errorHandler.getRetryStats()
  }

  getSystemStatus(): {
    metrics: MultimodalImageProcessingStats;
    memory: { cacheSize: number; imageHashCacheSize: number; blobCount: number };
    errors: { [key: string]: number };
    logs: string[];
  } {
    return {
      metrics: this.metricsCollector.getMetrics(),
      memory: this.cache.getMemoryUsage(),
      errors: this.errorHandler.getRetryStats(),
      logs: this.logger.getLogBuffer()
    }
  }

  clearCache(): void {
    this.cache.clear()
    console.log('Alt text cache cleared')
  }

  cleanupCache(): void {
    this.cache.cleanup()
    console.log('Cache cleanup completed')
  }

  public disconnectObserver(): void {
    if (this.observer) {
      this.batchProcessor.disconnectObserver(this.observer)
    }
  }

  destroy(): void {
    if (this.rateLimitTimer) {
      clearTimeout(this.rateLimitTimer)
      this.rateLimitTimer = undefined
    }

    this.disconnectObserver()
    this.processingQueue.length = 0
    this.cache.cleanup()
    this.memoryManager.destroy()

    // Export final metrics before cleanup
    if (this.enhancedOptions.enableMultimodalMetrics) {
      console.log('📊 Final metrics before cleanup:', this.metricsCollector.getMetrics())
    }

    console.log('🚀 Enhanced ImageAltTextGenerator destroyed with Phase 3 features')
  }
}