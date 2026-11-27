/**
 * Shared Documents Screen
 *
 * Lets a user open a document shared with them by pasting a share link or token.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { api } from '../lib/api';
import { SharedDocumentResponse } from '../types';

/** Accepts a raw token, a /shared/:token link, or a URL with query params. */
const extractShareToken = (value: string): string => {
  const withoutQuery = value.trim().split(/[?#]/)[0];
  const segments = withoutQuery.split('/').filter(Boolean);
  const token = segments[segments.length - 1] || '';
  try {
    return decodeURIComponent(token);
  } catch {
    return token;
  }
};

export default function SharedScreen() {
  const [shareInput, setShareInput] = useState('');
  const [shared, setShared] = useState<SharedDocumentResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLoad = async () => {
    const token = extractShareToken(shareInput);
    if (!token) {
      Alert.alert('Error', 'Enter a share token or paste a share link');
      return;
    }

    setLoading(true);
    try {
      const data = await api.getSharedDocument(token);
      setShared(data);
    } catch (error) {
      setShared(null);
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'Failed to load shared document'
      );
    } finally {
      setLoading(false);
    }
  };

  const document = shared?.document;

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>👥 Shared With Me</Text>
        <Text style={styles.headerSubtitle}>Open a document shared by a link</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Share token or link</Text>
        <TextInput
          style={styles.input}
          value={shareInput}
          onChangeText={setShareInput}
          placeholder="Paste a share token or link"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleLoad}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Open Shared Document</Text>
          )}
        </TouchableOpacity>
      </View>

      {document ? (
        <View style={styles.documentCard}>
          <Text style={styles.documentTitle}>{document.title}</Text>
          <Text style={styles.meta}>
            Permission: {shared?.permission || 'view'}
            {shared?.sharedAt
              ? ` · Shared ${new Date(shared.sharedAt).toLocaleDateString()}`
              : ''}
          </Text>

          {document.summary ? (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryText}>{document.summary}</Text>
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>📄 Content</Text>
          <Text style={styles.contentText}>{document.content}</Text>

          {document.flashcards && document.flashcards.length > 0 ? (
            <View style={styles.flashcards}>
              <Text style={styles.sectionTitle}>
                🎴 Flashcards ({document.flashcards.length})
              </Text>
              {document.flashcards.map((card) => (
                <View key={card.id} style={styles.flashcard}>
                  <Text style={styles.question}>Q: {card.question}</Text>
                  <Text style={styles.answer}>A: {card.answer}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyTitle}>No Shared Document Open</Text>
          <Text style={styles.emptyText}>
            Paste a share token or link above to view a document that someone
            shared with you.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  header: {
    paddingVertical: 60,
    paddingHorizontal: 20,
    backgroundColor: '#3b82f6',
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#bfdbfe',
  },
  section: {
    padding: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    marginBottom: 12,
  },
  button: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  documentCard: {
    margin: 16,
    padding: 20,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  documentTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },
  meta: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  summaryBox: {
    backgroundColor: '#eff6ff',
    borderLeftWidth: 4,
    borderLeftColor: '#3b82f6',
    borderRadius: 8,
    padding: 12,
    marginBottom: 20,
  },
  summaryText: {
    fontSize: 15,
    color: '#1e40af',
    lineHeight: 22,
  },
  contentText: {
    fontSize: 16,
    color: '#374151',
    lineHeight: 24,
  },
  flashcards: {
    marginTop: 24,
  },
  flashcard: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f9fafb',
    marginBottom: 8,
  },
  question: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  answer: {
    fontSize: 15,
    color: '#4b5563',
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
  },
});
