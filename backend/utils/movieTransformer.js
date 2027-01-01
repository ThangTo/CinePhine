const { stripHtml } = require('./html.util');

/**
 * Transform a single movie document to frontend format
 * @param {Object} movieDoc - Mongoose document or plain object
 * @returns {Object} Transformed movie object
 */
const transformMovie = (movieDoc) => {
  if (!movieDoc) return null;

  // Convert mongoose document to plain object if needed
  const movie = movieDoc.toObject ? movieDoc.toObject({ versionKey: false }) : movieDoc;

  // Transform _id to id
  const transformed = {
    id: movie._id?.toString() || movie.id,
    ...movie,
  };
  delete transformed._id;

  // Field name mappings: DB → Frontend
  // We keep both old and new field names for backward compatibility
  const fieldMappings = {
    // Basic info
    name: 'title',
    original_name: 'englishTitle',
    content: 'description',
    time: 'duration',

    // Media URLs
    poster_url: 'poster',
    thumb_url: 'backgroundImage',
    trailer_url: 'trailer',

    // Collections
    categories: 'genres', // Also keep 'categories' for backward compatibility
    actor: 'actors',
    director: 'directors',

    // Stats
    viewCount: 'views',
    commentCount: 'comments',
    totalEpisodeViews: 'totalEpisodeViews',
    totalEpisodeWatchTime: 'totalEpisodeWatchTime',

    // Other
    age_rating: 'ageRating',
    isNewRelease: 'isNew',
    isFeatured: 'isFeatured',
  };

  // Apply transformations - add frontend fields while keeping original fields
  Object.keys(fieldMappings).forEach((dbField) => {
    // Include empty strings for URL fields (poster_url, thumb_url, trailer_url)
    // Empty string means user wants to clear the URL
    if (transformed[dbField] !== undefined) {
      const frontendField = fieldMappings[dbField];
      // Add frontend field name, keep original for backward compatibility
      transformed[frontendField] = transformed[dbField];
    } else if (
      (dbField === 'poster_url' || dbField === 'thumb_url' || dbField === 'trailer_url') &&
      transformed[dbField] === ''
    ) {
      // Handle empty string explicitly for URL fields
      const frontendField = fieldMappings[dbField];
      transformed[frontendField] = '';
    }
  });

  // Movie sources wrap the text in <p> and other tags; the pages show it as plain text
  if (typeof transformed.description === 'string') {
    transformed.description = stripHtml(transformed.description);
  }

  // Extract images for frontend convenience
  if (transformed.images) {
    if (transformed.images.logo !== undefined) {
      transformed.logo = transformed.images.logo;
    }
    if (transformed.images.backdrops !== undefined) {
      transformed.backdrops = transformed.images.backdrops;
    }
    if (transformed.images.posters !== undefined) {
      transformed.posters = transformed.images.posters;
    }
  }

  // Transform categories to genres (array of labels/names only)
  if (transformed.categories && Array.isArray(transformed.categories)) {
    // Extract only the name/label from each category object
    transformed.genres = transformed.categories.map((cat) => {
      // If it's already a string, return as is
      if (typeof cat === 'string') return cat;
      // If it's an object, extract the name
      return cat.name || cat.label || cat;
    });
  } else if (transformed.genres && Array.isArray(transformed.genres)) {
    // If genres already exists, ensure it's array of strings
    transformed.genres = transformed.genres.map((genre) => {
      if (typeof genre === 'string') return genre;
      return genre.name || genre.label || genre;
    });
  } else {
    // Ensure genres is always an array
    transformed.genres = [];
  }

  // Ensure categories is always an array (keep original structure for backward compatibility)
  if (!transformed.categories || !Array.isArray(transformed.categories)) {
    transformed.categories = [];
  }

  // Ensure actors is always an array
  if (!transformed.actors || !Array.isArray(transformed.actors)) {
    transformed.actors = [];
  }

  // Ensure directors is always an array
  if (!transformed.directors || !Array.isArray(transformed.directors)) {
    transformed.directors = [];
  }

  // Transform country to string (take first country's name if array, or use as is if string)
  if (transformed.country) {
    if (Array.isArray(transformed.country) && transformed.country.length > 0) {
      // If it's an array, take the first country's name
      const firstCountry = transformed.country[0];
      if (typeof firstCountry === 'string') {
        transformed.country = firstCountry;
      } else if (firstCountry && typeof firstCountry === 'object') {
        transformed.country = firstCountry.name || firstCountry.label || '';
      } else {
        transformed.country = '';
      }
    } else if (typeof transformed.country === 'object' && transformed.country !== null) {
      // If it's a single object, extract the name
      transformed.country = transformed.country.name || transformed.country.label || '';
    } else if (typeof transformed.country !== 'string') {
      // If it's not a string, convert to empty string
      transformed.country = '';
    }
    // If it's already a string, keep it as is
  } else {
    // If country doesn't exist, set to empty string
    transformed.country = '';
  }

  // Transform currentEpisode: parse và normalize thành number
  // Xử lý các format như "Hoàn tất (3/3)", "Tập 10", "10", etc.
  if (transformed.episode_current !== undefined) {
    transformed.currentEpisode = parseEpisodeNumber(transformed.episode_current);
    delete transformed.episode_current;
  } else if (transformed.currentEpisode !== undefined) {
    transformed.currentEpisode = parseEpisodeNumber(transformed.currentEpisode);
  }

  if (transformed.episode_total !== undefined) {
    transformed.totalEpisodes = parseEpisodeNumber(transformed.episode_total);
    delete transformed.episode_total;
  } else if (transformed.totalEpisodes !== undefined) {
    transformed.totalEpisodes = parseEpisodeNumber(transformed.totalEpisodes);
  }

  // castIds sẽ được populate ở backend khi cần (trong getCast function)
  if (transformed.castIds && Array.isArray(transformed.castIds)) {
    transformed.castIds = transformed.castIds.map((item) => ({
      castId: item.castId?.toString() || item.castId,
      character: item.character || null,
      order: item.order || 999,
    }));
  }

  return transformed;
};

