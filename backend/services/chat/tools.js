// The tools moved to services/agent; scripts still import them from here.
module.exports = { ...require('../agent/movieTools'), ...require('../agent/tools') };
