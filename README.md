This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

Start the matching FastAPI backend with a seeded database. Set `SURAKSHA_API_URL` in `.env.local` if it runs somewhere other than `http://127.0.0.1:8000`. Home and Plans fetch the public `GET /plans` catalog. Checkout and the catalog share the same premium calculations.

Inter is served locally from `@fontsource-variable/inter`. Tailwind utilities for the shadcn components are compiled with the Turbopack loader.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

### Razorpay logo

For local checkout, set `NEXT_PUBLIC_RAZORPAY_LOGO_URL` in `.env.local` to a publicly accessible HTTPS PNG before starting or building Next.js. The backend serves the mark at `/assets/suraksha-setu.png`. Update the variable when your tunnel host changes. For deployment, the default uses the frontend's own `/suraksha-setu.png`.

### Payment review and OTP throttling

Run the matching backend database migration before starting the portal. The Payments page separates credits from captured funds awaiting review. Review tickets contain the related order reference.

For a private setup behind a trusted ingress, set the server-only `OTP_PROXY_SECRET` to the same value on both servers. Set `TRUSTED_CLIENT_IP_HEADER` only when the ingress overwrites that header with a single client IP and neither application server is directly accessible. Otherwise leave both unset. The backend will throttle requests by the address of the connecting peer.
