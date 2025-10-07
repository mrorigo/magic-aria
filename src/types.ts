/**
 * TypeScript interfaces for Magic ARIA extension message passing
 */

// Base message interface
export interface ExtensionMessage {
  type: string;
  id?: string;
  timestamp?: number;
}

// Accessibility scan request from popup to background/content script
export interface AccessibilityScanRequest extends ExtensionMessage {
  type: 'SCAN_REQUEST';
  scanType: 'full' | 'images' | 'forms' | 'links' | 'headings' | 'color-contrast' | 'skip-links' | 'page-metadata' | 'focus-management' | 'form-validation';
  options?: ScanOptions;
  tabId?: number;
}

// Scan options for customizing scan behavior
export interface ScanOptions {
  includeSuggestions?: boolean;
  maxIssues?: number;
  skipPassedElements?: boolean;
  customRules?: string[];
}

// Scan result from content script to background/popup
export interface ScanResult extends ExtensionMessage {
  type: 'SCAN_RESULT';
  elements: AccessibilityIssue[];
  metadata: ScanMetadata;
  success: boolean;
  error?: string;
}

// Accessibility issue found during scanning
export interface AccessibilityIssue {
  type: string;
  severity: 'low' | 'medium' | 'high';
  element: string;
  description: string;
  suggestion: string;
  location: string;
  xpath?: string;
  domPath?: string;
}

// Scan metadata
export interface ScanMetadata {
  scanType: 'full' | 'images' | 'forms' | 'links' | 'headings' | 'color-contrast' | 'skip-links' | 'page-metadata' | 'focus-management' | 'form-validation';
  totalElements: number;
  issuesFound: number;
  scanTime: number;
  url: string;
  timestamp: number;
}

// Toggle extension state request
export interface ToggleRequest extends ExtensionMessage {
  type: 'TOGGLE_EXTENSION';
  enabled: boolean;
  domain?: string;
}

// Extension state response
export interface ExtensionState {
  type: 'EXTENSION_STATE';
  isEnabled: boolean;
  lastScan?: {
    timestamp: number;
    issuesFound: number;
    url: string;
  };
  settings?: ExtensionSettings;
  timestamp: number;
}

// Extension settings
export interface ExtensionSettings {
  autoScan: boolean;
  scanDelay: number;
  highlightIssues: boolean;
  showSuggestions: boolean;
  excludedDomains: string[];
}

// Domain-specific settings for toggle UI
export interface DomainSettings {
  [domain: string]: {
    enabled: boolean;
    lastModified: number;
    remediationCounts?: {
      images: number;
      forms: number;
      links: number;
      headings: number;
    };
  };
}

// Domain state request
export interface GetDomainStateRequest extends ExtensionMessage {
  type: 'GET_DOMAIN_STATE';
  domain: string;
}

// Domain state update request
export interface UpdateDomainStateRequest extends ExtensionMessage {
  type: 'UPDATE_DOMAIN_STATE';
  domain: string;
  enabled: boolean;
}

// Request to get extension state
export interface GetStateRequest extends ExtensionMessage {
  type: 'GET_STATE';
}

// Update settings request
export interface UpdateSettingsRequest extends ExtensionMessage {
  type: 'UPDATE_SETTINGS';
  settings: Partial<ExtensionSettings>;
}

// Error response
export interface ErrorResponse extends ExtensionMessage {
  type: 'ERROR';
  error: string;
  code?: string;
  details?: any;
}

// Success response
export interface SuccessResponse extends ExtensionMessage {
  type: 'SUCCESS';
  data?: any;
}

// DOM analysis request for specific elements
export interface DOMAnalysisRequest extends ExtensionMessage {
  type: 'DOM_ANALYSIS_REQUEST';
  target: 'element' | 'page' | 'region';
  selector?: string;
  xpath?: string;
  includeStyles?: boolean;
  includeAttributes?: boolean;
}

// DOM analysis result
export interface DOMAnalysisResult extends ExtensionMessage {
  type: 'DOM_ANALYSIS_RESULT';
  analysis: DOMAnalysisData;
  success: boolean;
  error?: string;
}

// DOM analysis data
export interface DOMAnalysisData {
  elements: AnalyzedElement[];
  structure: DOMStructure;
  accessibility: AccessibilitySummary;
}

// Analyzed element information
export interface AnalyzedElement {
  tagName: string;
  id?: string;
  classes: string[];
  attributes: Record<string, string>;
  textContent?: string;
  innerHTML?: string;
  computedStyles?: Record<string, string>;
  position: ElementPosition;
  accessibility: ElementAccessibility;
}

// Element position information
export interface ElementPosition {
  x: number;
  y: number;
  width: number;
  height: number;
  xpath: string;
  domPath: string;
}

// Element accessibility information
export interface ElementAccessibility {
  role?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  altText?: string;
  isFocusable: boolean;
  isVisible: boolean;
  contrastRatio?: number;
  headingLevel?: number;
}

// DOM structure information
export interface DOMStructure {
  totalElements: number;
  maxDepth: number;
  headings: HeadingInfo[];
  landmarks: LandmarkInfo[];
  forms: FormInfo[];
}

// Heading information
export interface HeadingInfo {
  level: number;
  text: string;
  xpath: string;
  isSemantic: boolean;
  visualStyles?: VisualHeadingStyles;
}

// Visual heading styles for non-semantic headings
export interface VisualHeadingStyles {
  fontSize: string;
  fontWeight: string;
  textTransform: string;
  color: string;
  margin: string;
  lineHeight: string;
}

