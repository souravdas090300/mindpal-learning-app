/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Real tests for the web REST client. fetch is mocked; no network is used.
 */
import { apiClient } from '@/lib/api';

const sampleUser = { id: 'u1', email: 'test@example.com', name: 'Test' };

describe('apiClient', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    localStorage.clear();
    fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const jsonResponse = (body: unknown, ok = true, status = 200) =>
    Promise.resolve({
      ok,
      status,
      json: () => Promise.resolve(body),
    });

  it('stores the token and user after login and sends them on later requests', async () => {
    fetchMock.mockImplementation(() => jsonResponse({ user: sampleUser, token: 'jwt-token' }));

    await apiClient.login('test@example.com', 'password');

    expect(localStorage.getItem('token')).toBe('jwt-token');
    expect(JSON.parse(localStorage.getItem('user') || '{}')).toEqual(sampleUser);

    await apiClient.getDocuments();
    const [, init] = fetchMock.mock.calls[1];
    expect(init.headers['Authorization']).toBe('Bearer jwt-token');
    expect(fetchMock.mock.calls[1][0]).toContain('/api/documents');
  });

  it('reads a token written directly to localStorage', async () => {
    localStorage.setItem('token', 'external-token');
    fetchMock.mockImplementation(() => jsonResponse([]));

    const client = new (apiClient.constructor as any)();
    await client.getDocuments();

    expect(fetchMock.mock.calls[0][1].headers['Authorization']).toBe('Bearer external-token');
  });

  it('unwraps { document } from createDocument', async () => {
    const document = { id: 'd1', title: 'Notes', content: 'Body', summary: null };
    fetchMock.mockImplementation(() => jsonResponse({ document }, true, 201));

    await expect(apiClient.createDocument('Notes', 'Body')).resolves.toEqual(document);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/documents');
  });

  it('unwraps { flashcards } from getFlashcards', async () => {
    const flashcards = [{ id: 'f1', question: 'Q?', answer: 'A' }];
    fetchMock.mockImplementation(() => jsonResponse({ flashcards }));

    await expect(apiClient.getFlashcards('d1')).resolves.toEqual(flashcards);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/flashcards/d1');
  });

  it('throws a useful error for non-2xx responses', async () => {
    fetchMock.mockImplementation(() => jsonResponse({ error: 'Invalid credentials' }, false, 401));

    await expect(apiClient.login('bad@example.com', 'wrong')).rejects.toThrow('Invalid credentials');
  });

  it('clears both token and user on logout', () => {
    localStorage.setItem('token', 't');
    localStorage.setItem('user', JSON.stringify(sampleUser));
    apiClient.clearToken();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });
});
