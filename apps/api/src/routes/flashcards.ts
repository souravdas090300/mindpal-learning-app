import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticateToken, AuthRequest } from '../lib/auth';
import { calculateNextReview, generateFlashcards } from '../lib/ai';
import { supabase } from '../lib/supabase';
import { createId } from '@paralleldrive/cuid2';
import { aiLimiter } from '../middleware/rate-limit';
import { routeParam } from '../lib/params';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Get all flashcards due for review
router.get('/due', async (req: AuthRequest, res) => {
  try {
    const userId = req.user?.userId;

    // Get all flashcards from user's documents that are due for review
    const flashcards = await prisma.flashcard.findMany({
      where: {
        document: { userId },
        nextReview: { lte: new Date() },
      },
      include: {
        document: { select: { id: true, title: true } },
      },
      orderBy: { nextReview: 'asc' },
    });

    res.json(flashcards);
  } catch (error) {
    console.error('Error fetching due flashcards:', error);
    res.status(500).json({ error: 'Failed to fetch due flashcards' });
  }
});

// Review a flashcard (submit quality rating)
router.post('/:id/review', async (req: AuthRequest, res) => {
  try {
    const id = routeParam(req.params.id);
    const { quality } = req.body; // 0-5 scale
    const userId = req.user?.userId;

    if (quality === undefined || quality < 0 || quality > 5) {
      return res.status(400).json({ error: 'Quality must be between 0 and 5' });
    }

    // Get flashcard and verify it belongs to user's document
    const flashcard = await prisma.flashcard.findFirst({
      where: {
        id,
        document: { userId },
      },
    });

    if (!flashcard) {
      return res.status(404).json({ error: 'Flashcard not found' });
    }

    // Calculate next review using SM-2 algorithm
    const { nextReview, newEaseFactor, newInterval } = calculateNextReview(
      quality,
      flashcard.easeFactor,
      flashcard.interval
    );

    // Update flashcard
    const updatedFlashcard = await prisma.flashcard.update({
      where: { id },
      data: {
        easeFactor: newEaseFactor,
        interval: newInterval,
        nextReview,
        reviewCount: flashcard.reviewCount + 1,
      },
    });

    res.json(updatedFlashcard);
  } catch (error) {
    console.error('Error reviewing flashcard:', error);
    res.status(500).json({ error: 'Failed to review flashcard' });
  }
});

// Regenerate flashcards for an existing document
router.post('/generate/:documentId', aiLimiter, async (req: AuthRequest, res) => {
  try {
    const documentId = routeParam(req.params.documentId);
    const userId = req.user?.userId;

    const { data: document } = await supabase
      .from('documents')
      .select('id, title, content')
      .eq('id', documentId)
      .eq('userId', userId)
      .single();

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    // Generate before deleting so failures leave the existing cards intact.
    const generated = await generateFlashcards(document.content);
    const rows = generated.map((fc) => ({
      id: createId(),
      documentId,
      userId,
      question: fc.question,
      answer: fc.answer,
      createdAt: new Date().toISOString(),
    }));

    const { error: deleteError } = await supabase
      .from('flashcards')
      .delete()
      .eq('documentId', documentId);
    if (deleteError) throw deleteError;

    if (rows.length > 0) {
      const { error: insertError } = await supabase.from('flashcards').insert(rows);
      if (insertError) throw insertError;
    }

    res.json({ flashcards: rows });
  } catch (error) {
    console.error('Error generating flashcards:', error);
    res.status(500).json({ error: 'Failed to generate flashcards' });
  }
});

// Get flashcards for a specific document
const getDocumentFlashcards = async (req: AuthRequest, res: Response) => {
  try {
    const documentId = routeParam(req.params.documentId);
    const userId = req.user?.userId;

    // Verify document belongs to user
    const document = await prisma.document.findFirst({
      where: { id: documentId, userId },
    });

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const flashcards = await prisma.flashcard.findMany({
      where: { documentId },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ flashcards });
  } catch (error) {
    console.error('Error fetching flashcards:', error);
    res.status(500).json({ error: 'Failed to fetch flashcards' });
  }
};

router.get('/document/:documentId', getDocumentFlashcards);
// Alias kept for older clients.
router.get('/:documentId', getDocumentFlashcards);

export default router;
