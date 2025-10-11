/**
 * Persistent Cache Server for Magic ARIA extension
 *
 * This class handles all persistent cache storage operations using chrome.storage.local,
 * providing TTL-based cleanup, size monitoring, and quota management for the background script.
 */

// Storage key format: cache_[URL]_[analyzerType]_[key]
type StorageKey = string

// Internal storage entry structure
interface StoredCacheEntry {
  value: any
  timestamp: number
  expiresAt: number
  domain: string
  url: string
  key: string
  analyzerType: string
}

// Cache statistics interface
interface CacheStats {
  size: number
  maxSize: number
  hitRate?: number
  domains: string[]
}

// Storage quota information
interface StorageQuota {
  usage: number
  quota: number
  available: number
  usagePercentage: number
}

// Configuration for cache server
interface CacheServerConfig {
  defaultTTL: number // Default time-to-live in milliseconds (24 hours)
  maxStorageSize: number // Maximum storage size in bytes (80% of quota)
  cleanupInterval: number // Cleanup interval in milliseconds (5 minutes)
  quotaCheckInterval: number // Quota check interval in milliseconds (1 minute)
}

// Default configuration
const DEFAULT_CONFIG: CacheServerConfig = {
  defaultTTL: 24 * 60 * 60 * 1000, // 24 hours
  maxStorageSize: 8 * 1024 * 1024, // 8MB (80% of typical 10MB quota)
  cleanupInterval: 5 * 60 * 1000, // 5 minutes
  quotaCheckInterval: 60 * 1000 // 1 minute
}

/**
 * Persistent cache server that handles all storage operations via chrome.storage.local
 */
export class PersistentCacheServer {
  private config: CacheServerConfig
  private cleanupTimer: number | null = null
   private quotaTimer: number | null = null
  private isInitialized = false

  /**
   * Creates a new persistent cache server
   * @param config Optional configuration to override defaults
   */
  constructor(config?: Partial<CacheServerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * Initialize the cache server and start maintenance timers
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return
    }

    console.log('🚀 Initializing PersistentCacheServer...')

