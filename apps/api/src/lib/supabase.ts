/**
 * Supabase server-side database client.
 *
 * Server code uses the service-role key only. The anon key is public by design
 * and must never be used for privileged operations: Row Level Security is
 * enabled on every app table, and the service role is expected to bypass it.
 *
 * @requires SUPABASE_URL
 * @requires SUPABASE_SERVICE_ROLE_KEY
 * @see https://supabase.com/docs
 */

import { createClient } from '@supabase/supabase-js';
import { getEnv } from './env';

const supabaseUrl = getEnv('SUPABASE_URL');
const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error(
    'Missing Supabase configuration: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required'
  );
}

/** Client used by all server-side database operations. */
export const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ============================================================================
// TypeScript Database Types
// ============================================================================

/**
 * User Interface
 * Represents a user account in the system
 */
export interface User {
  /** Unique user identifier (CUID format) */
  id: string;
  
  /** User's email address (used for login) */
  email: string;
  
  /** Hashed password (bcrypt) - never sent to client */
  password: string;
  
  /** Optional display name */
  name: string | null;
  
  /** Account creation timestamp */
  created_at: string;
  
  /** Last update timestamp */
  updated_at: string;
}

/**
 * Document Interface
 * Represents a user-created document with AI-generated content
 */
export interface Document {
  /** Unique document identifier (CUID format) */
  id: string;
  
  /** Foreign key to users table */
  user_id: string;
  
  /** Document title */
  title: string;
  
  /** Full document content/text */
  content: string;
  
  /** AI-generated summary (nullable until AI processes it) */
  summary: string | null;
  
  /** Creation timestamp */
  created_at: string;
  
  /** Last update timestamp */
  updated_at: string;
}

/**
 * Flashcard Interface
 * Represents an educational flashcard generated from document content
 */
export interface Flashcard {
  /** Unique flashcard identifier (CUID format) */
  id: string;
  
  /** Foreign key to documents table */
  document_id: string;
  
  /** Flashcard question text */
  question: string;
  
  /** Flashcard answer text */
  answer: string;
  
  /** Creation timestamp */
  created_at: string;
}