// Heading structure analysis result
export interface HeadingStructureAnalysis {
  documentOutline: DocumentOutline;
  visualHeadings: VisualHeading[];
  currentHeadings: SemanticHeading[];
  missingHeadings: MissingHeading[];
  hierarchyIssues: HierarchyIssue[];
  remediationSuggestions: HeadingRemediation[];
}

// Document outline for heading analysis
export interface DocumentOutline {
  hasH1: boolean;
  headingLevels: number[];
  gaps: HeadingGap[];
  orphanedSections: OrphanedSection[];
  overallScore: number;
}

// Heading gap information
export interface HeadingGap {
  startLevel: number;
  endLevel: number;
  missingLevels: number[];
  suggestedLevel: number;
  context: string;
}

// Orphaned section information
export interface OrphanedSection {
  xpath: string;
  content: string;
  suggestedHeadingLevel: number;
  reason: string;
}

// Visual heading (styled text that should be a heading)
export interface VisualHeading {
  element: Element;
  xpath: string;
  computedStyles: VisualHeadingStyles;
  textContent: string;
  suggestedLevel: number;
  confidence: number;
  reason: string;
}

// Semantic heading element
export interface SemanticHeading {
  element: HTMLHeadingElement;
  level: number;
  textContent: string;
  xpath: string;
  issues: string[];
}

// Missing heading information
export interface MissingHeading {
  location: string;
  xpath: string;
  suggestedLevel: number;
  context: string;
  reason: string;
}

// Heading hierarchy issue
export interface HierarchyIssue {
  type: 'missing-h1' | 'skipped-level' | 'invalid-progression' | 'multiple-h1' | 'orphaned-section';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  affectedElement?: string;
  xpath?: string;
  suggestion: string;
}

// Heading remediation suggestion
export interface HeadingRemediation {
  action: 'insert' | 'replace' | 'convert' | 'enhance';
  element: Element;
  xpath: string;
  currentLevel?: number;
  suggestedLevel: number;
  suggestedContent?: string;
  ariaEnhancement?: ARIAEnhancement;
  confidence: number;
  reason: string;
  // Additional context for remediation
  originalElement?: Element;
  targetLevel?: number;
  targetContent?: string;
  insertionPoint?: string;
}

// ARIA enhancement for heading elements
export interface ARIAEnhancement {
  role?: 'heading';
  ariaLevel?: number;
  ariaLabel?: string;
  additionalAttributes?: Record<string, string>;
}

// Landmark information
export interface LandmarkInfo {
  role: string;
  label?: string;
  xpath: string;
}

// Form information
export interface FormInfo {
  elementCount: number;
  inputs: number;
  labels: number;
  fieldsets: number;
  xpath: string;
}

// Accessibility summary
export interface AccessibilitySummary {
  score: number;
  issues: AccessibilityIssue[];
  passed: number;
  failed: number;
  warnings: number;
}

// Content script ready notification
export interface ContentScriptReady extends ExtensionMessage {
  type: 'CONTENT_SCRIPT_READY';
  url: string;
  timestamp: number;
}

// Background script acknowledgment
export interface BackgroundReady {
  type: 'BACKGROUND_READY';
  version: string;
  timestamp: number;
}

// ===== AI SERVICE TYPES =====

// Model availability status
export type ModelAvailability = 'unavailable' | 'downloadable' | 'downloading' | 'available';

// Model status information
export interface ModelStatus {
  availability: ModelAvailability;
  downloadProgress?: number;
  isDownloading: boolean;
  hasRequiredSpace: boolean;
  hasRequiredGPU: boolean;
  error?: string;
}

// AI service configuration
export interface AIServiceConfig {
  enableSmartDownloading: boolean;
  maxRetries: number;
  retryDelay: number;
  sessionTimeout: number;
  maxConcurrentSessions: number;
  idleDownloadDelay: number;
}

// AI service initialization options
export interface AIServiceOptions {
  config?: Partial<AIServiceConfig>;
  autoInitialize?: boolean;
  enableSessionPersistence?: boolean;
}

// AI session configuration
export interface AISessionConfig {
  temperature?: number;
  topK?: number;
  signal?: AbortSignal;
  initialPrompts?: PromptMessage[];
  expectedInputs?: ExpectedInput[];
  expectedOutputs?: ExpectedOutput[];
}

// Expected input/output configuration
export interface ExpectedInput {
  type: 'text' | 'image' | 'audio';
  languages?: string[];
}

export interface ExpectedOutput {
  type: 'text';
  languages?: string[];
}

// Prompt message structure
export interface PromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | PromptContent[];
  prefix?: boolean;
}

export interface PromptContent {
  type: 'text' | 'image' | 'audio';
  value: string | File | Blob;
}

// AI response structure
export interface AIResponse {
  text: string;
  usage?: AIUsage;
  finishReason?: string;
  timestamp: number;
}

// AI usage statistics
export interface AIUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

// AI service status
export interface AIServiceStatus {
  isInitialized: boolean;
  modelStatus: ModelStatus;
  activeSessions: number;
  totalSessions: number;
  lastError?: string;
  lastActivity: number;
}

// AI service methods interface
export interface IAIService {
  initialize(): Promise<boolean>;
  createSession(config?: AISessionConfig): Promise<AISession>;
  generateText(prompt: string, session?: AISession): Promise<string>;
  validateModel(): Promise<ModelStatus>;
  getStatus(): AIServiceStatus;
  destroy(): Promise<void>;
}

