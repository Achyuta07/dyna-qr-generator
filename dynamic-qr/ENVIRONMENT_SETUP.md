# Environment Configuration Guide

## Required Environment Variables

Set these in **Vercel Project Settings → Environment Variables** for Production, Preview, and Development.

### 1. NEXT_PUBLIC_APP_URL (REQUIRED)
**Production URL for QR code redirects**
- Format: `https://your-domain.com`
- Example: `https://dyna-qr-generator.vercel.app`
- **Must not contain localhost or private IPs**
- Used for: QR code generation, redirect endpoints, download links

### 2. NEXT_PUBLIC_SUPABASE_URL (REQUIRED)
**Supabase Project URL**
- Get from: Supabase Dashboard → Settings → API → Project URL
- Format: `https://your-project-ref.supabase.co`

### 3. NEXT_PUBLIC_SUPABASE_ANON_KEY (REQUIRED)
**Supabase Anonymous Key**
- Get from: Supabase Dashboard → Settings → API → anon/public key
- Safe to expose client-side

### 4. SUPABASE_SERVICE_ROLE_KEY (REQUIRED)
**Supabase Service Role Key (SECRET)**
- Get from: Supabase Dashboard → Settings → API → service_role key
- **NEVER expose to client-side code**
- Used for: Admin operations, analytics recording, destination history

## Optional Environment Variables

### QR_REDIRECT_DOMAIN
**Custom domain for QR redirects (if different from NEXT_PUBLIC_APP_URL)**
- Example: `qr.example.com`
- If set, QR codes will use this domain for the redirect URL
- Must be configured in Vercel Domains and DNS

## Vercel Configuration Steps

1. **Go to Vercel Dashboard** → Your Project → Settings → Environment Variables
2. **Add each variable** for all environments (Production, Preview, Development)
3. **Redeploy** after adding variables

## Supabase Configuration

### 1. Run Database Migrations
In Supabase Dashboard → SQL Editor, run:
1. `supabase/schema.sql` (original schema)
2. `supabase/migration_enhanced_schema.sql` (enhanced schema)

### 2. Configure Auth
In Supabase Dashboard → Authentication → Settings:
- Enable Email provider
- Set Site URL to your production domain
- Add Redirect URLs:
  - `https://your-domain.com/login`
  - `https://your-domain.com/dashboard`

### 3. Row Level Security
The migrations include RLS policies. Verify they're enabled:
- `qr_codes` table: RLS enabled
- `clients` table: RLS enabled
- `scan_analytics` table: RLS enabled
- `destination_history` table: RLS enabled

## Production Checklist

- [ ] `NEXT_PUBLIC_APP_URL` set to production domain (no localhost)
- [ ] `NEXT_PUBLIC_SUPABASE_URL` set correctly
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` set correctly
- [ ] `SUPABASE_SERVICE_ROLE_KEY` set correctly (server-side only)
- [ ] Database migrations applied
- [ ] Custom domain configured in Vercel (if using)
- [ ] DNS records pointing to Vercel
- [ ] SSL certificate active
- [ ] Test QR generation produces correct production URLs
- [ ] Test redirect works from external device
- [ ] Test destination change updates immediately

## Security Notes

1. **Never commit `.env.local` or `.env.production` to git**
2. **Service Role Key** must only be in Vercel Environment Variables
3. **Anon Key** is safe for client-side but should still be in env vars
4. **NEXT_PUBLIC_*** variables are embedded in client bundle
5. Non-NEXT_PUBLIC variables stay server-side only

## Troubleshooting

### QR codes still show localhost
- Verify `NEXT_PUBLIC_APP_URL` is set in Vercel Production environment
- Redeploy after setting the variable
- Clear browser cache

### Redirect not working
- Check `/r/[slug]` route is accessible
- Verify Supabase public read policy on `qr_codes` table
- Check Vercel function logs for errors

### Database errors
- Verify service role key is correct
- Check RLS policies allow the operations
- Run migrations in correct order

## Local Development

Create `.env.local` (not committed):
```bash
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Run: `npm run dev`