import type { MultimodalImageProcessingStats, ImageProcessingMetrics } from '../types'

/**
 * Performance metrics collector for multimodal processing
 */
export class MetricsCollector {
  private metrics: MultimodalImageProcessingStats = {
    totalProcessed: 0,
    cacheHits: 0,
    apiCalls: 0,
    errors: 0,
    averageProcessingTime: 0,
    multimodalAttempts: 0,
    multimodalSuccesses: 0,
    textOnlyAttempts: 0,
    textOnlySuccesses: 0,
    imageFetchSuccesses: 0,
    imageFetchFailures: 0,
    averageImageProcessingTime: 0,
    averageTextOnlyProcessingTime: 0,
    cacheHitRate: 0,
    multimodalSuccessRate: 0
  }

  private processingHistory: ImageProcessingMetrics[] = []

  recordProcessing(metrics: ImageProcessingMetrics): void {
    this.processingHistory.push(metrics)
    this.updateAggregatedMetrics()

    // Keep only recent history to prevent memory bloat
    if (this.processingHistory.length > 1000) {
      this.processingHistory = this.processingHistory.slice(-500)
    }
  }

  private updateAggregatedMetrics(): void {
    const history = this.processingHistory

    if (history.length === 0) return

    this.metrics.totalProcessed = history.length
    this.metrics.cacheHits = history.filter(m => m.cacheUsed).length
    this.metrics.apiCalls = history.filter(m => !m.cacheUsed).length
    this.metrics.errors = history.filter(m => m.error).length

    // Calculate averages
    const totalTime = history.reduce((sum, m) => sum + m.processingTime, 0)
    this.metrics.averageProcessingTime = totalTime / history.length

    // Multimodal vs text-only stats
    const multimodal = history.filter(m => m.processingMode === 'multimodal')
    const textOnly = history.filter(m => m.processingMode === 'text-only')

    this.metrics.multimodalAttempts = multimodal.length
    this.metrics.multimodalSuccesses = multimodal.filter(m => !m.error).length
    this.metrics.textOnlyAttempts = textOnly.length
    this.metrics.textOnlySuccesses = textOnly.filter(m => !m.error).length

    // Image fetch stats
    this.metrics.imageFetchSuccesses = multimodal.filter(m => m.imageSize && m.imageSize > 0).length
    this.metrics.imageFetchFailures = multimodal.filter(m => m.error?.category === 'IMAGE_FETCH').length

    // Processing time averages
    if (multimodal.length > 0) {
      const multimodalTime = multimodal.reduce((sum, m) => sum + m.processingTime, 0)
      this.metrics.averageImageProcessingTime = multimodalTime / multimodal.length
    }

    if (textOnly.length > 0) {
      const textOnlyTime = textOnly.reduce((sum, m) => sum + m.processingTime, 0)
      this.metrics.averageTextOnlyProcessingTime = textOnlyTime / textOnly.length
    }

    // Success rates
    this.metrics.cacheHitRate = this.metrics.totalProcessed > 0 ?
      this.metrics.cacheHits / this.metrics.totalProcessed : 0

    this.metrics.multimodalSuccessRate = this.metrics.multimodalAttempts > 0 ?
      this.metrics.multimodalSuccesses / this.metrics.multimodalAttempts : 0
  }

  getMetrics(): MultimodalImageProcessingStats {
    return { ...this.metrics }
  }

  getDetailedMetrics(): ImageProcessingMetrics[] {
    return [...this.processingHistory]
  }

  exportMetrics(): string {
    return JSON.stringify({
      summary: this.metrics,
      history: this.processingHistory.slice(-100), // Last 100 entries
      timestamp: Date.now()
    }, null, 2)
  }

  reset(): void {
    this.metrics = {
      totalProcessed: 0,
      cacheHits: 0,
      apiCalls: 0,
      errors: 0,
      averageProcessingTime: 0,
      multimodalAttempts: 0,
      multimodalSuccesses: 0,
      textOnlyAttempts: 0,
      textOnlySuccesses: 0,
      imageFetchSuccesses: 0,
      imageFetchFailures: 0,
      averageImageProcessingTime: 0,
      averageTextOnlyProcessingTime: 0,
      cacheHitRate: 0,
      multimodalSuccessRate: 0
    }
    this.processingHistory = []
  }
}