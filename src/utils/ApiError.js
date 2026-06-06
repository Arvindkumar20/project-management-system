class ApiError extends Error {
  constructor(statusCode, message, errors = []) {
    super(message);
    this.statusCode = statusCode;
    this.success = false;
    this.errors = errors;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

class ApiResponse {
  constructor(statusCode = 200, message = 'Success', data = null) {
    this.statusCode = statusCode;
    this.success = true;
    this.message = message;
    this.data = data;
    this.timestamp = new Date();
  }
}

module.exports = {
  ApiError,
  ApiResponse,
};