// AI session interface
export interface AISession {
  id: string;
  config: AISessionConfig;
  created: number;
  lastUsed: number;
  usage: AIUsage;
  prompt: (input: string | PromptMessage[], options?: PromptOptions) => Promise<string>;
  promptStreaming: (input: string | PromptMessage[], options?: PromptOptions) => AsyncIterable<string>;
  clone: (config?: AISessionConfig) => Promise<AISession>;
  destroy: () => Promise<void>;
  measureInputUsage: (schema?: any) => number;
}

// Prompt options
export interface PromptOptions {
  signal?: AbortSignal;
  responseConstraint?: any;
  omitResponseConstraintInput?: boolean;
}

// AI service error types
export type AIServiceErrorType =
  | 'MODEL_UNAVAILABLE'
  | 'MODEL_DOWNLOAD_FAILED'
  | 'INSUFFICIENT_SPACE'
  | 'INSUFFICIENT_GPU'
  | 'SESSION_CREATE_FAILED'
  | 'SESSION_TIMEOUT'
  | 'PROMPT_FAILED'
  | 'QUOTA_EXCEEDED'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

// AI service error
export interface AIServiceError extends Error {
  type: AIServiceErrorType;
  code?: string;
  retryable: boolean;
  details?: any;
}

// AI service message types for extension communication
export interface AIRequest extends ExtensionMessage {
  type: 'AI_REQUEST';
  action: 'GENERATE_TEXT' | 'ANALYZE_ACCESSIBILITY' | 'CREATE_SESSION' | 'VALIDATE_MODEL';
  prompt?: string;
  sessionId?: string;
  options?: PromptOptions;
  data?: any;
}

export interface AIResponseMessage extends ExtensionMessage {
  type: 'AI_RESPONSE';
  requestId: string;
  success: boolean;
  data?: AIResponse;
  error?: AIServiceError;
}

// Accessibility analysis request
export interface AccessibilityAnalysisRequest extends AIRequest {
  type: 'AI_REQUEST';
  action: 'ANALYZE_ACCESSIBILITY';
  elements: AnalyzedElement[];
  context?: string;
  analysisType?: 'remediation' | 'scoring' | 'suggestions';
}

// Accessibility analysis response
export interface AccessibilityAnalysisResponse extends AIResponseMessage {
  type: 'AI_RESPONSE';
  analysis: AccessibilityAIAnalysis;
}

// AI-generated accessibility analysis
export interface AccessibilityAIAnalysis {
  overallScore: number;
  issues: AIAccessibilityIssue[];
  suggestions: AIAccessibilitySuggestion[];
  improvements: string[];
  summary: string;
}

// AI-detected accessibility issue
export interface AIAccessibilityIssue {
  element: string;
  issue: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  reasoning: string;
  xpath?: string;
}

// AI-generated accessibility suggestion
export interface AIAccessibilitySuggestion {
  element: string;
  suggestion: string;
  implementation: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  effort: 'minimal' | 'moderate' | 'significant';
  impact: 'minor' | 'moderate' | 'major';
  xpath?: string;
}

// ===== IMAGE ALT TEXT GENERATION TYPES =====

// Image analysis request for alt text generation
export interface ImageAnalysisRequest {
  imageElement: HTMLImageElement;
  surroundingContext: string;
  imageSrc: string;
  currentAlt?: string;
}

// Alt text generation result
export interface AltTextResult {
  element: HTMLImageElement;
  generatedAlt: string;
  confidence: number;
  processingTime: number;
}

// Image processing batch
export interface ImageBatch {
  id: string;
  images: ImageAnalysisRequest[];
  priority: 'high' | 'normal' | 'low';
  created: number;
}

// Alt text generation options
export interface AltTextGenerationOptions {
  batchSize?: number;
  rateLimit?: number;
  contextRadius?: number;
  maxRetries?: number;
}

// Alt text cache entry
export interface AltTextCacheEntry extends BaseCacheEntry {
  altText: string;
  confidence: number;
  context: string;
  imageSrc: string;
}

// Alt text cache interface
export interface AltTextCache {
  get(imageSrc: string, context: string): AltTextCacheEntry | null;
  set(imageSrc: string, context: string, entry: Omit<AltTextCacheEntry, 'timestamp' | 'expiresAt'>): void;
  clear(): void;
  cleanup(): void;
}

// Image processing statistics
export interface ImageProcessingStats {
  totalProcessed: number;
  cacheHits: number;
  apiCalls: number;
  errors: number;
  averageProcessingTime: number;
}

// Enhanced multimodal image processing statistics
export interface MultimodalImageProcessingStats extends ImageProcessingStats {
  multimodalAttempts: number;
  multimodalSuccesses: number;
  textOnlyAttempts: number;
  textOnlySuccesses: number;
  imageFetchSuccesses: number;
  imageFetchFailures: number;
  averageImageProcessingTime: number;
  averageTextOnlyProcessingTime: number;
  cacheHitRate: number;
  multimodalSuccessRate: number;
}

// Image-aware cache entry with content hashing
export interface ImageAwareCacheEntry extends BaseCacheEntry {
  altText: string;
  confidence: number;
  context: string;
  imageSrc: string;
  imageHash?: string;
  contentHash?: string;
  processingMode: 'multimodal' | 'text-only';
  imageSize?: number;
  processingTime: number;
}

// Error classification for enhanced error handling
export interface ImageProcessingError {
  type: 'TEMPORARY' | 'PERMANENT' | 'RECOVERABLE' | 'FATAL';
  category: 'NETWORK' | 'AI_SERVICE' | 'IMAGE_FETCH' | 'CACHE' | 'VALIDATION' | 'UNKNOWN';
  code: string;
  message: string;
  retryable: boolean;
  recoveryStrategy?: 'RETRY' | 'FALLBACK' | 'SKIP' | 'DELAY';
  context?: any;
}