/**
 * Transform an array of movie documents
 * @param {Array} movies - Array of movie documents
 * @returns {Array} Array of transformed movie objects
 */
const transformMovies = (movies) => {
  if (!Array.isArray(movies)) return [];
  return movies.map(transformMovie).filter(Boolean);
};

/**
 * Transform paginated result
 * @param {Object} result - { data: Array, pagination: Object }
 * @returns {Object} Transformed result with transformed data
 */
const transformPaginatedResult = (result) => {
  if (!result) return null;

  return {
    ...result,
    data: transformMovies(result.data || result.movies || []),
    // Also handle 'movies' key for backward compatibility
    // movies: transformMovies(result.movies || result.data || []),
  };
};

const parseEpisodeNumber = (ep) => {
  if (ep === undefined || ep === null || ep === '') return 0;
  if (typeof ep === 'number') return ep;

  if (typeof ep === 'string') {
    const lowerEp = ep.toLowerCase();
    if (lowerEp.includes('trailer') || lowerEp.includes('sắp chiếu')) return 0;
    
    // Nếu là phim hoàn tất/full
    if (lowerEp.includes('full') || lowerEp.includes('hoàn tất') || lowerEp === 'hoan tat' || lowerEp === 'vietsub' || lowerEp === 'thuyết minh' || lowerEp === 'hd') {
      return 'Full';
    }

    // Xử lý format "Hoàn tất (3/3)" hoặc "Đang cập nhật (5/10)" - lấy số đầu tiên trong ngoặc
    // Pattern: (X/Y) hoặc (X/Y) - lấy X (số tập hiện tại)
    const bracketMatch = ep.match(/\((\d+)\/(\d+)\)/);
    if (bracketMatch) {
      const currentEp = parseInt(bracketMatch[1], 10);
      return isNaN(currentEp) ? 0 : currentEp;
    }

    // Fallback: lấy tất cả số từ chuỗi (cho các format khác như "Tập 10", "10", etc.)
    const numStr = ep.replace(/\D/g, '');
    const num = parseInt(numStr, 10);
    
    // Nếu không có số nào, giữ lại chuỗi gốc nếu nó không trống
    if (isNaN(num)) {
       return ep.trim() !== '' ? ep : 0;
    }
    return num; 
  }
  return 0;
};

module.exports = {
  transformMovie,
  transformMovies,
  transformPaginatedResult,
  parseEpisodeNumber,
};
