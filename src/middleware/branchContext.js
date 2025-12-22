// Middleware to extract and validate branch context from request
export const extractBranchContext = (req, res, next) => {
  // Branch can come from query param, body, or header
  const branchId = req.query.branch || req.body?.branch || req.headers["x-branch-id"];

  if (!branchId) {
    return res.status(400).json({ message: "Branch ID is required. Use ?branch=<id> or x-branch-id header" });
  }

  req.branchContext = { branchId };
  next();
};

// Middleware to validate branch exists
export const validateBranchExists = async (req, res, next) => {
  const Branch = (await import("../models/Branch.js")).default;
  const branch = await Branch.findOne({ _id: req.branchContext.branchId, isArchived: false });

  if (!branch) {
    return res.status(404).json({ message: "Branch not found or archived" });
  }

  req.branchContext.branch = branch;
  next();
};

export default { extractBranchContext, validateBranchExists };
