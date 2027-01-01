# Admin panel

`start_project` writes one that works: nothing to install, drawn from `schema.json`.

**It has** a first screen with today's work, a list for every kind of record with search, status filter and pages, and View, Edit and Delete on each row. Deleted records wait in a bin and can be put back. View shows linked records, so a customer shows every earlier order and an order shows its payments, plus a history of who changed what. Also payments received and pending, photo upload, site text, staff with owner and staff roles, and who signed in, wrong passwords included.

**To change what it manages,** edit `schema.json`. Add a field and it appears in the list, the form and the database at the next start. Field types: text, long, number, money, yesno, choice (with `options`), ref (with `to`), date, datetime, time, email, phone, url, image, images, items. `private` keeps a field away from visitors. `serverOnly` stops visitors from setting it.

**To change one screen,** add a function to `CUSTOM` at the top of `admin/admin.js`. Keep the rest.

**To change the look,** edit `admin/theme.css`.

**Building one from scratch instead?** Start from the site: list everything on it that changes. Each needs a screen that edits it. Leave out screens that change nothing. Charts only when the owner asks a question a chart answers.

**Every screen needs** empty, loading, error and very long content. Test at 390px, because many owners run the business from a phone.

**Deleting:** say what will go and offer a way back. Deleting for good is for owners only.

Hiding a button is not security. The server checks the role on every request.
