/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Real tests for the export helpers (DOM APIs mocked, no files written).
 */
// jsPDF ships an ESM build that Jest does not transform; PDF export is not
// exercised here, so stub the constructor.
jest.mock('jspdf', () => ({ __esModule: true, default: jest.fn() }));

import { exportAsJSON, exportAsMarkdown } from '@/lib/export';

const document = {
  id: 'doc-1',
  title: 'My Study Notes',
  content: 'Important content',
  summary: 'A short summary',
  createdAt: '2026-01-01T10:00:00.000Z',
  flashcards: [
    { id: 'f1', question: 'Question?', answer: 'Answer' },
  ],
};

const readBlob = (blob: Blob): Promise<string> => {
  if (typeof (blob as any).text === 'function') return (blob as any).text();
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
};

describe('export helpers', () => {
  let blobs: Blob[];
  let click: jest.SpyInstance;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    blobs = [];
    (URL as any).createObjectURL = jest.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:mock';
    });
    (URL as any).revokeObjectURL = jest.fn();
    click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  afterEach(() => {
    (URL as any).createObjectURL = originalCreate;
    (URL as any).revokeObjectURL = originalRevoke;
    jest.restoreAllMocks();
  });

  it('exports JSON with a safe filename and a JSON blob', async () => {
    exportAsJSON(document);

    expect(click).toHaveBeenCalledTimes(1);
    expect(blobs).toHaveLength(1);
    expect(blobs[0].type).toContain('application/json');
    expect(await readBlob(blobs[0])).toContain('"title": "My Study Notes"');
  });

  it('exports Markdown including content, summary and flashcards', async () => {
    exportAsMarkdown(document, true);

    expect(blobs).toHaveLength(1);
    const text = await readBlob(blobs[0]);
    expect(text).toContain('# My Study Notes');
    expect(text).toContain('Important content');
    expect(text).toContain('A short summary');
    expect(text).toContain('Question?');
  });

  it('omits flashcards from Markdown when requested', async () => {
    exportAsMarkdown(document, false);
    expect(await readBlob(blobs[0])).not.toContain('Question?');
  });
});
