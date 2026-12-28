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

The backend allows five requests per email and 300 per shared peer every ten minutes by default. The portal forwards the remaining wait time in the `Retry-After` header when either limit is reached.

For local use leave `OTP_PROXY_SECRET` and `TRUSTED_CLIENT_IP_HEADER` unset. Next.js users share the higher peer allowance. Someone rotating email addresses could still exhaust it.

For per-IP isolation set the same private `OTP_PROXY_SECRET` on both servers and set `TRUSTED_CLIENT_IP_HEADER` on Next.js to a single IP header overwritten by a trusted ingress. Block direct access to both application servers. With a secret configured, missing or invalid assertions use the stricter ten-request IP allowance against the connecting peer, so configure both servers together.

### Ask Setu

Run the matching backend migration before starting the portal. Guests can ask public questions. After sign-in, select **Save to history** before sending a question. **Saved chats** lets you reopen or delete a conversation. The last 40 turns are retained for up to 30 days after the last question. A member can keep 30 conversations. Shared demo accounts also share saved conversations.

Private account requests leave a placeholder. Ask again for the latest account details. Resuming a chat never repeats a ticket creation or account lookup. Follow-ups use the previous reply’s published citations to resolve the plan and topic. The full conversation stays out of model requests.

## Portal deployment

Use HTTPS externally. Production builds always mark the session cookie Secure,
including behind a TLS-terminating proxy. Keep the upstream API private and
disable intermediary buffering on the chat route. The portal requests SSE,
renders provisional text and replaces it with the final checked response.

Email sign-in requires SMTP delivery for every address. Configure the matching
backend and run its database migration before deployment. The server enforces a
one-hour rolling session with a 24-hour maximum.

The default checkout accepts test keys only. A production build requires
`NEXT_PUBLIC_RAZORPAY_LIVE_ENABLED=true` to accept live keys and a separately
configured production backend. Never use live checkout with the sample catalog.

Run `node --test --test-isolation=none tests/*.test.mjs` on Node 24 for stream
framing, proxy forwarding and cookie tests.
