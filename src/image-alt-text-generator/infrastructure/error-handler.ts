import type { RetryStrategy, ImageProcessingError } from '../types'

/**
 * Enhanced error handler with classification and recovery strategies
 */
export class ErrorHandler {
  private retryAttempts = new Map<string, number>()
  private retryStrategies: RetryStrategy[]

  constructor(retryStrategies: RetryStrategy[]) {
    this.retryStrategies = retryStrategies
  }

  classifyError(error: Error): ImageProcessingError {
    const errorMessage = error.message.toLowerCase()
    const errorName = error.name.toLowerCase()

    let type: ImageProcessingError['type'] = 'RECOVERABLE'
    let category: ImageProcessingError['category'] = 'UNKNOWN'
    let retryable = false
    let recoveryStrategy: ImageProcessingError['recoveryStrategy'] = 'SKIP'

    // Network errors
    if (errorMessage.includes('network') ?? errorMessage.includes('fetch') ?? errorMessage.includes('connection')) {
      category = 'NETWORK'
      type = 'TEMPORARY'
      retryable = true
      recoveryStrategy = 'RETRY'
    }
    // AI service errors
    else if (errorName.includes('quota') ?? errorMessage.includes('rate limit') ?? errorMessage.includes('quota exceeded')) {
      category = 'AI_SERVICE'
      type = 'TEMPORARY'
      retryable = true
      recoveryStrategy = 'DELAY'
    }
    else if (errorMessage.includes('timeout') ?? errorMessage.includes('model') ?? errorMessage.includes('unavailable')) {
      category = 'AI_SERVICE'
      type = 'RECOVERABLE'
      retryable = true
      recoveryStrategy = 'RETRY'
    }
    // Image fetch errors
    else if (errorMessage.includes('image') ?? errorMessage.includes('blob') ?? errorMessage.includes('size')) {
      category = 'IMAGE_FETCH'
      type = 'PERMANENT'
      retryable = false
      recoveryStrategy = 'FALLBACK'
    }
    // Cache errors
    else if (errorMessage.includes('cache') ?? errorMessage.includes('storage')) {
      category = 'CACHE'
      type = 'RECOVERABLE'
      retryable = true
      recoveryStrategy = 'SKIP'
    }

    return {
      type,
      category,
      code: `${category}_${type}`,
      message: error.message,
      retryable,
      recoveryStrategy,
      context: { originalError: error.name, timestamp: Date.now() }
    }
  }

  async handleError(error: Error, requestId: string): Promise<boolean> {
    const processedError = this.classifyError(error)
    const attemptKey = `${requestId}_${processedError.category}`

    // Check retry limits
    const currentAttempts = this.retryAttempts.get(attemptKey) ?? 0
    const strategy = this.retryStrategies.find(s => s.errorType === processedError.category)

    if (!strategy || currentAttempts >= strategy.maxAttempts) {
      console.error(`🚫 Max retries exceeded for ${processedError.category} error:`, processedError.message)
      return false
    }

    // Increment retry count
    this.retryAttempts.set(attemptKey, currentAttempts + 1)

    // Calculate delay based on strategy
    const delay = Math.min(
      strategy.baseDelay * Math.pow(strategy.backoffMultiplier, currentAttempts),
      strategy.maxDelay
    )

    console.log(`⏳ Retrying ${requestId} after ${delay}ms (attempt ${currentAttempts + 1}/${strategy.maxAttempts})`)

    await this.delay(delay)
    return true
  }

  resetRetries(requestId: string): void {
    const keys = Array.from(this.retryAttempts.keys()).filter(key => key.startsWith(requestId))
    keys.forEach(key => this.retryAttempts.delete(key))
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  getRetryStats(): { [key: string]: number } {
    return Object.fromEntries(this.retryAttempts.entries())
  }
}