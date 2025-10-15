/**
 * AI Service for Magic ARIA Chrome extension
 * Handles Prompt API integration with smart model management and session handling
 */

import type {
  IAIService,
  AIServiceConfig,
  AIServiceOptions,
  AIServiceStatus,
  ModelStatus,
  ModelAvailability,
  AISession,
  AISessionConfig,
  AIServiceError,
  AIServiceErrorType,
  PromptOptions,
  PromptMessage,
  ExpectedInput,
  ExpectedOutput
} from './types.js';

// Default AI service configuration
const DEFAULT_CONFIG: AIServiceConfig = {
  enableSmartDownloading: true,
  maxRetries: 3,
  retryDelay: 1000,
  sessionTimeout: 30000,
  maxConcurrentSessions: 3,
  idleDownloadDelay: 5000
};

// Global LanguageModel API reference (will be available in Chrome with Prompt API)
declare global {
  var LanguageModel: {
    availability(): Promise<ModelAvailability>;
    params(): Promise<{
      defaultTopK: number;
      maxTopK: number;
      defaultTemperature: number;
      maxTemperature: number;
    }>;
    create(options?: {
      monitor?: (m: any) => void;
      signal?: AbortSignal;
      temperature?: number;
      topK?: number;
      initialPrompts?: PromptMessage[];
      expectedInputs?: ExpectedInput[];
      expectedOutputs?: ExpectedOutput[];
    }): Promise<{
      prompt(input: string | PromptMessage[], options?: PromptOptions): Promise<string>;
      promptStreaming(input: string | PromptMessage[], options?: PromptOptions): AsyncIterable<string>;
      clone(options?: { signal?: AbortSignal }): Promise<any>;
      destroy(): Promise<void>;
      measureInputUsage(schema?: any): number;
      inputUsage: number;
      inputQuota: number;
    }>;
  };
}

/**
 * AI Service implementation for Prompt API integration
 */
export class AIService implements IAIService {
  private config: AIServiceConfig;
  private isInitialized = false;
  private modelStatus: ModelStatus = {
    availability: 'unavailable',
    isDownloading: false,
    hasRequiredSpace: false,
    hasRequiredGPU: false
  };
  private sessions = new Map<string, AISession>();
  private sessionCounter = 0;
  private initializationPromise?: Promise<boolean>;
  private idleDownloadTimer?: ReturnType<typeof setTimeout>;

  constructor(options: AIServiceOptions = {}) {
    this.config = { ...DEFAULT_CONFIG, ...options.config };
    console.log('AIService initialized with config:', this.config);

    if (options.autoInitialize) {
      void this.initialize().catch(error => {
        console.error('Failed to auto-initialize AI service:', error);
      });
    }
  }

  /**
   * Initialize the AI service and check model availability
   */
  async initialize(): Promise<boolean> {
    if (this.isInitialized) {
      return true;
    }

    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = this.performInitialization();

    try {
      const result = await this.initializationPromise;
      this.isInitialized = result;
      return result;
    } finally {
      this.initializationPromise = undefined;
    }
  }

  private async performInitialization(): Promise<boolean> {
    try {
      console.log('Initializing AI service...');

      // Check if Prompt API is available
      if (!globalThis.LanguageModel) {
        console.warn('Prompt API not available in this browser');
        this.updateModelStatus({
          availability: 'unavailable',
          error: 'Prompt API not supported'
        });
        return false;
      }

      // Check model availability
      const availability = await globalThis.LanguageModel.availability();
      console.log('Model availability:', availability);

      this.updateModelStatus({
        availability,
        isDownloading: availability === 'downloading'
      });

      // Check hardware requirements
      await this.checkHardwareRequirements();

      // Handle different availability states
      switch (availability) {
        case 'available':
          console.log('Model is available and ready to use');
          return true;

        case 'downloadable':
          console.log('Model needs to be downloaded');
          if (this.config.enableSmartDownloading) {
            this.scheduleIdleDownload();
          }
          return false;

        case 'downloading':
          console.log('Model is currently downloading');
          return false;

        case 'unavailable':
        default:
          console.log('Model is not available');
          return false;
      }
    } catch (error) {
      console.error('Error initializing AI service:', error);
      this.updateModelStatus({
        availability: 'unavailable',
        error: error instanceof Error ? error.message : 'Unknown initialization error'
      });
      return false;
    }
  }