// Enhanced alt text generation options for multimodal features
export interface EnhancedAltTextGenerationOptions extends AltTextGenerationOptions {
  enableImageAwareCaching?: boolean;
  enableMultimodalMetrics?: boolean;
  enableEnhancedErrorHandling?: boolean;
  enableMemoryManagement?: boolean;
  maxImageSize?: number;
  imageQuality?: 'low' | 'medium' | 'high';
  retryStrategies?: RetryStrategy[];
  memoryCleanupInterval?: number;
  cachePersistence?: boolean;
}

// Retry strategy configuration
export interface RetryStrategy {
  errorType: string;
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  retryable: boolean;
}

// Memory management configuration
export interface MemoryManagementConfig {
  maxImageBlobs: number;
  cleanupInterval: number;
  maxBlobSize: number;
  enableBlobPooling: boolean;
  garbageCollectionThreshold: number;
}

// Image content hashing result
export interface ImageContentHash {
  hash: string;
  algorithm: 'SHA-256' | 'SHA-1' | 'MD5';
  size: number;
  contentType: string;
  quality: 'low' | 'medium' | 'high';
}

// Processing metrics for individual image
export interface ImageProcessingMetrics {
  imageSrc: string;
  processingMode: 'multimodal' | 'text-only';
  processingTime: number;
  cacheUsed: boolean;
  confidence: number;
  imageSize?: number;
  imageHash?: string;
  error?: ImageProcessingError;
  timestamp: number;
}

// ===== FORM LABEL GENERATION TYPES =====

// Form analysis request for label generation
export interface FormAnalysisRequest {
  inputElement: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  formContext: FormContext;
  surroundingText: string;
  placeholder?: string;
  inputType?: string;
}

// Form context information for label generation
export interface FormContext {
  formId?: string;
  nearbyLabels: string[];
  parentFieldset?: string;
  precedingHeading?: string;
  formAction?: string;
  formMethod?: string;
}

// Form label generation result
export interface FormLabelResult {
  element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  generatedLabel: string;
  confidence: number;
  processingTime: number;
  labelMethod: LabelAssociationMethod;
}

// Label association methods
export type LabelAssociationMethod = 'aria-label' | 'aria-labelledby' | 'wrapping-label' | 'label-for';

// Form label generation options
export interface FormLabelGenerationOptions {
  batchSize?: number;
  rateLimit?: number;
  contextRadius?: number;
  maxRetries?: number;
  preferredMethods?: LabelAssociationMethod[];
}

// Form label cache entry
export interface FormLabelCacheEntry extends BaseCacheEntry {
  label: string;
  confidence: number;
  context: string;
  inputType: string;
  formContext: FormContext;
}

// Form label cache interface
export interface FormLabelCache {
  get(key: string): FormLabelCacheEntry | null;
  set(key: string, entry: Omit<FormLabelCacheEntry, 'timestamp' | 'expiresAt'>): void;
  clear(): void;
  cleanup(): void;
}

// Form processing batch
export interface FormBatch {
  id: string;
  forms: FormAnalysisRequest[];
  priority: 'high' | 'normal' | 'low';
  created: number;
}

// Form processing statistics
export interface FormProcessingStats {
  totalProcessed: number;
  cacheHits: number;
  apiCalls: number;
  errors: number;
  averageProcessingTime: number;
  labelsGenerated: number;
  methodsUsed: Record<LabelAssociationMethod, number>;
}

// Form analysis data for AI processing
export interface FormAnalysisData {
  unlabeledInputs: UnlabeledInputInfo[];
  formStructure: FormStructureInfo[];
  contextElements: ContextElementInfo[];
}

// Information about unlabeled form inputs
export interface UnlabeledInputInfo {
  element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  tagName: string;
  inputType?: string;
  placeholder?: string;
  currentValue?: string;
  surroundingText: string;
  contextScore: number;
  suggestedLabel?: string;
}

// Form structure information
export interface FormStructureInfo {
  formElement?: HTMLFormElement;
  formId?: string;
  inputs: HTMLInputElement[];
  textareas: HTMLTextAreaElement[];
  selects: HTMLSelectElement[];
  labels: HTMLLabelElement[];
  fieldsets: HTMLFieldSetElement[];
  headings: HTMLHeadingElement[];
}

// Context element information for AI analysis
export interface ContextElementInfo {
  element: Element;
  text: string;
  relationship: 'parent' | 'sibling' | 'child' | 'nearby';
  distance: number;
  relevance: number;
}

// ===== LINK/BUTTON ARIA-LABEL GENERATION TYPES =====

// Link/Button analysis request for aria-label generation
export interface LinkButtonAnalysisRequest {
  element: HTMLAnchorElement | HTMLButtonElement;
  elementType: 'link' | 'button';
  currentText: string;
  surroundingContext: string;
  href?: string;
  nearbyElements: NearbyElement[];
  pageContext?: PageContext;
}

// Link/Button analysis result
export interface LinkButtonAnalysisResult {
  genericLinks: LinkButtonAnalysisRequest[];
  genericButtons: LinkButtonAnalysisRequest[];
  totalElements: number;
  analysisTimestamp: number;
  error?: string;
}

// Link/Button aria-label generation result
export interface LinkButtonAriaLabelResult {
  element: HTMLAnchorElement | HTMLButtonElement;
  generatedAriaLabel: string;
  confidence: number;
  processingTime: number;
  analysisMethod: string;
  patternUsed: string;
}

