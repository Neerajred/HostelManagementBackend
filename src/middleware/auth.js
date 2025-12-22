import jwt from "jsonwebtoken";

export const auth = (roles = []) => {
  const requiredRoles = Array.isArray(roles) ? roles : [roles];
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: "Missing token" });

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.user = payload; // { id, role }
      // Allow super-admin to bypass role checks for admin-level routes
      if (requiredRoles.length) {
        const allowed = requiredRoles.includes(payload.role) || payload.role === 'super-admin';
        if (!allowed) return res.status(403).json({ message: "Forbidden" });
      }
      next();
    } catch {
      return res.status(401).json({ message: "Invalid token" });
    }
  };
};
