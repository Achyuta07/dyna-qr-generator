# Production Deployment Guide

## Overview
This guide covers deploying the Dynamic QR Code Manager to Vercel with Supabase backend.

## Prerequisites
- Vercel account
- Supabase project
- Custom domain (optional but recommended)

## Step 1: Supabase Setup

### 1.1 Create Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project
2. Note your Project Reference (e.g., `abcdefghijklmnop`)
3. Your Supabase URL: `https://abcdefghijklmnop.supabase.co`

### 1.2 Run Database Migrations
In Supabase Dashboard → SQL Editor, run these in order:
1. `supabase/schema.sql` - Base schema
2. `supabase/migration_enhanced_schema.sql` - Enhanced schema with clients, analytics, history

### 1.3 Configure Authentication
In Supabase Dashboard → Authentication → Settings:
- **Site URL**: `https://your-domain.com` (or Vercel URL)
- **Redirect URLs**:
  - `https://your-domain.com/login`
  - `https://your-domain.com/dashboard`
  - `http://localhost:3000/login` (for local dev)
  - `http://localhost:3000/dashboard` (for local dev)

### 1.4 Get API Keys
In Supabase Dashboard → Settings → API:
- **Project URL**: `https://your-project-ref.supabase.co`
- **anon/public key**: Safe for client-side
- **service_role key**: **SECRET** - server-side only

## Step 2: Vercel Deployment

### 2.1 Import Project
1. Go to [vercel.com](https://vercel.com) → New Project
2. Import your Git repository
3. Framework Preset: Next.js (auto-detected)

### 2.2 Configure Environment Variables
In Vercel Project Settings → Environment Variables, add for **all environments** (Production, Preview, Development):

| Variable | Value | Description |
|----------|-------|-------------|
| `NEXT_PUBLIC_APP_URL` | `https://your-domain.com` | **REQUIRED** - Production base URL |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://your-project-ref.supabase.co` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `your-anon-key` | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | `your-service-role-key` | **SECRET** - Service role key |

### 2.3 Custom Domain (Optional)
1. In Vercel Project Settings → Domains
2. Add your custom domain (e.g., `qr.example.com`)
3. Configure DNS as instructed by Vercel
4. Update `NEXT_PUBLIC_APP_URL` to your custom domain
5. Redeploy

### 2.4 Deploy
Click **Deploy** - Vercel will build and deploy automatically.

## Step 3: Post-Deployment Verification

### 3.1 Test QR Generation
1. Sign in at `https://your-domain.com/login`
2. Go to Dashboard → Create New QR Code
3. Enter name, slug, and destination URL
4. Download PNG/SVG
5. Verify QR code contains: `https://your-domain.com/r/{slug}`

### 3.2 Test Redirect
1. Scan the generated QR code with a phone
2. Verify it redirects to the destination URL
3. Check scan count increments in dashboard

### 3.3 Test Destination Change
1. In dashboard, edit the QR code
2. Change destination URL
3. Scan the **same** QR code image
4. Verify it redirects to new URL

### 3.4 Test Inactive/Expired
1. Deactivate QR code in dashboard
2. Scan QR code - should show inactive page or redirect to fallback
3. Set subscription to expired with past date
4. Scan QR code - should show expired page or redirect to fallback

## Step 4: Production Checklist

- [ ] `NEXT_PUBLIC_APP_URL` set to production domain (no localhost)
- [ ] All environment variables configured in Vercel
- [ ] Database migrations applied
- [ ] Supabase Auth configured with correct redirect URLs
- [ ] Custom domain configured (if using)
- [ ] SSL certificate active
- [ ] QR generation produces correct production URLs
- [ ] Redirect works from external device (mobile data)
- [ ] Destination changes update immediately
- [ ] Scan analytics recording
- [ ] Destination history tracking
- [ ] RLS policies working (users only see their data)

## Troubleshooting

### QR codes show localhost URLs
- Verify `NEXT_PUBLIC_APP_URL` is set in **Production** environment in Vercel
- Redeploy after setting the variable
- Clear browser cache

### Redirect not working
- Check `/r/[slug]` route is accessible
- Verify Supabase public read policy on `qr_codes` table
- Check Vercel function logs for errors

### "QR code not found" for existing codes
- Verify slug matches exactly (case-sensitive)
- Check public read policy allows access by slug
- Verify QR code is active

### Database errors
- Verify service role key is correct
- Check RLS policies allow the operations
- Run migrations in correct order

### Build failures
- Clear `.next` folder: `rm -rf .next`
- Clear node_modules cache: `rm -rf node_modules/.cache`
- Reinstall: `npm ci`

## Environment-Specific Notes

### Development
```bash
# .env.local (not committed)
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### Preview Deployments
Vercel automatically creates preview deployments for PRs. They'll use the Preview environment variables.

### Production
Use the Production environment variables in Vercel. The `NEXT_PUBLIC_APP_URL` **must** be your production domain.

## Security Considerations

1. **Never commit `.env.local` or `.env.production` to git**
2. **Service Role Key** must only be in Vercel Environment Variables
3. **Anon Key** is safe for client-side but should still be in env vars
4. **NEXT_PUBLIC_*** variables are embedded in client bundle
5. Non-NEXT_PUBLIC variables stay server-side only
6. RLS policies enforce user isolation at database level
7. All redirects use `Cache-Control: no-store` to prevent caching

## Monitoring

- Vercel Analytics for traffic
- Vercel Function Logs for API errors
- Supabase Dashboard → Logs for database queries
- Scan analytics in application dashboard

## Rollback

If issues arise:
1. Go to Vercel Deployments
2. Click "..." on previous working deployment
3. Select "Promote to Production"

## Support

For issues:
1. Check Vercel function logs
2. Check Supabase logs
3. Verify environment variables
4. Test with `curl` to isolate frontend vs backend issues