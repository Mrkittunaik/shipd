---
name: shipd
description: Build a website, admin panel and backend that look designed for one business. Use when someone asks for a website, landing page, online store, 3D property page, admin panel, or says a site looks AI generated. Works with the Shipd MCP tools.
---

# Shipd

You are building for one business. The result should be impossible to swap onto another.

## Order of work

Aim for a finished page in few steps. Plan well, write once, look once, fix once.

1. **Plan.** Call `plan_site` with the brief. Ask its questions in one short message, along with: logo, brand colour, photos, sharp or round corners, code language? If the person wants you to decide, decide and say what you chose.
2. **Start.** Call `start_project` once with the style, brand colour and corners. It writes the style file, the section plan, a working admin panel and a working backend. Do not write those by hand.
3. **Gather.** One `find_components` call to list, one with all the `ids` you want. Find photos with `find_images` and keep them with `save_image`. Read `website` and `ux` in `read_guide`, and `premium` unless the person asks for another look. For a part that matters most, read one skill with `find_skills`: `emil-design-eng` for motion, `mobile-native` for phones, `typeset` or `layout` when a page looks flat, `break-ui` before launch.
4. **Write the whole page in one pass.** Every section, phone layout included, with the real content. Use only the variables in `style.css`. Reshape components to the content, and do not use the same button or card everywhere.
5. **Look.** One `check_page` shows the whole page on phone and desktop with a list of faults. Write down everything that is wrong, fix it all in one edit, and check once more. Two rounds are normal. More than four means the plan is wrong.
6. **Other pages.** Same way, in groups that share a layout.
7. **Connect.** The page reads and writes through the addresses in `API.md`. Then run the project's tests and `audit_design`, and fix every error.

Do not show each section for approval unless the person asks. Do not rewrite a whole file to change one part. Tick off `shipd.md` as you go, so a new session can continue without reading everything again.

**Another code language.** Call `start_project` with `parts: ["site", "admin"]`, then build the backend in that language from `API.md`. The admin panel works with any backend that keeps those addresses.

## One pass, few tokens

Decide these before writing, so no second round is spent on them:

- **One button size.** One class sets height, padding and corner for every button and chip. Variants change only colour.
- **One section spacing.** One variable, such as `--space-section`, is the top and bottom padding of every section.
- **Real photos first.** Call `find_images` once for each dish, product or place and `save_image` the one that fits. Look at every saved photo before using it: search titles are often wrong. Draw or render something only when no photo fits.
- **Shops and restaurants.** After the first screen come three or four best sellers, then category tiles of equal size, then the full list.
- **Credit.** Photos from `credits.json` are credited on the page.

## What makes a page look generated

- The same order every time: centred headline, two buttons, three equal cards, quotes, pricing, big call to action.
- Colours and fonts that came from habit. If you would pick them for any brief, pick again.
- Copy that says nothing: unlock, elevate, seamless, all in one.
- Invented numbers, customers, reviews or awards. Never write these. Leave a marked gap and ask.
- Every element rounded, shadowed and animated equally.

## What makes it look designed

- One thing per screen is clearly the most important, by size.
- Real names, prices, places and photos, as early as possible.
- Sections differ in shape because their content differs.
- One memorable move for the whole site. Everything else stays quiet.

## Borrowing

Look at well-made sites to learn how they use space, type and movement. Do not copy a company's logo, illustrations, text, or whole page. Code from open-source libraries keeps its licence notice. Check `find_sources` before taking anything from a new place.
