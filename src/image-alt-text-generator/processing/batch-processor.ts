import type { ImageAnalysisRequest, ImageBatch, EnhancedAltTextGenerationOptions } from '../types'

/**
 * Batch processing utilities for efficient image processing
 */
export class BatchProcessor {
  private options: EnhancedAltTextGenerationOptions
  private visibleImages = new Set<HTMLImageElement>()
  private rateLimitTimer?: number

  constructor(options: EnhancedAltTextGenerationOptions) {
    this.options = options
  }

  /**
   * Setup IntersectionObserver for prioritizing visible images
   */
  setupIntersectionObserver(): IntersectionObserver {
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
   * Observe an image element for visibility tracking to prioritize processing.
   */
  observeImage(imageElement: HTMLImageElement, observer: IntersectionObserver): void {
    if (observer) {
      observer.observe(imageElement)
    }
  }

  /**
   * Set up observers for all images to track visibility
   */
  setupVisibilityTracking(images: HTMLImageElement[], observer: IntersectionObserver): void {
    images.forEach(img => this.observeImage(img, observer))
  }

  /**
   * Prioritize images based on visibility using IntersectionObserver data
   */
  prioritizeVisibleImages(requests: ImageAnalysisRequest[]): ImageAnalysisRequest[] {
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
   * Create batches from analysis requests
   */
  createBatches(requests: ImageAnalysisRequest[]): ImageBatch[] {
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
   * Determine priority for a batch based on image visibility and position
   */
  determineBatchPriority(requests: ImageAnalysisRequest[]): 'high' | 'normal' | 'low' {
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
   * Process images in batches with rate limiting
   */
  async processBatches(
    batches: ImageBatch[],
    processBatchFn: (batch: ImageBatch) => Promise<any[]>
  ): Promise<any[]> {
    const allResults: any[] = []

    for (const batch of batches) {
      try {
        const batchResults = await processBatchFn(batch)
        allResults.push(...batchResults)

        // Rate limiting between batches
        if (this.options.rateLimit && this.options.rateLimit > 0) {
          await this.delay(this.options.rateLimit)
        }
      } catch (error) {
        console.error('Error processing batch:', error)
        // Continue with next batch even if current batch fails
        continue
      }
    }

    return allResults
  }

  /**
   * Get visible image count
   */
  getVisibleImageCount(): number {
    return this.visibleImages.size
  }

  /**
   * Clear rate limit timer
   */
  clearRateLimitTimer(): void {
    if (this.rateLimitTimer) {
      clearTimeout(this.rateLimitTimer)
      this.rateLimitTimer = undefined
    }
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Disconnect observer and clear visibility tracking
   */
  disconnectObserver(observer: IntersectionObserver): void {
    if (observer) {
      observer.disconnect()
    }
    this.visibleImages.clear()
  }
}