// Nearby element information
export interface NearbyElement {
  tagName: string;
  text: string;
  distance: number;
  relevance?: number;
}

// Page context for analysis
export interface PageContext {
  pageTitle: string;
  pageUrl: string;
  headings: string[];
  landmarks: string[];
  forms: string[];
}

// Generic link/button pattern
export interface GenericLinkButtonPattern {
  pattern: RegExp;
  labelTemplate: string;
  confidence: number;
  examples: string[];
}

// Aria-label generation options
export interface AriaLabelGenerationOptions {
  batchSize?: number;
  rateLimit?: number;
  contextRadius?: number;
  maxRetries?: number;
  preferredPatterns?: string[];
}

// Link/Button cache entry
export interface LinkButtonCacheEntry extends BaseCacheEntry {
  ariaLabel: string;
  confidence: number;
  analysisMethod: string;
  patternUsed: string;
  context: string;
  href?: string;
}

// Link/Button cache interface
export interface LinkButtonCache {
  get(key: string): LinkButtonCacheEntry | null;
  set(key: string, entry: Omit<LinkButtonCacheEntry, 'timestamp' | 'expiresAt'>): void;
  clear(): void;
  cleanup(): void;
}

// Link/Button processing statistics
export interface LinkButtonProcessingStats {
  totalProcessed: number;
  cacheHits: number;
  apiCalls: number;
  errors: number;
  averageProcessingTime: number;
  labelsGenerated: number;
  patternsUsed: Record<string, number>;
}

// ===== COLOR CONTRAST DETECTION & REMEDIATION TYPES =====

/**
 * Color contrast issue detected during accessibility scanning
 * Works alongside the base AccessibilityIssue interface for integration with existing scanning system
 */
export interface ContrastIssue {
  type: 'contrast-violation';
  severity: 'low' | 'medium' | 'high';
  element: string; // CSS selector for base interface compatibility
  elementReference: HTMLElement; // Actual DOM element reference
  description: string;
  suggestion: string;
  location: string;
  xpath?: string;
  domPath?: string;
  // Color contrast specific properties
  foregroundColor: string;
  backgroundColor: string;
  contrastRatio: number;
  wcagLevel: 'A' | 'AA' | 'AAA';
  requiredRatio: number;
  cssSelector?: string;
}

/**
 * Color contrast remediation suggestion with multiple resolution strategies
 */
export interface ContrastRemediation {
  type: 'css-modification' | 'overlay' | 'element-replacement' | 'text-shadow' | 'ai-powered';
  element: HTMLElement;
  currentContrast: number;
  requiredContrast: number;
  suggestedColors: ColorSuggestion;
  cssSuggestion: string;
  confidence: number;
  implementation?: string;
  reasoning?: string;
  xpath?: string;
  alternatives?: Array<{
    type: string;
    css: string;
    confidence: number;
    description: string;
  }>;
}

/**
 * Color suggestion for contrast remediation
 */
export interface ColorSuggestion {
  foreground?: string;
  background?: string;
  alternatives: ColorAlternative[];
  reasoning: string;
}

/**
 * Alternative color option for contrast remediation
 */
export interface ColorAlternative {
  foreground: string;
  background: string;
  contrastRatio: number;
  accessibility: 'A' | 'AA' | 'AAA';
  description: string;
}

/**
 * Individual remediation option with specific strategy
 */
export interface RemediationOption {
  type: 'css-modification' | 'text-shadow' | 'overlay' | 'ai-powered';
  css: string;
  confidence: number;
  description: string;
  reasoning?: string;
  suggestedColors?: ColorSuggestion;
}

/**
 * Color contrast analysis options
 */
export interface ContrastAnalysisOptions {
  sampleSize?: number;
  ignoreSmallText?: boolean;
  customRatios?: Record<string, number>;
  includeSuggestions?: boolean;
  maxRemediations?: number;
}

/**
 * Color contrast cache entry
 */
export interface ContrastCacheEntry extends BaseCacheEntry {
  analysis: ContrastAnalysis;
  remediations: ContrastRemediation[];
  url: string;
  elementCount: number;
}

/**
 * Color contrast analysis result
 */
export interface ContrastAnalysis {
  totalElements: number;
  issues: ContrastIssue[];
  remediations: ContrastRemediation[];
  overallScore: number;
  wcagCompliance: WCAGComplianceLevel;
}

/**
 * WCAG compliance level assessment
 */
export interface WCAGComplianceLevel {
  levelA: boolean;
  levelAA: boolean;
  levelAAA: boolean;
  score: number;
  missingCriteria: string[];
}

/**
 * Color contrast processing statistics
 */
export interface ContrastProcessingStats {
  totalProcessed: number;
  cacheHits: number;
  apiCalls: number;
  errors: number;
  averageProcessingTime: number;
  issuesFound: number;
  remediationsGenerated: number;
  remediationsApplied: number;
  wcagLevels: Record<string, number>;
}

// ===== SKIP LINK ENHANCEMENT TYPES =====

/**
 * Skip link opportunity detected during accessibility scanning
 */
export interface SkipLinkOpportunity extends AccessibilityIssue {
  type: 'missing-skip-link';
  targetArea: 'main' | 'navigation' | 'content';
  suggestedText: string;
  targetElement: Element;
  priority: 'high' | 'medium' | 'low';
  insertionPoint: Element;
  xpath?: string;
}

/**
 * Skip link element structure for implementation
 */
export interface SkipLinkElement {
  text: string;
  href: string;
  targetElement: Element;
  insertionPoint: Element;
  targetId?: string;
  cssClasses?: string[];
  implementation: string;
}

