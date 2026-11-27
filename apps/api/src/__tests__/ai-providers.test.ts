/**
 * Real tests for the AI provider factory (no network calls).
 */
import { AIProviderFactory } from '../lib/ai-providers';

describe('AIProviderFactory', () => {
  it.each([
    ['gemini', 'gemini-2.5-flash'],
    ['google', 'gemini-2.5-flash'],
    ['openai', 'gpt-4o-mini'],
    ['gpt', 'gpt-4o-mini'],
    ['claude', 'claude-3-5-sonnet-20241022'],
    ['deepseek', 'deepseek-chat'],
  ])('creates %s with the expected default model', (provider, model) => {
    const instance = AIProviderFactory.create(provider);
    expect(instance.getModel()).toBe(model);
    expect(instance.getName().length).toBeGreaterThan(0);
  });

  it('honours an explicit model override', () => {
    expect(AIProviderFactory.create('openai', 'gpt-4o').getModel()).toBe('gpt-4o');
  });

  it('falls back to Gemini for an unknown provider', () => {
    expect(AIProviderFactory.create('unknown-provider').getModel()).toBe('gemini-2.5-flash');
  });

  it('ignores models outside the server-side allowlist', () => {
    expect(AIProviderFactory.create('openai', 'gpt-999-super-expensive').getModel()).toBe('gpt-4o-mini');
  });

  it('lists the supported providers', () => {
    const providers = AIProviderFactory.getAvailableProviders();
    const ids = providers.map((p) => p.id);
    expect(ids).toContain('gemini');
    expect(ids).toContain('openai');
    expect(ids).toContain('claude');
    expect(ids).toContain('deepseek');
  });
});