  /**
   * Check hardware requirements for the model
   */
  private async checkHardwareRequirements(): Promise<void> {
    try {
      // Check available storage space (this is a simplified check)
      if ('storage' in navigator && 'estimate' in navigator.storage) {
        const estimate = await navigator.storage.estimate();
        const availableSpace = estimate.quota ? (estimate.quota - (estimate.usage || 0)) : 0;
        this.modelStatus.hasRequiredSpace = availableSpace > 22 * 1024 * 1024 * 1024; // 22GB
      }

      // Note: GPU checking would require additional APIs not available in all browsers
      // For now, we'll assume GPU requirements are met if storage is available
      this.modelStatus.hasRequiredGPU = this.modelStatus.hasRequiredSpace;
    } catch (error) {
      console.warn('Could not check hardware requirements:', error);
      this.modelStatus.hasRequiredSpace = true; // Assume sufficient if check fails
      this.modelStatus.hasRequiredGPU = true;
    }
  }

  /**
   * Schedule model download during idle time
   */
  private scheduleIdleDownload(): void {
    if (this.idleDownloadTimer) {
      clearTimeout(this.idleDownloadTimer);
    }

    this.idleDownloadTimer = setTimeout(async () => {
      try {
        console.log('Starting idle time model download...');
        await this.downloadModel();
      } catch (error) {
        console.error('Idle download failed:', error);
      }
    }, this.config.idleDownloadDelay);
  }

  /**
   * Download the language model
   */
  private async downloadModel(): Promise<void> {
    if (!globalThis.LanguageModel) {
      throw new Error('Prompt API not available');
    }

    try {
      this.updateModelStatus({
        availability: 'downloading',
        isDownloading: true
      });

      const session = await globalThis.LanguageModel.create({
        monitor: (m: any) => {
          m?.addEventListener?.('downloadprogress', (e: { loaded: number }) => {
            console.log(`Model download progress: ${Math.round(e.loaded * 100)}%`);
          });
        }
      });

      // Model downloaded successfully
      await session.destroy();
      console.log('Model downloaded successfully');

      this.updateModelStatus({
        availability: 'available',
        isDownloading: false
      });
    } catch (error) {
      console.error('Model download failed:', error);
      this.updateModelStatus({
        availability: 'unavailable',
        isDownloading: false,
        error: error instanceof Error ? error.message : 'Download failed'
      });
      throw error;
    }
  }

  /**
   * Update model status
   */
  private updateModelStatus(updates: Partial<ModelStatus>): void {
    this.modelStatus = { ...this.modelStatus, ...updates };
  }