/**
 * Skip link generation options
 */
export interface SkipLinkGenerationOptions {
  targetSelectors?: string[];
  skipLinkTexts?: Record<string, string>;
  insertionPoint?: string;
  includeStyles?: boolean;
  autoGenerateIds?: boolean;
}

/**
 * Skip link cache entry
 */
export interface SkipLinkCacheEntry extends BaseCacheEntry {
  opportunities: SkipLinkOpportunity[];
  skipLinks: SkipLinkElement[];
  url: string;
  hasMainContent: boolean;
}

/**
 * Skip link processing statistics
 */
export interface SkipLinkProcessingStats {
  totalProcessed: number;
  cacheHits: number;
  apiCalls: number;
  errors: number;
  averageProcessingTime: number;
  opportunitiesFound: number;
  skipLinksGenerated: number;
  targetAreas: Record<string, number>;
}

// ===== PAGE METADATA ANALYSIS TYPES =====

/**
 * Page title issue detected during accessibility scanning
 */
export interface PageTitleIssue extends AccessibilityIssue {
  type: 'page-title-issue';
  currentTitle: string;
  suggestion: string;
  confidence: number;
  issueType: 'missing' | 'generic' | 'inadequate' | 'too-long' | 'too-short';
  xpath?: string;
}

/**
 * Language attribute issue detected during accessibility scanning
 */
export interface LanguageIssue extends AccessibilityIssue {
  type: 'language-issue';
  detectedLanguage: string;
  suggestedLanguage: string;
  confidence: number;
  issueType: 'missing' | 'incorrect' | 'inconsistent' | 'multiple-conflicting';
  affectedElements: Element[];
  xpath?: string;
}

/**
 * Page metadata analysis options
 */
export interface PageMetadataAnalysisOptions {
  titleMinLength?: number;
  titleMaxLength?: number;
  genericTitlePatterns?: RegExp[];
  languageDetection?: boolean;
  contentAnalysis?: boolean;
  includeSuggestions?: boolean;
}

/**
 * Page metadata cache entry
 */
export interface PageMetadataCacheEntry extends BaseCacheEntry {
  titleAnalysis: PageTitleIssue[];
  languageAnalysis: LanguageIssue[];
  url: string;
  contentSample: string;
}

/**
 * Page metadata processing statistics
 */
export interface PageMetadataProcessingStats {
  totalProcessed: number;
  cacheHits: number;
  apiCalls: number;
  errors: number;
  averageProcessingTime: number;
  titleIssuesFound: number;
  languageIssuesFound: number;
  suggestionsGenerated: number;
}

// ===== FOCUS MANAGEMENT ENHANCEMENT TYPES =====

/**
 * Tab order issue detected during accessibility scanning
 */
export interface TabOrderIssue {
  type: 'tab-order-issue';
  severity: 'low' | 'medium' | 'high';
  element: string; // CSS selector for base interface compatibility
  elementReference: HTMLElement; // Actual DOM element reference
  description: string;
  suggestion: string;
  location: string;
  xpath?: string;
  domPath?: string;
  // Tab order specific properties
  currentTabIndex: number;
  suggestedTabIndex: number;
  issue: 'missing-index' | 'incorrect-order' | 'unfocusable' | 'logical-discontinuity';
  affectedElements: HTMLElement[];
}

/**
 * Focus trap issue detected during accessibility scanning
 */
export interface FocusTrapIssue {
  type: 'focus-trap-issue';
  severity: 'low' | 'medium' | 'high' | 'critical';
  element: string; // CSS selector for base interface compatibility
  elementReference: HTMLElement; // Actual DOM element reference
  description: string;
  suggestion: string;
  location: string;
  xpath?: string;
  domPath?: string;
  // Focus trap specific properties
  containerElement: HTMLElement;
  trappedElements: HTMLElement[];
  exitPoints: number;
  remediation: FocusTrapRemediation;
}

/**
 * Focus trap remediation suggestion
 */
export interface FocusTrapRemediation {
  type: 'add-exit-point' | 'modify-container' | 'restructure-content';
  suggestion: string;
  implementation: string;
  elementsToModify: HTMLElement[];
  codeSuggestion: string;
  confidence: number;
}

/**
 * Focus management analysis options
 */
export interface FocusManagementAnalysisOptions {
  detectTabOrder?: boolean;
  detectFocusTraps?: boolean;
  validateFocusable?: boolean;
  includeRemediations?: boolean;
  sampleSize?: number;
  timeout?: number;
}

/**
 * Focus management cache entry
 */
export interface FocusManagementCacheEntry extends BaseCacheEntry {
  tabOrderAnalysis: TabOrderIssue[];
  focusTrapAnalysis: FocusTrapIssue[];
  url: string;
  elementCount: number;
}

/**
 * Focus management processing statistics
 */
export interface FocusManagementProcessingStats {
  totalProcessed: number;
  cacheHits: number;
  apiCalls: number;
  errors: number;
  averageProcessingTime: number;
  tabOrderIssuesFound: number;
  focusTrapIssuesFound: number;
  remediationsGenerated: number;
}

/**
 * Focusability issue detected during accessibility scanning
 */
export interface FocusabilityIssue {
  element: HTMLElement;
  issue: 'touch-target-too-small' | 'missing-focus-indicator';
  currentSize: string;
  minimumSize: string;
  suggestion: string;
}

/**
 * Focus remediation suggestion
 */