    try {
      // Start cleanup timer
      this.startCleanupTimer()

      // Start quota monitoring timer
      this.startQuotaTimer()

      // Perform initial cleanup
      await this.performCleanup()

      this.isInitialized = true
      console.log('✅ PersistentCacheServer initialized successfully')
    } catch (error) {
      console.error('❌ Failed to initialize PersistentCacheServer:', error)
      throw error
    }
  }

  /**
   * Destroy the cache server and cleanup timers
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = null
    }

    if (this.quotaTimer) {
      clearInterval(this.quotaTimer)
      this.quotaTimer = null
    }

    this.isInitialized = false
    console.log('🛑 PersistentCacheServer destroyed')
  }

  /**
   * Handle get request for cache entry
   * @param url Page URL to scope the cache operation
   * @param key Cache key to retrieve
   * @returns Promise resolving to cached entry or null if not found/expired
   */
  async handleGet(url: string, key: string): Promise<any> {
    try {
      console.log(`🔍 Cache GET: url=${url}, key=${key}`)

      const storageKey = this.generateStorageKey(url, key)
      const stored = await this.getFromStorage(storageKey)

      if (!stored) {
        console.log(`❌ Cache MISS: key not found`)
        return null
      }

      // Check if entry has expired
      if (this.isExpired(stored)) {
        console.log(`⏰ Cache MISS: entry expired`)
        await this.removeFromStorage(storageKey)
        return null
      }

      console.log(`✅ Cache HIT: returning cached entry`)
      return stored.value
    } catch (error) {
      console.error(`❌ Cache GET error:`, error)
      throw new Error(`Failed to get cache entry: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Handle set request for cache entry
   * @param url Page URL to scope the cache operation
   * @param key Cache key to store under
   * @param entry Cache entry data to store
   * @param analyzerType Type of analyzer (form, image, etc.)
   * @param customTTL Custom TTL in milliseconds (optional)
   */
  async handleSet(
    url: string,
    key: string,
    entry: any,
    analyzerType: string,
    customTTL?: number
  ): Promise<void> {
    try {
      console.log(`💾 Cache SET: url=${url}, key=${key}, type=${analyzerType}`)

      // Check storage quota before setting
      await this.ensureStorageSpace()

      const storageKey = this.generateStorageKey(url, key)
      const domain = this.extractDomain(url)
      const now = Date.now()
      const ttl = customTTL ?? this.config.defaultTTL

      const storedEntry: StoredCacheEntry = {
         // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
         value: entry,
        timestamp: now,
        expiresAt: now + ttl,
        domain,
        url,
        key,
        analyzerType
      }

      // Estimate entry size for quota management
      const entrySize = this.estimateEntrySize(storedEntry)

      await this.setToStorage(storageKey, storedEntry)

      console.log(`✅ Cache SET successful: ${entrySize} bytes stored`)

      // Trigger quota check to monitor usage
      this.scheduleQuotaCheck()
    } catch (error) {
      console.error(`❌ Cache SET error:`, error)

      if (error instanceof Error && error.message.includes('QUOTA')) {
        throw error // Re-throw quota errors for caller handling
      }

      throw new Error(`Failed to set cache entry: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Handle clear request for all entries for a URL
   * @param url Page URL to clear cache for
   */
  async handleClear(url: string): Promise<void> {
    try {
      console.log(`🗑️ Cache CLEAR: url=${url}`)

      const keys = await this.getKeysForUrl(url)
      const removedCount = await this.removeMultipleFromStorage(keys)

      console.log(`✅ Cache CLEAR successful: ${removedCount} entries removed`)
    } catch (error) {
      console.error(`❌ Cache CLEAR error:`, error)
      throw new Error(`Failed to clear cache: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Handle cleanup request for expired entries for a URL
   * @param url Page URL to cleanup cache for (optional, cleans all if not provided)
   */
  async handleCleanup(url?: string): Promise<void> {
    try {
      console.log(`🧹 Cache CLEANUP: ${url ? `url=${url}` : 'all URLs'}`)

      const removedCount = await this.performCleanup(url)

      console.log(`✅ Cache CLEANUP successful: ${removedCount} expired entries removed`)
    } catch (error) {
      console.error(`❌ Cache CLEANUP error:`, error)
      throw new Error(`Failed to cleanup cache: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Get cache statistics
   * @param url Optional URL to get stats for specific domain
   * @returns Promise resolving to cache statistics
   */
  async getStats(url?: string): Promise<CacheStats> {
    try {
      const allEntries = await this.getAllStoredEntries()

      let relevantEntries = allEntries
      if (url) {
        const domain = this.extractDomain(url)
        relevantEntries = allEntries.filter(entry => entry.domain === domain)
      }

      const domains = Array.from(new Set(allEntries.map(entry => entry.domain)))

      return {
        size: relevantEntries.length,
        maxSize: this.config.maxStorageSize,
        domains
      }
    } catch (error) {
      console.error(`❌ Cache STATS error:`, error)
      throw new Error(`Failed to get cache stats: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Generate storage key from URL and cache key
   * @param url Page URL
   * @param key Cache key
   * @returns Storage key in format cache_[URL]_[key]
   */
  private generateStorageKey(url: string, key: string): StorageKey {
    // URL encode the URL part to handle special characters
    const encodedUrl = encodeURIComponent(url)
    return `cache_${encodedUrl}_${key}`
  }

  /**
   * Extract domain from URL
   * @param url Full URL
   * @returns Domain name
   */
  private extractDomain(url: string): string {
    try {
      const urlObj = new URL(url)
      return urlObj.hostname
    } catch {
      // Fallback for invalid URLs
      return 'unknown'
    }
  }

  /**
   * Get single entry from storage
   * @param key Storage key
   * @returns Stored entry or null if not found
   */
  private async getFromStorage(key: StorageKey): Promise<StoredCacheEntry | null> {
    try {
      const result = await chrome.storage.local.get([key])
       // eslint-disable-next-line @typescript-eslint/no-unsafe-return
       return result[key] ?? null
    } catch (error) {
      console.error(`Storage GET error for key ${key}:`, error)
      return null
    }
  }

  /**
   * Set entry to storage
   * @param key Storage key
   * @param entry Entry to store
   */
  private async setToStorage(key: StorageKey, entry: StoredCacheEntry): Promise<void> {
    try {
      await chrome.storage.local.set({ [key]: entry })
    } catch (error) {
      console.error(`Storage SET error for key ${key}:`, error)

      // Check if it's a quota exceeded error
      if (error instanceof Error && this.isQuotaError(error)) {
        throw new Error(`QUOTA_EXCEEDED: Storage quota exceeded`)
      }

      throw error
    }
  }

  /**
   * Remove entry from storage
   * @param key Storage key to remove
   */
  private async removeFromStorage(key: StorageKey): Promise<void> {
    try {
      await chrome.storage.local.remove([key])
    } catch (error) {
      console.error(`Storage REMOVE error for key ${key}:`, error)
      throw error
    }
  }

  /**
   * Remove multiple entries from storage
   * @param keys Array of storage keys to remove
   * @returns Number of entries removed
   */
  private async removeMultipleFromStorage(keys: StorageKey[]): Promise<number> {
    try {
      if (keys.length === 0) return 0

      await chrome.storage.local.remove(keys)
      return keys.length
    } catch (error) {
      console.error(`Storage REMOVE MULTIPLE error:`, error)
      throw error
    }
  }

  /**
   * Get all cache keys for a specific URL
   * @param url URL to get keys for
   * @returns Array of storage keys
   */
  private async getKeysForUrl(url: string): Promise<StorageKey[]> {
    try {
      const encodedUrl = encodeURIComponent(url)
      const prefix = `cache_${encodedUrl}_`

      const allKeys = await this.getAllStorageKeys()
      return allKeys.filter(key => key.startsWith(prefix))
    } catch (error) {
      console.error(`Error getting keys for URL ${url}:`, error)
      return []
    }
  }

  /**
   * Get all storage keys
   * @returns Array of all storage keys
   */
  private async getAllStorageKeys(): Promise<StorageKey[]> {
    try {
      const result = await chrome.storage.local.get(null)
      return Object.keys(result)
    } catch (error) {
      console.error(`Error getting all storage keys:`, error)
      return []
    }
  }

  /**
   * Get all stored cache entries
   * @returns Array of all stored entries
   */
  private async getAllStoredEntries(): Promise<StoredCacheEntry[]> {
    try {
      const keys = await this.getAllStorageKeys()
      const cacheKeys = keys.filter(key => key.startsWith('cache_'))

      if (cacheKeys.length === 0) return []

      const result = await chrome.storage.local.get(cacheKeys)
      return Object.values(result) as StoredCacheEntry[]
    } catch (error) {
      console.error(`Error getting all stored entries:`, error)
      return []
    }
  }

  /**
   * Check if entry is expired
   * @param entry Stored entry to check
   * @returns True if entry is expired
   */
  private isExpired(entry: StoredCacheEntry): boolean {
    return Date.now() > entry.expiresAt
  }

  /**
   * Perform cleanup of expired entries
   * @param url Optional URL to cleanup (cleans all if not provided)
   * @returns Number of entries removed
   */
  private async performCleanup(url?: string): Promise<number> {
    try {
      const allEntries = await this.getAllStoredEntries()
      const expiredEntries = allEntries.filter(entry => this.isExpired(entry))

      if (expiredEntries.length === 0) {
        return 0
      }

      let entriesToRemove = expiredEntries

      // If URL is specified, only remove entries for that URL
      if (url) {
        const domain = this.extractDomain(url)
        entriesToRemove = expiredEntries.filter(entry => entry.domain === domain)
      }

      if (entriesToRemove.length === 0) {
        return 0
      }

      const keysToRemove = entriesToRemove.map(entry => {
        const encodedUrl = encodeURIComponent(entry.url)
        return `cache_${encodedUrl}_${entry.key}`
      })

      await this.removeMultipleFromStorage(keysToRemove)

      console.log(`🧹 Cleaned up ${keysToRemove.length} expired cache entries`)

      return keysToRemove.length
    } catch (error) {
      console.error(`Error during cleanup:`, error)
      return 0
    }
  }

  /**
   * Estimate size of cache entry in bytes
   * @param entry Entry to estimate size for
   * @returns Estimated size in bytes
   */
  private estimateEntrySize(entry: StoredCacheEntry): number {
    try {
      // Rough estimation: JSON stringify and count bytes
      const jsonString = JSON.stringify(entry)
      return new Blob([jsonString]).size
    } catch {
      // Fallback estimation
      return 1024 // Assume 1KB if we can't calculate
    }
  }

  /**
   * Get current storage quota information
   * @returns Storage quota information
   */
  private async getStorageQuota(): Promise<StorageQuota> {
    try {
      const quota = await chrome.storage.local.getBytesInUse()
      const estimatedQuota = 10 * 1024 * 1024 // Assume 10MB quota

      return {
        usage: quota,
        quota: estimatedQuota,
        available: estimatedQuota - quota,
        usagePercentage: (quota / estimatedQuota) * 100
      }
    } catch (error) {
      console.error(`Error getting storage quota:`, error)
      // Return safe defaults
      return {
        usage: 0,
        quota: this.config.maxStorageSize,
        available: this.config.maxStorageSize,
        usagePercentage: 0
      }
    }
  }

  /**
   * Ensure there's enough storage space for new entries
   */
  private async ensureStorageSpace(): Promise<void> {
    const quota = await this.getStorageQuota()

    // If we're over 90% of max storage, trigger cleanup
    if (quota.usage > this.config.maxStorageSize) {
      console.warn(`⚠️ Storage usage high (${Math.round(quota.usagePercentage)}%), triggering cleanup`)

      const removedCount = await this.performCleanup()

      if (removedCount === 0) {
        // If cleanup didn't help, we need to be more aggressive
        console.error(`🚨 Storage quota exceeded and cleanup had no effect`)
        throw new Error(`QUOTA_EXCEEDED: Storage quota exceeded`)
      }

      // Check quota again after cleanup
      const newQuota = await this.getStorageQuota()
      if (newQuota.usage > this.config.maxStorageSize) {
        console.error(`🚨 Storage still over quota after cleanup`)
        throw new Error(`QUOTA_EXCEEDED: Storage quota exceeded`)
      }
    }
  }

  /**
   * Check if error is a quota exceeded error
   * @param error Error to check
   * @returns True if error is quota related
   */
  private isQuotaError(error: Error): boolean {
    const quotaErrorPatterns = [
      'quota exceeded',
      'QUOTA_EXCEEDED',
      'storage quota',
      'maximum storage'
    ]

    const errorMessage = error.message.toLowerCase()
    return quotaErrorPatterns.some(pattern => errorMessage.includes(pattern))
  }

  /**
   * Start the cleanup timer
   */
  private startCleanupTimer(): void {
     // eslint-disable-next-line @typescript-eslint/no-misused-promises, @typescript-eslint/no-unsafe-assignment
     this.cleanupTimer = setInterval(async () => {
       try {
         await this.performCleanup()
       } catch (error) {
         console.error(`Error in cleanup timer:`, error)
       }
     }, this.config.cleanupInterval) as any

     console.log(`🕒 Cleanup timer started (interval: ${this.config.cleanupInterval}ms)`)
   }

  /**
   * Start the quota monitoring timer
   */
  private startQuotaTimer(): void {
     // eslint-disable-next-line @typescript-eslint/no-misused-promises, @typescript-eslint/no-unsafe-assignment
     this.quotaTimer = setInterval(async () => {
       try {
         const quota = await this.getStorageQuota()

         if (quota.usagePercentage > 80) {
           console.warn(`⚠️ Storage usage at ${Math.round(quota.usagePercentage)}%`)
         }

         if (quota.usagePercentage > 95) {
           console.error(`🚨 Storage usage critical at ${Math.round(quota.usagePercentage)}%`)
         }
       } catch (error) {
         console.error(`Error in quota timer:`, error)
       }
     }, this.config.quotaCheckInterval) as any

     console.log(`📊 Quota monitoring timer started (interval: ${this.config.quotaCheckInterval}ms)`)
   }

  /**
   * Schedule a quota check for immediate execution
   */
  private scheduleQuotaCheck(): void {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    setTimeout(async () => {
      try {
        const quota = await this.getStorageQuota()

        if (quota.usagePercentage > 75) {
          console.log(`📊 Storage usage: ${Math.round(quota.usagePercentage)}% (${quota.usage} bytes)`)
        }
      } catch (error) {
        console.error(`Error in scheduled quota check:`, error)
      }
    }, 100) // Check in 100ms
  }
}