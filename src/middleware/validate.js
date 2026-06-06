const { validationResult } = require("express-validator");
const { ApiError } = require("../utils/ApiError");

const validate = (req, res, next) => {
  const errors = validationResult(req);
console.log(errors)
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map((error) => ({
      field: error.path,
      message: error.msg,
      value: error.value,
    }));

    return next(
      new ApiError(
        400,
        "Validation failed",
        formattedErrors
      )
    );
  }

  next();
};

module.exports = validate;