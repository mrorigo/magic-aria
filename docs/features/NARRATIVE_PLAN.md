# 🎭 Narrative Script Feature Implementation Plan

## Overview

The Narrative Script feature extends Magic ARIA's accessibility enhancements by providing an AI-powered narrative layer that transforms web content into well-structured, screen-reader-friendly scripts. This document outlines the technical implementation plan and integration with existing Magic ARIA systems.

## Integration Points with Existing Codebase

### 1. AI Service Integration
```typescript
// Extends existing ai-service.ts
interface NarrativeGenerationRequest {
  pageContent: string
  structure: PageStructure
  style: 'formal' | 'casual' | 'descriptive'
  contextElements: ContextElementInfo[]
}

class NarrativeService extends AIService {
  async generateNarrativeScript(request: NarrativeGenerationRequest): Promise<ScriptResult> {
    // Leverages existing AI session management and retry logic
    return this.executeWithRetry(async () => {
      const session = await this.createSession()
      return session.generateScript(request)
    })
  }
}
```

### 2. Enhanced DOM Analysis
```typescript
// Analyzes already-enhanced DOM structure
class ContentAnalyzer {
  async analyzePage(): Promise<PageAnalysis> {
    return {
      structure: await this.analyzeEnhancedStructure(),
      landmarks: this.gatherLandmarks(),
      ariaElements: this.collectAriaElements(),
      navigationFlow: this.determineNavigationFlow()
    }
  }

  private analyzeEnhancedStructure(): PageStructure {
    // Work with already-enhanced DOM elements
    // All ARIA attributes, alt texts, and labels are already in place
    return {
      headings: this.extractHeadingHierarchy(),
      forms: this.extractEnhancedForms(),
      contentSections: this.identifyContentSections(),
      landmarks: this.mapLandmarkRegions()
    }
  }

  private extractHeadingHierarchy(): HeadingStructure[] {
    // Use existing heading hierarchy, already validated and fixed
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    return Array.from(headings).map(heading => ({
      level: parseInt(heading.tagName[1]),
      text: heading.textContent || '',
      context: this.getElementContext(heading)
    }))
  }

  private extractEnhancedForms(): FormStructure[] {
    // Work with forms that already have proper labels and ARIA attributes
    const forms = document.querySelectorAll('form')
    return Array.from(forms).map(form => ({
      purpose: form.getAttribute('aria-label') || '',
      fields: this.getEnhancedFormFields(form),
      structure: this.getFormLayout(form)
    }))
  }
}
```

## Implementation Phases

### Phase 1: Core Infrastructure (2 weeks)

1. **Narrative Service Implementation**
   - Create `src/narrative-script-generator.ts`
   - Implement core narrative generation logic
   - Integrate with existing AIService
   - Add caching layer for generated scripts

2. **Content Analysis Enhancement**
   - Extend existing analyzers to support narrative context
   - Implement page structure analysis
   - Create content prioritization system

3. **Basic UI Components**
   - Create `src/ui/script-controls.ts`
   - Implement floating control panel
   - Add basic navigation controls

### Phase 2: UI and Controls (2 weeks)

1. **Enhanced UI Implementation**
   - Create `src/ui/script-display.ts`
   - Implement section highlighting
   - Add customization controls
   - Create responsive layout

2. **Navigation System**
   - Implement keyboard shortcuts
   - Add section jumping
   - Create progress tracking

3. **Settings Management**
   - Create user preferences system
   - Implement style customization
   - Add performance options

### Phase 3: Integration and Polish (2 weeks)

1. **Chrome Extension Integration**
   - Update manifest.json
   - Add background script handlers
   - Implement content script injection

2. **Performance Optimization**
   - Implement progressive loading
   - Add caching system
   - Optimize DOM operations

3. **Testing and Refinement**
   - Add unit tests
   - Perform accessibility testing
   - Optimize performance

## File Structure Updates

```
src/
  narrative/
    narrative-script-generator.ts   # Core narrative generation
    content-analyzer.ts            # Enhanced content analysis
    script-cache.ts               # Script caching system
  ui/
    script-controls.ts            # Control panel UI
    script-display.ts            # Script display component
    script-navigation.ts         # Navigation system
  types/
    narrative-types.ts           # Type definitions
    ui-types.ts                 # UI-related types
```

## New Type Definitions

