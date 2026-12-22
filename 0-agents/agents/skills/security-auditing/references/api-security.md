# API Security

API security patterns, authentication, authorization, rate limiting, and best practices.

## API Security Fundamentals

**Core Principles:**
- Authentication: Who are you?
- Authorization: What can you do?
- Rate Limiting: Prevent abuse
- Input Validation: Prevent injection attacks
- Encryption: Protect data in transit and at rest

## Authentication

### OAuth 2.1 (2025 Standard)

**OAuth 2.1 replaces OAuth 2.0 with mandatory PKCE and removed insecure flows:**

```typescript
// OAuth 2.1 with PKCE (mandatory)
import { AuthorizationCode } from 'simple-oauth2';

const client = new AuthorizationCode({
  client: {
    id: process.env.OAUTH_CLIENT_ID,
    secret: process.env.OAUTH_CLIENT_SECRET,
  },
  auth: {
    tokenHost: 'https://authorization-server.com',
    tokenPath: '/oauth/token',
    authorizePath: '/oauth/authorize',
  },
});

// Generate authorization URL with PKCE
const authorizationUri = client.authorizeURL({
  redirect_uri: 'https://your-app.com/callback',
  scope: 'read write',
  code_challenge: codeChallenge, // PKCE required
  code_challenge_method: 'S256',
});
```

### JWT (JSON Web Tokens)

**Secure JWT Implementation:**
```typescript
import jwt from 'jsonwebtoken';

// Sign token
const token = jwt.sign(
  { userId: user.id, role: user.role },
  process.env.JWT_SECRET,
  {
    expiresIn: '15m', // Short expiration
    issuer: 'your-app',
    audience: 'your-app-users',
  }
);

// Verify token
try {
  const decoded = jwt.verify(token, process.env.JWT_SECRET, {
    issuer: 'your-app',
    audience: 'your-app-users',
  });
} catch (error) {
  // Invalid token
}
```

**JWT Best Practices:**
- ✅ Use short expiration times (15 minutes for access tokens)
- ✅ Use refresh tokens for longer sessions
- ✅ Verify issuer and audience
- ✅ Use strong secret (32+ characters)
- ✅ Store secrets in environment variables
- ❌ Don't store sensitive data in JWT payload
- ❌ Don't use weak secrets

### API Keys

**Secure API Key Management:**
```typescript
// Validate API key
async function validateApiKey(apiKey: string): Promise<boolean> {
  // Hash API key before comparing (never store plain text)
  const hashedKey = await bcrypt.hash(apiKey, 10);
  
  const keyRecord = await db.apiKey.findUnique({
    where: { hashedKey },
    include: { user: true },
  });
  
  if (!keyRecord || keyRecord.revoked) {
    return false;
  }
  
  // Update last used timestamp
  await db.apiKey.update({
    where: { id: keyRecord.id },
    data: { lastUsedAt: new Date() },
  });
  
  return true;
}
```

## Authorization

### Role-Based Access Control (RBAC)

```typescript
// Define roles
enum Role {
  ADMIN = 'admin',
  USER = 'user',
  GUEST = 'guest',
}

// Check authorization
function requireRole(requiredRole: Role) {
  return (req: Request, res: Response, next: NextFunction) => {
    const userRole = req.user?.role;
    
    if (!userRole || !hasPermission(userRole, requiredRole)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    next();
  };
}

// Use in routes
app.get('/api/admin/users', 
  authenticate,
  requireRole(Role.ADMIN),
  getUsers
);
```

### Resource-Based Authorization

```typescript
// Check if user owns resource
async function requireOwnership(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const resourceId = req.params.id;
  const userId = req.user.id;
  
  const resource = await db.resource.findUnique({
    where: { id: resourceId },
  });
  
  if (!resource || resource.userId !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  
  req.resource = resource;
  next();
}
```

## Rate Limiting

### Token Bucket Algorithm

```typescript
import rateLimit from 'express-rate-limit';

// General API rate limit
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests, please try again later',
});

// Authentication rate limit (stricter)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10, // 10 login attempts per 15 minutes
  skipSuccessfulRequests: true,
  message: 'Too many login attempts, please try again later',
});

// Apply to routes
app.use('/api/', apiLimiter);
app.use('/api/auth/login', authLimiter);
```

### Redis-Based Rate Limiting

```typescript
import { RateLimiterRedis } from 'rate-limiter-flexible';

const rateLimiter = new RateLimiterRedis({
  storeClient: redisClient,
  keyPrefix: 'rl',
  points: 100, // Number of requests
  duration: 60, // Per 60 seconds
});

async function rateLimitMiddleware(req, res, next) {
  try {
    await rateLimiter.consume(req.ip);
    next();
  } catch (error) {
    res.status(429).json({ error: 'Too many requests' });
  }
}
```

## Input Validation

### Schema Validation

```typescript
import { z } from 'zod';

// Define schema
const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12).regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/),
  age: z.number().int().min(18).max(120),
});

// Validate input
app.post('/api/users', async (req, res) => {
  try {
    const validated = createUserSchema.parse(req.body);
    // Process validated data
  } catch (error) {
    res.status(400).json({ error: 'Invalid input' });
  }
});
```

### SQL Injection Prevention

```typescript
// BAD: Vulnerable to SQL injection
const query = `SELECT * FROM users WHERE email = '${email}'`;

// GOOD: Parameterized query
const query = 'SELECT * FROM users WHERE email = $1';
const result = await db.query(query, [email]);

// GOOD: Using ORM (Prisma)
const user = await prisma.user.findUnique({
  where: { email },
});
```

## Security Headers

```typescript
import helmet from 'helmet';

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
}));
```

## CORS Configuration

```typescript
import cors from 'cors';

// Production: Specific origins
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['https://your-app.com'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Development: Allow localhost
if (process.env.NODE_ENV === 'development') {
  app.use(cors({
    origin: 'http://localhost:3000',
    credentials: true,
  }));
}
```

## API Versioning

```typescript
// Version in URL path
app.use('/api/v1', v1Router);
app.use('/api/v2', v2Router);

// Version in header
app.use((req, res, next) => {
  const apiVersion = req.headers['api-version'] || 'v1';
  req.apiVersion = apiVersion;
  next();
});
```

## Error Handling

```typescript
// Don't leak system information
app.use((err, req, res, next) => {
  // Log full error (server-side only)
  console.error('Error:', err);
  
  // Return generic error to client
  res.status(err.status || 500).json({
    error: 'An error occurred',
    // Don't include stack trace, internal details, etc.
  });
});
```

## API Security Checklist

- [ ] Authentication implemented (OAuth 2.1, JWT, API keys)
- [ ] Authorization checks on all protected endpoints
- [ ] Rate limiting on all endpoints
- [ ] Input validation on all inputs
- [ ] Parameterized queries (no SQL injection)
- [ ] Security headers configured
- [ ] CORS properly configured (not `*` in production)
- [ ] HTTPS/TLS 1.3 enforced
- [ ] API versioning implemented
- [ ] Error messages don't leak system info
- [ ] Logging authentication events
- [ ] MFA for admin accounts
- [ ] API keys properly managed (hashed, revocable)

## Resources

- OAuth 2.1: https://oauth.net/2.1/
- JWT Best Practices: https://datatracker.ietf.org/doc/html/rfc8725
- OWASP API Security: https://owasp.org/www-project-api-security/

