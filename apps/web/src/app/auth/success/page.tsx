/**
 * Authentication Success Page
 * 
 * Handles the OAuth callback and redirects to dashboard
 */

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface JwtPayload {
  userId?: string;
  email?: string;
  exp?: number;
}

function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const payload = parts[1];
    if (!payload) return null;

    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
    const decoded = JSON.parse(new TextDecoder().decode(bytes));
    return decoded && typeof decoded === 'object' ? decoded as JwtPayload : null;
  } catch {
    return null;
  }
}

/** Only accept a JWT we can actually use: it must identify a user and not be expired. */
function getValidPayload(token: string): JwtPayload | null {
  const payload = decodeJwtPayload(token);
  if (!payload || !payload.userId) return null;
  if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
    return null;
  }
  return payload;
}

export default function AuthSuccess() {
  const router = useRouter();
  const [message, setMessage] = useState('Processing your login...');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');

    // Scrub the token from the address bar / browser history immediately.
    // Any unrelated query parameters are preserved.
    params.delete('token');
    const remainingQuery = params.toString();
    const cleanUrl = `${window.location.pathname}${
      remainingQuery ? `?${remainingQuery}` : ''
    }${window.location.hash}`;
    window.history.replaceState(window.history.state, '', cleanUrl);

    const fail = (text: string) => {
      setMessage(text);
      setTimeout(() => {
        router.push('/');
      }, 3000);
    };

    if (!token) {
      fail('Authentication failed. No token received.');
      return;
    }

    const payload = getValidPayload(token);
    if (!payload) {
      fail('Authentication failed. Invalid or expired token.');
      return;
    }

    try {
      // Store token in localStorage
      localStorage.setItem('token', token);

      // Derive the user from the JWT payload so the dashboard can render it
      localStorage.setItem('user', JSON.stringify({
        id: payload.userId,
        email: payload.email,
        name: payload.email,
      }));
    } catch {
      fail('Authentication failed. Could not save your session.');
      return;
    }

    setMessage('Login successful! Redirecting...');

    // Redirect to dashboard after 1 second
    setTimeout(() => {
      router.push('/dashboard');
    }, 1000);
  }, [router]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white p-8 rounded-lg shadow-lg text-center">
        <div className="mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-blue-100 mb-4">
            <svg 
              className="w-8 h-8 text-blue-600" 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path 
                strokeLinecap="round" 
                strokeLinejoin="round" 
                strokeWidth={2} 
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" 
              />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Authentication</h1>
          <p className="text-gray-600">{message}</p>
        </div>
        
        <div className="flex justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </div>
    </div>
  );
}
