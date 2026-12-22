export const READ_ONLY = ['commissaire_cycle1', 'commissaire_cycle2'];

export function allow(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Accès refusé' });
    }
    next();
  };
}

export function requireAuth() {
  return async (req, res, next) => {
    const { getSession } = await import('./auth.js');
    const session = await getSession(req.cookies.sid);
    if (!session) return res.status(401).json({ error: 'Non authentifié' });
    req.user = session.user;
    next();
  };
}

export function denyWriteForCommissaires(req, res, next) {
  if (READ_ONLY.includes(req.user.role) && req.method !== 'GET') {
    return res.status(403).json({ error: 'Commissaire : lecture seule' });
  }
  next();
}

export function cycleScope(user) {
  if (user.role === 'commissaire_cycle1') return 1;
  if (user.role === 'commissaire_cycle2') return 2;
  return null;
}