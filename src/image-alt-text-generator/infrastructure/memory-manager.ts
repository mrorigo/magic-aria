/**
 * Memory manager for tracking and cleaning up image blobs
 */
export class MemoryManager {
  private trackedBlobs = new Set<Blob>()
  private cleanupTimer?: number
  private options: import('../types').EnhancedAltTextGenerationOptions

  constructor(options: import('../types').EnhancedAltTextGenerationOptions) {
    this.options = options
    if (options.enableMemoryManagement) {
      this.startCleanupTimer()
    }
  }

  trackBlob(blob: Blob): void {
    this.trackedBlobs.add(blob)

    // Cleanup if we have too many blobs
    if (this.trackedBlobs.size > (this.options.maxImageSize || 100)) {
      this.forceCleanup()
    }
  }

  private startCleanupTimer(): void {
    const interval = this.options.memoryCleanupInterval || 30000
    this.cleanupTimer = window.setInterval(() => {
      this.performCleanup()
    }, interval)
  }

  private performCleanup(): void {
    // Clear references to blobs (allowing GC)
    this.trackedBlobs.clear()
    console.log('🧹 Memory cleanup performed')
  }

  private forceCleanup(): void {
    const blobCount = this.trackedBlobs.size
    this.trackedBlobs.clear()
    console.log(`🧹 Force cleanup: cleared ${blobCount} tracked blobs`)
  }

  getBlobCount(): number {
    return this.trackedBlobs.size
  }

  cleanup(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = undefined
    }
    this.performCleanup()
  }

  destroy(): void {
    this.cleanup()
  }
}