  /**
   * Create a new AI session
   */
  async createSession(config: AISessionConfig = {}): Promise<AISession> {
    await this.ensureInitialized();

    const sessionId = `session_${++this.sessionCounter}`;

    try {
      console.log('Creating AI session:', sessionId);

      // Check session limit
      if (this.sessions.size >= this.config.maxConcurrentSessions) {
        // Destroy oldest unused session
        const oldestSession = Array.from(this.sessions.values())
          .sort((a, b) => a.lastUsed - b.lastUsed)[0];

        if (oldestSession) {
          await oldestSession.destroy();
          this.sessions.delete(oldestSession.id);
        }
      }

      // Create native session
      const nativeSession = await globalThis.LanguageModel.create({
        temperature: config.temperature,
        topK: config.topK,
        signal: config.signal,
        initialPrompts: config.initialPrompts,
        expectedInputs: config.expectedInputs,
        expectedOutputs: config.expectedOutputs
      });

      // Wrap in our session interface
      const session: AISession = {
        id: sessionId,
        config,
        created: Date.now(),
        lastUsed: Date.now(),
        usage: {
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0
        },
        prompt: async (input: string | PromptMessage[], options?: PromptOptions): Promise<string> => {
          session.lastUsed = Date.now();
          return this.executeWithRetry(() =>
            nativeSession.prompt(input, options)
          );
        },
        promptStreaming: async function* (input: string | PromptMessage[], options?: PromptOptions): AsyncIterable<string> {
          session.lastUsed = Date.now();
          const stream = await nativeSession.promptStreaming(input, options);

          for await (const chunk of stream) {
            yield chunk;
          }
        },
        clone: async (cloneConfig?: AISessionConfig): Promise<AISession> => {
          const newConfig = { ...config, ...cloneConfig };
          return this.createSession(newConfig);
        },
        destroy: async (): Promise<void> => {
          await nativeSession.destroy();
          this.sessions.delete(sessionId);
          console.log('Session destroyed:', sessionId);
        },
        measureInputUsage: (schema?: any): number => {
          return nativeSession.measureInputUsage(schema);
        }
      };

      this.sessions.set(sessionId, session);
      console.log('Session created successfully:', sessionId);

      return session;
    } catch (error) {
      console.error('Failed to create session:', error);
      throw this.createAIServiceError(
        'SESSION_CREATE_FAILED',
        error instanceof Error ? error.message : 'Unknown session creation error',
        true
      );
    }
  }

