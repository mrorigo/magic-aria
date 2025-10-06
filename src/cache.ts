/**
 * Generic Cache implementation for Magic ARIA extension
 * Provides unified caching functionality for all modules
 */

import type { BaseCacheEntry, CacheOptions, KeyGenerator } from './types.js'

/**
 * Generic cache class that can be used by all modules
 */
export class Cache<T extends BaseCacheEntry> {
  private cache = new Map<string, T>()
  private keyGenerator?: KeyGenerator
  private options: Required<CacheOptions>
  private cleanupTimer?: number

  constructor(keyGenerator?: KeyGenerator, options?: CacheOptions) {
    this.keyGenerator = keyGenerator
    this.options = {
      duration: options?.duration ?? 24 * 60 * 60 * 1000, // 24 hours
      maxSize: options?.maxSize ?? 1000,
      autoCleanup: options?.autoCleanup ?? true,
      cleanupInterval: options?.cleanupInterval ?? 5 * 60 * 1000, // 5 minutes
    }

    if (this.options.autoCleanup) {
      this.startAutoCleanup()
    }
  }

  /**
   * Get entry by string key (simple usage - no complexity added)
   */
  get(key: string): T | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }

    return entry
  }

  /**
   * Set entry by string key (simple usage - no complexity added)
   */
  set(key: string, entry: Omit<T, keyof BaseCacheEntry>): void {
    const fullEntry: T = {
      ...entry,
      timestamp: Date.now(),
      expiresAt: this.options.duration === 0 ? Date.now() - 1 : Date.now() + this.options.duration,
      domain: window.location.hostname
    } as T

    this.cache.set(key, fullEntry)
    this.ensureMaxSize()
  }

  /**
   * Get entry using key generator function (for complex keys)
   */
  getByParams(params: any): T | null {
    if (!this.keyGenerator) {
      throw new Error('Key generator not provided for getByParams')
    }

    const key = this.keyGenerator(params)
    return this.get(key)
  }

  /**
   * Set entry using key generator function (for complex keys)
   */
  setByParams(params: any, entry: Omit<T, keyof BaseCacheEntry>): void {
    if (!this.keyGenerator) {
      throw new Error('Key generator not provided for setByParams')
    }

    const key = this.keyGenerator(params)
    this.set(key, entry)
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear()
  }

  /**
   * Remove expired entries
   */
  cleanup(): void {
    const now = Date.now()
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key)
      }
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    size: number
    maxSize: number
    hitRate?: number
    domains: string[]
  } {
    const domains = Array.from(new Set(
      Array.from(this.cache.values()).map(entry => entry.domain)
    ))

    return {
      size: this.cache.size,
      maxSize: this.options.maxSize,
      domains
    }
  }

  /**
   * Check if cache has entry by key
   */
  has(key: string): boolean {
    const entry = this.cache.get(key)
    if (!entry) return false

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return false
    }

    return true
  }

  /**
   * Delete specific entry by key
   */
  delete(key: string): boolean {
    return this.cache.delete(key)
  }

  /**
   * Get all cache keys (for debugging)
   */
  getKeys(): string[] {
    return Array.from(this.cache.keys())
  }

  /**
   * Destroy cache and cleanup resources
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = undefined
    }
    this.cache.clear()
  }

  /**
   * Ensure cache doesn't exceed maximum size
   */
  private ensureMaxSize(): void {
    if (this.cache.size > this.options.maxSize) {
      // Remove oldest 20% of entries, minimum 1
      const entriesToRemove = Math.max(Math.floor(this.options.maxSize * 0.2), 1)
      const entries = Array.from(this.cache.entries())

      // Sort by timestamp (oldest first)
      entries.sort((a, b) => a[1].timestamp - b[1].timestamp)

      // Remove the oldest entries
      for (let i = 0; i < entriesToRemove && i < entries.length; i++) {
        this.cache.delete(entries[i][0])
      }
    }
  }

  /**
   * Start automatic cleanup timer
   */
  private startAutoCleanup(): void {
    this.cleanupTimer = window.setInterval(() => {
      this.cleanup()
    }, this.options.cleanupInterval)
  }
}