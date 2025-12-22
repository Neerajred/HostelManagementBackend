import mongoose from 'mongoose';

// options: { resourceModel: 'Tenant'|'Room'|..., idParam: 'id' }
const branchScope = (options = {}) => {
  return async (req, res, next) => {
    try {
      const user = req.user || {};
      if (!user || !user.role) return res.status(401).json({ message: 'Missing auth' });

      // super-admin bypasses
      if (user.role === 'super-admin') return next();

      // only relevant for admin role
      if (user.role !== 'admin') return next();

      const userBranch = user.branch;
      if (!userBranch) return res.status(403).json({ message: 'Admin has no branch assignment' });

      // Try to determine branch from request body/query/params
      let branchFromReq = req.body?.branch || req.query?.branch || req.params?.branch || req.body?.branchId || req.query?.branchId || req.params?.branchId;

      // If extractBranchContext middleware populated branchContext, prefer that
      if (!branchFromReq && req.branchContext && req.branchContext.branchId) {
        branchFromReq = req.branchContext.branchId;
      }

      // If branch still missing but user is admin, auto-inject from user assignment
      if (!branchFromReq && user.role === 'admin' && user.branch) {
        branchFromReq = user.branch;
        // Also populate request so downstream handlers see branch
        if (!req.body) req.body = {};
        if (!req.body.branch) req.body.branch = user.branch;
        if (!req.query) req.query = req.query || {};
        if (!req.query.branch) req.query.branch = user.branch;
      }

      // If not present and options.resourceModel + idParam provided, load resource and inspect its branch
      if (!branchFromReq && options.resourceModel && options.idParam) {
        const id = req.params[options.idParam] || req.body[options.idParam] || req.query[options.idParam];
        if (id && mongoose.Types.ObjectId.isValid(id)) {
          const Model = (await import(`../models/${options.resourceModel}.js`)).default;
          const doc = await Model.findById(id).select('branch').lean();
          if (doc) branchFromReq = doc.branch;
        }
      }

      if (!branchFromReq) {
        // If no branch info in request after fallsbacks, require branch context
        return res.status(400).json({ message: 'Branch context required for admin users' });
      }

      // Normalize to string
      const bReq = String(branchFromReq);
      const bUser = String(userBranch);
      if (bReq !== bUser) return res.status(403).json({ message: 'Forbidden: not allowed to operate on this branch' });

      return next();
    } catch (err) {
      console.error('branchScope middleware error', err);
      return res.status(500).json({ message: 'Internal server error' });
    }
  };
};
export default branchScope;
