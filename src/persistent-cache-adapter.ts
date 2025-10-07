/**
 * Persistent Cache Adapter for Magic ARIA extension
 *
 * This adapter provides a bridge between the synchronous Cache interface and
 * the asynchronous PersistentCache, with intelligent fallback mechanisms.
 * It maintains backward compatibility while enabling persistent storage.
 */

import type { BaseCacheEntry, CacheOptions, KeyGenerator } from './types.js'
import { Cache } from './cache.js'
import { PersistentCache } from './persistent-cache-client.js'

/**
 * Configuration options for the cache adapter
 */
interface PersistentCacheAdapterOptions extends CacheOptions {
  /** Enable fallback to in-memory cache on persistent cache failures */
  enableFallback?: boolean
  /** Primary URL for persistent cache operations */
  url?: string
  /** Analyzer type for cache key generation */
  analyzerType?: string
  /** Operation timeout in milliseconds */
  operationTimeout?: number
}

/**
 * Enhanced cache statistics including both persistent and fallback cache info
 */

/**
 * Cache adapter that bridges synchronous and asynchronous cache interfaces
 * with intelligent fallback and hybrid storage capabilities
 */
export class PersistentCacheAdapter<T extends BaseCacheEntry> {
  private persistentCache: PersistentCache<T>
  private fallbackCache: Cache<T>
  private options: Required<PersistentCacheAdapterOptions>
  private url: string
  private fallbackEnabled: boolean
  private operationPromises = new Map<string, Promise<any>>()
  private cleanupTimer?: number

  constructor(
    keyGenerator?: KeyGenerator,
    options?: PersistentCacheAdapterOptions
  ) {
    this.options = {
      duration: options?.duration ?? 24 * 60 * 60 * 1000, // 24 hours
      maxSize: options?.maxSize ?? 1000,
      autoCleanup: options?.autoCleanup ?? true,
      cleanupInterval: options?.cleanupInterval ?? 5 * 60 * 1000, // 5 minutes
      enableFallback: options?.enableFallback ?? true,
      url: options?.url ?? (typeof window !== 'undefined' ? window.location.href : ''),
      analyzerType: options?.analyzerType ?? 'generic',
      operationTimeout: options?.operationTimeout ?? 5000
    }

    this.url = this.options.url
    this.fallbackEnabled = this.options.enableFallback

    // Initialize persistent cache
    this.persistentCache = new PersistentCache<T>(this.url)

    // Initialize fallback in-memory cache with same key generator
    this.fallbackCache = new Cache<T>(keyGenerator, {
      duration: this.options.duration,
      maxSize: this.options.maxSize,
      autoCleanup: this.options.autoCleanup,
      cleanupInterval: this.options.cleanupInterval
    })

    if (this.options.autoCleanup) {
      this.startAutoCleanup()
    }
  }

  /**
   * Get entry by string key with intelligent fallback strategy
   */
  async get(key: string): Promise<T | null> {
    const cacheKey = `get_${key}`

    // Prevent duplicate concurrent operations for the same key
    if (this.operationPromises.has(cacheKey)) {
      return this.operationPromises.get(cacheKey)!
    }

    const operation = this.performGetOperation(key)
    this.operationPromises.set(cacheKey, operation)

    try {
      const result = await operation
      return result
    } finally {
      this.operationPromises.delete(cacheKey)
    }
  }

  /**
   * Synchronous get method that returns a promise (maintains compatibility)
   * This provides a migration path where existing sync calls will work but return promises
   */
  getSync(key: string): T | null {
    // For backward compatibility, we'll use the fallback cache synchronously
    // and trigger an async operation to populate persistent cache if needed
    const fallbackResult = this.fallbackCache.get(key)

    if (fallbackResult) {
      // Trigger async persistent cache population in background
      this.populatePersistentCache(key, fallbackResult).catch(error => {
        console.warn('Failed to populate persistent cache:', error)
      })
      return fallbackResult
    }

    // If not in fallback cache, try persistent cache asynchronously
    this.get(key).then(result => {
      if (result && this.fallbackEnabled) {
        // Populate fallback cache with persistent result
        this.fallbackCache.set(key, result as Omit<T, keyof BaseCacheEntry>)
      }
    }).catch(error => {
      console.warn('Persistent cache get failed:', error)
    })

    return null
  }

