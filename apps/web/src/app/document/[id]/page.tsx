'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import ReactMarkdown from 'react-markdown'
import { apiClient } from '@/lib/api'

interface Document {
  id: string
  title: string
  content: string
  summary: string | null
  createdAt: string
}

interface Flashcard {
  id: string
  question: string
  answer: string
}

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [document, setDocument] = useState<Document | null>(null)
  const [flashcards, setFlashcards] = useState<Flashcard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      router.push('/login')
      setLoading(false)
      return
    }

    const loadDocument = async () => {
      try {
        const [doc, cards] = await Promise.all([
          apiClient.getDocument(params.id),
          apiClient.getFlashcards(params.id),
        ])
        setDocument(doc)
        setFlashcards(cards || [])
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to load document'
        if (/not found|404/i.test(message)) {
          setNotFound(true)
        } else {
          setError(message)
        }
      } finally {
        setLoading(false)
      }
    }

    loadDocument()
  }, [params.id, router])

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading document...</p>
        </div>
      </div>
    )
  }

  if (error && !document) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <div className="text-5xl mb-4">⚠️</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Something went wrong</h1>
          <p className="text-red-600 mb-6">{error}</p>
          <Link
            href="/dashboard"
            className="inline-block px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg font-semibold hover:opacity-90 transition"
          >
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  if (notFound || !document) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <div className="text-5xl mb-4">📄</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Document not found</h1>
          <p className="text-gray-600 mb-6">
            This document may have been deleted or you may not have access to it.
          </p>
          <Link
            href="/dashboard"
            className="inline-block px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg font-semibold hover:opacity-90 transition"
          >
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link href="/dashboard" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
            ← Back to Dashboard
          </Link>
          <Link
            href="/dashboard/review"
            className="px-4 py-2 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-lg font-semibold hover:opacity-90 transition"
          >
            🎴 Review Flashcards
          </Link>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 px-4 py-3 rounded-lg text-sm">
            {error}
          </div>
        )}

        <section className="bg-white rounded-xl shadow-md p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{document.title}</h1>
          {document.createdAt && (
            <p className="text-sm text-gray-500 mb-6">
              Created {new Date(document.createdAt).toLocaleDateString()}
            </p>
          )}

          {document.summary && (
            <div className="mb-6 p-4 bg-blue-50 rounded-lg">
              <h2 className="font-bold text-blue-900 mb-2">📝 AI Summary</h2>
              <p className="text-blue-800">{document.summary}</p>
            </div>
          )}

          <div>
            <h2 className="font-bold text-gray-800 mb-3">📄 Content</h2>
            <div className="prose max-w-none text-gray-700">
              <ReactMarkdown>{document.content}</ReactMarkdown>
            </div>
          </div>
        </section>

        <section className="bg-white rounded-xl shadow-md p-8">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            🎴 Flashcards ({flashcards.length})
          </h2>
          {flashcards.length === 0 ? (
            <p className="text-gray-500">No flashcards have been generated for this document yet.</p>
          ) : (
            <div className="space-y-3">
              {flashcards.map((card, index) => (
                <div key={card.id} className="p-4 bg-purple-50 rounded-lg">
                  <p className="font-semibold text-purple-900 mb-2">Q{index + 1}: {card.question}</p>
                  <p className="text-purple-800">A: {card.answer}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