```typescript
// src/types/narrative-types.ts

interface ScriptSection {
  id: string
  title: string
  content: string
  priority: number
  landmark?: string
  context?: {
    precedingContent: string
    followingContent: string
    relatedElements: string[]
  }
}

interface ScriptGenerationOptions {
  style: 'formal' | 'casual' | 'descriptive'
  includeContext: boolean
  priorityElements: string[]
  maxSectionLength: number
}

interface ScriptResult {
  sections: ScriptSection[]
  metadata: {
    generationTime: number
    confidence: number
    wordCount: number
    readingTime: number
  }
}
```

## Extension Updates

### manifest.json Additions
```json
{
  "permissions": [
    "storage",
    "activeTab"
  ],
  "web_accessible_resources": [
    {
      "resources": [
        "ui/script-controls.css",
        "ui/icons/*"
      ],
      "matches": ["<all_urls>"]
    }
  ]
}
```

## Integration with Existing Features

### 1. Form Analysis Integration
```typescript
// Enhance existing FormAnalyzer
class FormAnalyzer {
  // Add narrative context support
  async getNarrativeContext(form: HTMLFormElement): Promise<FormNarrativeContext> {
    const analysis = await this.analyzeForm(form)
    return {
      purpose: this.inferFormPurpose(analysis),
      structure: this.getFormStructure(form),
      interactionFlow: this.analyzeInteractionFlow(analysis)
    }
  }
}
```

### 2. Heading Structure Integration
```typescript
// Enhance HeadingAnalyzer
class HeadingAnalyzer {
  // Add narrative structure support
  async getNarrativeStructure(): Promise<DocumentStructure> {
    const headings = await this.analyzeHeadings()
    return {
      sections: this.createLogicalSections(headings),
      flow: this.analyzeContentFlow(headings)
    }
  }
}
```

## Performance Considerations

1. **Progressive Generation**
   - Generate scripts in chunks
   - Prioritize visible content
   - Cache generated sections

2. **Resource Management**
   - Implement cleanup for unused scripts
   - Optimize memory usage
   - Handle tab switching

3. **Background Processing**
   - Use Web Workers for analysis
   - Implement request queuing
   - Add rate limiting

## Testing Strategy

1. **Unit Tests**
```typescript
// tests/narrative/script-generator.test.ts
describe('NarrativeScriptGenerator', () => {
  test('generates coherent sections', async () => {
    const generator = new NarrativeScriptGenerator()
    const result = await generator.generateScript(mockPage)
    expect(result.sections).toBeValidSections()
  })
})
```

2. **Integration Tests**
```typescript
// tests/integration/narrative-system.test.ts
describe('NarrativeSystem', () => {
  test('integrates with existing analyzers', async () => {
    const system = new NarrativeSystem()
    const result = await system.analyze(mockPage)
    expect(result).toIncludeAllContentTypes()
  })
})
```

## Accessibility Requirements

1. **WCAG Compliance**
   - Ensure ARIA labels on all controls
   - Maintain keyboard navigation
   - Support high contrast modes

2. **Screen Reader Optimization**
   - Clear element roles
   - Logical tab order
   - Status announcements

## Future Considerations

1. **Feature Extensions**
   - Customizable narrative styles
   - User-defined navigation paths
   - Content summarization options

2. **Performance Enhancements**
   - Predictive script generation
   - Smart caching strategies
   - Background processing optimization

## Timeline and Milestones

### Week 1-2: Core Infrastructure
- [ ] Basic narrative generation
- [ ] Content analysis integration
- [ ] Initial UI components

### Week 3-4: UI Development
- [ ] Complete control panel
- [ ] Navigation system
- [ ] Settings management

### Week 5-6: Integration
- [ ] Chrome extension integration
- [ ] Performance optimization
- [ ] Testing and refinement

## Resources Required

1. **Development**
   - 1 Senior Frontend Developer
   - 1 AI/ML Engineer
   - 1 UX Designer

2. **Testing**
   - Accessibility Expert
   - QA Engineer
   - Screen Reader Users for Testing

## Success Metrics

1. **Performance**
   - Script generation < 2s
   - UI response < 100ms
   - Memory usage < 50MB

2. **Quality**
   - 95% accuracy in content structure
   - 90% user satisfaction
   - WCAG 2.1 AAA compliance

## Conclusion

This implementation plan provides a comprehensive roadmap for integrating the Narrative Script feature into the existing Magic ARIA codebase. The plan leverages existing components while introducing new capabilities for enhanced accessibility support. The phased approach ensures stable deployment while maintaining high performance and accessibility standards.