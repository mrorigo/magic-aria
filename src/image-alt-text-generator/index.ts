// Main entry point for the refactored image-alt-text-generator modules
// This file maintains backward compatibility while using the new modular structure

// Export main types for external use
export type {
  ImageAnalysisRequest,
  AltTextResult,
  ImageBatch,
  EnhancedAltTextGenerationOptions,
  ImageAwareCacheEntry,
  ImageProcessingError,
  MultimodalImageProcessingStats,
  ImageProcessingMetrics,
  RetryStrategy
} from './types'

// Export infrastructure modules (for advanced usage)
export * from './infrastructure'

// Export cache module (for advanced usage)
export * from './cache'

// Export processing modules (for advanced usage)
export * from './processing'

// Export AI module (for advanced usage)
export * from './ai'

// Export main generator class
export { ImageAltTextGenerator } from './core'

// Export singleton instance for global use (backward compatibility)
import { ImageAltTextGenerator } from './core'
export const imageAltTextGenerator = new ImageAltTextGenerator()

// Export for testing and debugging (backward compatibility)
if (typeof window !== 'undefined') {
  (window as any).testMultimodalAltTextGenerator = {
    processImage: async (imageSrc: string) => {
      console.log('🧪 Testing multimodal alt text generation for:', imageSrc)

      // Create a mock image element
      const img = document.createElement('img')
      img.src = imageSrc

      // Create mock request
      const request = {
        imageElement: img,
        surroundingContext: 'Test context for multimodal generation',
        imageSrc,
        currentAlt: ''
      }

      // Test image availability (simulate fetch attempt)
      const hasImage = false
      console.log('🧪 Image availability:', hasImage)

      // Test cache key generation
      const cacheKey = imageAltTextGenerator['imageFetcher']['generateEnhancedCacheKey'](imageSrc, 'test context', hasImage)
      console.log('🧪 Cache key:', cacheKey)

      // Try to process the image
      try {
        const result = await imageAltTextGenerator['processSingleImage'](request)
        console.log('🧪 Processing result:', result)
        return result
      } catch (error) {
        console.error('🧪 Processing failed:', error)
        return null
      }
    },
    clearCache: () => imageAltTextGenerator.clearCache(),
    getStats: () => imageAltTextGenerator.getStats()
  }
}