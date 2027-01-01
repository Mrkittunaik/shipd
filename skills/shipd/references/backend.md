# Backend

`start_project` writes a working one in Node.js 22.13 or newer with SQLite and no packages. `npm run setup` makes the owner login, `npm start` runs it, `npm test` checks it.

**Structure**
```
server.js        routes, login, rules
schema.json      every list and field
API.md           the addresses, for any other language
admin/           the panel
public/          the site
data/, uploads/  created when it runs, never commit them
```

**It already does:** typed and checked input, prices worked out on the server, stock that cannot go below zero, hashed passwords, HttpOnly session cookies, blocked cross-site posts, slowed password guessing, photo checks, history of every change, public lists without private fields.

**It does not do yet, so add when needed:** accounts for visitors (members, students, sellers), online payment, email or SMS, several servers at once. For members, add a separate table and session from staff. Never reuse the staff login.

**Payment:** use the provider's hosted page. Mark a payment paid only from the provider's signed webhook, never from the browser.

**Going online:** Node host with a disk that stays, HTTPS in front, `NODE_ENV=production`, `TRUST_PROXY=1` only behind your own proxy, and a daily copy of `data/`. Free hosts that wipe the disk will lose orders. Use PostgreSQL there.

**In another language, in this order**
1. Tables with types, required fields, unique keys and foreign keys. Money in paise or cents as whole numbers.
2. Public read routes for the site. Swap sample data for them one section at a time.
3. Login for the admin panel. Hash passwords with argon2 or bcrypt. Session cookie: HttpOnly, Secure, SameSite.
4. Admin routes. Check login and role on the server for each one.
5. Actions by the public: orders, bookings, enquiries. Recalculate prices on the server.
6. Payments, if needed, through the provider's hosted page. Trust the signed webhook, not the browser.

**Every route** checks its input, returns the same error shape, and never sends stack traces. Limit login and public forms by address. Limit upload type and size, and give files new names.

**Secrets** live in `.env`, with names only in `.env.example`. Add `.env` and database files to `.gitignore` before the first commit. Never put customer data in the repository.

**No default password.** Create the first admin with a one-time setup command.

**Tests:** one per route for success, one for bad input, one for no permission. Run them before you say it works.

**Hand over** with steps to run it, back it up and put it online.
