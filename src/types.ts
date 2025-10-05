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
  scanType: 'full' | 'images' | 'forms' | 'links' | 'headings';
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
  scanType: 'full' | 'images' | 'forms' | 'links' | 'headings';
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
export interface AltTextCacheEntry {
  altText: string;
  confidence: number;
  context: string;
  imageSrc: string;
  domain: string;
  timestamp: number;
  expiresAt: number;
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
export interface FormLabelCacheEntry {
  label: string;
  confidence: number;
  context: string;
  inputType: string;
  formContext: FormContext;
  domain: string;
  timestamp: number;
  expiresAt: number;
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
export interface LinkButtonCacheEntry {
  ariaLabel: string;
  confidence: number;
  analysisMethod: string;
  patternUsed: string;
  context: string;
  href?: string;
  domain: string;
  timestamp: number;
  expiresAt: number;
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