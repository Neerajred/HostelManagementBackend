/**
 * String Coercion & Validation Utilities
 * Helps convert string field values to their intended types for internal logic
 */

/**
 * Coerce string to boolean
 * Accepts: "true", "1", "yes", "on" as true
 * Accepts: "false", "0", "no", "off" as false
 * @param {string|boolean} value - The value to coerce
 * @param {boolean} defaultValue - Default if coercion fails
 * @returns {boolean}
 */
export const stringToBoolean = (value, defaultValue = false) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lowerVal = value.toLowerCase().trim();
    if (lowerVal === "true" || lowerVal === "1" || lowerVal === "yes" || lowerVal === "on") {
      return true;
    }
    if (lowerVal === "false" || lowerVal === "0" || lowerVal === "no" || lowerVal === "off") {
      return false;
    }
  }
  return defaultValue;
};

/**
 * Coerce string to number
 * @param {string|number} value - The value to coerce
 * @param {number} defaultValue - Default if coercion fails
 * @returns {number}
 */
export const stringToNumber = (value, defaultValue = 0) => {
  if (typeof value === "number") return value;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
};

/**
 * Coerce string to float
 * @param {string|number} value - The value to coerce
 * @param {number} defaultValue - Default if coercion fails
 * @returns {number}
 */
export const stringToFloat = (value, defaultValue = 0.0) => {
  if (typeof value === "number") return value;
  const parsed = parseFloat(value);
  return isNaN(parsed) ? defaultValue : parsed;
};

/**
 * Convert boolean to string ("true" or "false")
 * @param {boolean} value - The boolean value
 * @returns {string}
 */
export const booleanToString = (value) => {
  return value ? "true" : "false";
};

/**
 * Convert number to string
 * @param {number} value - The number value
 * @returns {string}
 */
export const numberToString = (value) => {
  return String(value);
};

/**
 * Validate if a string is a valid boolean representation
 * @param {string} value - The value to validate
 * @returns {boolean}
 */
export const isValidBooleanString = (value) => {
  if (typeof value !== "string") return false;
  const lowerVal = value.toLowerCase().trim();
  return ["true", "false", "1", "0", "yes", "no", "on", "off"].includes(lowerVal);
};

/**
 * Validate if a string is a valid numeric representation
 * @param {string} value - The value to validate
 * @returns {boolean}
 */
export const isValidNumericString = (value) => {
  if (typeof value !== "string") return false;
  return !isNaN(parseFloat(value)) && isFinite(value);
};

export default {
  stringToBoolean,
  stringToNumber,
  stringToFloat,
  booleanToString,
  numberToString,
  isValidBooleanString,
  isValidNumericString,
};