  /**
    * Generate text using AI with multimodal support (text + images)
    */
   async generateTextMultimodal(
     prompt: string,
     images?: Blob[],
     session?: AISession
   ): Promise<string> {
     const startTime = performance.now()
     let activeSession = session

     try {
       console.log('🖼️ ════════════════════════════════════════════════════════════════')
       console.log('🖼️ 🚀 AI SERVICE - MULTIMODAL TEXT GENERATION REQUEST')
       console.log('🖼️ ════════════════════════════════════════════════════════════════')
       console.log('🖼️ 📝 PROMPT DETAILS:')
       console.log('🖼️   📏 Length:', prompt.length, 'characters')
       console.log('🖼️   🎯 Est. tokens:', Math.ceil(prompt.length / 4))
       console.log('🖼️   👀 Preview:', `"${prompt.substring(0, 80)}${prompt.length > 80 ? '...' : ''}"`)
       console.log('🖼️ 🖼️  IMAGES:', images?.length || 0, 'images attached')

       if (images && images.length > 0) {
         images.forEach((blob, index) => {
           console.log(`🖼️   Image ${index + 1}: ${blob.size} bytes, ${blob.type}`)
         })
       }

       console.log('🖼️ 📝 FULL PROMPT CONTENT:')
       console.log('🖼️ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
       console.log(prompt)
       console.log('🖼️ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

       // Create session if none provided
       if (!activeSession) {
         console.log('🖼️ 🔧 Creating new AI session for multimodal generation')
         activeSession = await this.createSession({
           expectedInputs: images && images.length > 0 ? [{ type: 'image' }] : undefined
         })
       }

       // Create multimodal prompt message
       const promptMessages: PromptMessage[] = [
         {
           role: 'user',
           content: prompt
         }
       ]

       // Add images as additional content if provided
       if (images && images.length > 0) {
         for (const imageBlob of images) {
           promptMessages.push({
             role: 'user',
             content: [
               {
                 type: 'text',
                 value: prompt
               },
               {
                 type: 'image',
                 value: imageBlob
               }
             ]
           })
         }
       }

       console.log('🖼️ 📤 SENDING MULTIMODAL PROMPT TO LANGUAGE MODEL...')
       console.log('🖼️   Messages:', promptMessages.length)
       console.log('🖼️   Text messages:', promptMessages.filter(m => typeof m.content === 'string').length)
       console.log('🖼️   Image messages:', promptMessages.filter(m => m.content instanceof Blob).length)

       if (!activeSession) {
         throw new Error('No active session available for multimodal generation')
       }

       const response = await this.executeWithRetry(() =>
         (activeSession as AISession).prompt(promptMessages)
       )

       const processingTime = performance.now() - startTime
       console.log('🖼️ ✅ ════════════════════════════════════════════════════════════════')
       console.log('🖼️ ✅ AI SERVICE - MULTIMODAL RESPONSE RECEIVED')
       console.log('🖼️ ✅ ════════════════════════════════════════════════════════════════')
       console.log('🖼️ 📏 RESPONSE DETAILS:')
       console.log('🖼️   📏 Length:', response.length, 'characters')
       console.log('🖼️   🎯 Est. tokens:', Math.ceil(response.length / 4))
       console.log('🖼️   👀 Preview:', `"${response.substring(0, 80)}${response.length > 80 ? '...' : ''}"`)
       console.log('🖼️ 📝 FULL RESPONSE CONTENT:')
       console.log('🖼️ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
       console.log(response)
       console.log('🖼️ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
       console.log('🖼️ ⏱️  PERFORMANCE METRICS:')
       console.log('🖼️   ⏱️  Total time:', processingTime.toFixed(2), 'ms')
       console.log('🖼️   📊 Tokens/sec est.:', Math.ceil((prompt.length + response.length) / 4 / (processingTime / 1000)).toFixed(2))
       console.log('🖼️ 🏁 ════════════════════════════════════════════════════════════════')

       return response

     } catch (error) {
       const processingTime = performance.now() - startTime

       console.error('🖼️ ❌ ════════════════════════════════════════════════════════════════')
       console.error('🖼️ ❌ AI SERVICE - MULTIMODAL CRITICAL FAILURE')
       console.error('🖼️ ❌ ════════════════════════════════════════════════════════════════')
       console.error('🖼️ 💥 ERROR DETAILS:')
       console.error('🖼️   ⏱️  Failed after:', processingTime.toFixed(2), 'ms')
       console.error('🖼️   📝 Prompt length:', prompt.length, 'characters')
       console.error('🖼️   🖼️  Images count:', images?.length ?? 0)
       console.error('🖼️   💥 Full error object:', error)
       console.error('🖼️ 📝 PROMPT THAT CAUSED FAILURE:')
       console.error('🖼️ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
       console.error(prompt)
       console.error('🖼️ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

       // Enhanced error classification and handling
       if (error instanceof Error) {
         if (error.name === 'QuotaExceededError' || error.message.toLowerCase().includes('quota')) {
           console.error('🖼️ 🚫 QUOTA EXCEEDED: AI service rate limit or usage limit reached')
           console.error('🖼️ 💡 Suggestions: Wait before retrying, or check if service is overloaded')
         } else if (error.message.toLowerCase().includes('network') || error.message.toLowerCase().includes('fetch')) {
           console.error('🖼️ 🌐 NETWORK ERROR: Cannot reach AI service')
           console.error('🖼️ 💡 Suggestions: Check internet connection and firewall settings')
         } else if (error.message.toLowerCase().includes('timeout')) {
           console.error('🖼️ ⏰ TIMEOUT: AI service took too long to respond')
           console.error('🖼️ 💡 Suggestions: Try again, or check if service is overloaded')
         } else if (error.message.toLowerCase().includes('model') || error.message.toLowerCase().includes('unavailable')) {
           console.error('🖼️ 🤖 MODEL UNAVAILABLE: Language model not accessible')
           console.error('🖼️ 💡 Suggestions: Check if Prompt API is supported in this browser')
         } else if (error.message.toLowerCase().includes('permission') || error.message.toLowerCase().includes('denied')) {
           console.error('🖼️ 🔒 PERMISSION ERROR: Access to AI service denied')
           console.error('🖼️ 💡 Suggestions: Check browser permissions and security settings')
         }
       }

       console.error('🖼️ ❌ ════════════════════════════════════════════════════════════════')
       throw error
     }
   }

  /**
    * Generate text using AI with automatic session management
    */
   async generateText(prompt: string, session?: AISession): Promise<string> {
     const startTime = performance.now()
     let activeSession = session

     try {
       console.log('🧠 ════════════════════════════════════════════════════════════════')
       console.log('🧠 🚀 AI SERVICE - TEXT GENERATION REQUEST')
       console.log('🧠 ════════════════════════════════════════════════════════════════')
       console.log('🧠 📝 PROMPT DETAILS:')
       console.log('🧠   📏 Length:', prompt.length, 'characters')
       console.log('🧠   🎯 Est. tokens:', Math.ceil(prompt.length / 4))
       console.log('🧠   👀 Preview:', `"${prompt.substring(0, 80)}${prompt.length > 80 ? '...' : ''}"`)
       console.log('🧠 📝 FULL PROMPT CONTENT:')
       console.log('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
       console.log(prompt)
       console.log('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

       // Create session if none provided
       if (!activeSession) {
         console.log('🧠 🔧 Creating new AI session for text generation')
         activeSession = await this.createSession()
       }

       console.log('🧠 📤 SENDING PROMPT TO LANGUAGE MODEL...')

       if (!activeSession) {
         throw new Error('No active session available for text generation')
       }

       const response = await this.executeWithRetry(() =>
         (activeSession as AISession).prompt(prompt)
       )

       const processingTime = performance.now() - startTime
       console.log('🧠 ✅ ════════════════════════════════════════════════════════════════')
       console.log('🧠 ✅ AI SERVICE - RESPONSE RECEIVED')
       console.log('🧠 ✅ ════════════════════════════════════════════════════════════════')
       console.log('🧠 📏 RESPONSE DETAILS:')
       console.log('🧠   📏 Length:', response.length, 'characters')
       console.log('🧠   🎯 Est. tokens:', Math.ceil(response.length / 4))
       console.log('🧠   👀 Preview:', `"${response.substring(0, 80)}${response.length > 80 ? '...' : ''}"`)
       console.log('🧠 📝 FULL RESPONSE CONTENT:')
       console.log('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
       console.log(response)
       console.log('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
       console.log('🧠 ⏱️  PERFORMANCE METRICS:')
       console.log('🧠   ⏱️  Total time:', processingTime.toFixed(2), 'ms')
       console.log('🧠   📊 Tokens/sec est.:', Math.ceil((prompt.length + response.length) / 4 / (processingTime / 1000)).toFixed(2))
       console.log('🧠 🏁 ════════════════════════════════════════════════════════════════')

       return response

     } catch (error) {
       const processingTime = performance.now() - startTime

       console.error('🧠 ❌ ════════════════════════════════════════════════════════════════')
       console.error('🧠 ❌ AI SERVICE - CRITICAL FAILURE')
       console.error('🧠 ❌ ════════════════════════════════════════════════════════════════')
       console.error('🧠 💥 ERROR DETAILS:')
       console.error('🧠   ⏱️  Failed after:', processingTime.toFixed(2), 'ms')
       console.error('🧠   📝 Prompt length:', prompt.length, 'characters')
       console.error('🧠   💥 Full error object:', error)
       console.error('🧠 📝 PROMPT THAT CAUSED FAILURE:')
       console.error('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
       console.error(prompt)
       console.error('🧠 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

       // Enhanced error classification and handling
       if (error instanceof Error) {
         if (error.name === 'QuotaExceededError' || error.message.toLowerCase().includes('quota')) {
           console.error('🧠 🚫 QUOTA EXCEEDED: AI service rate limit or usage limit reached')
           console.error('🧠 💡 Suggestions: Wait before retrying, or check if service is overloaded')
         } else if (error.message.toLowerCase().includes('network') || error.message.toLowerCase().includes('fetch')) {
           console.error('🧠 🌐 NETWORK ERROR: Cannot reach AI service')
           console.error('🧠 💡 Suggestions: Check internet connection and firewall settings')
         } else if (error.message.toLowerCase().includes('timeout')) {
           console.error('🧠 ⏰ TIMEOUT: AI service took too long to respond')
           console.error('🧠 💡 Suggestions: Try again, or check if service is overloaded')
         } else if (error.message.toLowerCase().includes('model') || error.message.toLowerCase().includes('unavailable')) {
           console.error('🧠 🤖 MODEL UNAVAILABLE: Language model not accessible')
           console.error('🧠 💡 Suggestions: Check if Prompt API is supported in this browser')
         } else if (error.message.toLowerCase().includes('permission') || error.message.toLowerCase().includes('denied')) {
           console.error('🧠 🔒 PERMISSION ERROR: Access to AI service denied')
           console.error('🧠 💡 Suggestions: Check browser permissions and security settings')
         }
       }

       console.error('🧠 ❌ ════════════════════════════════════════════════════════════════')
       throw error
     }
   }

  /**
   * Validate model status
   */
  async validateModel(): Promise<ModelStatus> {
    try {
      if (!globalThis.LanguageModel) {
        return {
          availability: 'unavailable',
          isDownloading: false,
          hasRequiredSpace: false,
          hasRequiredGPU: false,
          error: 'Prompt API not supported'
        };
      }

      const availability = await globalThis.LanguageModel.availability();
      await this.checkHardwareRequirements();

      this.updateModelStatus({
        availability,
        isDownloading: availability === 'downloading'
      });

      return { ...this.modelStatus };
    } catch (error) {
      console.error('Model validation failed:', error);
      return {
        availability: 'unavailable',
        isDownloading: false,
        hasRequiredSpace: false,
        hasRequiredGPU: false,
        error: error instanceof Error ? error.message : 'Validation failed'
      };
    }
  }

  /**
   * Get current service status
   */
  getStatus(): AIServiceStatus {
    return {
      isInitialized: this.isInitialized,
      modelStatus: { ...this.modelStatus },
      activeSessions: this.sessions.size,
      totalSessions: this.sessionCounter,
      lastError: this.modelStatus.error,
      lastActivity: Math.max(...Array.from(this.sessions.values()).map(s => s.lastUsed), 0)
    };
  }

  /**
   * Ensure service is initialized
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.isInitialized) {
      const initialized = await this.initialize();
      if (!initialized) {
        throw this.createAIServiceError(
          'MODEL_UNAVAILABLE',
          'AI service not initialized or model not available',
          false
        );
      }
    }
  }

  /**
   * Execute operation with retry logic
   */
  private async executeWithRetry<T>(operation: () => Promise<T>): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Check if error is retryable
        const isRetryable = this.isRetryableError(lastError);

        if (!isRetryable || attempt === this.config.maxRetries) {
          throw lastError;
        }

        console.log(`Attempt ${attempt} failed, retrying in ${this.config.retryDelay}ms...`);
        await this.delay(this.config.retryDelay * attempt);
      }
    }

    if (lastError) {
      throw lastError;
    } else {
      throw new Error('Maximum retry attempts exceeded');
    }
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: Error): boolean {
    // Don't retry quota exceeded errors - they're not temporary
    if (error.name === 'QuotaExceededError' || error.message.toLowerCase().includes('quota')) {
      console.error('🚫 Quota exceeded - not retrying as this is a hard limit')
      return false
    }

    const retryableErrors = [
      'NetworkError',
      'TimeoutError',
      'AbortError',
      'Temporary failure',
      'ConnectionError',
      'ServerError',
      'ServiceUnavailable'
    ];

    const isRetryable = retryableErrors.some(retryable =>
      error.message.includes(retryable) || error.name.includes(retryable)
    );

    if (isRetryable) {
      console.log(`🔄 Error is retryable: ${error.name} - ${error.message}`)
    } else {
      console.log(`❌ Error is not retryable: ${error.name} - ${error.message}`)
    }

    return isRetryable
  }

  /**
   * Create standardized AI service error
   */
  private createAIServiceError(
    type: AIServiceErrorType,
    message: string,
    retryable: boolean,
    details?: any
  ): AIServiceError {
    const error = new Error(message) as AIServiceError;
    error.type = type;
    error.retryable = retryable;
    error.details = details;
    return error;
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Destroy the AI service and clean up resources
   */
  async destroy(): Promise<void> {
    console.log('Destroying AI service...');

    // Clear idle download timer
    if (this.idleDownloadTimer) {
      clearTimeout(this.idleDownloadTimer);
      this.idleDownloadTimer = undefined;
    }

    // Destroy all sessions
    const destroyPromises = Array.from(this.sessions.values()).map(session =>
      session.destroy().catch(error => {
        console.error('Error destroying session:', error);
      })
    );

    await Promise.all(destroyPromises.map(promise => promise));
    this.sessions.clear();

    this.isInitialized = false;
    console.log('AI service destroyed');
  }
}

/**
 * Create accessibility-focused prompts for AI analysis
 */
export class AccessibilityPrompts {
  /**
   * Create a prompt for analyzing accessibility issues
   */
  static createAccessibilityAnalysisPrompt(
    elements: any[],
    context?: string
  ): PromptMessage[] {
    return [
      {
        role: 'system',
        content: `You are an expert web accessibility consultant. Analyze HTML elements for accessibility issues and provide specific, actionable remediation suggestions.

Focus on:
- WCAG 2.1 AA compliance
- Screen reader compatibility
- Keyboard navigation
- Color contrast
- Semantic HTML
- ARIA attributes
- Alternative text
- Form accessibility

Provide structured, technical recommendations that developers can implement directly.`
      },
      {
        role: 'user',
        content: `Analyze these HTML elements for accessibility issues and provide remediation suggestions:

Context: ${context ?? 'General web page analysis'}

Elements to analyze:
${JSON.stringify(elements, null, 2)}

Please provide:
1. Overall accessibility score (0-100)
2. Specific issues found with severity levels
3. Concrete remediation suggestions
4. Priority order for fixes
5. Expected impact of each fix

Format your response as structured JSON.`
      }
    ];
  }

  /**
   * Create a prompt for generating alt text
   */
  static createAltTextPrompt(imageDescription: string): PromptMessage[] {
    return [
      {
        role: 'system',
        content: `You are an expert in web accessibility, specializing in creating descriptive, meaningful alternative text for images that works well with screen readers.

Guidelines:
- Be concise but descriptive (under 125 characters when possible)
- Include important visual information
- Avoid redundant phrases like "image of" or "picture of"
- Focus on what the image conveys or represents
- Consider the image's context and purpose on the page`
      },
      {
        role: 'user',
        content: `Generate appropriate alt text for this image: ${imageDescription}

Consider:
- What information does this image convey?
- Who would benefit from this description?
- What is the image's purpose on the page?
- Are there any important details that should be included?

Provide 2-3 alternative options with different levels of detail.`
      }
    ];
  }

  /**
   * Create a prompt for suggesting ARIA improvements
   */
  static createARIAImprovementPrompt(element: any): PromptMessage[] {
    return [
      {
        role: 'system',
        content: `You are a senior web accessibility engineer specializing in ARIA (Accessible Rich Internet Applications) implementation.

Provide specific ARIA recommendations for improving screen reader and keyboard navigation support. Focus on:
- Proper landmark roles
- Widget roles and states
- Live regions for dynamic content
- Relationship properties
- Focus management`
      },
      {
        role: 'user',
        content: `Suggest ARIA improvements for this HTML element:

${JSON.stringify(element, null, 2)}

Consider:
- What role should this element have?
- What ARIA attributes are missing?
- How can keyboard navigation be improved?
- What states or properties should be added?
- Are there any ARIA patterns that apply here?

Provide specific code examples for implementation.`
      }
    ];
  }
}

// Export singleton instance for global use
export const aiService = new AIService({
  autoInitialize: true,
  config: {
    enableSmartDownloading: true,
    maxRetries: 3,
    retryDelay: 1000,
    sessionTimeout: 30000,
    maxConcurrentSessions: 2,
    idleDownloadDelay: 3000
  }
});