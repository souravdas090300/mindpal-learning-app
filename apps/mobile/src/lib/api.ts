// API Client for MindPal Backend
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  AuthResponse,
  User,
  Document,
  Flashcard,
  ApiError,
  AnalyticsOverview,
  AnalyticsPerformance,
  StudyTimeEntry,
  MasteryProgress,
  StudyRoom,
  SharedDocumentResponse,
  ReviewDueResponse,
} from '../types';

// EXPO_PUBLIC_* variables are inlined by Expo at build time.
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';

// Storage keys shared with the rest of the app.
const TOKEN_KEY = 'mindpal.auth.token'; // Secured via expo-secure-store
const LEGACY_TOKEN_KEY = 'token'; // Old AsyncStorage key, migrated on startup
const USER_KEY = 'user';

// Tokens must never be persisted in plaintext storage in production builds.
// A dev/test-only fallback keeps local development and tests workable.
const ALLOW_DEV_TOKEN_FALLBACK = __DEV__;

async function isSecureTokenStorageAvailable(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

async function removeStoredToken(): Promise<void> {
  if (await isSecureTokenStorageAvailable()) {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    } catch {
      // Ignore keychain errors; an in-memory logout still happens.
    }
  }
  try {
    await AsyncStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // Ignore storage errors.
  }
}

async function removeStoredUser(): Promise<void> {
  try {
    await AsyncStorage.removeItem(USER_KEY);
  } catch {
    // Ignore storage errors.
  }
}

async function readStoredToken(): Promise<string | null> {
  const secureAvailable = await isSecureTokenStorageAvailable();

  if (secureAvailable) {
    try {
      const stored = await SecureStore.getItemAsync(TOKEN_KEY);
      if (stored) return stored;
    } catch {
      // Fall through to legacy/memory handling below.
    }
  }

  // Older builds stored the token in AsyncStorage. Migrate it to SecureStore
  // when possible, and always drop the plaintext copy in production.
  let legacyToken: string | null = null;
  try {
    legacyToken = await AsyncStorage.getItem(LEGACY_TOKEN_KEY);
  } catch {
    legacyToken = null;
  }
  if (!legacyToken) return null;

  if (secureAvailable) {
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, legacyToken);
      await AsyncStorage.removeItem(LEGACY_TOKEN_KEY);
      return legacyToken;
    } catch {
      // SecureStore write failed: do not keep plaintext in production.
    }
  }

  try {
    await AsyncStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // Ignore storage errors.
  }
  return ALLOW_DEV_TOKEN_FALLBACK ? legacyToken : null;
}

async function persistToken(token: string): Promise<void> {
  if (await isSecureTokenStorageAvailable()) {
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
      return;
    } catch {
      // Graceful degradation: the in-memory token still works for this session.
    }
  }
  if (ALLOW_DEV_TOKEN_FALLBACK) {
    try {
      await AsyncStorage.setItem(LEGACY_TOKEN_KEY, token);
    } catch {
      // Ignore dev/test fallback errors.
    }
  }
}

// Debug log in development
if (__DEV__) {
  console.log('📱 API Base URL:', API_URL);
}

class ApiClient {
  private token: string | null = null;
  // Set on explicit logout so a failed keychain delete cannot resurrect the
  // session on the next getToken() call in the same app run.
  private tokenCleared = false;

  async initialize() {
    this.token = await readStoredToken();
    this.tokenCleared = false;
  }

  isAuthenticated(): boolean {
    return !!this.token;
  }

  getBaseUrl(): string {
    return API_URL;
  }

  async setToken(token: string) {
    this.token = token;
    this.tokenCleared = false;
    await persistToken(token);
  }

