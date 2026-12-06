const chatService = require('./chat.service');

const chat = async (req, res) => {
  const { message, history } = req.body;
  const result = await chatService.answer({ message, history });
  res.json({ success: true, ...result });
};

module.exports = { chat };
