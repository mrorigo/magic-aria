/**
 * Persistent Cache Client for Magic ARIA extension
 *
 * This class provides a content script interface to the persistent cache system,
 * using Chrome extension message passing to communicate with the background script
 * for persistent storage via chrome.storage.local.
 */

import type { BaseCacheEntry } from './types.js'

// Message passing interfaces for cache operations
interface CacheMessage {
  type: 'CACHE_OPERATION'
  action: 'GET' | 'SET' | 'CLEAR' | 'CLEANUP' | 'STATS'
  data: {
    url: string
    key?: string
    entry?: any
    analyzerType?: string
  }
}

interface CacheResponse {
  success: boolean
  data?: any
  error?: string
}

// Cache statistics interface
interface CacheStats {
  size: number
  maxSize: number
  hitRate?: number
  domains: string[]
}

// Configuration for retry logic
interface RetryConfig {
  maxRetries: number
  baseDelay: number
  maxDelay: number
  backoffMultiplier: number
}

/**
 * Persistent cache client that communicates with background script for storage
 */
export class PersistentCache<T extends BaseCacheEntry> {
  private url: string
  private retryConfig: RetryConfig = {
    maxRetries: 3,
    baseDelay: 100,
    maxDelay: 1000,
    backoffMultiplier: 2
  }

  /**
   * Creates a new persistent cache client for the given URL
   * @param url The page URL to scope cache operations
   */
  constructor(url: string) {
    this.url = url
  }

  /**
   * Retrieves a cache entry by key
   * @param key Cache key to retrieve
   * @returns Promise resolving to cached entry or null if not found/expired
   */
  async get(key: string): Promise<T | null> {
    return this.executeWithRetry(async () => {
      const response = await this.sendMessage({
        type: 'CACHE_OPERATION',
        action: 'GET',
        data: { url: this.url, key }
      })

      if (!response.success) {
        throw new Error(response.error ?? 'Failed to get cache entry')
      }

      return response.data ?? null
    })
  }

  /**
    * Stores a cache entry
    * @param key Cache key to store under
    * @param entry Cache entry data to store
    * @param analyzerType Type of analyzer (form, image, etc.)
    */
   async set(key: string, entry: T, analyzerType?: string): Promise<void> {
     return this.executeWithRetry(async () => {
       const response = await this.sendMessage({
         type: 'CACHE_OPERATION',
         action: 'SET',
         data: { url: this.url, key, entry, analyzerType: analyzerType ?? 'generic' }
       })

       if (!response.success) {
         throw new Error(response.error ?? 'Failed to set cache entry')
       }
     })
   }

  /**
   * Clears all cache entries for the current URL
   */
  async clear(): Promise<void> {
    return this.executeWithRetry(async () => {
      const response = await this.sendMessage({
        type: 'CACHE_OPERATION',
        action: 'CLEAR',
        data: { url: this.url }
      })

      if (!response.success) {
        throw new Error(response.error ?? 'Failed to clear cache')
      }
    })
  }

  /**
   * Removes expired entries for the current URL
   */
  async cleanup(): Promise<void> {
    return this.executeWithRetry(async () => {
      const response = await this.sendMessage({
        type: 'CACHE_OPERATION',
        action: 'CLEANUP',
        data: { url: this.url }
      })

      if (!response.success) {
        throw new Error(response.error ?? 'Failed to cleanup cache')
      }
    })
  }

  /**
   * Gets cache statistics for the current URL
   * @returns Promise resolving to cache statistics
   */
  async getStats(): Promise<CacheStats> {
    return this.executeWithRetry(async () => {
      const response = await this.sendMessage({
        type: 'CACHE_OPERATION',
        action: 'STATS',
        data: { url: this.url }
      })

      if (!response.success) {
        throw new Error(response.error ?? 'Failed to get cache stats')
      }

      return response.data ?? { size: 0, maxSize: 0, domains: [] }
    })
  }

  /**
   * Sends a message to the background script with error handling
   * @param message Message to send
   * @returns Promise resolving to response
   */
  private async sendMessage(message: CacheMessage): Promise<CacheResponse> {
    try {
      if (!chrome.runtime?.sendMessage) {
        throw new Error('Chrome runtime not available')
      }

      const response = await chrome.runtime.sendMessage(message)
      return response
    } catch (error) {
      console.error('Cache message failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  /**
   * Executes an operation with retry logic and exponential backoff
   * @param operation Function to execute
   * @returns Promise resolving to operation result
   */
  private async executeWithRetry<R>(operation: () => Promise<R>): Promise<R> {
    let lastError: Error | null = null

    for (let attempt = 0; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        return await operation()
      } catch (error) {
        lastError = error instanceof Error ? error : new Error('Unknown error')

        // Don't retry on the last attempt
        if (attempt === this.retryConfig.maxRetries) {
          break
        }

        // Check if error is retryable
        if (!this.isRetryableError(lastError)) {
          break
        }

        // Calculate delay with exponential backoff
        const delay = Math.min(
          this.retryConfig.baseDelay * Math.pow(this.retryConfig.backoffMultiplier, attempt),
          this.retryConfig.maxDelay
        )

        console.warn(`Cache operation failed (attempt ${attempt + 1}/${this.retryConfig.maxRetries + 1}), retrying in ${delay}ms:`, lastError.message)

        await this.delay(delay)
      }
    }

    throw lastError ?? new Error('Operation failed after all retries')
  }

  /**
   * Determines if an error should be retried
   * @param error Error to check
   * @returns True if error is retryable
   */
  private isRetryableError(error: Error): boolean {
    const retryableErrors = [
      'Network error',
      'Connection failed',
      'Background script unavailable',
      'Message timeout',
      'chrome.runtime.sendMessage failed'
    ]

    return retryableErrors.some(retryableError =>
      error.message.includes(retryableError)
    )
  }

  /**
   * Utility function for delays
   * @param ms Milliseconds to delay
   * @returns Promise that resolves after delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise<void>(resolve => setTimeout(resolve, ms))
  }
}