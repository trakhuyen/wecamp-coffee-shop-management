// Centralized error handler middleware
import ApiError from '../utils/apiError.js';

const PG_ERRORS = {
  "23505": [409, "DUPLICATE", "Resource already exist"],
  "23503": [409, "FK_VIOLATION", "Related resource conflict"],
  "22P02": [400, "INVALID_INPUT", "Invalid input format"],
}

export default function errorHandler(err, req, res, next) {
  let [status, code, message] = PG_ERRORS[err.code] ?? [500, "INTERNAL_ERROR", "Internal server error"];

  if (err instanceof ApiError) {
    ({ statusCode: status, code, message} = err);
  } else if (err.type === "entity.parse.failed") {
    [status, code, message] = [400, "INVALID_JSON", "Malformed JSON body"];
  }

  if (status == 500) console.log(err);
  res.status(status).json({ success: false, error: { code, message}});
}