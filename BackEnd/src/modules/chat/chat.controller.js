const chatService = require('./chat.service');
const college = require('../knowledge/college-info');

const chat = async (req, res) => {
  const { message, history } = req.body;
  const result = await chatService.answer({ message, history });
  res.json({ success: true, ...result });
};

// Lets the chat window show the assistant's name, tagline and greeting before the first message.
const intro = (req, res) => {
  res.json({
    success: true,
    assistant: { name: college.assistantName, tagline: college.assistantTagline, greeting: college.greeting },
  });
};

module.exports = { chat, intro };