  /**
   * Set entry by string key with dual storage strategy
   */
  async set(key: string, entry: Omit<T, keyof BaseCacheEntry>): Promise<void> {
    const cacheKey = `set_${key}`

    // Prevent duplicate concurrent operations for the same key
    if (this.operationPromises.has(cacheKey)) {
      return this.operationPromises.get(cacheKey)!
    }

    const operation = this.performSetOperation(key, entry)
    this.operationPromises.set(cacheKey, operation)

    try {
      await operation
    } finally {
      this.operationPromises.delete(cacheKey)
    }
  }

  /**
   * Synchronous set method for backward compatibility
   */
  setSync(key: string, entry: Omit<T, keyof BaseCacheEntry>): void {
    // Always set in fallback cache immediately for synchronous access
    if (this.fallbackEnabled) {
      this.fallbackCache.set(key, entry)
    }

    // Set in persistent cache asynchronously
    this.set(key, entry).catch(error => {
      console.warn('Failed to set in persistent cache:', error)
    })
  }

  /**
   * Get entry using key generator function (for complex keys)
   */
  async getByParams(params: any): Promise<T | null> {
    if (!this.fallbackCache['keyGenerator']) {
      throw new Error('Key generator not provided for getByParams')
    }

    const key = this.fallbackCache['keyGenerator'](params)
    return this.get(key)
  }

  /**
   * Synchronous getByParams for backward compatibility
   */
  getByParamsSync(params: any): T | null {
    if (!this.fallbackCache['keyGenerator']) {
      throw new Error('Key generator not provided for getByParams')
    }

    const key = this.fallbackCache['keyGenerator'](params)
    return this.getSync(key)
  }

  /**
   * Set entry using key generator function (for complex keys)
   */
  async setByParams(params: any, entry: Omit<T, keyof BaseCacheEntry>): Promise<void> {
    if (!this.fallbackCache['keyGenerator']) {
      throw new Error('Key generator not provided for setByParams')
    }

    const key = this.fallbackCache['keyGenerator'](params)
    return this.set(key, entry)
  }

  /**
   * Synchronous setByParams for backward compatibility
   */
  setByParamsSync(params: any, entry: Omit<T, keyof BaseCacheEntry>): void {
    if (!this.fallbackCache['keyGenerator']) {
      throw new Error('Key generator not provided for setByParams')
    }

    const key = this.fallbackCache['keyGenerator'](params)
    this.setSync(key, entry)
  }

  /**
   * Clear all cache entries from both caches
   */
  async clear(): Promise<void> {
    const promises = []

    // Clear persistent cache
    try {
      promises.push(this.persistentCache.clear())
    } catch (error) {
      console.warn('Failed to clear persistent cache:', error)
    }

    // Clear fallback cache
    if (this.fallbackEnabled) {
      this.fallbackCache.clear()
    }

    await Promise.all(promises)
  }

  /**
   * Synchronous clear for backward compatibility
   */
  clearSync(): void {
    // Clear fallback cache immediately
    if (this.fallbackEnabled) {
      this.fallbackCache.clear()
    }

    // Clear persistent cache asynchronously
    this.clear().catch(error => {
      console.warn('Failed to clear persistent cache:', error)
    })
  }

  /**
   * Remove expired entries from both caches
   */
  async cleanup(): Promise<void> {
    const promises = []

    // Cleanup persistent cache
    try {
      promises.push(this.persistentCache.cleanup())
    } catch (error) {
      console.warn('Failed to cleanup persistent cache:', error)
    }

    // Cleanup fallback cache
    if (this.fallbackEnabled) {
      this.fallbackCache.cleanup()
    }

    await Promise.all(promises)
  }

