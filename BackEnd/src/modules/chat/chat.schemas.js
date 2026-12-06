const { z } = require('zod');

const turn = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(500),
});

const chatSchema = z.object({
  message: z.string().trim().min(1, 'is required').max(500, 'must be at most 500 characters'),
  history: z.array(turn).max(6).default([]), // the frontend sends the last few turns; the server stores nothing
});

module.exports = { chatSchema };