export interface FocusRemediation {
  element: HTMLElement;
  issue: string;
  remediation: string;
  suggestedFix: string;
  reasoning: string;
}

// ===== GENERIC CACHE TYPES =====

/**
 * Base cache entry interface that all cache entries must extend
 */
export interface BaseCacheEntry {
  timestamp: number
  expiresAt: number
  domain: string
}

/**
 * Cache configuration options
 */
export interface CacheOptions {
  /** Cache duration in milliseconds (default: 24 hours) */
  duration?: number
  /** Maximum number of entries (default: 1000) */
  maxSize?: number
  /** Enable automatic cleanup (default: true) */
  autoCleanup?: boolean
  /** Cleanup interval in milliseconds (default: 5 minutes) */
  cleanupInterval?: number
}

/**
 * Key generator function type for complex key generation
 */
export type KeyGenerator<T = any> = (params: T) => string

// ===== IMAGE FETCHING TYPES =====

/**
 * Image fetch request from content script to background script
 */
export interface FetchImageRequest extends ExtensionMessage {
  type: 'FETCH_IMAGE';
  imageUrl: string;
  requestId?: string;
  options?: ImageFetchOptions;
}

/**
 * Image fetch response from background script
 */
export interface FetchImageResponse extends ExtensionMessage {
  type: 'FETCH_IMAGE_RESPONSE';
  requestId?: string;
  success: boolean;
  blob?: Blob;
  error?: string;
  contentType?: string;
  size?: number;
}

// ===== IMAGE ALT TEXT GENERATION MESSAGE TYPES =====

/**
 * Multimodal AI request for alt text generation with image data
 */
export interface MultimodalRequest extends ExtensionMessage {
  type: 'MULTIMODAL_REQUEST';
  requestId: string;
  prompt: string;
  imageBlob: Blob;
  timestamp: number;
  metadata?: {
    imageSrc: string;
    imageSize: number;
    imageType: string;
    context?: string;
  };
}

/**
 * Multimodal AI response with generated alt text
 */
export interface MultimodalResponse extends ExtensionMessage {
  type: 'MULTIMODAL_RESPONSE';
  requestId: string;
  success: boolean;
  text?: string;
  error?: string;
  usage?: AIUsage;
  processingTime?: number;
  timestamp: number;
  metadata?: {
    model?: string;
    finishReason?: string;
    confidence?: number;
  };
}

/**
 * Text-only AI request for alt text generation without image data
 */
export interface TextOnlyRequest extends ExtensionMessage {
  type: 'TEXT_ONLY_REQUEST';
  requestId: string;
  prompt: string;
  timestamp: number;
  metadata?: {
    imageSrc: string;
    context?: string;
    fallbackReason?: string;
  };
}

/**
 * Text-only AI response with generated alt text
 */
export interface TextOnlyResponse extends ExtensionMessage {
  type: 'TEXT_ONLY_RESPONSE';
  requestId: string;
  success: boolean;
  text?: string;
  error?: string;
  usage?: AIUsage;
  processingTime?: number;
  timestamp: number;
  metadata?: {
    model?: string;
    finishReason?: string;
    confidence?: number;
  };
}

/**
 * Image processing status update for progress tracking
 */
export interface ImageProcessingStatus extends ExtensionMessage {
  type: 'IMAGE_PROCESSING_STATUS';
  status: 'started' | 'processing' | 'completed' | 'failed' | 'cancelled';
  imageSrc?: string;
  progress?: {
    current: number;
    total: number;
    percentage: number;
  };
  currentBatch?: string;
  timestamp: number;
}

/**
 * Image processing error details for debugging
 */
export interface ImageProcessingErrorDetails extends ExtensionMessage {
  type: 'IMAGE_PROCESSING_ERROR';
  error: ImageProcessingError;
  imageSrc?: string;
  requestId?: string;
  context?: {
    processingMode: 'multimodal' | 'text-only';
    stage: 'fetch' | 'ai_request' | 'cache' | 'validation';
    retryAttempt?: number;
  };
  timestamp: number;
}

/**
 * Cache operation message for synchronization
 */
export interface CacheOperationMessage extends ExtensionMessage {
  type: 'CACHE_OPERATION';
  operation: 'get' | 'set' | 'clear' | 'cleanup' | 'sync';
  key?: string;
  data?: any;
  timestamp: number;
  metadata?: {
    imageSrc?: string;
    context?: string;
    imageHash?: string;
  };
}

/**
 * Message passing utilities for type-safe communication
 */

/**
 * Type guard to check if message is a multimodal request
 */
export function isMultimodalRequest(message: ExtensionMessage): message is MultimodalRequest {
  return message.type === 'MULTIMODAL_REQUEST';
}

/**
 * Type guard to check if message is a multimodal response
 */
export function isMultimodalResponse(message: ExtensionMessage): message is MultimodalResponse {
  return message.type === 'MULTIMODAL_RESPONSE';
}

/**
 * Type guard to check if message is a text-only request
 */
export function isTextOnlyRequest(message: ExtensionMessage): message is TextOnlyRequest {
  return message.type === 'TEXT_ONLY_REQUEST';
}

/**
 * Type guard to check if message is a text-only response
 */
export function isTextOnlyResponse(message: ExtensionMessage): message is TextOnlyResponse {
  return message.type === 'TEXT_ONLY_RESPONSE';
}

/**
 * Type guard to check if message is an image fetch request
 */
export function isFetchImageRequest(message: ExtensionMessage): message is FetchImageRequest {
  return message.type === 'FETCH_IMAGE';
}

/**
 * Type guard to check if message is an image fetch response
 */
