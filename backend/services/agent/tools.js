// Every tool the assistants share, and the one place that runs them.
const movieTools = require('./movieTools');
const siteTools = require('./siteTools');

const TOOLS = [...movieTools.TOOLS, ...siteTools.TOOLS];
const handlers = { ...movieTools.handlers, ...siteTools.handlers };
const needsLogin = new Set(Object.keys(siteTools.handlers));
const BROKEN = 'Công cụ tạm thời lỗi, hãy trả lời dựa trên thông tin đang có.';

// shownIds: movie ids already suggested in this chat session (not repeated by discovery tools).
async function executeTool(name, args, { userId = null, deps, shownIds = [] } = {}) {
  const handler = handlers[name];
  if (!handler) return { result: { error: `unknown_tool: ${name}` } };
  if (needsLogin.has(name) && !userId) return movieTools.LOGIN_REQUIRED;
  try {
    return await handler(args || {}, deps || movieTools.defaultDeps(), userId, shownIds);
  } catch (error) {
    console.error(`[agent] tool ${name} failed:`, error.message);
    // Errors with a status are the site's own refusals, written for the user.
    return { result: { error: 'tool_failed', message: error.statusCode ? error.message : BROKEN } };
  }
}

module.exports = { TOOLS, ACCOUNT_TOOLS: siteTools.ACCOUNT_TOOLS, executeTool };
