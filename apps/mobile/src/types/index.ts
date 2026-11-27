// Type definitions for MindPal mobile app
import type { NavigatorScreenParams } from '@react-navigation/native';

export interface User {
  id: string;
  email: string;
  name: string | null;
  createdAt?: string;
  avatar?: string | null;
}

export interface Document {
  id: string;
  title: string;
  content: string;
  summary: string | null;
  userId: string;
  createdAt: string;
  flashcards?: Flashcard[];
}

export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  documentId: string;
  nextReview: string;
  interval: number;
  easeFactor: number;
  reviewCount: number;
  createdAt: string;
  document?: {
    id: string;
    title: string;
  };
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface ApiError {
  error: string;
}

export interface ReviewDueResponse {
  flashcards: Flashcard[];
  stats: Record<string, number>;
  message: string;
}

export interface AnalyticsOverview {
  documents: number;
  flashcards: number;
  reviews: number;
  masteredCards: number;
  totalStudyTime: number;
  currentStreak: number;
  longestStreak: number;
}

export interface AnalyticsPerformance {
  averageQuality: number | string;
  averageTime: number;
  totalReviews: number;
  accuracy: number;
}

export interface StudyTimeEntry {
  date: string;
  minutes: number;
}

export interface MasteryProgress {
  new: number;
  learning: number;
  familiar: number;
  mastered: number;
}

export interface SharedDocumentResponse {
  document: Document;
  permission: string;
  sharedAt: string;
}

export interface StudyRoom {
  id: string;
  name: string;
  description?: string | null;
  creator_id?: string;
  is_public?: boolean;
  activeUsers?: number;
}

// Navigation types
export type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  Main: NavigatorScreenParams<TabParamList> | undefined;
  CreateDocument: undefined;
  DocumentDetail: { documentId: string };
};

// Bottom Tab Navigation types
export type TabParamList = {
  HomeTab: undefined;
  ReviewTab: undefined;
  AnalyticsTab: undefined;
  SharedTab: undefined;
  ProfileTab: undefined;
};
