// Shared types for the image-alt-text-generator module
// Extracted from the original file for better organization

export interface ImageAnalysisRequest {
  imageElement: HTMLImageElement
  surroundingContext: string
  imageSrc: string
  currentAlt?: string
}

export interface AltTextResult {
  element: HTMLImageElement
  generatedAlt: string
  confidence: number
  processingTime: number
}

export interface ImageBatch {
  id: string
  images: ImageAnalysisRequest[]
  priority: 'high' | 'normal' | 'low'
  created: number
}

export interface EnhancedAltTextGenerationOptions {
  batchSize?: number
  rateLimit?: number
  contextRadius?: number
  maxRetries?: number
  enableImageAwareCaching?: boolean
  enableMultimodalMetrics?: boolean
  enableEnhancedErrorHandling?: boolean
  enableMemoryManagement?: boolean
  maxImageSize?: number
  imageQuality?: string
  memoryCleanupInterval?: number
  cachePersistence?: boolean
  retryStrategies?: RetryStrategy[]
}

export interface ImageAwareCacheEntry {
  altText: string
  confidence: number
  context: string
  imageSrc: string
  imageHash?: string
  contentHash?: string
  processingMode: 'multimodal' | 'text-only'
  imageSize?: number
  processingTime: number
  timestamp: number
  expiresAt: number
  domain: string
}

export interface ImageProcessingError {
  type: 'TEMPORARY' | 'PERMANENT' | 'RECOVERABLE'
  category: 'NETWORK' | 'AI_SERVICE' | 'IMAGE_FETCH' | 'CACHE' | 'VALIDATION' | 'UNKNOWN'
  code: string
  message: string
  retryable: boolean
  recoveryStrategy: 'RETRY' | 'FALLBACK' | 'SKIP' | 'DELAY'
  context?: Record<string, any>
}

export interface MultimodalImageProcessingStats {
  totalProcessed: number
  cacheHits: number
  apiCalls: number
  errors: number
  averageProcessingTime: number
  multimodalAttempts: number
  multimodalSuccesses: number
  textOnlyAttempts: number
  textOnlySuccesses: number
  imageFetchSuccesses: number
  imageFetchFailures: number
  averageImageProcessingTime: number
  averageTextOnlyProcessingTime: number
  cacheHitRate: number
  multimodalSuccessRate: number
}

export interface ImageProcessingMetrics {
  imageSrc: string
  processingMode: 'multimodal' | 'text-only'
  processingTime: number
  cacheUsed: boolean
  confidence: number
  imageSize?: number
  error?: ImageProcessingError
  timestamp: number
}

export interface RetryStrategy {
  errorType: string
  maxAttempts: number
  baseDelay: number
  maxDelay: number
  backoffMultiplier: number
  retryable: boolean
}