export function isFetchImageResponse(message: ExtensionMessage): message is FetchImageResponse {
  return message.type === 'FETCH_IMAGE_RESPONSE';
}

/**
 * Type guard to check if message is an image processing status update
 */
export function isImageProcessingStatus(message: ExtensionMessage): message is ImageProcessingStatus {
  return message.type === 'IMAGE_PROCESSING_STATUS';
}

/**
 * Type guard to check if message is an image processing error
 */
export function isImageProcessingError(message: ExtensionMessage): message is ImageProcessingErrorDetails {
  return message.type === 'IMAGE_PROCESSING_ERROR';
}

/**
 * Type guard to check if message is a cache operation
 */
export function isCacheOperation(message: ExtensionMessage): message is CacheOperationMessage {
  return message.type === 'CACHE_OPERATION';
}

/**
 * Strongly typed message handlers for image alt text processing
 */
export interface ImageAltTextMessageHandlers {
  /**
   * Handle multimodal AI request
   */
  onMultimodalRequest?: (request: MultimodalRequest) => Promise<MultimodalResponse>;

  /**
   * Handle text-only AI request
   */
  onTextOnlyRequest?: (request: TextOnlyRequest) => Promise<TextOnlyResponse>;

  /**
   * Handle image fetch request
   */
  onFetchImageRequest?: (request: FetchImageRequest) => Promise<FetchImageResponse>;

  /**
   * Handle cache operations
   */
  onCacheOperation?: (operation: CacheOperationMessage) => Promise<void>;

  /**
   * Handle processing status updates
   */
  onStatusUpdate?: (status: ImageProcessingStatus) => void;

  /**
   * Handle processing errors
   */
  onError?: (error: ImageProcessingErrorDetails) => void;
}

/**
 * Image fetch options for controlling fetch behavior
 */
export interface ImageFetchOptions {
  timeout?: number;
  maxSize?: number;
  allowedContentTypes?: string[];
  validateSSL?: boolean;
  followRedirects?: boolean;
}

/**
 * Image validation result
 */
export interface ImageValidationResult {
  isValid: boolean;
  contentType?: string;
  size?: number;
  error?: string;
  warnings?: string[];
}

/**
 * Image fetch error types
 */
export type ImageFetchErrorType =
  | 'INVALID_URL'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'SIZE_EXCEEDED'
  | 'INVALID_CONTENT_TYPE'
  | 'SSL_ERROR'
  | 'BLOCKED_REQUEST'
  | 'UNKNOWN_ERROR';

/**
 * Image fetch error with enhanced details
 */
export interface ImageFetchError extends Error {
  type: ImageFetchErrorType;
  statusCode?: number;
  url?: string;
  retryable: boolean;
  details?: any;
}

// ===== FORM VALIDATION ENHANCEMENT TYPES =====

/**
 * Form validation issue detected during accessibility scanning
 */
export interface ValidationIssue {
  type: 'validation-issue';
  severity: 'low' | 'medium' | 'high';
  element: string; // CSS selector for base interface compatibility
  elementReference: HTMLElement; // Actual DOM element reference
  description: string;
  suggestion: string;
  location: string;
  xpath?: string;
  domPath?: string;
  // Form validation specific properties
  issue: 'missing-error' | 'error-not-associated' | 'error-not-visible' | 'error-not-clear' | 'error-timing';
  errorMessage: string;
  suggestedFix: string;
  associatedInput?: HTMLElement;
}

/**
 * Error association issue for form validation
 */
export interface ErrorAssociationIssue extends AccessibilityIssue {
  type: 'error-association-issue';
  inputElement: HTMLElement;
  errorElement: HTMLElement;
  associationMethod: 'aria-describedby' | 'aria-labelledby' | 'wrapping' | 'none' | 'insufficient';
  strength: number;
  suggestion: string;
  xpath?: string;
}

/**
 * Form validation analysis options
 */
export interface FormValidationAnalysisOptions {
  detectMissingErrors?: boolean;
  validateErrorAssociation?: boolean;
  checkErrorVisibility?: boolean;
  analyzeErrorTiming?: boolean;
  includeSuggestions?: boolean;
  customValidationRules?: ValidationRule[];
}

/**
 * Custom validation rule for enhanced analysis
 */
export interface ValidationRule {
  name: string;
  pattern: RegExp;
  message: string;
  severity: 'low' | 'medium' | 'high';
  category: 'format' | 'completeness' | 'consistency' | 'accessibility';
}

/**
 * Form validation cache entry
 */
export interface FormValidationCacheEntry extends BaseCacheEntry {
  validationIssues: ValidationIssue[];
  associationIssues: ErrorAssociationIssue[];
  timingIssues: ErrorTimingIssue[];
  url: string;
  formCount: number;
  totalInputs: number;
}

/**
 * Error timing issue for form validation
 */
export interface ErrorTimingIssue {
  element: HTMLElement;
  issue: 'immediate-validation' | 'missing-validation-timing' | 'inconsistent-timing';
  timing: string;
  suggestion: string;
  reasoning: string;
}

/**
 * Validation remediation suggestion
 */
export interface ValidationRemediation {
  element: HTMLElement;
  issue: string;
  remediation: string;
  suggestedFix: string;
  reasoning: string;
}

/**
 * Form validation processing statistics
 */
export interface FormValidationProcessingStats {
  totalProcessed: number;
  cacheHits: number;
  apiCalls: number;
  errors: number;
  averageProcessingTime: number;
  validationIssuesFound: number;
  associationIssuesFound: number;
  fixesGenerated: number;
  formsAnalyzed: number;
}