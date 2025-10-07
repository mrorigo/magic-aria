/**
 * Enhanced logger for production debugging and monitoring
 */
export class Logger {
  private enableDetailedLogging: boolean
  private logBuffer: string[] = []
  private maxBufferSize = 1000

  constructor(enableDetailedLogging: boolean = false) {
    this.enableDetailedLogging = enableDetailedLogging
  }

  log(level: 'INFO' | 'WARN' | 'ERROR' | 'DEBUG', message: string, data?: any): void {
    const timestamp = new Date().toISOString()
    const logEntry = `[${timestamp}] ${level}: ${message}`

    if (data) {
      console.log(logEntry, data)
    } else {
      console.log(logEntry)
    }

    // Buffer logs for debugging
    this.logBuffer.push(logEntry)
    if (this.logBuffer.length > this.maxBufferSize) {
      this.logBuffer = this.logBuffer.slice(-this.maxBufferSize / 2)
    }
  }

  info(message: string, data?: any): void {
    this.log('INFO', message, data)
  }

  warn(message: string, data?: any): void {
    this.log('WARN', message, data)
  }

  error(message: string, data?: any): void {
    this.log('ERROR', message, data)
  }

  debug(message: string, data?: any): void {
    if (this.enableDetailedLogging) {
      this.log('DEBUG', message, data)
    }
  }

  getLogBuffer(): string[] {
    return [...this.logBuffer]
  }

  exportLogs(): string {
    return JSON.stringify({
      logs: this.logBuffer,
      timestamp: Date.now(),
      settings: { enableDetailedLogging: this.enableDetailedLogging }
    }, null, 2)
  }

  clearLogs(): void {
    this.logBuffer = []
  }
}