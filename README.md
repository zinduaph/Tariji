TARIJI- This a Saas product that enable people to sell digittal products like e-books, tamplates, tickets and academic papers.(https://tariji.co.ke)
Tech-stack
Frontend- React,Tailwind css and Javascript.
Backend- express.js, Mpesa-API, redis-rate-limiter 

### PayHero checkout

PayHero can be selected for cart checkout and direct product purchases. Configure these
variables in the backend environment (never in the client):

```env
# Use the Basic Auth token from PayHero, or the username/password pair below.
PAYHERO_BASIC_AUTH_TOKEN=
PAYHERO_API_USERNAME=
PAYHERO_API_PASSWORD=
PAYHERO_CHANNEL_ID=
BACKEND_URL=https://your-public-backend-domain
```

When provided, `PAYHERO_BASIC_AUTH_TOKEN` takes precedence. It may contain the token alone
or the full `Basic <token>` authorization value.

`BACKEND_URL` must be publicly reachable over HTTPS so PayHero can send payment
callbacks to `/api/payment/payhero/callback`. The backend checks each payment's status
with PayHero before marking an order as paid.
