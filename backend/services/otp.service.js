const redisService = require('./redis.service');
const crypto = require('crypto');

/**
 * OTP Service for generating and verifying one-time passwords
 */
class OTPService {
  constructor() {
    this.OTP_EXPIRATION = 600; // 10 minutes in seconds
    this.MAX_ATTEMPTS = 5; // per code, so a 6-digit code cannot be guessed
  }

  /**
   * Generate a 6-digit OTP and store it in Redis
   * @param {string} email - User email
   * @param {string} type - OTP type ('register' or 'forgot_password')
   * @returns {string} The generated OTP
   */
  async generateOTP(email, type) {
    const otp = crypto.randomInt(100000, 999999).toString();
    const key = this._getOTPKey(email, type);
    
    // A new code gets a fresh set of attempts
    await redisService.del(this._getAttemptsKey(key));

    // Store in Redis with expiration
    await redisService.set(key, otp, this.OTP_EXPIRATION);
    
    return otp;
  }

  /**
   * Verify an OTP
   * @param {string} email - User email
   * @param {string} otp - OTP provided by user
   * @param {string} type - OTP type
   * @returns {boolean} True if OTP matches and is not expired
   * @throws {Error} When this wrong attempt uses up the code
   */
  async verifyOTP(email, otp, type) {
    const key = this._getOTPKey(email, type);
    const storedOtp = await redisService.get(key);
    
    if (!storedOtp) return false;
    
    // Count before comparing so parallel guesses cannot exceed the limit.
    // Without a counter (null) the code is rejected.
    const attemptsKey = this._getAttemptsKey(key);
    const attempts = await redisService.increment(attemptsKey, this.OTP_EXPIRATION);
    if (attempts === null || attempts > this.MAX_ATTEMPTS) return false;

    const isValid = storedOtp.toString() === otp.toString();
    
    // Delete OTP after successful verification to prevent reuse
    if (isValid) {
      await redisService.del(key);
      await redisService.del(attemptsKey);
    } else if (attempts === this.MAX_ATTEMPTS) {
      await redisService.del(key);
      throw new Error('Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới.');
    }
    
    return isValid;
  }

  /**
   * Get Redis key for OTP
   */
  _getOTPKey(email, type) {
    return `otp:${type}:${email.toLowerCase().trim()}`;
  }

  _getAttemptsKey(otpKey) {
    return `${otpKey}:attempts`;
  }
}

module.exports = new OTPService();