  async setUser(user: User | Partial<User>) {
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  async getUser(): Promise<User | null> {
    const stored = await AsyncStorage.getItem(USER_KEY);
    if (!stored) return null;
    try {
      return JSON.parse(stored) as User;
    } catch {
      return null;
    }
  }

  async getToken(): Promise<string | null> {
    if (this.tokenCleared) return null;

    // Read secure storage on every request so a token saved elsewhere is seen.
    // If storage is unavailable, keep the in-memory token for this session.
    const stored = await readStoredToken();
    if (stored !== null) this.token = stored;
    return this.token;
  }

  async clearToken() {
    this.token = null;
    this.tokenCleared = true;
    await removeStoredToken();
  }

  async clearCredentials() {
    this.token = null;
    this.tokenCleared = true;
    await Promise.all([removeStoredToken(), removeStoredUser()]);
  }

  private async persistAuth(response: AuthResponse) {
    await this.setToken(response.token);
    if (response.user) {
      await this.setUser(response.user);
    }
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = await this.getToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}/api${endpoint}`, {
      ...options,
      headers,
    });

    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      const error = data as ApiError | null;
      throw new Error(error?.error || `Request failed (${response.status})`);
    }

    return data as T;
  }

  /** Accepts either a bare object/array or a `{ [key]: value }` wrapper. */
  private unwrap<T>(data: unknown, key: string): T {
    if (data && typeof data === 'object' && key in data) {
      return (data as Record<string, unknown>)[key] as T;
    }
    return data as T;
  }

  private toArray<T>(data: unknown, key: string): T[] {
    if (Array.isArray(data)) return data as T[];
    return (this.unwrap<unknown[]>(data, key) || []) as T[];
  }

  // Auth endpoints
  async register(email: string, password: string, name: string): Promise<AuthResponse> {
    const response = await this.request<AuthResponse>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
    await this.persistAuth(response);
    return response;
  }

  async login(email: string, password: string): Promise<AuthResponse> {
    const response = await this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await this.persistAuth(response);
    return response;
  }

  async signup(email: string, password: string, name: string): Promise<AuthResponse> {
    return this.register(email, password, name);
  }

  /** Exchange a Google ID token for a MindPal JWT and persist the session. */
  async googleMobile(idToken: string): Promise<AuthResponse> {
    const data = await this.request<{
      success: boolean;
      token: string;
      user: User;
    }>('/auth/google/mobile', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });

    const response: AuthResponse = {
      token: data.token,
      user: {
        ...data.user,
        createdAt: data.user.createdAt || new Date().toISOString(),
      },
    };
    await this.persistAuth(response);
    return response;
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
    return this.request<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  async logout() {
    await this.clearCredentials();
  }

  // Document endpoints
  async getDocuments(): Promise<Document[]> {
    const data = await this.request<unknown>('/documents');
    return this.toArray<Document>(data, 'documents');
  }

  async getDocument(id: string): Promise<Document> {
    const data = await this.request<unknown>(`/documents/${encodeURIComponent(id)}`);
    return this.unwrap<Document>(data, 'document');
  }

  async createDocument(title: string, content: string): Promise<Document> {
    const data = await this.request<unknown>('/documents', {
      method: 'POST',
      body: JSON.stringify({ title, content }),
    });
    return this.unwrap<Document>(data, 'document');
  }

  async updateDocument(id: string, title?: string, content?: string): Promise<Document> {
    const data = await this.request<unknown>(`/documents/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ title, content }),
    });
    return this.unwrap<Document>(data, 'document');
  }

  async deleteDocument(id: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(`/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  // Flashcard endpoints
  async getDueFlashcards(): Promise<Flashcard[]> {
    const data = await this.request<ReviewDueResponse>('/reviews/due');
    return data.flashcards || [];
  }

  async getReviewsDue(): Promise<ReviewDueResponse> {
    return this.request<ReviewDueResponse>('/reviews/due');
  }

  async getDocumentFlashcards(documentId: string): Promise<Flashcard[]> {
    const data = await this.request<unknown>(
      `/flashcards/${encodeURIComponent(documentId)}`
    );
    return this.unwrap<Flashcard[]>(data, 'flashcards') || [];
  }

  async generateFlashcards(documentId: string): Promise<Flashcard[]> {
    const data = await this.request<unknown>(
      `/flashcards/generate/${encodeURIComponent(documentId)}`,
      { method: 'POST' }
    );
    return this.unwrap<Flashcard[]>(data, 'flashcards') || [];
  }

  async reviewFlashcard(id: string, quality: number, timeSpent = 0): Promise<Flashcard> {
    const data = await this.request<unknown>(`/reviews/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: JSON.stringify({ quality, timeSpent }),
    });
    return this.unwrap<Flashcard>(data, 'flashcard');
  }

  async getReviewStats(): Promise<unknown> {
    return this.request<unknown>('/reviews/stats');
  }

  async getReviewHistory(limit = 50): Promise<unknown> {
    return this.request<unknown>(`/reviews/history?limit=${limit}`);
  }

  // Sharing endpoints
  async getSharedDocument(token: string): Promise<SharedDocumentResponse> {
    return this.request<SharedDocumentResponse>(
      `/sharing/public/${encodeURIComponent(token)}`
    );
  }

  async getSharedWithMe(): Promise<Document[]> {
    const data = await this.request<unknown>('/sharing/shared-with-me');
    return this.toArray<Document>(data, 'documents');
  }

  // Study room endpoints
  async getStudyRooms(): Promise<StudyRoom[]> {
    const data = await this.request<unknown>('/study-rooms');
    return this.toArray<StudyRoom>(data, 'rooms');
  }

  async createStudyRoom(room: {
    name: string;
    description?: string;
    isPublic?: boolean;
    maxParticipants?: number;
  }): Promise<StudyRoom> {
    const data = await this.request<unknown>('/study-rooms', {
      method: 'POST',
      body: JSON.stringify(room),
    });
    return this.unwrap<StudyRoom>(data, 'room');
  }

  // Analytics endpoints
  async getAnalyticsOverview(): Promise<AnalyticsOverview> {
    return this.request<AnalyticsOverview>('/analytics/overview');
  }

  async getStudyTime(days = 30): Promise<StudyTimeEntry[]> {
    const data = await this.request<unknown>(`/analytics/study-time?days=${days}`);
    return this.toArray<StudyTimeEntry>(data, 'studyTime');
  }

  async getMasteryProgress(): Promise<MasteryProgress> {
    return this.request<MasteryProgress>('/analytics/mastery-progress');
  }

  async getAnalyticsPerformance(days = 30): Promise<AnalyticsPerformance> {
    return this.request<AnalyticsPerformance>(`/analytics/performance?days=${days}`);
  }

  async getActivityHeatmap(): Promise<Array<{ date: string; count: number }>> {
    const data = await this.request<unknown>('/analytics/activity-heatmap');
    return this.toArray<{ date: string; count: number }>(data, 'activity');
  }

  async getStudyStreak(): Promise<{
    currentStreak: number;
    longestStreak: number;
    lastReviewDate: string | null;
  }> {
    return this.request<{
      currentStreak: number;
      longestStreak: number;
      lastReviewDate: string | null;
    }>('/analytics/streak');
  }
}

export const api = new ApiClient();
export const apiClient = api; // Alias for compatibility
