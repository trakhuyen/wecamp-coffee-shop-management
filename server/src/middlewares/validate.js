// Request validation middleware
import ApiError from "../utils/apiError.js";

export default (schemas) => (req, res, next) => {
  req.validate = {};
  
  for (const [part, schema] of Object.entries(schemas)) {
    const { error, value } = schema.validate(req[part] ?? {});
    if(error) throw new ApiError(400, "VALIDATION_ERROR", error.message);
    req.validate[part] = value;
  }
  next();
};