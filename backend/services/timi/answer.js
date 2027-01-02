const { complete } = require('../llm');

const ANSWERS = ['YES', 'NO', 'OTHER', 'UNCLEAR'];
const MAX_QUESTION = 300;

const TOOL = { type: 'function', function: {
  name: 'understand_answer',
  description: 'Cho biết câu của người dùng trả lời câu hỏi như thế nào.',
  parameters: { type: 'object', properties: { answer: { type: 'string', enum: ANSWERS,
    description: 'YES = đồng ý làm đúng việc vừa hỏi, ngay bây giờ. NO = từ chối hoặc để lúc khác. '
      + 'OTHER = hỏi lại điều gì đó, hoặc muốn một việc khác hay một món khác. UNCLEAR = không hiểu được.' } }, required: ['answer'] },
} };

// What the user means by a sentence that follows Timi's own question. Only an answer comes back: the page keeps what is to be done.
async function readAnswer(transcript, question, ask = complete) {
  const asked = question.replace(/["\s]+/g, ' ').trim().slice(0, MAX_QUESTION);
  const { toolCalls } = await ask({
    scope: 'TIMI',
    messages: [
      { role: 'system', content: 'Bạn là Timi, trợ lý giọng nói. Bạn vừa hỏi người dùng: "' + asked + '"\n'
        + 'Luôn gọi understand_answer. Câu trả lời đến từ micro nên có thể sai chính tả, và người dùng nói tự nhiên, kể cả tiếng lóng ("chốt", "quất luôn", "triển đi" là đồng ý). '
        + 'Việc này có thể tốn xu hoặc không hoàn tác được, nên chỉ chọn YES khi họ thật sự đồng ý; còn phân vân thì chọn UNCLEAR.' },
      { role: 'user', content: transcript },
    ],
    tools: [TOOL],
    tool_choice: 'auto',
    max_tokens: 60,
    temperature: 0,
  });
  try {
    const { answer } = JSON.parse(toolCalls[0].function.arguments);
    return ANSWERS.includes(answer) ? answer : 'UNCLEAR';
  } catch { return 'UNCLEAR'; }
}

module.exports = { readAnswer };