  /**
   * Synchronous cleanup for backward compatibility
   */
  cleanupSync(): void {
    // Cleanup fallback cache immediately
    if (this.fallbackEnabled) {
      this.fallbackCache.cleanup()
    }

    // Cleanup persistent cache asynchronously
    this.cleanup().catch(error => {
      console.warn('Failed to cleanup persistent cache:', error)
    })
  }

  /**
   * Get cache statistics from both caches
   */
  async getStats(): Promise<{
    size: number
    maxSize: number
    hitRate?: number
    domains: string[]
    persistentSize: number
    fallbackSize: number
  }> {
    try {
      const persistentStats = await this.persistentCache.getStats()
      const fallbackStats = this.fallbackEnabled ? this.fallbackCache.getStats() : { size: 0, maxSize: 0, domains: [] }

      return {
        size: persistentStats.size + fallbackStats.size,
        maxSize: Math.max(persistentStats.maxSize, fallbackStats.maxSize),
        domains: Array.from(new Set([...persistentStats.domains, ...fallbackStats.domains])),
        persistentSize: persistentStats.size,
        fallbackSize: fallbackStats.size
      }
    } catch (error) {
      console.warn('Failed to get persistent cache stats:', error)

      if (this.fallbackEnabled) {
        const fallbackStats = this.fallbackCache.getStats()
        return {
          ...fallbackStats,
          persistentSize: 0,
          fallbackSize: fallbackStats.size
        }
      }

      return {
        size: 0,
        maxSize: this.options.maxSize,
        domains: [],
        persistentSize: 0,
        fallbackSize: 0
      }
    }
  }

  /**
   * Synchronous getStats for backward compatibility
   */
  getStatsSync(): {
    size: number
    maxSize: number
    hitRate?: number
    domains: string[]
  } {
    const fallbackStats = this.fallbackEnabled ? this.fallbackCache.getStats() : { size: 0, maxSize: 0, domains: [] }

    // Trigger async stats collection in background
    this.getStats().then(stats => {
      // Update fallback cache size if persistent cache has data
      if (stats.persistentSize > 0 && this.fallbackEnabled && fallbackStats.size === 0) {
        // Could trigger cache warming here if needed
      }
    }).catch(error => {
      console.warn('Failed to get persistent cache stats:', error)
    })

    return fallbackStats
  }

  /**
   * Check if cache has entry by key (async)
   */
  async has(key: string): Promise<boolean> {
    try {
      const persistentResult = await this.persistentCache.get(key)
      if (persistentResult !== null) {
        return true
      }

      return this.fallbackEnabled ? this.fallbackCache.has(key) : false
    } catch (error) {
      console.warn('Persistent cache has check failed:', error)
      return this.fallbackEnabled ? this.fallbackCache.has(key) : false
    }
  }

  /**
   * Synchronous has check for backward compatibility
   */
  hasSync(key: string): boolean {
    // Check fallback cache immediately
    if (this.fallbackEnabled && this.fallbackCache.has(key)) {
      return true
    }

    // Check persistent cache asynchronously
    this.has(key).then(exists => {
      if (exists && this.fallbackEnabled) {
        // Could warm the fallback cache here
      }
    }).catch(error => {
      console.warn('Persistent cache has check failed:', error)
    })

    return false
  }

  /**
   * Delete specific entry by key (async)
   */
  async delete(key: string): Promise<boolean> {
    let deleted = false

    // Clear from fallback cache immediately
    if (this.fallbackEnabled) {
      deleted = this.fallbackCache.delete(key)
    }

    // Note: PersistentCache doesn't have a delete method, entries will expire naturally
    // We could implement soft deletion by setting a tombstone entry if needed

    return deleted
  }

  /**
   * Synchronous delete for backward compatibility
   */
  deleteSync(key: string): boolean {
    return this.fallbackCache.delete(key)
  }

  /**
   * Get all cache keys (for debugging)
   */
  async getKeys(): Promise<string[]> {
    const fallbackKeys = this.fallbackEnabled ? this.fallbackCache.getKeys() : []

    // Note: PersistentCache doesn't expose keys directly
    // This is a limitation we could address in future versions

    return fallbackKeys
  }

  /**
   * Synchronous getKeys for backward compatibility
   */
  getKeysSync(): string[] {
    return this.fallbackEnabled ? this.fallbackCache.getKeys() : []
  }

  /**
   * Destroy cache and cleanup resources
   */
  async destroy(): Promise<void> {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = undefined
    }

    // Clear both caches
    await this.clear()

    if (this.fallbackEnabled) {
      this.fallbackCache.destroy()
    }

    // Clear any pending operations
    this.operationPromises.clear()
  }

  /**
   * Synchronous destroy for backward compatibility
   */
  destroySync(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = undefined
    }

    if (this.fallbackEnabled) {
      this.fallbackCache.destroy()
    }

    // Clear any pending operations
    this.operationPromises.clear()
  }

  // ===== PRIVATE METHODS =====

  /**
   * Perform the actual get operation with fallback strategy
   */
  private async performGetOperation(key: string): Promise<T | null> {
    try {
      // Try persistent cache first
      const persistentResult = await Promise.race([
        this.persistentCache.get(key),
        this.createTimeoutPromise(this.options.operationTimeout)
      ])

      if (persistentResult !== null) {
        // Populate fallback cache if enabled
        if (this.fallbackEnabled) {
          this.fallbackCache.set(key, persistentResult as Omit<T, keyof BaseCacheEntry>)
        }
        return persistentResult
      }
    } catch (error) {
      console.warn('Persistent cache get failed:', error)
    }

    // Fall back to in-memory cache
    if (this.fallbackEnabled) {
      const fallbackResult = this.fallbackCache.get(key)
      if (fallbackResult !== null) {
        // Try to populate persistent cache in background for future use
        this.populatePersistentCache(key, fallbackResult).catch(error => {
          console.warn('Failed to populate persistent cache:', error)
        })
        return fallbackResult
      }
    }

    return null
  }

  /**
   * Perform the actual set operation with dual storage
   */
  private async performSetOperation(key: string, entry: Omit<T, keyof BaseCacheEntry>): Promise<void> {
    const fullEntry: T = {
      ...entry,
      timestamp: Date.now(),
      expiresAt: this.options.duration === 0 ? Date.now() - 1 : Date.now() + this.options.duration,
      domain: typeof window !== 'undefined' ? window.location.hostname : 'unknown'
    } as T

    // Set in fallback cache immediately
    if (this.fallbackEnabled) {
      this.fallbackCache.set(key, entry)
    }

    try {
      // Set in persistent cache with timeout and analyzer type
      await Promise.race([
        this.persistentCache.set(key, fullEntry, this.options.analyzerType),
        this.createTimeoutPromise(this.options.operationTimeout)
      ])
    } catch (error) {
      console.warn('Persistent cache set failed:', error)
      // Don't throw - fallback cache already has the data
    }
  }

  /**
   * Populate persistent cache with fallback cache data
   */
  private async populatePersistentCache(key: string, entry: T): Promise<void> {
    try {
      await Promise.race([
        this.persistentCache.set(key, entry, this.options.analyzerType),
        this.createTimeoutPromise(this.options.operationTimeout)
      ])
    } catch (error) {
      console.warn('Failed to populate persistent cache:', error)
    }
  }

  /**
   * Create a promise that rejects after timeout
   */
  private createTimeoutPromise(timeout: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Operation timeout')), timeout)
    })
  }

  /**
   * Start automatic cleanup timer
   */
  private startAutoCleanup(): void {
    this.cleanupTimer = window.setInterval(() => {
      this.cleanup().catch(error => {
        console.warn('Auto-cleanup failed:', error)
      })
    }, this.options.cleanupInterval)
  }
}